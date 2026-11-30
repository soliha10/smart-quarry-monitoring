/** Pixel bakers of the К-07 model: the 3D terrain texture and the map orthophoto (shared by the bake worker). */
import { AREA, colorAt, heightAt, type Epoch } from "./model";

export const TEX_SIZE = 1400;
export const ORTHO_SIZE = 800;

/** RGBA texture of the terrain (north up); `thermal` = the daytime IR look of the H30T. */
export function texturePixels(epoch: Epoch, thermal: boolean, n = TEX_SIZE): Uint8ClampedArray {
  const data = new Uint8ClampedArray(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * AREA;
      const y = (0.5 - j / (n - 1)) * AREA;
      let [r, g, b] = colorAt(x, y, epoch);
      if (thermal) {
        // daytime desert: dark rock faces and bench floors heat up; water and shade stay cooler
        const lum = 0.3 * r + 0.59 * g + 0.11 * b;
        const v = Math.min(1, Math.max(0, 0.75 - lum * 0.55));
        r = g = b = v * 0.7;
      }
      const k = (j * n + i) * 4;
      data[k] = r * 255;
      data[k + 1] = g * 255;
      data[k + 2] = b * 255;
      data[k + 3] = 255;
    }
  return data;
}

/** RGBA top-down orthophoto: model colours with a hillshade from the north-west. */
export function orthoPixels(epoch: Epoch, n = ORTHO_SIZE): Uint8ClampedArray {
  const data = new Uint8ClampedArray(n * n * 4);
  const m = AREA / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * AREA;
      const y = (0.5 - j / (n - 1)) * AREA;
      const [r, g, b] = colorAt(x, y, epoch);
      const dzdx = (heightAt(x + m, y, epoch) - heightAt(x - m, y, epoch)) / (2 * m);
      const dzdy = (heightAt(x, y + m, epoch) - heightAt(x, y - m, epoch)) / (2 * m);
      const shade = Math.max(0.35, Math.min(1.25, 1 + (-dzdx * 0.7 + dzdy * 0.7) * 0.9));
      const k = (j * n + i) * 4;
      data[k] = Math.min(255, r * 255 * shade);
      data[k + 1] = Math.min(255, g * 255 * shade);
      data[k + 2] = Math.min(255, b * 255 * shade);
      data[k + 3] = 255;
    }
  return data;
}
