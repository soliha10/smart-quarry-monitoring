/** Journal and reports: survey history with dates, the event log and a printable period report. */
import { Printer } from "lucide-react";
import { LogFeed } from "@/components/LogFeed";
import { SurveyBadge } from "@/components/domain";
import { Button, Card, Kpi, PageHeader } from "@/components/ui";
import { useFormat, useT } from "@/i18n";
import { volumes } from "@/quarry/analysis";
import { useApp } from "@/store/app";

export function Journal() {
  const t = useT();
  const f = useFormat();
  const surveys = useApp((s) => s.surveys);
  const events = useApp((s) => s.events);
  const epoch = useApp((s) => s.epoch);
  const open = events.filter((e) => e.status !== "CLOSED").length;
  const v = epoch === 2 ? volumes() : null;
  const sorted = [...surveys].sort((a, b) => Date.parse(b.flownAt ?? b.plannedAt) - Date.parse(a.flownAt ?? a.plannedAt));
  return (
    <div className="p-6">
      <PageHeader title={t("j.title")} subtitle={t("j.subtitle")} actions={<Button onClick={() => window.print()}><Printer className="size-4" />{t("j.pdf")}</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label={t("j.surveys")} value={surveys.filter((s) => s.status === "PUBLISHED").length} hint={t("j.surveysHint")} tone="good" />
        <Kpi label={t("j.cut")} value={v ? `${f.num(v[0].cut / 1000, 0)}k m³` : "-"} hint={t("common.testData")} />
        <Kpi label={t("j.open")} value={open} hint={t("j.openHint", { n: events.length })} tone={open ? "bad" : "good"} />
        <Kpi label={t("j.closed")} value={events.length - open} hint={t("j.closedHint")} tone="good" />
        <Kpi label={t("j.next")} value={f.date(new Date(Date.now() + 14 * 86_400_000).toISOString())} hint={t("j.nextHint")} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card title={t("j.history")}>
          <table className="w-full text-sm">
            <tbody>
              {sorted.map((s) => (
                <tr key={s.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-2.5 font-mono text-xs">{s.code}</td>
                  <td className="px-4 py-2.5 text-muted">{s.payload === "L3" ? "Zenmuse L3 · LiDAR" : "Zenmuse H30T"}</td>
                  <td className="px-4 py-2.5 tabular-nums text-muted">{f.date(s.flownAt ?? s.plannedAt)}</td>
                  <td className="px-4 py-2.5"><SurveyBadge s={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title={t("j.log")}>
          <LogFeed limit={20} />
        </Card>
      </div>
      <p className="mt-4 text-[11px] text-subtle">{t("j.note")}</p>
    </div>
  );
}
