import type { Meal } from "./dates";
import type { Nutrient, Portion, Unit } from "./nutrition";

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

export function portionLabel({ amount, unit }: Portion, servingLabel: string | null) {
  if (unit !== "SERVING") return `${number(amount, 2)} ${UNIT_LABEL[unit]}`;
  if (servingLabel) return amount === 1 ? servingLabel : `${number(amount, 2)} × ${servingLabel}`;
  return `${number(amount, 2)} ${amount === 1 ? "serving" : "servings"}`;
}
