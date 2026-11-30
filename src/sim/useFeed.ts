import { useEffect, useRef } from "react";
import type { DronePose } from "@/quarry/QuarryScene";
import { useApp } from "@/store/app";
import { FLIGHT_SPEEDUP } from "@/store/app";
import { pathLength, flightPath, poseAt } from "./flight";

/** Drone pose ref for a survey: live while flying (extrapolated between ticks), a looped replay otherwise. */
export function useSurveyFeed(surveyId: string | undefined) {
  const ref = useRef<DronePose | null>(null);
  useEffect(() => {
    if (!surveyId) return;
    let raf = 0;
    let replay = 0;
    let last = performance.now();
    let lastP = -1;
    let lastAt = last;
    const loop = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const st = useApp.getState();
      const s = st.surveys.find((x) => x.id === surveyId);
      if (s) {
        const len = pathLength(flightPath(s.payload));
        if (s.status === "FLYING") {
          if (s.progress !== lastP) {
            lastP = s.progress;
            lastAt = t;
          }
          const extra = (Math.min(200, t - lastAt) / 1000) * st.timeScale * 12 * FLIGHT_SPEEDUP / len;
          ref.current = poseAt(s.payload, Math.min(1, s.progress + extra));
        } else if (s.status === "PLANNED") {
          ref.current = { ...poseAt(s.payload, 0), agl: 2 };
        } else {
          replay = (replay + (dt * 12 * FLIGHT_SPEEDUP * 0.5) / len) % 1;
          ref.current = poseAt(s.payload, replay);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [surveyId]);
  return ref;
}
