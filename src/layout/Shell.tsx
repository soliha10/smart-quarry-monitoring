import { Box, Clapperboard, FileText, LayoutDashboard, LogOut, Map as MapIcon, Navigation, RotateCcw, ScanEye, ShieldAlert, Truck } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Badge } from "@/components/ui";
import { useDemo } from "@/demo/demo";
import { useT, type TKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { useApp } from "@/store/app";
import { useShallow } from "zustand/react/shallow";

type Counter = "events" | "surveys" | null;
const NAV: { section: TKey; items: { to: string; key: TKey; icon: typeof Box; count?: Counter }[] }[] = [
  {
    section: "nav.sec.monitoring",
    items: [
      { to: "/", key: "nav.dashboard", icon: LayoutDashboard },
      { to: "/map", key: "nav.map", icon: MapIcon },
      { to: "/surveys", key: "nav.surveys", icon: Navigation, count: "surveys" },
      { to: "/model", key: "nav.model", icon: Box },
    ],
  },
  {
    section: "nav.sec.scenarios",
    items: [
      { to: "/volumes", key: "nav.volumes", icon: ScanEye },
      { to: "/equipment", key: "nav.equipment", icon: Truck },
      { to: "/safety", key: "nav.safety", icon: ShieldAlert, count: "events" },
    ],
  },
  { section: "nav.sec.history", items: [{ to: "/journal", key: "nav.journal", icon: FileText }] },
];

export function Shell() {
  const t = useT();
  const nav = useNavigate();
  const user = useApp((s) => s.user)!;
  const { logout, reset } = useApp.getState();
  const counts = useApp(
    useShallow((s) => ({
      events: s.events.filter((e) => e.status === "NEW").length,
      surveys: s.surveys.filter((x) => x.status === "PLANNED").length,
    })),
  );
  const flying = useApp((s) => s.surveys.find((x) => x.status === "FLYING")?.code);
  const demo = useDemo();

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface print:hidden">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <img src="/favicon.svg" alt="" className="size-8" />
          <div className="leading-tight">
            <div className="text-[13px] font-bold tracking-wide">SMART QUARRY</div>
            <div className="text-[10px] text-muted">{t("app.tagline")}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-2">
          {NAV.map((s) => (
            <div key={s.section}>
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">{t(s.section)}</div>
              {s.items.map((i) => {
                const n = i.count ? counts[i.count] : 0;
                return (
                  <NavLink key={i.to} to={i.to} end={i.to === "/"} className={({ isActive }) => cn("flex items-center gap-2.5 rounded-md px-3 py-2 text-sm", isActive ? "bg-primary-soft text-amber-100" : "text-muted hover:bg-surface-2 hover:text-foreground")}>
                    <i.icon className="size-4" />
                    <span className="flex-1">{t(i.key)}</span>
                    {n > 0 && <span className={cn("rounded px-1.5 text-[10px] font-semibold", i.count === "surveys" ? "bg-sky-500/20 text-sky-300" : "bg-red-500/20 text-red-300")}>{n}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3 text-[10px] leading-relaxed text-subtle">{t("app.footer")}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/80 px-5 print:hidden">
          <Badge tone="warning">{t("app.demoData")}</Badge>
          <Badge tone="ai">{t("app.synthetic")}</Badge>
          {flying && (
            <button onClick={() => nav("/surveys")} className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200">
              <span className="size-2 animate-pulse rounded-full bg-amber-400" />
              {t("app.inAir", { code: flying })}
            </button>
          )}
          <div className="flex-1" />
          <LanguageSwitcher />
          <button onClick={() => (demo.running ? demo.stop() : demo.start())} className={cn("flex h-8 items-center gap-2 rounded-md px-3 text-xs font-semibold", demo.running ? "bg-danger text-white" : "bg-primary text-primary-foreground hover:bg-primary-hover")}>
            <Clapperboard className="size-4" />
            {demo.running ? t("demo.stop") : t("demo.start")}
          </button>
          <div className="flex items-center gap-2 border-l border-border pl-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold">{user.name.split(" ").map((p) => p[0]).join("")}</div>
            <div className="leading-tight">
              <div className="text-sm font-medium">{user.name}</div>
              <div className="text-[11px] text-muted">{t(`role.${user.role}` as TKey)}</div>
            </div>
            <button title={t("app.reset")} aria-label={t("app.reset")} className="ml-1 rounded p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" onClick={() => (reset(), toast.success(t("app.resetDone")))}>
              <RotateCcw className="size-4" />
            </button>
            <button title={t("app.logout")} aria-label={t("app.logout")} className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" onClick={logout}>
              <LogOut className="size-4" />
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
