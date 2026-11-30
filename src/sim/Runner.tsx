import { useEffect } from "react";
import { useApp } from "@/store/app";

/** Drives the simulation with wall-clock deltas. */
export function Runner() {
  useEffect(() => {
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      useApp.getState().tick(Math.min(2, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(t);
  }, []);
  return null;
}
