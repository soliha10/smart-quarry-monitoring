/**
 * Scenario 2: equipment and mining boundaries. AI recognition of trucks and excavators on survey frames
 * (a snapshot per frame, not GPS tracking) and the actual edge against the approved contour.
 */
import { useCallback, useState } from "react";
import { Badge, Card, Field, Kpi, PageHeader } from "@/components/ui";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { QuarryMap } from "@/map/QuarryMap";
import { deviation } from "@/quarry/analysis";
import { EQUIPMENT_FRAMES } from "@/quarry/frames";
import { machines, type MachineKind } from "@/quarry/model";
import { QuarryScene, type Box } from "@/quarry/QuarryScene";
import { useApp } from "@/store/app";

const COLOR: Record<MachineKind, string> = { TRUCK: "#facc15", EXCAVATOR: "#fb923c", DOZER: "#a3e635", LOADER: "#38bdf8" };

export function Equipment() {
  const t = useT();
  const f = useFormat();
  const epoch = useApp((s) => s.epoch);
  const h30 = useApp((s) => s.surveys.filter((x) => x.payload === "H30T" && x.status === "PUBLISHED").sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!))[0]);
  const [frame, setFrame] = useState(0);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const onBoxes = useCallback((b: Box[]) => setBoxes(b), []);
  const fr = EQUIPMENT_FRAMES[frame];
  const all = machines();
  const dev = deviation(epoch);
  const count = (k: MachineKind) => boxes.filter((b) => b.kind === k).length;

  return (
    <div className="p-6">
      <PageHeader title={t("eq.title")} subtitle={t("eq.subtitle")} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_380px]">
        <Card title={t("eq.frames", { code: h30?.code ?? "" })} action={<div className="flex gap-1">{EQUIPMENT_FRAMES.map((x, i) => <button key={x.id} onClick={() => setFrame(i)} className={cn("rounded px-2 py-0.5 font-mono text-[11px]", i === frame ? "bg-primary text-white" : "bg-surface-3 text-muted hover:text-foreground")}>{x.id}</button>)}</div>}>
          <div className="relative m-3 h-[460px] overflow-hidden rounded-md bg-black">
            <QuarryScene key={fr.id} epoch={epoch} camera="fixed" fixed={fr.pose} onBoxes={onBoxes} />
            <div className="pointer-events-none absolute inset-0 font-mono text-[10px]">
              {boxes.map((b) => (
                <div key={b.id} className="absolute" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, border: `2px solid ${COLOR[b.kind]}` }}>
                  <div className="absolute -top-[17px] left-0 whitespace-nowrap px-1 font-semibold text-black" style={{ background: COLOR[b.kind] }}>
                    {t(`mk.${b.kind}` as TKey)} {f.num(b.conf, 2)}
                  </div>
                </div>
              ))}
              <div className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-white">H30T · {fr.id} · {fr.time}</div>
            </div>
          </div>
          <p className="px-4 pb-3 text-[11px] text-subtle">{t("eq.note")}</p>
        </Card>
        <div className="space-y-4">
          <Card title={t("eq.summary")}>
            <div className="px-4 py-2">
              {(["TRUCK", "EXCAVATOR", "DOZER", "LOADER"] as MachineKind[]).map((k) => (
                <Field key={k} label={<span className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: COLOR[k] }} />{t(`mk.${k}` as TKey)}</span>}>
                  {count(k)} <span className="text-xs font-normal text-subtle">/ {all.filter((m) => m.kind === k).length} {t("eq.inSurvey")}</span>
                </Field>
              ))}
            </div>
            <p className="border-t border-border px-4 py-2 text-[11px] text-subtle">{t("eq.conf")}</p>
          </Card>
          <Card title={t("eq.boundary")} className="overflow-hidden">
            <div className="h-64">
              <QuarryMap view="object" layers={{ ortho: true, boundary: true, edge: true, deviation: true, events: false }} />
            </div>
            <div className="px-4 py-2">
              {dev ? (
                <>
                  <div className="grid grid-cols-2 gap-2 py-2">
                    <Kpi label={t("dev.max")} value={`~${f.num(dev.maxM, 1)} m`} tone="bad" />
                    <Kpi label={t("dev.area")} value={`~${f.num(dev.areaM2, 0)} m²`} tone="bad" />
                  </div>
                  <Badge tone="danger" className="my-1">{t("dev.check")}</Badge>
                </>
              ) : (
                <p className="my-2 rounded-md border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{t("dev.none")}</p>
              )}
              <p className="py-1 text-[11px] text-subtle">{t("dev.note")}</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
