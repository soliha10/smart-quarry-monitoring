/**
 * Client-side mock of the platform: drone fleet, surveys (plan → flight → upload → processing →
 * published), the latest published epoch of К-07, events for the responsible specialists and the log.
 * Persisted in localStorage; "reset" restores the seed.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ACCOUNTS, DEMO_LOGIN, DEMO_PASSWORD, type Account, type Role } from "@/data/accounts";
import type { TKey } from "@/i18n";
import type { XY } from "@/lib/geo";
import { CRACK, DRIVE, ROCKFALL, SUMP } from "@/quarry/model";
import { deviation } from "@/quarry/analysis";
import { flightPath, pathLength } from "@/sim/flight";

export type Payload = "L3" | "H30T";
export type SurveyStatus = "PLANNED" | "FLYING" | "UPLOADING" | "PROCESSING" | "PUBLISHED";
export type EventKind = "BOUNDARY" | "CRACK" | "ROCKFALL" | "WATER" | "VOLUME" | "THERMAL";
export type EventStatus = "NEW" | "ASSIGNED" | "IN_PROGRESS" | "CLOSED";

export interface DroneState {
  id: string;
  name: string;
  payload: Payload;
  status: "READY" | "FLYING" | "CHARGING";
  battery: number;
}

export interface Survey {
  id: string;
  code: string;
  objectId: string;
  payload: Payload;
  droneId: string;
  status: SurveyStatus;
  progress: number; // flight 0..1
  phaseT: number;
  plannedAt: string;
  flownAt?: string;
  publishedAt?: string;
  epoch?: 1 | 2;
  frames: number;
}

export interface QEvent {
  id: string;
  code: string;
  kind: EventKind;
  status: EventStatus;
  at: XY;
  role: Role;
  surveyId: string;
  createdAt: string;
  history: { at: string; status: EventStatus; actor: string; comment?: string }[];
}

export interface LogItem {
  id: string;
  at: string;
  key: TKey;
  params?: Record<string, string | number>;
  tone?: "ai" | "ok" | "warn" | "info";
  link?: string;
}

export const UPLOAD_S = 3;
export const PROCESS_S = 10;
export const FLIGHT_SPEEDUP = 30;
/** Processing steps shown on the survey card, in order; each takes an equal share of PROCESS_S. */
export const PROC_STEPS = { L3: ["proc.pos", "proc.cloud", "proc.class", "proc.dem", "proc.mesh", "proc.compare", "proc.events"], H30T: ["proc.frames", "proc.geo", "proc.ai", "proc.thermal", "proc.events"] } as const satisfies Record<Payload, readonly TKey[]>;
const SPEED = 12;

const now = () => new Date().toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
let n = 0;
const id = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;

/** Which specialist an event goes to. */
export const ROUTE: Record<EventKind, Role> = { BOUNDARY: "SURVEYOR", VOLUME: "MANAGER", CRACK: "SAFETY", ROCKFALL: "DISPATCHER", WATER: "SAFETY", THERMAL: "DISPATCHER" };

interface State {
  user: Account | null;
  drones: DroneState[];
  surveys: Survey[];
  events: QEvent[];
  log: LogItem[];
  epoch: 1 | 2;
  seq: number;
  timeScale: number;
  setTimeScale: (v: number) => void;
  login: (username: string, email: string, password: string) => boolean;
  logout: () => void;
  startSurvey: (id: string) => void;
  tick: (dt: number) => void;
  setEventStatus: (id: string, status: EventStatus, comment?: string) => void;
  reset: () => void;
}

function seed() {
  const drones: DroneState[] = [
    { id: "m1", name: "M400-01", payload: "L3", status: "READY", battery: 96 },
    { id: "m2", name: "M400-02", payload: "H30T", status: "READY", battery: 94 },
    { id: "m3", name: "M400-03", payload: "L3", status: "CHARGING", battery: 48 },
    { id: "m4", name: "M400-04", payload: "H30T", status: "READY", battery: 91 },
    { id: "m5", name: "M400-05", payload: "L3", status: "READY", battery: 88 },
    { id: "m6", name: "M400-06", payload: "H30T", status: "CHARGING", battery: 62 },
  ];
  const past = (k: number, ago: number, payload: Payload, epoch?: 1): Survey => ({
    id: `s${k}`, code: `SV-${String(k).padStart(4, "0")}`, objectId: "K-07", payload, droneId: payload === "L3" ? "m1" : "m2", status: "PUBLISHED", progress: 1, phaseT: 0,
    plannedAt: daysAgo(ago + 1), flownAt: daysAgo(ago), publishedAt: daysAgo(ago - 0.2), epoch, frames: payload === "L3" ? 2140 : 610,
  });
  const surveys: Survey[] = [
    { id: "s41", code: "SV-0041", objectId: "K-07", payload: "L3", droneId: "m1", status: "PLANNED", progress: 0, phaseT: 0, plannedAt: daysAgo(0.1), frames: 2180 },
    { id: "s42", code: "SV-0042", objectId: "K-07", payload: "H30T", droneId: "m2", status: "PLANNED", progress: 0, phaseT: 0, plannedAt: daysAgo(0.1), frames: 640 },
    past(39, 14, "L3", 1),
    past(40, 14, "H30T"),
    past(37, 28, "L3"),
    past(38, 28, "H30T"),
    past(35, 42, "L3"),
  ];
  const log: LogItem[] = [
    { id: "l0", at: daysAgo(13.8), key: "log.published", params: { code: "SV-0039" }, tone: "ok" },
    { id: "l1", at: daysAgo(0.1), key: "log.planned", params: { code: "SV-0041", payload: "L3" }, tone: "info", link: "/surveys?id=s41" },
    { id: "l2", at: daysAgo(0.1), key: "log.planned", params: { code: "SV-0042", payload: "H30T" }, tone: "info", link: "/surveys?id=s42" },
  ];
  return { drones, surveys, events: [] as QEvent[], log, epoch: 1 as const, seq: 18 };
}

function newEvents(survey: Survey, seq: number): QEvent[] {
  const mk = (kind: EventKind, at: XY, k: number): QEvent => ({
    id: `e${seq + k}`, code: `EV-${String(seq + k).padStart(3, "0")}`, kind, status: "NEW", at, role: ROUTE[kind], surveyId: survey.id, createdAt: now(),
    history: [{ at: now(), status: "NEW", actor: "system" }],
  });
  if (survey.payload === "L3") {
    const d = deviation(2);
    return [mk("BOUNDARY", d ? d.at : [210, 290], 0), mk("VOLUME", [650, 130], 1), mk("CRACK", CRACK[7], 2), mk("ROCKFALL", ROCKFALL, 3), mk("WATER", SUMP, 4)];
  }
  return [mk("THERMAL", DRIVE, 0)];
}

export const useApp = create<State>()(
  persist(
    (set, get) => ({
      user: null,
      ...seed(),
      timeScale: 1,
      setTimeScale: (timeScale) => set({ timeScale }),
      login: (username, email, password) => {
        const acc = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());
        if (!acc || username.trim() !== DEMO_LOGIN || password !== DEMO_PASSWORD) return false;
        set({ user: acc });
        return true;
      },
      logout: () => set({ user: null }),

      startSurvey: (sid) => {
        const s = get().surveys.find((x) => x.id === sid);
        if (!s || s.status !== "PLANNED") return;
        if (get().surveys.some((x) => x.status === "FLYING" && x.droneId === s.droneId)) return;
        set((st) => ({
          surveys: st.surveys.map((x) => (x.id === sid ? { ...x, status: "FLYING", progress: 0, phaseT: 0, flownAt: now() } : x)),
          drones: st.drones.map((d) => (d.id === s.droneId ? { ...d, status: "FLYING" } : d)),
          log: [{ id: id("l"), at: now(), key: "log.started", params: { code: s.code, drone: st.drones.find((d) => d.id === s.droneId)!.name }, tone: "info", link: `/surveys?id=${sid}` }, ...st.log],
        }));
      },

      tick: (raw) => {
        const dt = raw * get().timeScale;
        const st = get();
        if (!st.surveys.some((s) => s.status === "FLYING" || s.status === "UPLOADING" || s.status === "PROCESSING")) return;
        const log: LogItem[] = [];
        let events = st.events;
        let epoch = st.epoch;
        let seq = st.seq;
        let drones = st.drones;
        const surveys = st.surveys.map((s) => {
          if (s.status === "FLYING") {
            const len = pathLength(flightPath(s.payload));
            const progress = Math.min(1, s.progress + (dt * SPEED * FLIGHT_SPEEDUP) / len);
            drones = drones.map((d) => (d.id === s.droneId ? { ...d, battery: Math.max(20, d.battery - dt * 0.12) } : d));
            if (progress < 1) return { ...s, progress };
            log.push({ id: id("l"), at: now(), key: "log.landed", params: { code: s.code, frames: s.frames }, tone: "info", link: `/surveys?id=${s.id}` });
            drones = drones.map((d) => (d.id === s.droneId ? { ...d, status: "CHARGING" as const } : d));
            return { ...s, progress: 1, status: "UPLOADING" as const, phaseT: 0 };
          }
          if (s.status === "UPLOADING") return s.phaseT + dt >= UPLOAD_S ? { ...s, status: "PROCESSING" as const, phaseT: 0 } : { ...s, phaseT: s.phaseT + dt };
          if (s.status === "PROCESSING") {
            if (s.phaseT + dt < PROCESS_S) return { ...s, phaseT: s.phaseT + dt };
            const fresh = newEvents(s, seq);
            seq += fresh.length;
            events = [...fresh, ...events];
            if (s.payload === "L3") epoch = 2;
            log.push({ id: id("l"), at: now(), key: s.payload === "L3" ? "log.model" : "log.thermal", params: { code: s.code }, tone: "ok", link: s.payload === "L3" ? "/model" : "/safety" });
            for (const e of fresh) log.push({ id: id("l"), at: now(), key: `log.ev.${e.kind}` as TKey, params: { code: e.code }, tone: e.kind === "VOLUME" ? "info" : "warn", link: `/safety?id=${e.id}` });
            return { ...s, status: "PUBLISHED" as const, phaseT: 0, publishedAt: now(), epoch: s.payload === "L3" ? (2 as const) : undefined };
          }
          return s;
        });
        drones = drones.map((d) => (d.status === "CHARGING" && !surveys.some((s) => s.droneId === d.id && s.status === "FLYING") ? { ...d, battery: Math.min(100, d.battery + dt * 0.5), status: d.battery >= 99 ? ("READY" as const) : d.status } : d));
        set({ surveys, events, epoch, seq, drones, ...(log.length ? { log: [...log.reverse(), ...st.log].slice(0, 200) } : {}) });
      },

      setEventStatus: (eid, status, comment) => {
        const actor = get().user?.name ?? "system";
        const ev = get().events.find((e) => e.id === eid);
        set((st) => ({
          events: st.events.map((e) => (e.id === eid ? { ...e, status, history: [...e.history, { at: now(), status, actor, comment }] } : e)),
          log: [{ id: id("l"), at: now(), key: "log.status", params: { code: ev?.code ?? "", status, by: actor }, tone: status === "CLOSED" ? "ok" : "info", link: `/safety?id=${eid}` }, ...st.log],
        }));
      },

      reset: () => set({ ...seed() }),
    }),
    { name: "quarry.state", version: 1, partialize: (s) => ({ user: s.user, drones: s.drones, surveys: s.surveys, events: s.events, log: s.log, epoch: s.epoch, seq: s.seq }) },
  ),
);
