import type { CountUnit } from "./count-units";
import { type Basis, type Measure, type Portion, type Unit } from "./nutrition";

/** A portion of a food. `count` names the unit being counted, and is null for a weight or volume. */
export type FoodPortion = Portion & { count: string | null };

type Countable = { basis: Basis; units: CountUnit[] };

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const findUnit = <T extends { name: string }>(units: T[], name: string | null) => units.find((u) => name !== null && sameName(u.name, name));

/** What portion math needs for this food when counting in `count`. */
export function measureOf({ basis, units }: Countable, count: string | null): Measure & { servingLabel: string | null } {
  const unit = findUnit(units, count);
  return { basis, servingSize: unit?.size ?? null, servingLabel: unit?.name ?? null };
}

export const weightUnits = (basis: Basis): Unit[] => (basis === "PER_100G" ? ["G", "OZ"] : basis === "PER_100ML" ? ["ML", "FL_OZ"] : []);

/** One of the food's first count unit. Null when it has none: there is no amount to assume, least of all 100 g. */
export function firstPortion({ units }: Countable): FoodPortion | null {
  return units.length ? { amount: 1, unit: "SERVING", count: units[0].name } : null;
}

/** The last portion used, unless the food was changed and can't be measured that way any more. */
export function startingPortion(food: Countable, last: FoodPortion | null): FoodPortion | null {
  const usable = last && (last.unit === "SERVING" ? findUnit(food.units, last.count) : weightUnits(food.basis).includes(last.unit));
  return usable ? last : firstPortion(food);
}
