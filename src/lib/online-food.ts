import type { Basis, Nutrition } from "./nutrition";

export type OnlineSource = "USDA" | "OPEN_FOOD_FACTS";

/** One way to measure a serving, in grams or ml. */
export type Serving = { label: string | null; size: number };

/** A food found in an online database that isn't saved yet. */
export type OnlineFood = Nutrition & {
  source: OnlineSource;
  sourceId: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  basis: Basis;
  servings: Serving[];
};

// Helpers for reading JSON whose shape can't be trusted.
export type Raw = Record<string, unknown>;
export const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
export const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
export const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
export const amount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 100_000 ? v : null);

/** Brands often shout. "GREEK YOGURT" becomes "Greek Yogurt". */
export function tidyName(name: string) {
  if (/[a-z]/.test(name)) return name;
  return name.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
}
