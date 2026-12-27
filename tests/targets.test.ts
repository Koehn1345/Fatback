import { describe, expect, it } from "vitest";
import { type Plan, type Targets, targetsFor } from "@/lib/targets";

const goal = (calories: number): Targets => ({ calories, proteinG: 150, carbsG: 200, fatG: 70, sugarG: null });
const plan = (effectiveFrom: string, calories: (weekday: number) => number): Plan => ({
  effectiveFrom,
  days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, ...goal(calories(weekday)) })),
});
const december = plan("2026-12-01", () => 2000);

describe("target history", () => {
  it("has no targets before the first plan", () => {
    expect(targetsFor("2026-11-30", [december], null)).toBeNull();
  });

  it("keeps past days on their old targets after a change", () => {
    const plans = [plan("2026-12-27", () => 1800), december];
    expect(targetsFor("2026-12-26", plans, null)?.calories).toBe(2000);
    expect(targetsFor("2026-12-27", plans, null)?.calories).toBe(1800);
    expect(targetsFor("2027-01-15", plans, null)?.calories).toBe(1800);
  });

  it("uses the target for the weekday", () => {
    const weekend = plan("2026-12-01", (d) => (d === 0 || d === 6 ? 2500 : 2000));
    expect(targetsFor("2026-12-26", [weekend], null)?.calories).toBe(2500); // Saturday
    expect(targetsFor("2026-12-27", [weekend], null)?.calories).toBe(2500); // Sunday
    expect(targetsFor("2026-12-28", [weekend], null)?.calories).toBe(2000); // Monday
  });

  it("lets a one-day override win, even without a plan", () => {
    expect(targetsFor("2026-12-27", [december], goal(3000))).toEqual(goal(3000));
    expect(targetsFor("2026-12-27", [], goal(3000))?.calories).toBe(3000);
  });
});
