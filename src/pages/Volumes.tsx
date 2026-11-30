/** Volumes: cut and fill per zone between the two surveys, against the period plan, and the history. */
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useNavigate } from "react-router-dom";
import { Button, Card, PageHeader } from "@/components/ui";
import { useFormat, useT } from "@/i18n";
import { PLAN, volumes } from "@/quarry/analysis";
import { useApp } from "@/store/app";

export function Volumes() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const epoch = useApp((s) => s.epoch);
  if (epoch === 1)
    return (
      <div className="p-6">
        <PageHeader title={t("vol.title")} subtitle={t("vol.subtitle")} />
        <Card>
          <div className="flex items-center justify-between gap-3 p-5 text-sm">
            <span className="text-muted">{t("vol.wait")}</span>
            <Button variant="primary" onClick={() => nav("/surveys?id=s41")}>{t("vol.toSurvey")}</Button>
          </div>
        </Card>
      </div>
    );
  const v = volumes();
  const pit = v.find((r) => r.id === "PIT")!;
  // earlier 14-day periods (test data) plus the computed current one; the fill series is "dump" because
  // recharts reads a "fill" field of a data row as the bar colour
  const history = [
    { name: "P-1", cut: 398_000, dump: 372_000 },
    { name: "P-2", cut: 411_000, dump: 389_000 },
    { name: "P-3", cut: 405_000, dump: 380_000 },
    { name: "P-4", cut: 424_000, dump: 395_000 },
    { name: t("vol.current"), cut: Math.round(pit.cut), dump: Math.round(v.filter((r) => r.kind === "dump").reduce((s, r) => s + r.fill, 0)) },
  ];
  return (
    <div className="p-6">
      <PageHeader title={t("vol.title")} subtitle={t("vol.subtitle")} actions={<Button onClick={() => nav("/model?mode=diff&view=split")}>{t("vol.open3d")}</Button>} />
      <Card className="mb-5">
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
            <tr className="border-b border-border">
              <th className="px-4 py-2.5 font-medium">{t("vol.zone")}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t("vol.cut")}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t("vol.fill")}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t("vol.net")}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t("vol.plan")}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t("vol.vsPlan")}</th>
            </tr>
          </thead>
          <tbody>
            {v.map((r) => {
              const plan = PLAN[r.id] ?? 0;
              const diff = r.net - plan;
              const off = Math.abs(diff) > Math.max(2000, Math.abs(plan) * 0.05); // outside the period tolerance
              return (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 font-medium">{r.id === "PIT" ? t("vol.pit") : `${r.id} · ${t(r.kind === "dump" ? "vol.dump" : "vol.stockpile")}`}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-red-300">{r.cut ? `−${f.num(r.cut, 0)}` : "0"}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-sky-300">{r.fill ? `+${f.num(r.fill, 0)}` : "0"}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.net > 0 ? "+" : ""}{f.num(r.net, 0)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted">{plan > 0 ? "+" : ""}{f.num(plan, 0)}</td>
                  <td className={`px-4 py-3 text-right font-medium tabular-nums ${off ? "text-red-400" : "text-emerald-400"}`}>{diff > 0 ? "+" : ""}{f.num(diff, 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="border-t border-border px-4 py-2 text-[11px] text-subtle">{t("vol.units")} {t("vol.method")} {t("common.testData")}</p>
      </Card>
      <Card title={t("vol.history")}>
        <div className="h-72 p-3">
          <ResponsiveContainer>
            <BarChart data={history} margin={{ right: 10 }}>
              <XAxis dataKey="name" stroke="#5e6b80" fontSize={11} />
              <YAxis stroke="#5e6b80" fontSize={11} tickFormatter={(x) => f.num(x / 1000, 0) + "k"} />
              <Tooltip formatter={(x: number) => `${f.num(x, 0)} m³`} contentStyle={{ background: "#131b28", border: "1px solid #2d3b51", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="cut" name={t("vol.histCut")} fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="dump" name={t("vol.histFill")} fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
