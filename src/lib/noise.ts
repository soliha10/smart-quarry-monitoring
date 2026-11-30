/** Deterministic 2D value noise and fBm for procedural terrain and textures. */
function hash(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * (3 - 2 * t);

export function noise2(x: number, y: number, seed = 1): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; // 0..1
}

export function fbm(x: number, y: number, seed = 1, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  // Each octave is rotated, which hides the axis-aligned grid of value noise.
  let rx = x * 0.93 - y * 0.37;
  let ry = x * 0.37 + y * 0.93;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2(rx * f, ry * f, seed + i * 17);
    const nx = rx * 0.8 - ry * 0.6;
    ry = rx * 0.6 + ry * 0.8;
    rx = nx;
    f *= 2.03;
    amp *= 0.5;
  }
  return v / (1 - 0.5 ** octaves); // ~0..1
}
