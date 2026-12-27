import { type Day, weekdayOf } from "./dates";

export type Targets = {
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  sugarG: number | null;
};
export type Plan = { effectiveFrom: Day; days: (Targets & { weekday: number })[] };

const pick = ({ calories, proteinG, carbsG, fatG, sugarG }: Targets): Targets => ({
  calories,
  proteinG,
  carbsG,
  fatG,
  sugarG,
});

/**
 * An override wins. Otherwise use the newest plan that had started by `day`,
 * so a plan saved later never reaches back into the past.
 */
export function targetsFor(day: Day, plans: Plan[], override: Targets | null): Targets | null {
  if (override) return pick(override);
  const plan = plans
    .filter((p) => p.effectiveFrom <= day)
    .reduce<Plan | null>((best, p) => (!best || p.effectiveFrom > best.effectiveFrom ? p : best), null);
  const match = plan?.days.find((d) => d.weekday === weekdayOf(day));
  return match ? pick(match) : null;
}
