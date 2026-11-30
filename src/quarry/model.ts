/**
 * Procedural open-pit quarry "К-07 Северный" (synthetic). Local frame: x east, y north, metres; the pit
 * centre is the origin. Two survey epochs: E1 (two weeks ago) and E2 (the new LiDAR survey). Between them
 * the north-east wall was mined (cut), the dump grew (fill), stockpiles changed, and safety features appeared.
 * All values are test data for the demo.
 */
import { fbm } from "@/lib/noise";
import { mulberry32 } from "@/lib/rng";
import type { XY } from "@/lib/geo";

export type Epoch = 1 | 2;
export const AREA = 1800;
export const BASE = 612; // m above sea level at the rim
export const BENCH_H = 14;
export const BENCHES = 8;
const PIT_A = 430;
const PIT_B = 300;
const BOTTOM = 0.3;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (e0: number, e1: number, v: number) => {
  const t = clamp((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Mining advanced on the north-east wall between the epochs (sector around 60°). */
function expansion(x: number, y: number, epoch: Epoch) {
  if (epoch === 1) return 1;
  const a = Math.atan2(y / PIT_B, x / PIT_A);
  const d = Math.atan2(Math.sin(a - 1.1), Math.cos(a - 1.1));
  return 1 + 0.095 * Math.exp(-(d * d) / 0.18);
}

export function pitRho(x: number, y: number, epoch: Epoch) {
  const e = expansion(x, y, epoch);
  return Math.hypot(x / (PIT_A * e), y / (PIT_B * e));
}

export interface Pile {
  id: string;
  c: XY;
  r: [number, number]; // radius in E1, E2
  h: [number, number];
  kind: "stockpile" | "dump";
}

export const PILES: Pile[] = [
  { id: "D-1", c: [-640, -560], r: [230, 241], h: [36, 37.5], kind: "dump" },
  { id: "S-1", c: [650, 300], r: [42, 35], h: [14, 11], kind: "stockpile" },
  { id: "S-2", c: [735, 215], r: [38, 38], h: [13, 13], kind: "stockpile" },
  { id: "S-3", c: [650, 130], r: [36, 44], h: [12, 14.5], kind: "stockpile" },
  { id: "S-4", c: [770, 70], r: [30, 31], h: [10, 10], kind: "stockpile" },
];

function pileHeight(p: Pile, x: number, y: number, epoch: Epoch) {
  const r = p.r[epoch - 1];
  const h = p.h[epoch - 1];
  const d = p.kind === "dump" ? Math.hypot((x - p.c[0]) / 1.35, y - p.c[1]) : Math.hypot(x - p.c[0], y - p.c[1]);
  if (p.kind === "dump") {
    // flat-topped dump with 35° side slopes and tipping benches
    const edge = r * 0.65;
    return h * (1 - smooth(edge * 0.82, edge, d)) + (d < edge * 0.82 ? 0.6 * Math.sin(d / 9) : 0);
  }
  return Math.max(0, h * (1 - (d / r) ** 1.4));
}

export const RAMP: XY[] = [[PIT_A + 20, 0], [PIT_A * BOTTOM + 30, 0]];
export const HAUL_ROADS: XY[][] = [
  [[PIT_A + 20, 0], [560, 80], [640, 250], [700, 360]],
  [[PIT_A + 20, 0], [380, -290], [0, -360], [-380, -360], [-560, -470]],
  [[600, -300], [520, -200], [470, -40]],
];
export const CONVEYOR: XY[] = [[700, 360], [820, 430]];
export const DRAIN: XY[] = [[-300, -330], [0, -420], [260, -520], [300, -600]];
export const POND: XY = [310, -640];
export const SUMP: XY = [-70, 10];

/** Approved mining contour (from the mining plan; test data). */
export const APPROVED: XY[] = Array.from({ length: 72 }, (_, i) => {
  const t = (i / 72) * Math.PI * 2;
  return [Math.cos(t) * 468, Math.sin(t) * 322] as XY;
});

function distToLine([x, y]: XY, line: XY[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

export function surface(x: number, y: number) {
  return BASE + 18 * fbm(x / 900 + 2, y / 900, 41) + 4 * fbm(x / 150, y / 150, 42) - y * 0.006;
}

/** Depth of the pit below the natural surface: benches with steep faces and a haul ramp. */
export function pitDepth(x: number, y: number, epoch: Epoch) {
  const rho = pitRho(x, y, epoch);
  if (rho >= 1) return 0;
  let depth: number;
  if (rho <= BOTTOM) depth = BENCHES * BENCH_H;
  else {
    const t = ((1 - rho) / (1 - BOTTOM)) * BENCHES;
    const k = Math.floor(t);
    depth = BENCH_H * (k + smooth(0.72, 1, t - k));
  }
  // haul ramp on the east wall: a continuous grade from the rim to the bottom
  const dr = distToLine([x, y], RAMP);
  if (dr < 16 && x > 0) {
    const k = clamp((PIT_A - x) / (PIT_A * (1 - BOTTOM)));
    const ramp = k * BENCHES * BENCH_H;
    depth = depth + (ramp - depth) * (1 - smooth(9, 16, dr));
  }
  return depth;
}

export function heightAt(x: number, y: number, epoch: Epoch) {
  let h = surface(x, y) - pitDepth(x, y, epoch);
  for (const p of PILES) h += pileHeight(p, x, y, epoch);
  for (const road of HAUL_ROADS) if (distToLine([x, y], road) < 8 && pitRho(x, y, epoch) > 1) h -= 0.4;
  if (distToLine([x, y], DRAIN) < 3) h -= 1.2;
  return h;
}

export const waterLevel = (epoch: Epoch) => BASE + 18 * fbm(SUMP[0] / 900 + 2, SUMP[1] / 900, 41) - BENCHES * BENCH_H + (epoch === 2 ? 1.6 : 0.6);

/** The crack on the west wall crest and the rockfall on the ramp appear in E2. */
export const CRACK: XY[] = Array.from({ length: 14 }, (_, i) => {
  const a = Math.PI * (0.93 + i * 0.012);
  const r = 0.975 + 0.008 * Math.sin(i * 2.3);
  return [Math.cos(a) * PIT_A * r, Math.sin(a) * PIT_B * r] as XY;
});
export const ROCKFALL: XY = [300, 6];

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix = (a: number[], b: number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function colorAt(x: number, y: number, epoch: Epoch): [number, number, number] {
  const n = fbm(x / 60, y / 60, 43);
  let c = mix(hex("#c4b08a"), hex("#a8946c"), n); // steppe
  const depth = pitDepth(x, y, epoch);
  if (depth > 0.5) {
    // rock strata: grey-brown with a reddish oxidised band, lighter bench floors
    const band = Math.sin((surface(x, y) - depth) / 9) * 0.5 + 0.5;
    c = mix(hex("#8d8479"), hex("#9b6b55"), band * 0.6);
    const t = ((1 - pitRho(x, y, epoch)) / (1 - BOTTOM)) * BENCHES;
    if (t - Math.floor(t) < 0.68) c = mix(c, hex("#b3a894"), 0.45); // bench floor
    c = mix(c, hex("#6f675e"), n * 0.25);
  }
  for (const p of PILES) {
    const ph = pileHeight(p, x, y, epoch);
    if (ph > 0.3) c = p.kind === "dump" ? mix(hex("#a48a6c"), hex("#8f7a62"), n) : mix(hex("#4f4b47"), hex("#5e5953"), n);
  }
  for (const road of HAUL_ROADS) if (distToLine([x, y], road) < 8 && pitRho(x, y, epoch) > 1) c = mix(hex("#c9c2b2"), c, 0.15);
  if (distToLine([x, y], RAMP) < 10 && x > 0 && depth > 0) c = mix(hex("#c2b9a6"), c, 0.2);
  if (distToLine([x, y], DRAIN) < 3) c = hex("#5e6f6a");
  if (Math.hypot(x - POND[0], y - POND[1]) < 45) c = hex("#56706f");
  if (epoch === 2 && distToLine([x, y], CRACK) < 1.6) c = hex("#2a2622");
  if (Math.hypot(x - 700, y - 380) < 60 || (x > 560 && x < 660 && y > -340 && y < -260)) c = mix(c, hex("#b9b4aa"), 0.7); // plant yard, workshop yard
  return c;
}

export interface Building {
  c: XY;
  w: number;
  d: number;
  h: number;
  color: string;
  temp: number;
  label?: string;
}
export const BUILDINGS: Building[] = [
  { c: [705, 380], w: 46, d: 30, h: 22, color: "#c7cdd2", temp: 34, label: "crusher" },
  { c: [760, 410], w: 30, d: 22, h: 12, color: "#d3d6d0", temp: 30 },
  { c: [610, -300], w: 48, d: 22, h: 10, color: "#bfc6cc", temp: 26, label: "workshop" },
  { c: [640, -330], w: 20, d: 14, h: 7, color: "#e3ded2", temp: 24, label: "office" },
];

export type MachineKind = "TRUCK" | "EXCAVATOR" | "DOZER" | "LOADER";
export interface Machine {
  id: string;
  kind: MachineKind;
  p: XY;
  heading: number;
}

/** Equipment positions in the survey imagery (a snapshot, not tracking). */
export function machines(): Machine[] {
  const rng = mulberry32(77);
  const list: Machine[] = [];
  const e = (p: XY, h: number) => list.push({ id: `EX-${list.filter((m) => m.kind === "EXCAVATOR").length + 1}`, kind: "EXCAVATOR", p, heading: h });
  e([190, 230], -2.2);
  e([-40, 70], 0.4);
  e([-200, -60], 2.6);
  const truckSpots: XY[] = [[170, 205], [-20, 55], [230, 1], [360, 3], [520, 60], [610, 220], [200, -350], [-420, -380], [-560, -450]];
  truckSpots.forEach((p, i) => list.push({ id: `TR-${i + 1}`, kind: "TRUCK", p, heading: rng() * Math.PI * 2 }));
  list.push({ id: "DZ-1", kind: "DOZER", p: [-620, -500], heading: 0.8 });
  list.push({ id: "LD-1", kind: "LOADER", p: [690, 170], heading: 2.4 });
  return list;
}

/** Thermal anomaly on the conveyor drive (seen by the H30T inspection flight). */
export const DRIVE: XY = [690, 362];
