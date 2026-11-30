/** Objects map: national view and the К-07 object view with the survey layers and events. */
import { Box } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { EventBadge, KIND_TEXT, KIND_TONE, KindIcon } from "@/components/domain";
import { Button, Card, Field, Segmented } from "@/components/ui";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { QuarryMap } from "@/map/QuarryMap";
import { deviation } from "@/quarry/analysis";
import { useApp, type Payload } from "@/store/app";

export function MapPage() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const [params] = useSearchParams();
  // ?fly=1 (from the national map): start over the whole programme, then fly down to К-07
  const [view, setView] = useState<"object" | "national">(params.get("fly") ? "national" : "object");
  const [relief, setRelief] = useState(true);
  useEffect(() => {
    if (!params.get("fly")) return;
    const t = setTimeout(() => setView("object"), 1400);
    return () => clearTimeout(t);
  }, [params]);
  const [route, setRoute] = useState<Payload | "none">("L3");
  const [layers, setLayers] = useState({ ortho: true, boundary: true, edge: true, deviation: true, events: true });
  const epoch = useApp((s) => s.epoch);
  const events = useApp(useShallow((s) => s.events.filter((e) => e.status !== "CLOSED")));
  const dev = deviation(epoch);
  return (
    <div className="relative h-full">
      <QuarryMap view={view} relief={relief} layers={layers} route={route === "none" ? null : route} onObject={(id) => id === "K-07" && setView("object")} onEvent={(id) => nav(`/safety?id=${id}`)} />
      <div className="absolute left-4 top-4 w-72 space-y-3">
        <div className="rounded-lg border border-border-strong bg-surface/95 p-3 text-sm shadow-xl backdrop-blur">
          <Segmented value={view} onChange={setView} options={[{ value: "object", label: t("map.object") }, { value: "national", label: t("map.national") }]} />
          <div className="mt-2">
            <Segmented value={relief ? "3d" : "2d"} onChange={(v) => setRelief(v === "3d")} options={[{ value: "3d", label: t("map.relief") }, { value: "2d", label: t("map.flat") }]} />
          </div>
          <div className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("map.layers")}</div>
          {(["ortho", "boundary", "edge", "deviation", "events"] as const).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 py-0.5">
              <input type="checkbox" className="accent-amber-600" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} />
              <span className="size-2.5 rounded-sm" style={{ background: { ortho: "#a8946c", boundary: "#22d3ee", edge: "#f8fafc", deviation: "#ef4444", events: "#f59e0b" }[k] }} />
              {t(`map.l.${k}` as TKey)}
            </label>
          ))}
          <div className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("map.route")}</div>
          <Segmented value={route} onChange={setRoute} options={[{ value: "L3", label: "L3 LiDAR" }, { value: "H30T", label: "H30T" }, { value: "none", label: t("common.off") }]} />
        </div>
        {view === "object" && (
          <Button variant="primary" className="w-full" onClick={() => nav("/model")}>
            <Box className="size-4" />
            {t("map.openModel")}
          </Button>
        )}
        <p className="rounded-md bg-black/55 px-2.5 py-1.5 text-[11px] leading-snug text-white/75">{t("map.note", { e: epoch === 2 ? "E2" : "E1" })}</p>
      </div>
      <div className="absolute right-4 top-4 w-80 space-y-3">
        {dev && layers.deviation && (
          <Card title={t("map.devTitle")}>
            <div className="px-4 py-2">
              <Field label={t("dev.max")}>~{f.num(dev.maxM, 1)} m</Field>
              <Field label={t("dev.area")}>~{f.num(dev.areaM2, 0)} m²</Field>
              <p className="py-1 text-[11px] text-subtle">{t("dev.note")}</p>
            </div>
          </Card>
        )}
        {events.length > 0 && (
          <Card title={t("map.events")}>
            <ul className="divide-y divide-border/60">
              {events.map((e) => (
                <li key={e.id}>
                  <button onClick={() => nav(`/safety?id=${e.id}`)} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-surface-2">
                    <KindIcon kind={e.kind} className={cn("size-4", e.status === "CLOSED" ? "text-emerald-400" : KIND_TEXT[KIND_TONE[e.kind]])} />
                    <span className="flex-1">{t(`ek.${e.kind}` as TKey)}</span>
                    <EventBadge s={e.status} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
