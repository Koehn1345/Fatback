import { describe, expect, it } from "vitest";
import { tidyName } from "@/lib/online-food";
import { cleanQuery, findByBarcode, parseUsdaFood, parseUsdaSearch, plainestFirst } from "@/lib/usda-parse";

const hit = (nutrientNumber: string, value: number, unitName = "G") => ({ nutrientNumber, value, unitName });
const detail = (number: string, amount: number, unitName = "g") => ({ nutrient: { number, unitName }, amount });

// Values from a live search response, December 2026.
const yogurt = {
  fdcId: 2756285,
  dataType: "Branded",
  description: "Chobani Yogurt, Greek, Blended, Coffee",
  gtinUpc: "00818290019592",
  brandOwner: "",
  brandName: "Chobani",
  servingSize: 150,
  servingSizeUnit: "g",
  householdServingFullText: "",
  foodNutrients: [hit("208", 93.3, "KCAL"), hit("203", 7.33), hit("205", 12), hit("204", 1.67), hit("269", 11.3), hit("307", 53.3, "MG")],
};

describe("branded foods", () => {
  it("reads a search result", () => {
    expect(parseUsdaFood(yogurt)).toEqual({
      source: "USDA",
      sourceId: "2756285",
      name: "Chobani Yogurt, Greek, Blended, Coffee",
      brand: "Chobani",
      barcode: "00818290019592",
      basis: "PER_100G",
      units: [{ name: "serving", size: 150, isEstimate: false }],
      calories: 93.3,
      proteinG: 7.33,
      carbsG: 12,
      fatG: 1.67,
      sugarG: 11.3,
    });
  });

  it("keeps a missing nutrient unknown and a zero zero", () => {
    const food = parseUsdaFood({ ...yogurt, foodNutrients: [hit("204", 0)] })!;
    expect(food).toMatchObject({ calories: null, proteinG: null, carbsG: null, fatG: 0, sugarG: null });
  });

  it("stores drinks per 100 ml", () => {
    const drink = parseUsdaFood({ ...yogurt, servingSize: 355, servingSizeUnit: "MLT", householdServingFullText: "1 CAN" })!;
    expect(drink.basis).toBe("PER_100ML");
    expect(drink.units).toEqual([{ name: "can", size: 355, isEstimate: false }]);
  });

  it("offers no serving when the size isn't a weight or volume", () => {
    expect(parseUsdaFood({ ...yogurt, servingSizeUnit: "IU" })!.units).toEqual([]);
    expect(parseUsdaFood({ ...yogurt, servingSize: 0 })!.units).toEqual([]);
  });
});

describe("basic foods", () => {
  const banana = {
    fdcId: 173944,
    dataType: "SR Legacy",
    description: "Bananas, raw",
    foodNutrients: [detail("208", 89, "kcal"), detail("268", 371, "kJ"), detail("203", 1.09), detail("205", 22.84), detail("204", 0.33), detail("269", 12.23)],
    foodPortions: [
      { sequenceNumber: 3, amount: 1, modifier: 'medium (7" to 7-7/8" long)', gramWeight: 118, measureUnit: { name: "undetermined" } },
      { sequenceNumber: 1, amount: 1, modifier: "cup, mashed", gramWeight: 225, measureUnit: { name: "undetermined" } },
    ],
  };

  it("reads details with every portion, single items first", () => {
    expect(parseUsdaFood(banana)).toMatchObject({
      calories: 89,
      carbsG: 22.84,
      sugarG: 12.23,
      brand: null,
      barcode: null,
      units: [
        { name: 'medium banana (7" to 7-7/8" long)', size: 118 },
        { name: "cup, mashed", size: 225 },
      ],
    });
  });

  it("uses the newer calorie and sugar numbers when the old ones are missing", () => {
    const food = { ...banana, foodNutrients: [detail("957", 97, "kcal"), detail("958", 85, "kcal"), detail("269.3", 15.8)] };
    expect(parseUsdaFood(food)).toMatchObject({ calories: 85, sugarG: 15.8 });
  });

  it("reads survey and lab portion formats", () => {
    const foodPortions = [
      { sequenceNumber: 1, portionDescription: "1 banana", modifier: "10205", gramWeight: 126 },
      { sequenceNumber: 2, portionDescription: "Quantity not specified", modifier: "90000", gramWeight: 126 },
      { sequenceNumber: 3, amount: 0.5, measureUnit: { name: "cup" }, modifier: "sliced", gramWeight: 75 },
      { sequenceNumber: 4, amount: 1, measureUnit: { name: "RACC" }, gramWeight: 140 },
    ];
    expect(parseUsdaFood({ ...banana, foodPortions })!.units).toEqual([
      { name: "banana", size: 126, isEstimate: false },
      { name: "cup, sliced", size: 150, isEstimate: false },
    ]);
  });
});

it("drops repeats of a product and anything unreadable from a search", () => {
  const foods = [yogurt, { ...yogurt, fdcId: 999 }, { fdcId: 5 }, null, "x"];
  expect(parseUsdaSearch({ foods }).map((f) => f.sourceId)).toEqual(["2756285"]);
  expect(parseUsdaSearch(null)).toEqual([]);
});

it("finds a product by barcode, newest listing first, ignoring near misses", () => {
  const foods = [{ ...yogurt, fdcId: 7, gtinUpc: "818290019592" }, yogurt, { ...yogurt, fdcId: 9999999, gtinUpc: "00818290019790" }];
  expect(findByBarcode({ foods }, "00818290019592")?.sourceId).toBe("2756285");
  expect(findByBarcode({ foods }, "00049000006346")).toBeNull();
});

it("lists foods with unknown calories last", () => {
  const unknown = { ...yogurt, fdcId: 1, gtinUpc: "", foodNutrients: [] };
  expect(parseUsdaSearch({ foods: [unknown, yogurt] }).map((f) => f.sourceId)).toEqual(["2756285", "1"]);
});

it("puts the plainest basic foods first", () => {
  const foods = ["Bananas, dehydrated, or banana powder", "Bananas, raw"].map((description, i) => ({ ...yogurt, gtinUpc: "", fdcId: i + 1, description }));
  expect(plainestFirst(parseUsdaSearch({ foods })).map((f) => f.name)).toEqual(["Bananas, raw", "Bananas, dehydrated, or banana powder"]);
});

it("tidies names and queries", () => {
  expect(tidyName("GREEK YOGURT (NON-FAT)")).toBe("Greek Yogurt (Non-Fat)");
  expect(tidyName("Bananas, raw")).toBe("Bananas, raw");
  expect(cleanQuery('+"whole  milk" -2% *')).toBe("whole milk 2%");
});
