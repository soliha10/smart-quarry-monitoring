/**
 * Scenario 3: industrial safety and ecology. Events from the surveys go to the responsible specialist,
 * with the survey frame (thermal for the H30T finding) and the place on the map. The system records and
 * routes observations; it does not assess slope stability or replace geotechnical measurements.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EventBadge, KIND_TEXT, KIND_TONE, KindIcon } from "@/components/domain";
import { Button, Card, Field, PageHeader } from "@/components/ui";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { fmtCoord, fromLocal } from "@/lib/geo";
import { K07_CENTER } from "@/data/objects";
import { QuarryMap } from "@/map/QuarryMap";
import { deviation, volumes, PLAN } from "@/quarry/analysis";
import { EVENT_FRAME } from "@/quarry/frames";
import { QuarryScene } from "@/quarry/QuarryScene";
import { useApp, type EventStatus, type QEvent } from "@/store/app";

export function Safety() {
  const t = useT();
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const events = useApp((s) => s.events);
  const ev = events.find((e) => e.id === params.get("id")) ?? events[0];
  return (
    <div className="p-6">
      <PageHeader title={t("sf.title")} subtitle={t("sf.subtitle")} />
      {events.length === 0 ? (
        <Card><p className="p-5 text-sm text-subtle">{t("sf.empty")}</p></Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[320px_1fr]">
          <Card>
            <ul className="divide-y divide-border/60">
              {events.map((e) => (
                <li key={e.id}>
                  <button onClick={() => setParams({ id: e.id })} className={cn("w-full px-4 py-3 text-left hover:bg-surface-2", e.id === ev.id && "bg-surface-2")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <KindIcon kind={e.kind} className={cn("size-4", e.status === "CLOSED" ? "text-emerald-400" : KIND_TEXT[KIND_TONE[e.kind]])} />
                        {t(`ek.${e.kind}` as TKey)}
                      </span>
                      <EventBadge s={e.status} />
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      <span className="font-mono">{e.code}</span> · {t(`role.${e.role}` as TKey)} · {f.dateTime(e.createdAt)}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {ev && <EventCard key={ev.id} e={ev} />}
        </div>
      )}
    </div>
  );
}

const NEXT: Partial<Record<EventStatus, EventStatus>> = { NEW: "ASSIGNED", ASSIGNED: "IN_PROGRESS", IN_PROGRESS: "CLOSED" };

function EventCard({ e }: { e: QEvent }) {
  const t = useT();
  const f = useFormat();
  const user = useApp((s) => s.user);
  const setStatus = useApp((s) => s.setEventStatus);
  const [comment, setComment] = useState("");
  const thermal = e.kind === "THERMAL";
  const dev = e.kind === "BOUNDARY" ? deviation(2) : null;
  const vol = e.kind === "VOLUME" ? volumes().find((v) => v.id === "S-3") : null;
  const next = NEXT[e.status];
  return (
    <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <Card title={thermal ? t("sf.frameThermal") : t("sf.frame")}>
          <div className="relative m-3 h-[380px] overflow-hidden rounded-md bg-black">
            <QuarryScene epoch={2} mode={thermal ? "thermal" : "model"} camera="fixed" fixed={EVENT_FRAME[e.kind]} showBoundary={e.kind === "BOUNDARY"} showDeviation={e.kind === "BOUNDARY"} />
            <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white">
              {thermal ? "H30T · IR" : "H30T · RGB"} · {e.code}
            </div>
            {thermal && <div className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white"><span className="font-semibold text-red-300">{t("sf.drive")}: ~86 °C</span> · {t("sf.neighbours")}: ~36 °C</div>}
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="h-64">
            <QuarryMap view="object" layers={{ ortho: true, boundary: e.kind === "BOUNDARY", edge: e.kind === "BOUNDARY", deviation: e.kind === "BOUNDARY", events: true }} />
          </div>
        </Card>
      </div>
      <div className="space-y-4">
        <Card title={`${e.code} · ${t(`ek.${e.kind}` as TKey)}`} className={cn(e.status === "CLOSED" ? "border-emerald-500/50 bg-emerald-500/5" : KIND_TONE[e.kind] === "danger" && "border-red-500/50 bg-red-500/5")}>
          <div className="px-4 py-2">
            <p className="py-1 text-sm leading-snug">{t(`ed.${e.kind}` as TKey)}</p>
            <Field label={t("sf.status")}><EventBadge s={e.status} /></Field>
            <Field label={t("sf.responsible")}>{t(`role.${e.role}` as TKey)}</Field>
            <Field label={t("sf.coords")}><span className="font-mono text-[11px]">{fmtCoord(fromLocal(K07_CENTER, e.at))}</span></Field>
            {dev && <Field label={t("dev.max")}>~{f.num(dev.maxM, 1)} m</Field>}
            {vol && <Field label={t("sf.s3")}>+{f.num(vol.net, 0)} m³ ({t("vol.planShort", { v: f.num(PLAN["S-3"], 0) })})</Field>}
          </div>
        </Card>
        {next && (
          <Card title={t("sf.actions")}>
            <div className="space-y-2 p-3">
              <textarea value={comment} onChange={(x) => setComment(x.target.value)} placeholder={t("sf.commentPh")} className="h-16 w-full rounded-md border border-border-strong bg-surface-2 p-2 text-sm" />
              <Button variant="primary" disabled={!user} onClick={() => (setStatus(e.id, next, comment || undefined), setComment(""))}>
                {t(`sf.to.${next}` as TKey)}
              </Button>
            </div>
          </Card>
        )}
        <Card title={t("sf.history")}>
          <ul className="space-y-1 p-4 text-sm">
            {e.history.map((h, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-28 shrink-0 text-xs tabular-nums text-subtle">{f.dateTime(h.at)}</span>
                <span className="flex-1">
                  {t(`evs.${h.status}` as TKey)} · <span className="text-muted">{h.actor === "system" ? t("common.system") : h.actor}</span>
                  {h.comment && <span className="block text-xs text-muted">«{h.comment}»</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <p className="text-[11px] leading-snug text-subtle">{t("sf.note")}</p>
      </div>
    </div>
  );
}
