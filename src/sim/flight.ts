/**
 * Survey flight plans of the DJI Matrice 400 (simulated, under operator control): a LiDAR grid with the
 * Zenmuse L3 over the pit and the dump, and an inspection route with the Zenmuse H30T along the walls,
 * the haul ramp and the plant. Each payload flies on its own aircraft.
 */
import type { XY } from "@/lib/geo";
import type { Payload } from "@/store/app";
import type { DronePose } from "@/quarry/QuarryScene";

export const HOME: XY = [600, -330]; // crew position at the workshop yard
export const ALTITUDE: Record<Payload, number> = { L3: 120, H30T: 80 };

const cache = new Map<Payload, XY[]>();
export function flightPath(payload: Payload): XY[] {
  if (cache.has(payload)) return cache.get(payload)!;
  const pts: XY[] = [HOME];
  if (payload === "L3") {
    let i = 0;
    for (let y = 430; y >= -720; y -= 150, i++) {
      const row: XY[] = [[-860, y], [860, y]];
      pts.push(...(i % 2 ? row : row.reverse()));
    }
  } else {
    // pit walls (clockwise), the ramp, then the plant and stockpiles
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      pts.push([Math.cos(a) * 520, Math.sin(a) * 380]);
    }
    pts.push([300, 0], [560, 80], [700, 300], [700, 400], [650, 140]);
  }
  pts.push(HOME);
  cache.set(payload, pts);
  return pts;
}

export function pathLength(path: XY[]) {
  let s = 0;
  for (let i = 1; i < path.length; i++) s += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return s;
}

export function poseAt(payload: Payload, progress: number): DronePose {
  const path = flightPath(payload);
  let rest = progress * pathLength(path);
  let p: XY = path[0];
  let heading = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (rest <= seg || i === path.length - 1) {
      const t = seg ? Math.min(1, rest / seg) : 0;
      p = [ax + (bx - ax) * t, ay + (by - ay) * t];
      heading = Math.atan2(by - ay, bx - ax);
      break;
    }
    rest -= seg;
  }
  const climb = Math.min(1, progress / 0.04, (1 - progress) / 0.04);
  return { p, heading, agl: 5 + climb * (ALTITUDE[payload] - 5), gimbal: payload === "L3" ? 0.75 : 0.55 };
}
