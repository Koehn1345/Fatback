import "server-only";
import { db } from "./db";
import { LookupError } from "./lookup";
import { findOffBarcode } from "./off";
import type { OnlineFood } from "./online-food";
import { findUsdaBarcode } from "./usda";

export type BarcodeResult =
  | { kind: "mine"; foodId: string }
  | { kind: "found"; food: OnlineFood }
  /** `partial` is a match without calories, to start the form from. `problem` is set if a database couldn't be asked. */
  | { kind: "missing"; barcode: string; partial: OnlineFood | null; problem: string | null };

/** Looks in my foods, then Open Food Facts, then USDA's branded foods. `barcode` is in its 14-digit form. */
export async function lookUpBarcode(barcode: string): Promise<BarcodeResult> {
  const mine = await db.food.findFirst({ where: { barcode, archivedAt: null }, select: { id: true } });
  if (mine) return { kind: "mine", foodId: mine.id };

  let partial: OnlineFood | null = null;
  const problems: string[] = [];
  for (const find of [findOffBarcode, findUsdaBarcode]) {
    try {
      const food = await find(barcode);
      if (food && food.calories !== null) return { kind: "found", food };
      partial ??= food;
    } catch (error) {
      if (!(error instanceof LookupError)) throw error;
      problems.push(error.message);
    }
  }
  return { kind: "missing", barcode, partial, problem: problems.join(" ") || null };
}
