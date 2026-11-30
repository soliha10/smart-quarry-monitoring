/** Camera poses of survey frames (H30T) used for equipment recognition and event materials. */
import type { EventKind } from "@/store/app";
import type { FixedPose } from "./QuarryScene";

export const EQUIPMENT_FRAMES: { id: string; pose: FixedPose; time: string }[] = [
  { id: "F-0121", pose: { pos: [340, 430, 70], look: [180, 220, -55] }, time: "10:42" },
  { id: "F-0164", pose: { pos: [-180, -170, 10], look: [-50, 60, -105] }, time: "10:47" },
  { id: "F-0203", pose: { pos: [560, -110, 60], look: [370, 5, -30] }, time: "10:51" },
  { id: "F-0248", pose: { pos: [-380, -280, 75], look: [-590, -470, 25] }, time: "10:56" },
];

export const EVENT_FRAME: Record<EventKind, FixedPose> = {
  BOUNDARY: { pos: [120, 520, 110], look: [212, 293, -10] },
  VOLUME: { pos: [520, 30, 70], look: [650, 130, 0] },
  CRACK: { pos: [-260, 80, 55], look: [-415, 40, 0] },
  ROCKFALL: { pos: [390, -60, 15], look: [300, 6, -40] },
  WATER: { pos: [80, -140, -40], look: [-70, 10, -110] },
  THERMAL: { pos: [645, 318, 32], look: [690, 362, 6] },
};
