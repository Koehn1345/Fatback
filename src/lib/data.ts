import "server-only";
import type { FoodUnit as DbUnit, Food as DbFoodRow, LogEntry } from "@/generated/prisma/client";
import { type Day, DEFAULT_TIMEZONE, fromDbDate, localDay, toDbDate } from "./dates";
import { db } from "./db";
import type { CountUnit } from "./count-units";
import { type FoodPortion, measureOf, startingPortion } from "./food-portion";
import { type Basis, mapNutrients, type Nutrition, nutritionFor, type Portion } from "./nutrition";
import { QUICK_ADD_NAME, rankRecents } from "./recents";
import type { Entry } from "./schemas";
import { type Targets, targetsFor } from "./targets";

type Num = { toNumber(): number } | null;
const num = (d: Num) => d?.toNumber() ?? null;
export const toNutrition = (row: Record<keyof Nutrition, Num>): Nutrition => mapNutrients((n) => num(row[n]));

/** A food with its count units, first one first. */
export type DbFood = DbFoodRow & { units: DbUnit[] };
export const withUnits = { units: { orderBy: { position: "asc" } } } as const;

export type FoodUnit = CountUnit & { id: string };
export type Food = Nutrition & {
  id: string;
  name: string;
  brand: string | null;
  basis: Basis;
  units: FoodUnit[];
  /** False for foods saved before they had count units, until the rest are looked up. */
  unitsLoaded: boolean;
  barcode: string | null;
  isFavorite: boolean;
  /** Set for foods that came from USDA. */
  usdaId: string | null;
};
/** A food plus what a tap logs. Null means the amount has to be asked for first. */
export type MyFood = Food & { portion: FoodPortion | null; lastUsed: number | null };

export const toFood = (f: DbFood): Food => ({
  id: f.id,
  name: f.name,
  brand: f.brand,
  basis: f.basis,
  units: f.units.map(({ id, name, size, isEstimate }) => ({ id, name, size: size.toNumber(), isEstimate })),
  unitsLoaded: f.unitsLoadedAt !== null,
  barcode: f.barcode,
  isFavorite: f.isFavorite,
  usdaId: f.source === "USDA" ? f.sourceId : null,
  ...toNutrition(f),
});

type StoredPortion = { amount: { toNumber(): number }; unit: Portion["unit"]; foodUnitId: string | null };

/** Portions from before foods had count units don't name one. They used the food's only serving, now its first unit. */
export function toPortion(food: Food, { amount, unit, foodUnitId }: StoredPortion): FoodPortion {
  const counted = unit === "SERVING" ? (foodUnitId ? food.units.find((u) => u.id === foodUnitId) : food.units[0]) : null;
  return { amount: amount.toNumber(), unit, count: counted?.name ?? null };
}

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
  foodUnitId: e.foodUnitId,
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
    db.food.findMany({ where: { archivedAt: null }, orderBy: [{ name: "asc" }, { id: "asc" }], include: withUnits }),
    db.$queryRaw<(StoredPortion & { foodId: string; createdAt: Date })[]>`
      SELECT DISTINCT ON ("foodId") "foodId", "amount", "unit", "foodUnitId", "createdAt" FROM "LogEntry"
      WHERE "foodId" IS NOT NULL ORDER BY "foodId", "createdAt" DESC`,
  ]);
  const lastById = new Map(last.map((l) => [l.foodId, l]));
  return rows.map((row) => {
    const food = toFood(row);
    const used = lastById.get(food.id);
    return {
      ...food,
      portion: startingPortion(food, used ? toPortion(food, used) : null),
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

/** `food` is null for quick adds. `servingSize` and `servingLabel` describe the unit that is counted. */
export type SavedMealItem = Nutrition & FoodPortion & { id: string; name: string; basis: Basis | null; servingSize: number | null; servingLabel: string | null; food: Food | null };
export type SavedMeal = { id: string; name: string; items: SavedMealItem[] };

export async function getSavedMeals(): Promise<SavedMeal[]> {
  const rows = await db.savedMeal.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { items: { orderBy: { position: "asc" }, include: { food: { include: withUnits } } } },
  });
  return rows.map(({ id, name, items }) => ({
    id,
    name,
    items: items.map((item) => {
      const food = item.food && toFood(item.food);
      const portion = food ? toPortion(food, item) : { amount: item.amount.toNumber(), unit: item.unit, count: null };
      return {
        id: item.id,
        name: food?.name ?? item.name,
        ...portion,
        ...(food ? portionNutrition(food, portion) : toNutrition(item)),
        ...(food ? measureOf(food, portion.count) : { basis: null, servingSize: null, servingLabel: null }),
        food,
      };
    }),
  }));
}

/** Unknown, rather than wrong, if the food was corrected and lost the unit this portion uses. */
const portionNutrition = (food: Food, portion: FoodPortion): Nutrition =>
  startingPortion(food, portion) === portion ? nutritionFor(food, measureOf(food, portion.count), portion) : mapNutrients(() => null);

/** Count units came after this. Entries from before it may be 100 g only because the app suggested it. */
const COUNT_UNITS_SINCE = new Date("2026-12-28T18:00:00Z");

/** Older entries logged at exactly 100 g, for me to check. Ones I've since changed to a count unit drop off. */
export async function getHundredGramEntries() {
  const rows = await db.logEntry.findMany({
    where: { basis: "PER_100G", createdAt: { lt: COUNT_UNITS_SINCE }, foodUnitId: null, unit: { in: ["G", "SERVING"] } },
    orderBy: [{ day: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toEntry).filter((e) => (e.unit === "G" ? e.amount : e.amount * (e.servingSize ?? 0)) === 100);
}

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
