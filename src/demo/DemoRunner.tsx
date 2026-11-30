/**
 * Demo mode (~2 min): plays the storyboard on live screens, in its order and with its platform inserts:
 * problem → survey plan on the map → LiDAR flight and processing → 3D model and volumes → equipment and
 * boundaries → safety events and the thermal finding → the unified platform → the programme figures.
 * Each screen is held 5-8 s; the caption has the storyboard text and a live line read from the store.
 */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ACCOUNTS } from "@/data/accounts";
import { useFormat, useT, type TKey } from "@/i18n";
import { deviation, volumes } from "@/quarry/analysis";
import { ALTITUDE } from "@/sim/flight";
import { PROC_STEPS, PROCESS_S, UPLOAD_S, useApp } from "@/store/app";
import { DEMO_STEPS, useDemo, type Live } from "./demo";

class Cancelled extends Error {}

/** Time scales: the LiDAR flight takes ~32 s on screen so it can be followed; transfer and processing run in real time. */
const FLIGHT_SCALE = 1.45;
const H30T_SCALE = 1.5;

/** What is happening with a survey right now, from the store: take-off, progress, landing, transfer, processing. */
function surveyLine(sid: string): Live | null {
  const st = useApp.getState();
  const s = st.surveys.find((x) => x.id === sid);
  if (!s) return null;
  const drone = st.drones.find((d) => d.id === s.droneId)?.name ?? "";
  const unit: TKey = s.payload === "L3" ? "live.scans" : "live.frames";
  switch (s.status) {
    case "PLANNED":
      return { key: "live.preflight", params: { code: s.code, drone } };
    case "FLYING":
      if (s.progress < 0.08) return { key: "live.takeoff", params: { drone, alt: ALTITUDE[s.payload] } };
      if (s.progress > 0.93) return { key: "live.landing", params: { drone, n: Math.round(s.frames * s.progress) }, subs: { unit } };
      return { key: "live.flying", params: { code: s.code, pct: Math.round(s.progress * 100), n: Math.round(s.frames * s.progress), total: s.frames }, subs: { unit } };
    case "UPLOADING":
      return { key: "live.upload", params: { code: s.code, pct: Math.min(100, Math.round((s.phaseT / UPLOAD_S) * 100)) } };
    case "PROCESSING": {
      const steps = PROC_STEPS[s.payload];
      const i = Math.min(steps.length - 1, Math.floor((s.phaseT / PROCESS_S) * steps.length));
      return { key: "live.proc", params: { code: s.code, n: i + 1, total: steps.length }, subs: { step: steps[i] } };
    }
    case "PUBLISHED":
      return { key: s.payload === "L3" ? "live.publishedL3" : "live.publishedH30T", params: { code: s.code } };
  }
}

export function DemoRunner() {
  const running = useDemo((s) => s.running);
  const nav = useNavigate();
  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    const app = () => useApp.getState();
    const check = () => {
      if (cancelled || !useDemo.getState().running) throw new Cancelled();
    };
    const wait = async (ms: number) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        check();
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    const waitFor = async (pred: () => boolean, ms: number) => {
      const end = Date.now() + ms;
      while (!pred() && Date.now() < end) await wait(100);
    };
    const cap = (step: number, title: TKey, text: TKey) => useDemo.getState().set({ caption: { step, title, text } });
    const status = (id: string) => app().surveys.find((s) => s.id === id)?.status;
    const progress = (id: string) => app().surveys.find((s) => s.id === id)?.progress ?? 0;

    // the live line is re-read from its source every 0.5 s, so flight and processing lines follow the store
    let source: () => Live | null = () => null;
    const push = () => useDemo.getState().running && useDemo.getState().set({ live: source() });
    const follow = (fn: () => Live | null) => {
      source = fn;
      push();
    };
    const say = (key: TKey, params?: Live["params"], subs?: Live["subs"]) => follow(() => ({ key, params, subs }));
    const timer = setInterval(push, 500);

    (async () => {
      try {
        app().reset();
        useApp.setState({ user: ACCOUNTS[3] });
        app().setTimeScale(1);

        cap(0, "demo.t0", "demo.c0");
        nav("/");
        say("live.dash");
        await wait(6000);

        cap(1, "demo.t1", "demo.c1");
        nav("/map?fly=1");
        say("live.map");
        await wait(7000);
        nav("/surveys?id=s41&cam=chase");
        follow(() => surveyLine("s41"));
        await wait(3000);
        app().setTimeScale(FLIGHT_SCALE);
        app().startSurvey("s41");
        await waitFor(() => progress("s41") >= 0.4, 30_000);
        nav("/surveys?id=s41&cam=onboard");
        await waitFor(() => progress("s41") >= 0.75, 30_000);
        nav("/surveys?id=s41&cam=chase");
        await waitFor(() => status("s41") !== "FLYING", 30_000);

        cap(2, "demo.t2", "demo.c2");
        app().setTimeScale(1);
        await waitFor(() => status("s41") === "PUBLISHED", 30_000);
        await wait(3500);
        say("live.routed", { n: app().events.filter((e) => e.surveyId === "s41").length });
        await wait(3500);

        cap(3, "demo.t3", "demo.c3");
        app().setTimeScale(H30T_SCALE);
        app().startSurvey("s42"); // the H30T inspection flies meanwhile, on its own aircraft
        nav("/model?spin=1");
        say("live.h30Start", { drone: app().drones.find((d) => d.id === "m2")?.name ?? "" });
        await wait(3500);
        say("live.model");
        await wait(4000);
        nav("/model?mode=diff&view=split");
        say("live.diff");
        await wait(7000);
        nav("/volumes");
        const v = volumes();
        say("live.volumes", { cut: Math.round(v.find((r) => r.id === "PIT")?.cut ?? 0), fill: Math.round(v.find((r) => r.id === "D-1")?.fill ?? 0) });
        await wait(5500);

        cap(4, "demo.t4", "demo.c4");
        nav("/equipment");
        if (status("s42") !== "PUBLISHED") {
          follow(() => surveyLine("s42"));
          await waitFor(() => status("s42") === "PUBLISHED", 15_000);
        }
        app().setTimeScale(1);
        say("live.equipment", { code: "SV-0042", dev: Math.round(deviation(2)?.maxM ?? 0) });
        await wait(8000);

        cap(5, "demo.t5", "demo.c5");
        const crack = app().events.find((e) => e.kind === "CRACK");
        if (crack) {
          nav(`/safety?id=${crack.id}`);
          say("live.crack", { code: crack.code }, { role: `role.${crack.role}` as TKey });
          await wait(6000);
          app().setEventStatus(crack.id, "ASSIGNED");
          say("live.status", { code: crack.code }, { status: "evs.ASSIGNED", role: `role.${crack.role}` as TKey });
          await wait(5000);
        }
        const th = app().events.find((e) => e.kind === "THERMAL");
        if (th) {
          nav(`/safety?id=${th.id}`);
          say("live.thermal", { code: th.code }, { role: `role.${th.role}` as TKey });
          await wait(8000);
        }

        cap(6, "demo.t6", "demo.c6");
        nav("/");
        follow(() => ({ key: "live.platform", params: { open: app().events.filter((e) => e.status !== "CLOSED").length } }));
        await wait(4000);
        nav("/map");
        say("live.mapAll");
        await wait(4500);
        nav("/journal");
        follow(() => ({ key: "live.journal", params: { n: app().surveys.filter((s) => s.status === "PUBLISHED").length } }));
        await wait(5000);
        nav("/");
        say("live.final");
        await wait(5000);
      } catch (e) {
        if (!(e instanceof Cancelled)) console.error(e);
      } finally {
        clearInterval(timer);
        useApp.getState().setTimeScale(1);
        if (!cancelled) useDemo.getState().stop();
      }
    })();
    return () => {
      cancelled = true;
      clearInterval(timer);
      useApp.getState().setTimeScale(1);
    };
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return <DemoCaption />;
}

function DemoCaption() {
  const t = useT();
  const f = useFormat();
  const caption = useDemo((s) => s.caption);
  const live = useDemo((s) => s.live);
  const running = useDemo((s) => s.running);
  if (!running || !caption) return null;
  const params = live && { ...Object.fromEntries(Object.entries(live.params ?? {}).map(([k, v]) => [k, typeof v === "number" ? f.num(v) : v])), ...Object.fromEntries(Object.entries(live.subs ?? {}).map(([k, v]) => [k, t(v)])) };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-6">
      <div className="w-full max-w-3xl rounded-xl border border-white/15 bg-black/80 px-5 py-3.5 text-white shadow-2xl backdrop-blur">
        <div className="mb-1 flex items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-300">{t(caption.title)}</span>
          <span className="flex gap-1">
            {Array.from({ length: DEMO_STEPS }, (_, i) => (
              <span key={i} className={`h-1 w-5 rounded-full ${i <= caption.step ? "bg-amber-400" : "bg-white/20"}`} />
            ))}
          </span>
          <span className="ml-auto text-[11px] tabular-nums text-white/60">{t("demo.step", { n: caption.step + 1, total: DEMO_STEPS })}</span>
        </div>
        <p className="text-sm leading-snug text-white/90">{t(caption.text)}</p>
        {live && (
          <p className="mt-2 flex items-start gap-2 border-t border-white/10 pt-2 text-sm leading-snug">
            <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-sky-400" />
            <span>
              <span className="font-semibold text-sky-300">{t("demo.now")}</span> {t(live.key, params ?? undefined)}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
