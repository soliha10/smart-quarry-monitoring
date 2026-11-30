/**
 * Elevation tiles for the map: AWS Terrain Tiles (terrarium), with the К-07 surveyed surface stitched in.
 * Inside the object square every pixel gets the model's relief relative to its natural ground (the pit,
 * benches, ramp and piles), so the MapLibre terrain shows the pit in 3D under the draped orthophoto.
 */
import maplibregl from "maplibre-gl";
import { K07_CENTER } from "@/data/objects";
import { toLocal } from "@/lib/geo";
import { AREA, heightAt, surface, type Epoch } from "@/quarry/model";

const PROTOCOL = "qdem";
const AWS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const SIZE = 256;

export const demTiles = (epoch: Epoch) => [`${PROTOCOL}://{z}/{x}/{y}?e=${epoch}`];

const lngOf = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latOf = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

/** The tile overlaps the object square (with a small margin). */
function touchesObject(z: number, x: number, y: number) {
  const h = AREA / 2 + 50;
  const a = toLocal(K07_CENTER, [lngOf(x, z), latOf(y, z)]);
  const b = toLocal(K07_CENTER, [lngOf(x + 1, z), latOf(y + 1, z)]);
  return a[0] < h && b[0] > -h && b[1] < h && a[1] > -h;
}

function stitch(img: ImageData, z: number, x: number, y: number, epoch: Epoch) {
  const d = img.data;
  const h = AREA / 2;
  for (let py = 0; py < SIZE; py++) {
    const lat = latOf(y + (py + 0.5) / SIZE, z);
    for (let px = 0; px < SIZE; px++) {
      const [lx, ly] = toLocal(K07_CENTER, [lngOf(x + (px + 0.5) / SIZE, z), lat]);
      if (Math.abs(lx) > h || Math.abs(ly) > h) continue;
      const i = (py * SIZE + px) * 4;
      const real = d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
      const v = real + heightAt(lx, ly, epoch) - surface(lx, ly) + 32768;
      d[i] = Math.floor(v / 256);
      d[i + 1] = Math.floor(v) % 256;
      d[i + 2] = Math.floor((v % 1) * 256);
    }
  }
}

let registered = false;
export function registerQuarryDem() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol(PROTOCOL, async (params, abort) => {
    const m = /^qdem:\/\/(\d+)\/(\d+)\/(\d+)\?e=(\d)/.exec(params.url);
    if (!m) throw new Error(`bad tile url ${params.url}`);
    const [z, x, y, e] = m.slice(1).map(Number);
    const res = await fetch(`${AWS}/${z}/${x}/${y}.png`, { signal: abort.signal });
    if (!res.ok) throw new Error(`terrain tile ${res.status}`);
    const blob = await res.blob();
    if (z < 11 || !touchesObject(z, x, y)) return { data: await blob.arrayBuffer() };
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(SIZE, SIZE);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, SIZE, SIZE);
    const img = ctx.getImageData(0, 0, SIZE, SIZE);
    stitch(img, z, x, y, e as Epoch);
    ctx.putImageData(img, 0, 0);
    const out = await canvas.convertToBlob({ type: "image/png" });
    return { data: await out.arrayBuffer() };
  });
}
