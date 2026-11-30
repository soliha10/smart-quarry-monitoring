import { create } from "zustand";
import type { TKey } from "@/i18n";

export interface Caption {
  step: number;
  title: TKey;
  text: TKey;
}

/** The live "now" line: a message with params; `subs` are params that are themselves translation keys. */
export interface Live {
  key: TKey;
  params?: Record<string, string | number>;
  subs?: Record<string, TKey>;
}

interface DemoState {
  running: boolean;
  caption: Caption | null;
  live: Live | null;
  start: () => void;
  stop: () => void;
  set: (p: Partial<Pick<DemoState, "caption" | "live">>) => void;
}

export const useDemo = create<DemoState>((set) => ({
  running: false,
  caption: null,
  live: null,
  start: () => set({ running: true, caption: null, live: null }),
  stop: () => set({ running: false, caption: null, live: null }),
  set: (p) => set(p),
}));

export const DEMO_STEPS = 7;
