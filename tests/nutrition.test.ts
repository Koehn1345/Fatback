import { describe, expect, it } from "vitest";
import { allowedUnits, basePortion, convertPortion, type Nutrition, nutritionFor, sumNutrition, toStored } from "@/lib/nutrition";

const oats: Nutrition = { calories: 380, proteinG: 13, carbsG: 68, fatG: 6.5, sugarG: 1 };
const byWeight = { basis: "PER_100G", servingSize: 40 } as const;
const milk = { basis: "PER_100ML", servingSize: 240 } as const;
const burrito = { basis: "PER_SERVING", servingSize: null } as const;

describe("macro math", () => {
  it("scales by servings", () => {
    expect(nutritionFor(oats, byWeight, { amount: 1.5, unit: "SERVING" })).toEqual({
      calories: 228,
      proteinG: 7.8,
      carbsG: 40.8,
      fatG: 3.9,
      sugarG: 0.6,
    });
  });

  it("scales by grams and ounces", () => {
    expect(nutritionFor(oats, byWeight, { amount: 250, unit: "G" }).calories).toBe(950);
    expect(nutritionFor(oats, byWeight, { amount: 1, unit: "OZ" }).calories).toBe(107.728);
  });

  it("scales liquids by ml and fluid ounces", () => {
    expect(nutritionFor(oats, milk, { amount: 50, unit: "ML" }).calories).toBe(190);
    expect(nutritionFor(oats, milk, { amount: 1, unit: "FL_OZ" }).calories).toBe(112.379);
  });

  it("scales foods with no known weight by serving only", () => {
    expect(nutritionFor({ ...oats, calories: 900 }, burrito, { amount: 0.5, unit: "SERVING" }).calories).toBe(450);
    expect(() => nutritionFor(oats, burrito, { amount: 100, unit: "G" })).toThrow();
  });

  it("keeps unknown values unknown", () => {
    expect(nutritionFor({ ...oats, sugarG: null }, byWeight, { amount: 2, unit: "SERVING" }).sugarG).toBeNull();
  });

  it("adds up a day, counts unknowns and keeps sugar out of calories", () => {
    const total = sumNutrition([
      { calories: 100, proteinG: 1, carbsG: 20, fatG: 0, sugarG: 15 },
      { calories: 200, proteinG: null, carbsG: 10, fatG: 0, sugarG: null },
      { calories: 0.1, proteinG: 0.2, carbsG: 0, fatG: 0, sugarG: 0 },
    ]);
    expect(total.calories).toEqual({ value: 300.1, unknown: 0 });
    expect(total.proteinG).toEqual({ value: 1.2, unknown: 1 });
    expect(total.carbsG).toEqual({ value: 30, unknown: 0 });
    expect(total.sugarG).toEqual({ value: 15, unknown: 1 });
    expect(sumNutrition([]).calories).toEqual({ value: 0, unknown: 0 });
  });
});

describe("units", () => {
  it("offers only units that make sense", () => {
    expect(allowedUnits(byWeight)).toEqual(["SERVING", "G", "OZ"]);
    expect(allowedUnits({ basis: "PER_100G", servingSize: null })).toEqual(["G", "OZ"]);
    expect(allowedUnits(milk)).toEqual(["SERVING", "ML", "FL_OZ"]);
    expect(allowedUnits(burrito)).toEqual(["SERVING"]);
  });

  it("converts between units", () => {
    expect(convertPortion(byWeight, { amount: 2, unit: "SERVING" }, "G")).toEqual({ amount: 80, unit: "G" });
    expect(convertPortion(byWeight, { amount: 100, unit: "G" }, "OZ")).toEqual({ amount: 3.53, unit: "OZ" });
    expect(convertPortion(milk, { amount: 8, unit: "FL_OZ" }, "ML")).toEqual({ amount: 236.6, unit: "ML" });
    expect(convertPortion(byWeight, { amount: 60, unit: "G" }, "SERVING")).toEqual({ amount: 1.5, unit: "SERVING" });
  });

  it("treats 1x as one serving, or 100 g without one", () => {
    expect(basePortion(byWeight)).toEqual({ amount: 1, unit: "SERVING" });
    expect(basePortion(byWeight, "G")).toEqual({ amount: 40, unit: "G" });
    expect(basePortion({ basis: "PER_100G", servingSize: null })).toEqual({ amount: 100, unit: "G" });
    expect(basePortion(burrito)).toEqual({ amount: 1, unit: "SERVING" });
  });
});

describe("storing label values", () => {
  const label: Nutrition = { calories: 120, proteinG: 4, carbsG: 22, fatG: 1.5, sugarG: null };

  it("converts per serving to per 100 g and back without drift", () => {
    const stored = toStored(label, "SERVING", { size: 37, unit: "G" });
    expect(stored.basis).toBe("PER_100G");
    expect(stored.values.calories).toBe(324.324);
    expect(stored.values.sugarG).toBeNull();
    const back = nutritionFor(stored.values, stored, { amount: 1, unit: "SERVING" });
    expect(back.calories).toBeCloseTo(120, 2);
    expect(back.fatG).toBeCloseTo(1.5, 2);
  });

  it("keeps per-serving values when the weight is unknown", () => {
    expect(toStored(label, "SERVING", { size: null, unit: "G" })).toEqual({ basis: "PER_SERVING", servingSize: null, values: label });
  });

  it("stores per 100 ml as typed", () => {
    expect(toStored(label, "100ML", { size: 240, unit: "ML" })).toEqual({ basis: "PER_100ML", servingSize: 240, values: label });
  });
});
