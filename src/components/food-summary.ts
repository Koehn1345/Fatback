import { type FoodPortion, measureOf } from "@/lib/food-portion";
import { kcal, portionLabel } from "@/lib/format";
import { nutritionFor, type Nutrition } from "@/lib/nutrition";

/** "72 kcal · 1 large egg (50 g)", or the stored "143 kcal per 100 g" when there's no portion to show. */
export function foodSummary(food: Nutrition & Parameters<typeof measureOf>[0], portion: FoodPortion | null) {
  if (!portion) return `${kcal(food.calories)} per 100 ${food.basis === "PER_100ML" ? "ml" : "g"}`;
  const measure = measureOf(food, portion.count);
  return `${kcal(nutritionFor(food, measure, portion).calories)} · ${portionLabel(portion, measure)}`;
}
