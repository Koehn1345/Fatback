import "server-only";
import type { Food as DbFood, LogEntry } from "@/generated/prisma/client";
import { type Day, DEFAULT_TIMEZONE, fromDbDate, localDay, toDbDate } from "./dates";
import { db } from "./db";
import { allowedUnits, basePortion, type Basis, mapNutrients, type Nutrition, nutritionFor, type Portion } from "./nutrition";
import { QUICK_ADD_NAME, rankRecents } from "./recents";
import type { Entry } from "./schemas";
import { type Targets, targetsFor } from "./targets";

type Num = { toNumber(): number } | null;
const num = (d: Num) => d?.toNumber() ?? null;
export const toNutrition = (row: Record<keyof Nutrition, Num>): Nutrition => mapNutrients((n) => num(row[n]));

export type Food = Nutrition & {
  id: string;
  name: string;
  brand: string | null;
  basis: Basis;
  servingSize: number | null;
  servingLabel: string | null;
  barcode: string | null;
  isFavorite: boolean;
  /** Set for foods that came from USDA. */
  usdaId: string | null;
};
/** A food plus what a tap logs: the last portion used, or 1x. */
export type MyFood = Food & { portion: Portion; lastUsed: number | null };

export const toFood = (f: DbFood): Food => ({
  id: f.id,
  name: f.name,
  brand: f.brand,
  basis: f.basis,
  servingSize: num(f.servingSize),
  servingLabel: f.servingLabel,
  barcode: f.barcode,
  isFavorite: f.isFavorite,
  usdaId: f.source === "USDA" ? f.sourceId : null,
  ...toNutrition(f),
});

export const toEntry = (e: LogEntry): Entry => ({
  id: e.id,
  day: fromDbDate(e.day),
  meal: e.meal,
  foodId: e.foodId,
  name: e.name,
  brand: e.brand,
  source: e.source,
  amount: e.amount.toNumber(),
  unit: e.unit,
  ...toNutrition(e),
  basis: e.basis,
  base: {
    calories: num(e.baseCalories),
    proteinG: num(e.baseProteinG),
    carbsG: num(e.baseCarbsG),
    fatG: num(e.baseFatG),
    sugarG: num(e.baseSugarG),
  },
  servingSize: num(e.servingSize),
  servingLabel: e.servingLabel,
  createdAt: e.createdAt.toISOString(),
});

export async function getTimezone() {
  return (await db.settings.findUnique({ where: { id: 1 } }))?.timezone ?? DEFAULT_TIMEZONE;
}

export const getToday = async () => localDay(await getTimezone());

export async function getEntries(day: Day) {
  const rows = await db.logEntry.findMany({ where: { day: toDbDate(day) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map(toEntry);
}

export async function getFoods(): Promise<MyFood[]> {
  const [rows, last] = await Promise.all([
    db.food.findMany({ where: { archivedAt: null }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    db.$queryRaw<{ foodId: string; amount: { toNumber(): number }; unit: Portion["unit"]; createdAt: Date }[]>`
      SELECT DISTINCT ON ("foodId") "foodId", "amount", "unit", "createdAt" FROM "LogEntry"
      WHERE "foodId" IS NOT NULL ORDER BY "foodId", "createdAt" DESC`,
  ]);
  const lastById = new Map(last.map((l) => [l.foodId, l]));
  return rows.map((row) => {
    const food = toFood(row);
    const used = lastById.get(food.id);
    // A corrected food may no longer support the unit it was last logged in.
    const usable = used && allowedUnits(food).includes(used.unit);
    return {
      ...food,
      portion: usable ? { amount: used.amount.toNumber(), unit: used.unit } : basePortion(food),
      lastUsed: used?.createdAt.getTime() ?? null,
    };
  });
}

/** `from` is the entry to log again. */
export type Recent = { from: string; foodId: string | null; name: string; calories: number | null };

const RECENT_DAYS = 90;
const RECENT_LIMIT = 40;

export async function getRecents(): Promise<Recent[]> {
  const now = Date.now();
  const rows = await db.logEntry.findMany({
    where: {
      createdAt: { gte: new Date(now - RECENT_DAYS * 86_400_000) },
      // Unnamed quick adds are one-off numbers, not foods to log again.
      OR: [{ food: { archivedAt: null } }, { foodId: null, name: { not: QUICK_ADD_NAME } }],
    },
    select: { id: true, foodId: true, name: true, calories: true, createdAt: true },
  });
  const entries = rows.map((r) => ({ ...r, calories: num(r.calories), loggedAt: r.createdAt.getTime() }));
  return rankRecents(entries, now)
    .slice(0, RECENT_LIMIT)
    .map(({ id, foodId, name, calories }) => ({ from: id, foodId, name, calories }));
}

export type SavedMealItem = Nutrition & Portion & { id: string; name: string; servingLabel: string | null; isFood: boolean };
export type SavedMeal = { id: string; name: string; items: SavedMealItem[] };

export async function getSavedMeals(): Promise<SavedMeal[]> {
  const rows = await db.savedMeal.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { items: { orderBy: { position: "asc" }, include: { food: true } } },
  });
  return rows.map(({ id, name, items }) => ({
    id,
    name,
    items: items.map((item) => {
      const portion = { amount: item.amount.toNumber(), unit: item.unit };
      const food = item.food && toFood(item.food);
      return {
        id: item.id,
        name: food?.name ?? item.name,
        ...portion,
        ...(food ? portionNutrition(food, portion) : toNutrition(item)),
        servingLabel: food?.servingLabel ?? null,
        isFood: food !== null,
      };
    }),
  }));
}

/** Unknown, rather than wrong, if the food was corrected and lost the unit this portion uses. */
const portionNutrition = (food: Food, portion: Portion): Nutrition =>
  allowedUnits(food).includes(portion.unit) ? nutritionFor(food, food, portion) : mapNutrients(() => null);

/** The plan in force on `day`, or null if none had started. */
export async function getPlan(day: Day) {
  const plan = await db.targetPlan.findFirst({
    where: { effectiveFrom: { lte: toDbDate(day) } },
    orderBy: { effectiveFrom: "desc" },
    include: { days: { orderBy: { weekday: "asc" } } },
  });
  return plan && { effectiveFrom: fromDbDate(plan.effectiveFrom), days: plan.days };
}

export const getOverride = (day: Day) => db.targetOverride.findUnique({ where: { day: toDbDate(day) } });

export async function getTargets(day: Day): Promise<Targets | null> {
  const [plan, override] = await Promise.all([getPlan(day), getOverride(day)]);
  return targetsFor(day, plan ? [plan] : [], override);
}
