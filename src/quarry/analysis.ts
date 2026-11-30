/**
 * Measurements computed from the two survey surfaces (the same DEMs the 3D view shows): volume changes per
 * zone, the actual pit edge and its deviation from the approved contour. The figures are results of the
 * synthetic model (test data), not real production values.
 */
import { polyArea, type XY } from "@/lib/geo";
import { APPROVED, BENCHES, BENCH_H, heightAt, PILES, pitRho, type Epoch } from "./model";

export interface Zone {
  id: string;
  kind: "cut" | "dump" | "stockpile";
  box: [number, number, number, number]; // x0, y0, x1, y1
}

export const ZONES: Zone[] = [
  { id: "PIT", kind: "cut", box: [-520, -380, 520, 380] },
  ...PILES.map((p) => {
    const r = Math.max(...p.r) * (p.kind === "dump" ? 1.4 : 1.15);
    return { id: p.id, kind: p.kind, box: [p.c[0] - r, p.c[1] - r, p.c[0] + r, p.c[1] + r] as [number, number, number, number] };
  }),
];

export interface VolumeResult {
  id: string;
  kind: Zone["kind"];
  cut: number; // m³ removed (positive number)
  fill: number; // m³ added
  net: number; // fill - cut
}

let cache: VolumeResult[] | null = null;
export function volumes(step = 3): VolumeResult[] {
  if (cache) return cache;
  cache = ZONES.map((z) => {
    let cut = 0;
    let fill = 0;
    const [x0, y0, x1, y1] = z.box;
    for (let x = x0; x < x1; x += step)
      for (let y = y0; y < y1; y += step) {
        const d = heightAt(x + step / 2, y + step / 2, 2) - heightAt(x + step / 2, y + step / 2, 1);
        if (Math.abs(d) < 0.05) continue; // below the noise floor of the comparison
        if (d < 0) cut -= d * step * step;
        else fill += d * step * step;
      }
    return { id: z.id, kind: z.kind, cut, fill, net: fill - cut };
  });
  return cache;
}

/** Plan for the 14-day period (test data, roughly what the mining plan would set). */
export const PLAN: Record<string, number> = { PIT: -360_000, "D-1": 300_000, "S-1": -6_000, "S-2": 0, "S-3": 7_500, "S-4": 0 };

/** Pit edge: where the normalised radius crosses 1, sampled by angle. */
export function pitEdge(epoch: Epoch, n = 144): XY[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    let lo = 0;
    let hi = 700;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2;
      if (pitRho(Math.cos(a) * m, Math.sin(a) * m, epoch) < 1) lo = m;
      else hi = m;
    }
    return [Math.cos(a) * lo, Math.sin(a) * lo] as XY;
  });
}

function approvedRadius(a: number) {
  // the approved contour is an ellipse 468 × 322 m (see APPROVED)
  return 1 / Math.hypot(Math.cos(a) / 468, Math.sin(a) / 322);
}

export interface Deviation {
  zone: XY[];
  maxM: number;
  areaM2: number;
  at: XY;
}

/** Where the actual edge lies outside the approved contour (a zone to check, not a verdict). */
export function deviation(epoch: Epoch = 2): Deviation | null {
  const edge = pitEdge(epoch, 360);
  const out: { p: XY; a: number; d: number }[] = [];
  edge.forEach((p, i) => {
    const a = (i / 360) * Math.PI * 2;
    const d = Math.hypot(p[0], p[1]) - approvedRadius(a);
    if (d > 0.5) out.push({ p, a, d });
  });
  if (!out.length) return null;
  const inner = [...out].reverse().map(({ a }) => [Math.cos(a) * approvedRadius(a), Math.sin(a) * approvedRadius(a)] as XY);
  const zone = [...out.map((o) => o.p), ...inner];
  const worst = out.reduce((m, o) => (o.d > m.d ? o : m));
  return { zone, maxM: worst.d, areaM2: polyArea(zone), at: worst.p };
}

export const PIT_DEPTH = BENCHES * BENCH_H;
export { APPROVED };
