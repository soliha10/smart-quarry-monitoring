/** Main panel: programme status, the national map of objects, the К-07 card, volumes and the log. */
import { Box, Navigation, Package } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useNavigate } from "react-router-dom";
import { LogFeed } from "@/components/LogFeed";
import { Badge, Button, Card, Field, Kpi } from "@/components/ui";
import { cycleOf, objects, PROGRAMME } from "@/data/objects";
import { useFormat, useL, useT, type TKey } from "@/i18n";
import { QuarryMap } from "@/map/QuarryMap";
import { volumes } from "@/quarry/analysis";
import { useApp } from "@/store/app";

export function Dashboard() {
  const t = useT();
  const l = useL();
  const f = useFormat();
  const nav = useNavigate();
  const epoch = useApp((s) => s.epoch);
  const surveys = useApp((s) => s.surveys);
  const openEvents = useApp((s) => s.events.filter((e) => e.status !== "CLOSED").length);
  const list = objects();
  const counts = useMemo(() => ({ OK: list.filter((o) => cycleOf(o) === "OK").length, DUE: list.filter((o) => cycleOf(o) === "DUE").length, OVERDUE: list.filter((o) => cycleOf(o) === "OVERDUE").length }), [list]);
  const k07 = list[0];
  const lastL3 = surveys.filter((s) => s.payload === "L3" && s.status === "PUBLISHED").sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!))[0];
  const data = epoch === 2 ? volumes().map((v) => ({ name: v.id === "PIT" ? t("vol.pit") : v.id, net: Math.round(v.net) })) : [];

  return (
    <div className="p-5">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">{t("dash.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("dash.subtitle")}</p>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi label={t("kpi.drones")} value={PROGRAMME.drones} hint={t("kpi.plan")} />
        <Kpi label={t("kpi.objects")} value={PROGRAMME.objects} hint={t("kpi.plan")} />
        <Kpi label={t("kpi.cycle")} value={`${PROGRAMME.cycleDays} ${t("unit.days")}`} hint={t("kpi.plan")} />
        <Kpi label={t("kpi.onSchedule")} value={counts.OK} hint={t("kpi.onScheduleHint", { due: counts.DUE })} tone="good" />
        <Kpi label={t("kpi.overdue")} value={counts.OVERDUE} hint={t("kpi.overdueHint")} tone={counts.OVERDUE ? "bad" : "good"} />
        <Kpi label={t("kpi.events")} value={openEvents} hint={openEvents ? t("kpi.eventsHint") : t("kpi.eventsNone")} tone={openEvents ? "bad" : "good"} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_400px]">
        {/* keeps its own height (not stretched by the right column); the map fits every object */}
        <Card className="self-start overflow-hidden" title={t("dash.national")}>
          <div className="relative h-[540px]">
            <QuarryMap view="national" relief onObject={(id) => id === "K-07" && nav("/map?fly=1")} />
            <div className="absolute left-3 top-3 flex gap-3 rounded-md bg-black/60 px-2.5 py-1.5 text-[11px] text-white/85">
              {[["#22c55e", "cyc.OK"], ["#f59e0b", "cyc.DUE"], ["#ef4444", "cyc.OVERDUE"]].map(([c, k]) => (
                <span key={k} className="flex items-center gap-1">
                  <span className="size-2 rounded-full" style={{ background: c }} />
                  {t(k as TKey)}
                </span>
              ))}
            </div>
          </div>
        </Card>
        <div className="space-y-4">
          <Card title={t("dash.object")}>
            <div className="px-4 py-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-base font-semibold">{k07.code} · {l(k07.name)}</span>
                <Badge tone="warning">{t("app.demoShort")}</Badge>
              </div>
              <Field label={t("obj.region")}>{l(k07.region)}</Field>
              <Field label={t("obj.mineral")}>{t(`min.${k07.mineral}` as TKey)}</Field>
              <Field label={t("obj.lastSurvey")}>{lastL3 ? f.date(lastL3.publishedAt!) : "-"}</Field>
              <Field label={t("obj.model")}>{epoch === 2 ? t("obj.modelNew") : t("obj.modelOld")}</Field>
              <Field label={t("obj.events")}>{openEvents}</Field>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border p-3">
              <Button size="sm" variant="primary" onClick={() => nav("/model")}>
                <Box className="size-4" />
                {t("nav.model")}
              </Button>
              <Button size="sm" onClick={() => nav("/surveys")}>
                <Navigation className="size-4" />
                {t("nav.surveys")}
              </Button>
              <Button size="sm" onClick={() => nav("/volumes")}>
                <Package className="size-4" />
                {t("nav.volumes")}
              </Button>
            </div>
          </Card>
          <Card title={t("dash.volumes")}>
            {epoch === 2 ? (
              <div className="h-52 p-3">
                <ResponsiveContainer>
                  <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <XAxis type="number" stroke="#5e6b80" fontSize={10} tickFormatter={(v) => f.num(v / 1000, 0) + "k"} />
                    <YAxis type="category" dataKey="name" width={70} stroke="#8d9ab0" fontSize={11} />
                    <Tooltip formatter={(v: number) => `${f.num(v, 0)} m³`} contentStyle={{ background: "#131b28", border: "1px solid #2d3b51", fontSize: 12 }} />
                    <Bar dataKey="net" radius={[0, 4, 4, 0]}>
                      {data.map((d) => (
                        <Cell key={d.name} fill={d.net < 0 ? "#ef4444" : "#3b82f6"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="p-4 text-sm text-subtle">{t("dash.waitSurvey")}</p>
            )}
            <p className="border-t border-border px-4 py-2 text-[11px] text-subtle">{t("common.testData")}</p>
          </Card>
          <Card title={t("dash.log")}>
            <LogFeed limit={7} />
          </Card>
        </div>
      </div>
    </div>
  );
}
