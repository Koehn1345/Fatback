import { normalizeBarcode } from "./barcode";
import { labelUnits } from "./count-units";
import { type Basis, mapNutrients, type Nutrient, round } from "./nutrition";
import { amount, isObject, type OnlineFood, type Raw, text, tidyName } from "./online-food";

/** Open Food Facts names, best first. A US label's carbs already include fiber, and both names are used for them. */
const NAMES: Record<Nutrient, string[]> = {
  calories: ["energy-kcal"],
  proteinG: ["proteins"],
  carbsG: ["carbohydrates-total", "carbohydrates"],
  fatG: ["fat"],
  sugarG: ["sugars"],
};
const KJ_PER_KCAL = 4.184;
const BASIS: Record<string, Basis> = { "100g": "PER_100G", "100ml": "PER_100ML", serving: "PER_SERVING" };

/** A value from the label. Ones Open Food Facts guessed from the ingredients count as unknown. */
function labelValue(nutrients: Raw, name: string) {
  const entry = nutrients[name];
  return isObject(entry) && entry.source !== "estimate" ? amount(entry.value) : null;
}

/** "1 cup (39 g)" is "1 cup". A label that is only a weight says nothing new. */
function servingLabel(size: string) {
  const label = size.replace(/\([^)]*\)/g, "").trim();
  return !label || /^[\d.,/ ]+\s*(g|gr|grams?|ml|oz|fl\.? ?oz|onz)\.?$/i.test(label) ? null : label.slice(0, 100);
}

/** Reads a product from API v3.6. Null if it has no usable name or code. */
export function parseOffProduct(body: unknown): OnlineFood | null {
  const product = isObject(body) && isObject(body.product) ? body.product : null;
  if (!product) return null;
  const barcode = normalizeBarcode(text(product.code));
  const name = tidyName(text(product.product_name) || text(product.product_name_en) || text(product.generic_name)).slice(0, 200);
  if (!barcode || !name) return null;

  const set = isObject(product.nutrition) && isObject(product.nutrition.aggregated_set) ? product.nutrition.aggregated_set : {};
  // Values for the prepared food (a mix with milk) don't fit what's in the package.
  const nutrients = isObject(set.nutrients) && set.preparation !== "prepared" ? set.nutrients : {};
  const basis = BASIS[text(set.per)] ?? "PER_100G";
  const kj = labelValue(nutrients, "energy-kj");
  const values = mapNutrients((n) => {
    const value = NAMES[n].map((key) => labelValue(nutrients, key)).find((v) => v !== null) ?? null;
    return value === null ? null : round(value);
  });

  const label = servingLabel(text(product.serving_size));
  const size = amount(product.serving_quantity);
  const unit = text(product.serving_quantity_unit).toLowerCase();
  const fits = (unit === "g" && basis === "PER_100G") || (unit === "ml" && basis === "PER_100ML");
  return {
    source: "OPEN_FOOD_FACTS",
    sourceId: barcode,
    name,
    brand: tidyName(text(product.brands).split(",")[0].trim()).slice(0, 100) || null,
    barcode,
    basis,
    ...values,
    calories: values.calories ?? (kj === null ? null : round(kj / KJ_PER_KCAL)),
    units: basis === "PER_SERVING" ? labelUnits(label, 1) : size && fits ? labelUnits(label, size) : [],
  };
}
