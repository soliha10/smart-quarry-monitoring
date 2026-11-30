/**
 * Monitoring objects of the national programme (synthetic). The storyboard's programme figures are planned
 * targets (25 drones, 200 objects, a survey every 14 days); only К-07 has a modelled surface in the MVP.
 */
import { mulberry32, pick } from "@/lib/rng";
import type { LngLat } from "@/lib/geo";
import type { Loc } from "./types";

const L = (ru: string, uz: string, en: string): Loc => ({ ru, uz, en });

export const PROGRAMME = { drones: 25, objects: 200, cycleDays: 14 };
export const K07_CENTER: LngLat = [65.32, 40.93];

export type Mineral = "COPPER" | "GOLD" | "COAL" | "LIMESTONE" | "GRANITE" | "GRAVEL" | "CLAY" | "SAND";
export interface QuarryObject {
  id: string;
  code: string;
  name: Loc;
  region: Loc;
  mineral: Mineral;
  at: LngLat;
  lastSurvey: string;
  modelled: boolean;
}

const REGIONS: [Loc, LngLat, number][] = [
  [L("Навоийская область", "Navoiy viloyati", "Navoi region"), [64.6, 41.0], 1.2],
  [L("Ташкентская область", "Toshkent viloyati", "Tashkent region"), [69.7, 41.0], 0.6],
  [L("Самаркандская область", "Samarqand viloyati", "Samarkand region"), [66.6, 39.7], 0.6],
  [L("Джизакская область", "Jizzax viloyati", "Jizzakh region"), [67.8, 40.2], 0.6],
  [L("Кашкадарьинская область", "Qashqadaryo viloyati", "Kashkadarya region"), [66.0, 38.8], 0.8],
  [L("Сурхандарьинская область", "Surxondaryo viloyati", "Surkhandarya region"), [67.6, 37.9], 0.5],
  [L("Бухарская область", "Buxoro viloyati", "Bukhara region"), [64.2, 39.9], 0.8],
  [L("Наманганская область", "Namangan viloyati", "Namangan region"), [71.3, 41.1], 0.4],
  [L("Ферганская область", "Farg'ona viloyati", "Fergana region"), [71.6, 40.4], 0.4],
  [L("Андижанская область", "Andijon viloyati", "Andijan region"), [72.4, 40.8], 0.3],
  [L("Республика Каракалпакстан", "Qoraqalpog'iston Respublikasi", "Republic of Karakalpakstan"), [59.5, 43.0], 1.5],
  [L("Хорезмская область", "Xorazm viloyati", "Khorezm region"), [60.8, 41.4], 0.4],
];
/** Rough outline of Uzbekistan (for placing the synthetic objects inside the country). */
const UZ: [number, number][] = [
  [56.0, 41.3], [56.0, 45.0], [58.6, 45.6], [59.6, 44.9], [61.0, 44.4], [62.0, 43.6], [64.4, 43.6], [65.6, 43.2], [66.1, 42.9], [66.5, 41.9],
  [67.9, 41.2], [68.6, 40.9], [69.1, 41.4], [69.6, 41.9], [70.3, 41.6], [71.2, 41.2], [72.1, 41.1], [73.1, 40.8], [72.5, 40.4], [71.6, 40.2],
  [70.6, 40.2], [70.4, 40.6], [69.4, 40.4], [68.7, 40.1], [68.6, 39.5], [67.5, 39.3], [67.8, 38.9], [68.3, 38.0], [67.8, 37.2], [67.0, 37.4],
  [66.6, 37.9], [66.6, 38.5], [65.6, 38.8], [64.4, 39.6], [63.5, 40.2], [62.4, 40.9], [61.9, 41.3], [60.9, 41.3], [60.0, 41.8], [58.6, 42.4],
  [57.9, 42.0], [56.9, 41.3],
];
function inUz(x: number, y: number) {
  let inside = false;
  for (let i = 0, j = UZ.length - 1; i < UZ.length; j = i++) {
    const [xi, yi] = UZ[i];
    const [xj, yj] = UZ[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const MINERALS: Mineral[] = ["GRAVEL", "GRAVEL", "LIMESTONE", "GRANITE", "SAND", "CLAY", "COAL", "COPPER", "GOLD"];

const TODAY = Date.parse("2026-11-29T09:00:00Z");
let cache: QuarryObject[] | null = null;
export function objects(): QuarryObject[] {
  if (cache) return cache;
  const rng = mulberry32(2026);
  const list: QuarryObject[] = [
    {
      id: "K-07", code: "К-07", name: L("Карьер «Северный»", "«Shimoliy» karyeri", "Severny quarry"), region: REGIONS[0][0], mineral: "COPPER",
      at: K07_CENTER, lastSurvey: new Date(TODAY - 14 * 86_400_000).toISOString(), modelled: true,
    },
  ];
  for (let i = 2; i <= 200; i++) {
    const [region, c, spread] = pick(rng, REGIONS);
    // most objects are on the 14-day cycle; some are due, a few overdue
    const ago = rng() < 0.75 ? rng() * 12 : rng() < 0.75 ? 12 + rng() * 3 : 15 + rng() * 10;
    list.push({
      id: `K-${String(i).padStart(3, "0")}`,
      code: `К-${String(i).padStart(3, "0")}`,
      name: L(`Объект №${i}`, `№${i} obyekt`, `Site No. ${i}`),
      region,
      mineral: pick(rng, MINERALS),
      at: (() => {
        for (let k = 0; k < 30; k++) {
          const q: LngLat = [c[0] + (rng() - 0.5) * spread * 2, c[1] + (rng() - 0.5) * spread];
          if (inUz(q[0], q[1])) return q;
        }
        return c;
      })(),
      lastSurvey: new Date(TODAY - ago * 86_400_000).toISOString(),
      modelled: false,
    });
  }
  cache = list;
  return list;
}

export type Cycle = "OK" | "DUE" | "OVERDUE";
export function cycleOf(o: QuarryObject, now = Date.now()): Cycle {
  const days = (now - Date.parse(o.lastSurvey)) / 86_400_000;
  return days < 12 ? "OK" : days <= 15 ? "DUE" : "OVERDUE";
}
