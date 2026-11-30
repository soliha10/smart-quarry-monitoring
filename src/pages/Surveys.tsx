/**
 * Surveys: the flight plan on the map, the flight (3D footage from the aircraft), data transfer and
 * processing steps, and the survey card with its materials (point cloud, 3D model, thermal frame).
 */
import { CheckCircle2, Circle, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SurveyBadge } from "@/components/domain";
import { Badge, Button, Card, Field, Segmented } from "@/components/ui";
import { objects } from "@/data/objects";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { QuarryMap } from "@/map/QuarryMap";
import { EVENT_FRAME } from "@/quarry/frames";
import { QuarryScene, type CamMode } from "@/quarry/QuarryScene";
import { ALTITUDE } from "@/sim/flight";
import { useSurveyFeed } from "@/sim/useFeed";
import { PROC_STEPS, PROCESS_S, UPLOAD_S, useApp, type Survey } from "@/store/app";

export function Surveys() {
  const t = useT();
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const surveys = useApp((s) => s.surveys);
  const sorted = [...surveys].sort((a, b) => (a.status === "PUBLISHED" ? 1 : 0) - (b.status === "PUBLISHED" ? 1 : 0) || Date.parse(b.flownAt ?? b.plannedAt) - Date.parse(a.flownAt ?? a.plannedAt));
  const s = surveys.find((x) => x.id === params.get("id")) ?? sorted[0];
  return (
    <div className="flex h-full">
      <aside className="w-72 shrink-0 overflow-y-auto border-r border-border bg-surface">
        <div className="border-b border-border p-4">
          <h1 className="text-lg font-semibold">{t("sv.title")}</h1>
          <p className="mt-1 text-xs text-muted">{t("sv.subtitle")}</p>
        </div>
        {sorted.map((x) => (
          <button key={x.id} onClick={() => setParams({ id: x.id })} className={cn("w-full border-b border-border/60 px-4 py-3 text-left hover:bg-surface-2", x.id === s.id && "bg-surface-2")}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold">{x.code}</span>
              <SurveyBadge s={x.status} />
            </div>
            <div className="mt-0.5 text-xs text-muted">
              К-07 · {x.payload === "L3" ? "Zenmuse L3 · LiDAR" : "Zenmuse H30T"} · {f.date(x.flownAt ?? x.plannedAt)}
            </div>
          </button>
        ))}
      </aside>
      <SurveyView key={s.id} s={s} camParam={params.get("cam")} />
    </div>
  );
}

function SurveyView({ s, camParam }: { s: Survey; camParam: string | null }) {
  const t = useT();
  const l = useL();
  const f = useFormat();
  const nav = useNavigate();
  const drone = useApp((st) => st.drones.find((d) => d.id === s.droneId))!;
  const start = useApp((st) => st.startSurvey);
  const busy = useApp((st) => st.surveys.some((x) => x.status === "FLYING" && x.droneId === s.droneId));
  const [cam, setCam] = useState<CamMode>("chase");
  // ?cam= lets the demo switch between the chase and the onboard camera
  useEffect(() => {
    if (camParam === "chase" || camParam === "onboard") setCam(camParam);
  }, [camParam]);
  const [tab, setTab] = useState<"cloud" | "model" | "thermal">(s.payload === "L3" ? "cloud" : "thermal");
  const feed = useSurveyFeed(s.status === "FLYING" ? s.id : undefined);
  const steps = PROC_STEPS[s.payload];
  const flow = ["PLANNED", "FLYING", "UPLOADING", "PROCESSING", "PUBLISHED"] as const;
  const idx = flow.indexOf(s.status);
  const procIdx = s.status === "PROCESSING" ? Math.floor((s.phaseT / PROCESS_S) * steps.length) : s.status === "PUBLISHED" ? steps.length : -1;
  const o = objects()[0];

  return (
    <div className="min-w-0 flex-1 overflow-y-auto p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-mono text-lg font-semibold">{s.code}</h2>
        <SurveyBadge s={s.status} />
        <Badge>{s.payload === "L3" ? "DJI Matrice 400 + Zenmuse L3" : "DJI Matrice 400 + Zenmuse H30T"}</Badge>
        <div className="flex-1" />
        {s.status === "PLANNED" && (
          <Button variant="primary" disabled={busy} onClick={() => start(s.id)}>
            <Play className="size-4" />
            {t("sv.start")}
          </Button>
        )}
        {s.status === "PUBLISHED" && s.payload === "L3" && <Button onClick={() => nav("/model")}>{t("nav.model")}</Button>}
      </div>
      <ol className="mb-4 flex flex-wrap items-center gap-1 text-xs">
        {flow.map((st, i) => (
          <li key={st} className="flex items-center gap-1">
            <span className={cn("rounded-full border px-2.5 py-1", i <= idx ? "border-primary/50 bg-primary-soft text-amber-100" : "border-border text-subtle")}>{t(`svs.${st}` as TKey)}</span>
            {i < flow.length - 1 && <span className="text-subtle">→</span>}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {s.status === "FLYING" ? (
            <Card className="overflow-hidden">
              <div className="relative h-[480px]">
                <QuarryScene epoch={1} camera={cam} drone={feed} />
                <div className="absolute right-3 top-3">
                  <Segmented value={cam} onChange={setCam} className="bg-black/60" options={[{ value: "onboard", label: t("cam.onboard") }, { value: "chase", label: t("cam.chase") }]} />
                </div>
                <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 font-mono text-[10px] text-white">
                  LIVE · {drone.name} · {s.payload} · {Math.round(s.progress * 100)}% · {t("sv.speedup")}
                </div>
              </div>
            </Card>
          ) : s.status === "PUBLISHED" ? (
            <Card title={t("sv.materials")} action={<Segmented value={tab} onChange={setTab} options={s.payload === "L3" ? [{ value: "cloud", label: t("sv.cloud") }, { value: "model", label: t("sv.model") }] : [{ value: "thermal", label: t("sv.thermal") }]} />}>
              <div className="relative m-3 h-[440px] overflow-hidden rounded-md">
                {tab === "cloud" && <QuarryScene epoch={s.epoch ?? 1} mode="points" />}
                {tab === "model" && <QuarryScene epoch={s.epoch ?? 1} />}
                {tab === "thermal" && <QuarryScene epoch={2} mode="thermal" camera="fixed" fixed={EVENT_FRAME.THERMAL} />}
                <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 font-mono text-[10px] text-white">{t(tab === "thermal" ? "sv.thermalNote" : "sv.cloudNote", { code: s.code })}</div>
              </div>
            </Card>
          ) : (
            <Card className="overflow-hidden" title={t("sv.plan")}>
              <div className="h-[460px]">
                <QuarryMap view="object" route={s.payload} layers={{ ortho: true, boundary: true, edge: false, deviation: false, events: false }} />
              </div>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card title={t("sv.card")}>
            <div className="px-4 py-2">
              <Field label={t("sv.object")}>{o.code} · {l(o.name)}</Field>
              <Field label={t("sv.aircraft")}>{drone.name}</Field>
              <Field label={t("sv.payload")}>{s.payload === "L3" ? t("sv.payloadL3") : t("sv.payloadH30T")}</Field>
              <Field label={t("sv.altitude")}>{ALTITUDE[s.payload]} m</Field>
              <Field label={t("sv.date")}>{f.dateTime(s.flownAt ?? s.plannedAt)}</Field>
              <Field label={t("sv.frames")}>{s.status === "FLYING" ? Math.round(s.frames * s.progress) : s.status === "PLANNED" ? 0 : s.frames}</Field>
              {s.epoch && <Field label={t("sv.epoch")}>E{s.epoch}</Field>}
            </div>
          </Card>
          <Card title={t("sv.processing")}>
            <ol className="space-y-2 p-4 text-sm">
              <Step done={idx > 1} active={s.status === "FLYING"} label={t("svs.FLYING")} sub={s.status === "FLYING" ? `${Math.round(s.progress * 100)}%` : undefined} />
              <Step done={idx > 2} active={s.status === "UPLOADING"} label={t("svs.UPLOADING")} sub={s.status === "UPLOADING" ? `${Math.round((s.phaseT / UPLOAD_S) * 100)}%` : undefined} />
              {steps.map((k, i) => (
                <Step key={k} done={procIdx > i} active={procIdx === i && s.status === "PROCESSING"} label={t(k)} indent />
              ))}
              <Step done={s.status === "PUBLISHED"} active={false} label={t("svs.PUBLISHED")} />
            </ol>
          </Card>
          <p className="text-[11px] leading-snug text-subtle">{t("sv.note")}</p>
        </div>
      </div>
    </div>
  );
}

function Step({ done, active, label, sub, indent }: { done: boolean; active: boolean; label: string; sub?: string; indent?: boolean }) {
  return (
    <li className={cn("flex items-center gap-2", indent && "pl-5 text-[13px]", !done && !active && "text-subtle")}>
      {done ? <CheckCircle2 className="size-4 text-green-400" /> : active ? <Loader2 className="size-4 animate-spin text-ai" /> : <Circle className="size-4" />}
      <span className="flex-1">{label}</span>
      {sub && <span className="text-xs tabular-nums text-ai">{sub}</span>}
    </li>
  );
}
