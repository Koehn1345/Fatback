export const NUTRIENTS = ["calories", "proteinG", "carbsG", "fatG", "sugarG"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];

/** null means "unknown". It is never treated as zero. */
export type Nutrition = Record<Nutrient, number | null>;

export type Basis = "PER_100G" | "PER_100ML" | "PER_SERVING";
export type Unit = "SERVING" | "G" | "OZ" | "ML" | "FL_OZ";
export type Portion = { amount: number; unit: Unit };
export type Measure = { basis: Basis; servingSize: number | null };

export const GRAMS_PER_OZ = 28.349523125;
export const ML_PER_FL_OZ = 29.5735295625;

/** Grams or ml in one of each unit. */
const UNIT_SIZE = { G: 1, OZ: GRAMS_PER_OZ, ML: 1, FL_OZ: ML_PER_FL_OZ } as const;

export const round = (n: number, places = 3) => {
  const f = 10 ** places;
  return Math.round((n + Number.EPSILON) * f) / f;
};

export function allowedUnits({ basis, servingSize }: Measure): Unit[] {
  if (basis === "PER_SERVING") return ["SERVING"];
  const weights: Unit[] = basis === "PER_100G" ? ["G", "OZ"] : ["ML", "FL_OZ"];
  return servingSize ? ["SERVING", ...weights] : weights;
}

/** Grams or ml in one `unit` of this food. */
function unitSize(measure: Measure, unit: Unit): number {
  if (!allowedUnits(measure).includes(unit)) {
    throw new Error(`Unit ${unit} can't be used for this food`);
  }
  return unit === "SERVING" ? measure.servingSize! : UNIT_SIZE[unit];
}

/** How many times the stored nutrition values this portion is worth. */
export function portionFactor(measure: Measure, { amount, unit }: Portion): number {
  if (measure.basis === "PER_SERVING") {
    if (unit !== "SERVING") throw new Error(`Unit ${unit} can't be used for this food`);
    return amount;
  }
  return (amount * unitSize(measure, unit)) / 100;
}

export function scale(base: Nutrition, factor: number): Nutrition {
  return mapNutrition((n) => (base[n] === null ? null : round(base[n] * factor)));
}

export function nutritionFor(base: Nutrition, measure: Measure, portion: Portion): Nutrition {
  return scale(base, portionFactor(measure, portion));
}

/** The same quantity in another unit, rounded for display. */
export function convertPortion(measure: Measure, portion: Portion, unit: Unit): Portion {
  if (portion.unit === unit) return portion;
  const amount = (portion.amount * unitSize(measure, portion.unit)) / unitSize(measure, unit);
  return { amount: round(amount, unit === "G" || unit === "ML" ? 1 : 2), unit };
}

/** What 1x means: one serving, or 100 g / 100 ml when there is no serving. */
export function basePortion(measure: Measure, unit?: Unit): Portion {
  const [first, ...rest] = allowedUnits(measure);
  const one: Portion = first === "SERVING" ? { amount: 1, unit: first } : { amount: 100, unit: first };
  return unit && rest.includes(unit) ? convertPortion(measure, one, unit) : one;
}

export type Total = { value: number; unknown: number };

/** Adds up what is known and counts the entries whose value isn't. */
export function sumNutrition(entries: Nutrition[]): Record<Nutrient, Total> {
  return mapNutrients((n) => ({
    value: round(entries.reduce((sum, e) => sum + (e[n] ?? 0), 0)),
    unknown: entries.filter((e) => e[n] === null).length,
  }));
}

/**
 * Label values as typed by a person, turned into what gets stored:
 * per 100 g / 100 ml when the size is known, otherwise per serving.
 */
export function toStored(
  values: Nutrition,
  per: "SERVING" | "100G" | "100ML",
  serving: { size: number | null; unit: "G" | "ML" },
): { basis: Basis; servingSize: number | null; values: Nutrition } {
  if (per !== "SERVING") {
    return { basis: per === "100G" ? "PER_100G" : "PER_100ML", servingSize: serving.size, values: scale(values, 1) };
  }
  if (serving.size === null) return { basis: "PER_SERVING", servingSize: null, values: scale(values, 1) };
  return {
    basis: serving.unit === "G" ? "PER_100G" : "PER_100ML",
    servingSize: serving.size,
    values: scale(values, 100 / serving.size),
  };
}

export function mapNutrients<T>(fn: (n: Nutrient) => T): Record<Nutrient, T> {
  return Object.fromEntries(NUTRIENTS.map((n) => [n, fn(n)])) as Record<Nutrient, T>;
}
const mapNutrition = mapNutrients<number | null>;
