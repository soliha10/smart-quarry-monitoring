/** Geodesy helpers for the region map and the local metric frames of incident sites. */
export type LngLat = [number, number];
export type XY = [number, number];

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Local frame around an origin: x east, y north, metres (equirectangular, fine for a few km). */
export function toLocal(origin: LngLat, p: LngLat): XY {
  return [rad(p[0] - origin[0]) * R * Math.cos(rad(origin[1])), rad(p[1] - origin[1]) * R];
}

export function fromLocal(origin: LngLat, [x, y]: XY): LngLat {
  return [origin[0] + (x / (R * Math.cos(rad(origin[1])))) * (180 / Math.PI), origin[1] + (y / R) * (180 / Math.PI)];
}

export const lerpLngLat = (a: LngLat, b: LngLat, t: number): LngLat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Heading in the local frame (radians, 0 = east, counter-clockwise). */
export function headingTo(a: LngLat, b: LngLat): number {
  const [x, y] = toLocal(a, b);
  return Math.atan2(y, x);
}

export const fmtCoord = ([lng, lat]: LngLat) => `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;

export function ellipse(c: XY, a: number, b: number, rot: number, n = 40): XY[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const x = Math.cos(t) * a;
    const y = Math.sin(t) * b;
    return [c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)] as XY;
  });
}

export function polyArea(poly: XY[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}
