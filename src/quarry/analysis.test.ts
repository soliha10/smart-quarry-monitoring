import { deviation, volumes } from "./analysis";

describe("survey comparison", () => {
  it("finds the cut on the pit wall, the fill on the dump and stockpile changes", () => {
    const v = Object.fromEntries(volumes(4).map((r) => [r.id, r]));
    expect(v.PIT.cut).toBeGreaterThan(50_000);
    expect(v["D-1"].fill).toBeGreaterThan(10_000);
    expect(v["S-3"].net).toBeGreaterThan(0);
    expect(v["S-1"].net).toBeLessThan(0);
    expect(Math.abs(v["S-2"].net)).toBeLessThan(50);
  });

  it("flags the edge beyond the approved contour only in the new epoch", () => {
    expect(deviation(1)).toBeNull();
    const d = deviation(2)!;
    expect(d.maxM).toBeGreaterThan(2);
    expect(d.at[1]).toBeGreaterThan(0); // on the north side
  });
});
