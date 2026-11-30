/** 3D model of К-07: textured model, LiDAR point cloud, cut/fill and the two-date comparison. */
import { useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as THREE from "three";
import { KIND_TONE } from "@/components/domain";
import { Card, Field, Segmented } from "@/components/ui";
import { useFormat, useT } from "@/i18n";
import { PLAN, volumes } from "@/quarry/analysis";
import { QuarryScene, type CameraSync, type Marker, type ViewMode } from "@/quarry/QuarryScene";
import { useApp } from "@/store/app";

export function Model() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const latest = useApp((s) => s.epoch);
  const events = useApp((s) => s.events);
  const surveys = useApp((s) => s.surveys);
  const [mode, setMode] = useState<"model" | "points" | "diff">((params.get("mode") as "diff") ?? "model");
  const [view, setView] = useState<"E1" | "E2" | "split">((params.get("view") as "split") ?? (latest === 2 ? "E2" : "E1"));
  const [layers, setLayers] = useState({ boundary: true, deviation: true, machines: true, events: true });
  const sync = useRef<CameraSync>({ pos: new THREE.Vector3(), target: new THREE.Vector3(), set: false });
  const spin = params.get("spin") === "1";
  const markers: Marker[] = useMemo(() => (layers.events ? events.filter((e) => e.status !== "CLOSED").map((e) => ({ id: e.id, p: e.at, label: e.code, tone: KIND_TONE[e.kind], onClick: () => nav(`/safety?id=${e.id}`) })) : []), [events, layers.events, nav]);
  const v = latest === 2 ? volumes() : null;
  const e1 = surveys.find((s) => s.epoch === 1);
  const e2 = surveys.find((s) => s.epoch === 2);
  const m: ViewMode = mode === "diff" && latest === 2 ? "diff" : mode === "diff" ? "model" : mode;
  const ep = view === "E2" && latest === 2 ? 2 : 1;

  return (
    <div className="flex h-full">
      <div className="relative min-w-0 flex-1 bg-black">
        {view === "split" && latest === 2 ? (
          <div className="grid h-full grid-cols-2 gap-px">
            <div className="relative">
              <QuarryScene epoch={1} mode={m === "diff" ? "model" : m} showBoundary={layers.boundary} showMachines={layers.machines} sync={sync} master />
              <div className="absolute left-3 top-14 rounded bg-black/70 px-2 py-1 text-xs text-white">E1 · {e1 ? f.date(e1.publishedAt!) : ""}</div>
            </div>
            <div className="relative">
              <QuarryScene epoch={2} mode={m} showBoundary={layers.boundary} showDeviation={layers.deviation} showMachines={layers.machines} sync={sync} markers={markers} />
              <div className="absolute left-3 top-14 rounded bg-black/70 px-2 py-1 text-xs text-white">E2 · {e2 ? f.date(e2.publishedAt!) : ""}</div>
            </div>
          </div>
        ) : (
          <QuarryScene epoch={ep} mode={m} showBoundary={layers.boundary} showDeviation={layers.deviation} showMachines={layers.machines} markers={ep === 2 ? markers : []} spin={spin} />
        )}
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          <Segmented value={mode} onChange={setMode} className="shadow-lg" options={[{ value: "model", label: t("m.model") }, { value: "points", label: t("m.points") }, { value: "diff", label: t("m.diff") }]} />
          <Segmented value={view} onChange={setView} className="shadow-lg" options={[{ value: "E1", label: "E1" }, ...(latest === 2 ? [{ value: "E2" as const, label: "E2" }, { value: "split" as const, label: t("m.split") }] : [])]} />
        </div>
        {mode === "diff" && latest === 2 && (
          <div className="absolute bottom-4 left-4 rounded-md bg-black/70 px-3 py-2 text-[11px] text-white/90">
            <div className="mb-1">{t("m.diffLegend")}</div>
            <div className="h-2 w-56 rounded" style={{ background: "linear-gradient(90deg,#ff2a1a,#c8786a,#8c8c8c,#6a8ccc,#1a6cff)" }} />
            <div className="mt-1 flex justify-between"><span>{t("m.cut")} −12 m</span><span>0</span><span>+12 m {t("m.fill")}</span></div>
          </div>
        )}
        {mode === "diff" && latest === 1 && <div className="absolute bottom-4 left-4 rounded-md bg-black/70 px-3 py-2 text-xs text-white/90">{t("m.needE2")}</div>}
      </div>
      <aside className="w-80 shrink-0 space-y-4 overflow-y-auto border-l border-border bg-surface p-4">
        <div>
          <h1 className="text-lg font-semibold">{t("m.title")}</h1>
          <p className="mt-1 text-xs text-muted">{t("m.subtitle")}</p>
        </div>
        <Card title={t("m.layers")}>
          <div className="space-y-1 p-3 text-sm">
            {(["boundary", "deviation", "machines", "events"] as const).map((k) => (
              <label key={k} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="accent-amber-600" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} />
                {t(`m.l.${k}`)}
              </label>
            ))}
          </div>
        </Card>
        <Card title={t("m.surveys")}>
          <div className="px-4 py-2">
            <Field label="E1">{e1 ? `${e1.code} · ${f.date(e1.publishedAt!)}` : "-"}</Field>
            <Field label="E2">{e2 ? `${e2.code} · ${f.date(e2.publishedAt!)}` : t("m.e2wait")}</Field>
          </div>
        </Card>
        {v && (
          <Card title={t("m.volumes")}>
            <div className="px-4 py-2">
              {v.map((r) => (
                <Field key={r.id} label={r.id === "PIT" ? t("vol.pit") : r.id}>
                  <span className={r.net < 0 ? "text-red-300" : "text-sky-300"}>
                    {r.net > 0 ? "+" : ""}
                    {f.num(r.net, 0)} m³
                  </span>
                  {PLAN[r.id] !== undefined && <span className="block text-[11px] font-normal text-subtle">{t("vol.planShort", { v: f.num(PLAN[r.id], 0) })}</span>}
                </Field>
              ))}
            </div>
            <p className="border-t border-border px-4 py-2 text-[11px] text-subtle">{t("vol.method")}</p>
          </Card>
        )}
        <p className="text-[11px] leading-snug text-subtle">{t("m.note")}</p>
      </aside>
    </div>
  );
}
