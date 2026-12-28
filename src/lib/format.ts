import type { Meal } from "./dates";
import { countLabel, unitName } from "./count-units";
import { type Basis, type Nutrient, type Portion, portionSize, type Unit } from "./nutrition";

export const MEAL_LABEL: Record<Meal, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACKS: "Snacks",
};
export const UNIT_LABEL: Record<Unit, string> = { SERVING: "serving", G: "g", OZ: "oz", ML: "ml", FL_OZ: "fl oz" };
export const NUTRIENT_LABEL: Record<Nutrient, string> = {
  calories: "Calories",
  proteinG: "Protein",
  carbsG: "Carbs",
  fatG: "Fat",
  sugarG: "Sugar",
};

export const number = (n: number, places = 0) => n.toLocaleString("en-US", { maximumFractionDigits: places });
export const kcal = (n: number | null) => (n === null ? "kcal unknown" : `${number(n)} kcal`);

/** "80 g" or "2 large eggs (100 g)". `servingLabel` names what is counted. */
export function portionLabel(portion: Portion, { servingLabel, ...measure }: { basis: Basis | null; servingSize: number | null; servingLabel: string | null }) {
  const amount = number(portion.amount, 2);
  if (portion.unit !== "SERVING") return `${amount} ${UNIT_LABEL[portion.unit]}`;
  const counted = countLabel(amount, unitName(servingLabel));
  const size = measure.basis && measure.servingSize && portionSize({ ...measure, basis: measure.basis }, portion);
  if (!size) return counted;
  const weight = `${number(size, 1)} ${measure.basis === "PER_100ML" ? "ml" : "g"}`;
  return counted.endsWith(")") ? `${counted}, ${weight}` : `${counted} (${weight})`;
}
