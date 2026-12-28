import { z } from "zod";
import { normalizeBarcode } from "./barcode";
import { isDay, isTimezone, MEALS } from "./dates";

const MAX = 99_999;
const value = z.number().min(0).max(MAX).nullable();
const nutrition = {
  calories: value,
  proteinG: value,
  carbsG: value,
  fatG: value,
  sugarG: value,
};
const sugarFits = (v: { carbsG: number | null; sugarG: number | null }) =>
  v.carbsG === null || v.sugarG === null || v.sugarG <= v.carbsG;
const sugarMessage = { message: "Sugar is part of carbs, so it can't be higher than carbs." };

const id = z.uuid();
const day = z.string().refine(isDay, "That isn't a valid date.");
const meal = z.enum(MEALS);
const unit = z.enum(["SERVING", "G", "OZ", "ML", "FL_OZ"]);
const amount = z.number({ error: "Enter an amount." }).min(0.001, "The amount must be more than zero.").max(MAX);
const name = z.string().trim().min(1, "Enter a name.").max(200);
const shortText = z.string().trim().max(100).transform((s) => s || null);

/** Blank is no barcode. Anything else has to be a real one. */
const barcode = z
  .string()
  .trim()
  .max(40)
  .transform((typed) => (typed ? normalizeBarcode(typed) : ""))
  .refine((code) => code !== null, "That barcode isn't valid. Check the number, or leave it blank.")
  .transform((code) => code || null);

/** A null day means today, decided by the server at the moment of saving. */
const when = { id, day: day.nullable(), meal };

/** What 1 of something holds. Lookups and typed answers both end up here. */
const unitSize = z.number({ error: "Enter what 1 weighs." }).min(0.001, "The weight of 1 must be more than zero.").max(MAX);
const newUnit = z.object({ name: z.string().trim().max(100).transform((s) => s || "each"), size: unitSize, isEstimate: z.boolean() });
/** `count` names the food's unit being counted. `newUnit` is one to save to the food first, and count in. */
const portion = { amount, unit, count: z.string().max(100).nullable(), newUnit: newUnit.nullable() };
const portionInput = z.object(portion);
export type PortionInput = z.infer<typeof portionInput>;
export const logFoodInput = z.object({ ...when, foodId: id, ...portion });
export const logOnlineInput = z.object({ ...when, source: z.enum(["USDA", "OPEN_FOOD_FACTS"]), sourceId: z.string().regex(/^\d{1,14}$/), ...portion });
/** Each new entry's id comes from the phone. A null meal keeps each entry's own meal. */
const copies = z.array(z.object({ id, from: id })).min(1).max(200);
export const copyInput = z.object({ day: day.nullable(), meal: meal.nullable(), copies });
export const logSavedMealInput = z.object({ day: day.nullable(), meal, mealId: id, copies });
export const ids = z.array(id).min(1).max(200);
export const saveMealInput = z.object({ name, entryIds: ids });
/** `keep` lists the items that stay. */
export const updateMealInput = z.object({ id, name, keep: ids });
export const favoriteInput = z.object({ id, isFavorite: z.boolean() });
export const quickAddInput = z
  .object({ ...when, name: z.string().trim().max(200), ...nutrition, calories: z.number({ error: "Enter the calories." }).min(0).max(MAX) })
  .refine(sugarFits, sugarMessage);
export const editPortionInput = z.object({ id, meal, ...portion });
export const editMealItemInput = z.object({ id, ...portion });
export const editQuickAddInput = z
  .object({ id, meal, name, ...nutrition, calories: z.number({ error: "Enter the calories." }).min(0).max(MAX) })
  .refine(sugarFits, sugarMessage);

export const foodInput = z
  .object({
    name,
    brand: shortText,
    barcode,
    per: z.enum(["SERVING", "100G", "100ML"]),
    /** The first is what "1 serving" of nutrition means. Its size is null when the label gives no weight. */
    units: z.array(z.object({ id: id.nullable(), name: z.string().trim().max(100), size: z.number().min(0.001, "The weight of 1 must be more than zero.").max(MAX).nullable() })).max(60),
    sizeUnit: z.enum(["G", "ML"]),
    ...nutrition,
  })
  .refine(sugarFits, sugarMessage);
export type FoodInput = z.input<typeof foodInput>;

const macro = z.number().int("Use whole numbers for targets.").min(0).max(MAX).nullable();
const targets = z
  .object({
    calories: z.number({ error: "Enter a calorie target." }).int("Use whole numbers for targets.").min(1, "Enter a calorie target.").max(MAX),
    proteinG: macro,
    carbsG: macro,
    fatG: macro,
    sugarG: macro,
  })
  .refine(sugarFits, sugarMessage);
export const weekInput = z.array(targets).length(7);
export const overrideInput = z.object({ day, targets: targets.nullable() });
export const timezoneInput = z.string().refine(isTimezone, "That timezone isn't recognized.");

const text = z.string().max(500);
/** A deleted entry coming back through Undo. */
export const entryInput = z.object({
  id,
  day,
  meal,
  foodId: id.nullable(),
  name: text,
  brand: text.nullable(),
  source: z.enum(["MANUAL", "USDA", "OPEN_FOOD_FACTS", "AI_ESTIMATE"]),
  amount,
  unit,
  ...nutrition,
  basis: z.enum(["PER_100G", "PER_100ML", "PER_SERVING"]).nullable(),
  base: z.object(nutrition),
  servingSize: z.number().positive().nullable(),
  servingLabel: text.nullable(),
  foodUnitId: id.nullable(),
  createdAt: z.iso.datetime(),
});
export type Entry = z.infer<typeof entryInput>;
