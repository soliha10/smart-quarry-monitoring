import { Droplets, Mountain, Package, Ruler, Thermometer, TriangleAlert, type LucideIcon } from "lucide-react";
import { useT, type TKey } from "@/i18n";
import type { EventKind, EventStatus, SurveyStatus } from "@/store/app";
import { Badge, type Tone } from "./ui";

export const KIND_ICON: Record<EventKind, LucideIcon> = { BOUNDARY: Ruler, VOLUME: Package, CRACK: TriangleAlert, ROCKFALL: Mountain, WATER: Droplets, THERMAL: Thermometer };
export function KindIcon({ kind, className }: { kind: EventKind; className?: string }) {
  const I = KIND_ICON[kind];
  return <I className={className ?? "size-4"} />;
}

// a new, unhandled event is red, closed is green; assigned and in progress stay neutral colours
const EV_TONE: Record<EventStatus, Tone> = { NEW: "danger", ASSIGNED: "info", IN_PROGRESS: "warning", CLOSED: "ok" };
export function EventBadge({ s }: { s: EventStatus }) {
  const t = useT();
  return <Badge tone={EV_TONE[s]}>{t(`evs.${s}` as TKey)}</Badge>;
}

/** Event kinds that are a problem on site (red); VOLUME is an informational plan check, WATER a warning. */
export const KIND_TONE: Record<EventKind, "danger" | "warn" | "info"> = { BOUNDARY: "danger", CRACK: "danger", ROCKFALL: "danger", THERMAL: "danger", WATER: "warn", VOLUME: "info" };
export const KIND_TEXT = { danger: "text-red-400", warn: "text-amber-300", info: "text-sky-300" } as const;

const SV_TONE: Record<SurveyStatus, Tone> = { PLANNED: "neutral", FLYING: "info", UPLOADING: "info", PROCESSING: "ai", PUBLISHED: "ok" };
export function SurveyBadge({ s }: { s: SurveyStatus }) {
  const t = useT();
  return <Badge tone={SV_TONE[s]}>{t(`svs.${s}` as TKey)}</Badge>;
}
