import { describe, expect, it } from "vitest";
import { parseOffProduct } from "@/lib/off-parse";

const value = (value: number, source = "packaging") => ({ value, source, unit: "g" });

// Trimmed from live API v3.6 responses, December 2026.
const cheerios = {
  code: "0016000275287",
  product_name: "Cheerios",
  product_name_en: "My Bff",
  brands: "Cheerios",
  serving_size: "39g",
  serving_quantity: 39,
  serving_quantity_unit: "g",
  nutrition: {
    aggregated_set: {
      per: "100g",
      preparation: "as_sold",
      nutrients: { "energy-kcal": value(358.974358974359), proteins: value(12.8205128205128), carbohydrates: value(74.3589743589744), fat: value(6.41025641025641), sugars: value(5.12820512820513) },
    },
  },
};
const withSet = (set: object, rest: object = {}) => parseOffProduct({ product: { ...cheerios, ...rest, nutrition: { aggregated_set: { ...cheerios.nutrition.aggregated_set, ...set } } } });

describe("Open Food Facts", () => {
  it("reads a product per 100 g", () => {
    expect(parseOffProduct({ product: cheerios })).toEqual({
      source: "OPEN_FOOD_FACTS",
      sourceId: "00016000275287",
      name: "Cheerios",
      brand: "Cheerios",
      barcode: "00016000275287",
      basis: "PER_100G",
      calories: 358.974,
      proteinG: 12.821,
      carbsG: 74.359,
      fatG: 6.41,
      sugarG: 5.128,
      units: [{ name: "serving", size: 39, isEstimate: false }],
    });
  });

  it("keeps drinks per 100 ml, and drops a serving in the wrong unit", () => {
    const can = { serving_size: "1 can (355 ml)", serving_quantity: 355, serving_quantity_unit: "ml" };
    expect(withSet({ per: "100ml" }, can)).toMatchObject({ basis: "PER_100ML", units: [{ name: "can", size: 355, isEstimate: false }] });
    expect(withSet({ per: "100ml" })!.units).toEqual([]);
  });

  it("splits a serving into pieces when the label counts them", () => {
    const cookies = { serving_size: "6 cookies (30 g)", serving_quantity: 30 };
    expect(withSet({}, cookies)!.units).toMatchObject([{ name: "serving (6 cookies)", size: 30 }, { name: "cookie", size: 5 }]);
    // With no weight on the label, sizes are in servings.
    expect(withSet({ per: "serving" }, { serving_size: "2 cookies" })).toMatchObject({ basis: "PER_SERVING", units: [{ size: 1 }, { name: "cookie", size: 0.5 }] });
  });

  it("counts values guessed from the ingredients as unknown", () => {
    expect(withSet({ nutrients: { "energy-kcal": value(50, "estimate"), fat: value(0) } })).toMatchObject({ calories: null, proteinG: null, fatG: 0 });
  });

  it("converts kilojoules when there are no calories", () => {
    expect(withSet({ nutrients: { "energy-kj": value(418.4) } })!.calories).toBe(100);
  });

  it("ignores values for the prepared food", () => {
    expect(withSet({ preparation: "prepared" })!.calories).toBeNull();
  });

  it("returns nothing for a product without a name", () => {
    expect(parseOffProduct({ product: { ...cheerios, product_name: "", product_name_en: "" } })).toBeNull();
    expect(parseOffProduct({ status: "failure" })).toBeNull();
  });
});
