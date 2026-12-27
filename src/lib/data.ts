import "server-only";
import type { Food as DbFood, LogEntry } from "@/generated/prisma/client";
import { type Day, DEFAULT_TIMEZONE, fromDbDate, localDay, toDbDate } from "./dates";
import { db } from "./db";
import { type Basis, mapNutrients, type Nutrition } from "./nutrition";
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
};

export const toFood = (f: DbFood): Food => ({
  id: f.id,
  name: f.name,
  brand: f.brand,
  basis: f.basis,
  servingSize: num(f.servingSize),
  servingLabel: f.servingLabel,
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

export async function getFoods() {
  const rows = await db.food.findMany({ where: { archivedAt: null }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  return rows.map(toFood);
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
