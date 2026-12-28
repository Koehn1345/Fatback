import { normalizeBarcode } from "./barcode";
import { type Basis, mapNutrients, type Nutrient, type Nutrition, round } from "./nutrition";

/** One way to measure a serving. */
export type Serving = { label: string | null; size: number };

/** A food from USDA that isn't saved yet. */
export type UsdaFood = Nutrition & {
  fdcId: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  basis: Basis;
  servings: Serving[];
};

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null;
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const amount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 100_000 ? v : null);

/** USDA nutrient numbers, best first. Newer lab data uses 958 and 957 for calories and 269.3 for sugar. */
const NUMBERS: Record<Nutrient, string[]> = {
  calories: ["208", "958", "957"],
  proteinG: ["203"],
  carbsG: ["205", "205.2"],
  fatG: ["204"],
  sugarG: ["269", "269.3"],
};

/** Search results and food details name the same things differently. A nutrient USDA leaves out is unknown, not zero. */
function nutrients(rows: Raw[]): Nutrition {
  const found = new Map<string, number>();
  for (const row of rows) {
    const nutrient = isObject(row.nutrient) ? row.nutrient : row;
    const number = String(nutrient.number ?? nutrient.nutrientNumber ?? "");
    const value = amount(row.amount ?? row.value);
    if (value !== null && String(nutrient.unitName).toLowerCase() !== "kj") found.set(number, value);
  }
  return mapNutrients((n) => {
    const number = NUMBERS[n].find((key) => found.has(key));
    return number ? round(found.get(number)!) : null;
  });
}

/** Brands often shout. "GREEK YOGURT" becomes "Greek Yogurt". */
export function tidyName(name: string) {
  if (/[a-z]/.test(name)) return name;
  return name.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
}

function brandedServing(food: Raw): { basis: Basis; servings: Serving[] } {
  const unit = text(food.servingSizeUnit).toLowerCase();
  const isMl = unit === "ml" || unit === "mlt";
  const size = isMl || unit === "g" || unit === "grm" ? amount(food.servingSize) : null;
  const label = text(food.householdServingFullText).slice(0, 100);
  return {
    basis: isMl ? "PER_100ML" : "PER_100G",
    servings: size ? [{ label: label ? tidyName(label).toLowerCase() : null, size: round(size) }] : [],
  };
}

/** "1 cup, sliced", from whichever fields this kind of food uses. */
function portionName(portion: Raw) {
  const described = text(portion.portionDescription) || text(portion.disseminationText);
  if (described) return /not specified/i.test(described) ? null : described;
  const measure = isObject(portion.measureUnit) ? text(portion.measureUnit.name) : "";
  const parts = [/^(undetermined|racc)$/i.test(measure) ? "" : measure, text(portion.modifier)].filter(Boolean);
  if (parts.length === 0) return null;
  return `${round(amount(portion.amount) || amount(portion.value) || 1, 2)} ${parts.join(", ")}`;
}

function measuredServings(rows: Raw[]): Serving[] {
  const order = (row: Raw) => amount(row.sequenceNumber ?? row.rank) ?? 0;
  const servings = new Map<string, Serving>();
  for (const row of [...rows].sort((a, b) => order(a) - order(b))) {
    const size = amount(row.gramWeight);
    const label = portionName(row)?.slice(0, 100);
    if (size && label && !servings.has(label)) servings.set(label, { label, size: round(size) });
  }
  return [...servings.values()];
}

/** Reads a food from either a search result or a details response. Null if it has no usable id or name. */
export function parseUsdaFood(food: unknown): UsdaFood | null {
  if (!isObject(food)) return null;
  const name = tidyName(text(food.description)).slice(0, 200);
  if (!Number.isInteger(food.fdcId) || !name) return null;
  const branded = food.dataType === "Branded";
  return {
    fdcId: String(food.fdcId),
    name,
    brand: branded ? tidyName(text(food.brandName) || text(food.brandOwner)).slice(0, 100) || null : null,
    barcode: branded ? normalizeBarcode(text(food.gtinUpc)) : null,
    ...nutrients(list(food.foodNutrients)),
    ...(branded
      ? brandedServing(food)
      : { basis: "PER_100G" as const, servings: measuredServings([...list(food.foodPortions), ...list(food.foodMeasures)]) }),
  };
}

/** Parses a page of search results, dropping repeats and listing foods with unknown calories last. */
export function parseUsdaSearch(body: unknown): UsdaFood[] {
  const seen = new Set<string>();
  const foods = list(isObject(body) ? body.foods : null).flatMap((raw) => {
    const food = parseUsdaFood(raw);
    if (!food) return [];
    const key = food.barcode ?? `${food.name}|${food.brand}|${food.calories}`.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [food];
  });
  return foods.sort((a, b) => Number(a.calories === null) - Number(b.calories === null));
}

/** USDA ranks "banana powder" above "Bananas, raw". The plainest foods have the shortest names, so those go first. */
export const plainestFirst = (foods: UsdaFood[]) =>
  foods.toSorted((a, b) => Number(a.calories === null) - Number(b.calories === null) || a.name.length - b.name.length);

/** USDA reads some punctuation as search operators, so only words are sent. */
export const cleanQuery = (query: string) => query.replace(/[^\p{L}\p{N}%.' ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
