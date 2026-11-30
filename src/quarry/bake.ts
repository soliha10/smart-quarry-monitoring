/**
 * Model images (terrain textures, orthophotos) baked in a worker and cached for the session. They are
 * requested in the background right after start, so opening a 3D view or the map never freezes the page;
 * a view that needs an image before it is ready shows a plain surface and swaps the image in.
 */
import { useSyncExternalStore } from "react";
import type { Epoch } from "./model";
import { ORTHO_SIZE, orthoPixels, TEX_SIZE, texturePixels } from "./pixels";

export type BakeJob = { key: string } & ({ kind: "tex"; epoch: Epoch; thermal: boolean } | { kind: "ortho"; epoch: Epoch });

const texKey = (epoch: Epoch, thermal: boolean) => `tex${epoch}${thermal ? "t" : ""}`;
const orthoKey = (epoch: Epoch) => `ortho${epoch}`;

/** Finished images: a canvas for textures, an object URL for orthophotos. */
const done = new Map<string, HTMLCanvasElement | string>();
const requested = new Set<string>();
const listeners = new Set<() => void>();
let worker: Worker | null | undefined;

function toCanvas(data: Uint8ClampedArray, n: number) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  c.getContext("2d")!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, n, n), 0, 0);
  return c;
}

function finish(key: string, data: Uint8ClampedArray) {
  if (key.startsWith("tex")) done.set(key, toCanvas(data, TEX_SIZE));
  else {
    const c = toCanvas(data, ORTHO_SIZE);
    done.set(key, c.toDataURL("image/jpeg", 0.88));
  }
  listeners.forEach((l) => l());
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./bake.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ key: string; data: Uint8ClampedArray }>) => finish(e.data.key, e.data.data);
  } catch {
    worker = null;
  }
  return worker;
}

function request(job: BakeJob) {
  if (requested.has(job.key) || typeof document === "undefined") return;
  requested.add(job.key);
  const w = getWorker();
  if (w) return w.postMessage(job);
  // no workers (tests): bake on the main thread, outside the render
  setTimeout(() => finish(job.key, job.kind === "tex" ? texturePixels(job.epoch, job.thermal) : orthoPixels(job.epoch)), 0);
}

const requestTexture = (epoch: Epoch, thermal: boolean) => request({ key: texKey(epoch, thermal), kind: "tex", epoch, thermal });
const requestOrtho = (epoch: Epoch) => request({ key: orthoKey(epoch), kind: "ortho", epoch });

/** Queue every image in the order the screens need them (the worker runs the jobs one by one). */
export function prebake() {
  requestOrtho(1);
  requestTexture(1, false);
  requestOrtho(2);
  requestTexture(2, false);
  requestTexture(2, true);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The terrain texture canvas, or null while it is being baked. */
export function useTerrainTexture(epoch: Epoch, thermal: boolean): HTMLCanvasElement | null {
  requestTexture(epoch, thermal);
  return useSyncExternalStore(subscribe, () => (done.get(texKey(epoch, thermal)) as HTMLCanvasElement | undefined) ?? null);
}

/** The orthophoto URL, or null while it is being baked. */
export function useOrtho(epoch: Epoch): string | null {
  requestOrtho(epoch);
  return useSyncExternalStore(subscribe, () => (done.get(orthoKey(epoch)) as string | undefined) ?? null);
}
