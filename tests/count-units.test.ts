import { describe, expect, it } from "vitest";
import { countLabel, isSameFood, labelUnits, portionUnits, singular, unitName } from "@/lib/count-units";
import { firstPortion, measureOf, startingPortion } from "@/lib/food-portion";
import { portionLabel } from "@/lib/format";
import { nutritionFor, type Nutrition } from "@/lib/nutrition";

const values: Nutrition = { calories: 143, proteinG: 12.56, carbsG: 0.72, fatG: 9.51, sugarG: 0.37 };
const units = portionUnits(
  [
    { label: "1 large", size: 50 },
    { label: "1 cup (4.86 large eggs)", size: 243 },
    { label: "1 small", size: 38 },
    { label: "1 oz", size: 28.35 },
  ],
  "Egg, whole, raw, fresh",
);
const egg = { ...values, basis: "PER_100G" as const, units };
const log = (amount: number, unit: "SERVING" | "G" | "OZ", count: string | null) => nutritionFor(egg, measureOf(egg, count), { amount, unit });

describe("counting", () => {
  it("logs 1 large egg (50 g) as half of the per 100 g values", () => {
    expect(log(1, "SERVING", "large egg")).toEqual({ calories: 71.5, proteinG: 6.28, carbsG: 0.36, fatG: 4.755, sugarG: 0.185 });
  });

  it("gives the same nutrition for 2 as for their weight in grams", () => {
    expect(log(2, "SERVING", "large egg")).toEqual(log(100, "G", null));
    expect(log(1.5, "SERVING", "small egg")).toEqual(log(57, "G", null));
  });

  it("counts 1 oz as 28.35 g", () => {
    expect(log(1, "OZ", null)).toEqual(log(28.35, "G", null));
  });

  it("starts on 1 of the first count unit, or with no amount at all", () => {
    expect(firstPortion(egg)).toEqual({ amount: 1, unit: "SERVING", count: "large egg" });
    expect(firstPortion({ ...egg, units: [] })).toBeNull();
    expect(() => nutritionFor(egg, measureOf({ ...egg, units: [] }, "each"), { amount: 1, unit: "SERVING" })).toThrow();
  });

  it("starts on the last portion while the food still allows it", () => {
    const small = { amount: 3, unit: "SERVING" as const, count: "small egg" };
    const ounces = { amount: 2, unit: "OZ" as const, count: null };
    expect(startingPortion(egg, small)).toBe(small);
    expect(startingPortion(egg, ounces)).toBe(ounces);
    expect(startingPortion(egg, { ...small, count: "gone" })).toEqual(firstPortion(egg));
    expect(startingPortion({ ...egg, basis: "PER_SERVING" }, ounces)).toEqual(firstPortion(egg));
  });
});

describe("count units", () => {
  it("names USDA sizes after the food, puts single items before cups and skips plain weights", () => {
    expect(units.map((u) => [u.name, u.size])).toEqual([["large egg", 50], ["small egg", 38], ["cup (4.86 large eggs)", 243]]);
  });

  it("works out one from several", () => {
    const list = [{ label: "0.5 cup, sliced", size: 60 }, { label: "10 grapes", size: 49 }, { label: "2 1/2 tbsp", size: 25 }];
    expect(portionUnits(list, "Grapes, raw").map((u) => [u.name, u.size])).toEqual([["grape", 4.9], ["cup, sliced", 120], ["tbsp", 10]]);
  });

  it("reads label servings", () => {
    const read = (label: string | null) => labelUnits(label, 30).map((u) => [u.name, u.size]);
    expect(read("1 slice")).toEqual([["slice", 30]]);
    expect(read("6 cookies")).toEqual([["serving (6 cookies)", 30], ["cookie", 5]]);
    expect(read("about 15 chips")).toEqual([["serving (about 15 chips)", 30], ["chip", 2]]);
    expect(read("1/4 cup")).toEqual([["serving (1/4 cup)", 30], ["cup", 120]]);
    for (const plain of [null, "", "1", "30 g", "1 oz"]) expect(read(plain)).toEqual([["serving", 30]]);
  });

  it("changes between one and many", () => {
    const pairs = { cookie: "cookies", berry: "berries", slice: "slices", potato: "potatoes", sandwich: "sandwiches", loaf: "loaves", "cup, sliced": "cups, sliced", "large egg (raw)": "large eggs (raw)" };
    for (const [one, many] of Object.entries(pairs)) {
      expect(countLabel("2", one)).toBe(`2 ${many}`);
      expect(singular(many)).toBe(one);
    }
    expect(countLabel("0.5", "slice")).toBe("0.5 slice");
    expect(countLabel("3", "each")).toBe("3 each");
  });

  it("shows the weight beside a count", () => {
    const label = (amount: number, count: string) => portionLabel({ amount, unit: "SERVING" }, measureOf(egg, count));
    expect(label(2, "large egg")).toBe("2 large eggs (100 g)");
    expect(label(1, "cup (4.86 large eggs)")).toBe("1 cup (4.86 large eggs), 243 g");
    // Entries from before count units
    expect(portionLabel({ amount: 2, unit: "SERVING" }, { basis: "PER_100G", servingSize: 40, servingLabel: "1 slice" })).toBe("2 slices (80 g)");
    expect(portionLabel({ amount: 1, unit: "SERVING" }, { basis: "PER_SERVING", servingSize: null, servingLabel: null })).toBe("1 serving");
  });

  it("keeps a name it has already cleaned", () => {
    for (const label of ["1 slice", "6 cookies", "1/2 cup", null]) expect(unitName(unitName(label))).toBe(unitName(label));
  });

  it("only estimates from plainly the same food", () => {
    expect(isSameFood("Banana", "Bananas, raw")).toBe(true);
    expect(isSameFood("eggs", "Egg, whole, raw, fresh")).toBe(true);
    expect(isSameFood("Egg", "Egg, yolk, raw, fresh")).toBe(false);
    expect(isSameFood("Banana bread", "Bananas, raw")).toBe(false);
    expect(isSameFood("", "Bananas, raw")).toBe(false);
  });
});
