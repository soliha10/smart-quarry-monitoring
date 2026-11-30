import { useNavigate } from "react-router-dom";
import { useFormat, useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app";

const DOT = { ai: "bg-ai", ok: "bg-emerald-400", warn: "bg-red-400", info: "bg-sky-400" } as const;
const STATUSES = ["NEW", "ASSIGNED", "IN_PROGRESS", "CLOSED"];

export function LogFeed({ limit = 8, className }: { limit?: number; className?: string }) {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const log = useApp((s) => s.log).slice(0, limit);
  if (!log.length) return <p className="p-4 text-sm text-subtle">{t("common.noEvents")}</p>;
  return (
    <ul className={cn("divide-y divide-border/60", className)}>
      {log.map((e) => (
        <li key={e.id}>
          <button disabled={!e.link} onClick={() => e.link && nav(e.link)} className="flex w-full items-start gap-3 px-4 py-2 text-left hover:bg-surface-2 disabled:hover:bg-transparent">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOT[e.tone ?? "info"])} />
            <span className="flex-1 text-[13px] leading-snug">{t(e.key, e.params && Object.fromEntries(Object.entries(e.params).map(([k, v]) => [k, typeof v === "string" && STATUSES.includes(v) ? t(`evs.${v}` as TKey) : v])))}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-subtle">{f.dateTime(e.at)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
