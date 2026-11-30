import { ACCOUNTS, DEMO_LOGIN, DEMO_PASSWORD } from "@/data/accounts";
import { objects } from "@/data/objects";
import { useApp } from "./app";

const run = (s: number) => {
  for (let i = 0; i < s * 10; i++) useApp.getState().tick(0.1);
};

describe("quarry workflow", () => {
  beforeEach(() => {
    useApp.getState().reset();
    useApp.getState().login(DEMO_LOGIN, ACCOUNTS[0].email, DEMO_PASSWORD);
  });

  it("publishes a new epoch and routes the events after a LiDAR survey", () => {
    expect(useApp.getState().epoch).toBe(1);
    useApp.getState().startSurvey("s41");
    run(200);
    const s = useApp.getState().surveys.find((x) => x.id === "s41")!;
    expect(s.status).toBe("PUBLISHED");
    expect(useApp.getState().epoch).toBe(2);
    const kinds = useApp.getState().events.map((e) => e.kind).sort();
    expect(kinds).toEqual(["BOUNDARY", "CRACK", "ROCKFALL", "VOLUME", "WATER"]);
    expect(useApp.getState().events.find((e) => e.kind === "BOUNDARY")?.role).toBe("SURVEYOR");
    expect(useApp.getState().events.find((e) => e.kind === "CRACK")?.role).toBe("SAFETY");
  });

  it("adds the thermal finding after the H30T inspection, without changing the model epoch", () => {
    useApp.getState().startSurvey("s42");
    run(120);
    expect(useApp.getState().epoch).toBe(1);
    expect(useApp.getState().events.map((e) => e.kind)).toEqual(["THERMAL"]);
  });

  it("moves an event through the specialist's statuses with history", () => {
    useApp.getState().startSurvey("s41");
    run(200);
    const e = useApp.getState().events[0];
    useApp.getState().setEventStatus(e.id, "ASSIGNED");
    useApp.getState().setEventStatus(e.id, "IN_PROGRESS", "осмотр назначен");
    const h = useApp.getState().events.find((x) => x.id === e.id)!.history;
    expect(h.map((x) => x.status)).toEqual(["NEW", "ASSIGNED", "IN_PROGRESS"]);
    expect(h[2].actor).toBe(ACCOUNTS[0].name);
  });

  it("has the programme's 200 objects", () => {
    expect(objects()).toHaveLength(200);
    expect(objects().filter((o) => o.modelled)).toHaveLength(1);
  });
});
