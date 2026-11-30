/// <reference lib="webworker" />
// Bakes the model images off the main thread (a 1400² texture takes seconds), one job at a time.
import { orthoPixels, texturePixels } from "./pixels";
import type { BakeJob } from "./bake";

self.onmessage = (e: MessageEvent<BakeJob>) => {
  const job = e.data;
  const data = job.kind === "tex" ? texturePixels(job.epoch, job.thermal) : orthoPixels(job.epoch);
  (self as DedicatedWorkerGlobalScope).postMessage({ key: job.key, data }, [data.buffer]);
};
