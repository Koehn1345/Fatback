"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodType } from "zod";
import type { Food as DbFood, LogEntry, Prisma } from "@/generated/prisma/client";
import { endSession, requireAuth, startSession } from "@/lib/auth";
import { type Food, getToday, toEntry, toFood, toNutrition } from "@/lib/data";
import { type Day, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { LookupError } from "@/lib/lookup";
import { type Measure, type Nutrition, nutritionFor, type Portion, allowedUnits, toStored } from "@/lib/nutrition";
import { findOffBarcode } from "@/lib/off";
import type { OnlineSource } from "@/lib/online-food";
import { parsePasscodeHash, verifyPasscode } from "@/lib/passcode.mjs";
import { QUICK_ADD_NAME } from "@/lib/recents";
import * as schemas from "@/lib/schemas";
import { addressKey, clearAttempts, registerAttempt } from "@/lib/throttle";
import { getUsdaFood } from "@/lib/usda";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

class UserError extends Error {}

/** Signs in, validates, runs and refreshes the page. Every change goes through here. */
async function change<I, T>(schema: ZodType<I>, input: unknown, run: (input: I) => Promise<T>): Promise<Result<T>> {
  await requireAuth();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const data = await run(parsed.data);
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UserError || error instanceof LookupError) return { ok: false, error: error.message };
    throw error;
  }
}

const base = (n: Nutrition) => ({
  baseCalories: n.calories,
  baseProteinG: n.proteinG,
  baseCarbsG: n.carbsG,
  baseFatG: n.fatG,
  baseSugarG: n.sugarG,
});

function portionOf(values: Nutrition, measure: Measure, portion: Portion) {
  if (!allowedUnits(measure).includes(portion.unit)) throw new UserError("That unit can't be used for this food.");
  return { amount: portion.amount, unit: portion.unit, ...nutritionFor(values, measure, portion) };
}

const dayOrToday = async (day: Day | null) => toDbDate(day ?? (await getToday()));

/** Everything a new entry copies from a food. */
function entryFrom(row: DbFood, portion: Portion) {
  const food = toFood(row);
  const { basis, servingSize, servingLabel, name, brand } = food;
  return {
    foodId: row.id,
    name,
    brand,
    source: row.source,
    ...portionOf(food, food, portion),
    basis,
    ...base(toNutrition(row)),
    servingSize,
    servingLabel,
  };
}

// Entry ids come from the phone, so sending the same tap twice changes nothing.
const insertEntries = (data: Prisma.LogEntryCreateManyInput[]) => db.logEntry.createMany({ skipDuplicates: true, data });

export async function logFood(input: unknown) {
  return change(schemas.logFoodInput, input, async ({ id, day, meal, foodId, ...portion }) => {
    const food = await db.food.findUnique({ where: { id: foodId } });
    if (!food) throw new UserError("That food no longer exists.");
    await insertEntries([{ id, day: await dayOrToday(day), meal, ...entryFrom(food, portion) }]);
  });
}

/** Logs a food found online, saving it to my foods the first time. */
export async function logOnline(input: unknown) {
  return change(schemas.logOnlineInput, input, async ({ id, day, meal, source, sourceId, serving, ...portion }) => {
    const food = await importFood(source, sourceId, serving);
    await insertEntries([{ id, day: await dayOrToday(day), meal, ...entryFrom(food, portion) }]);
  });
}

async function getOnlineFood(source: OnlineSource, sourceId: string) {
  const food = source === "USDA" ? await getUsdaFood(sourceId) : await findOffBarcode(sourceId);
  if (!food) throw new UserError("That product is no longer listed. Go back and add it by hand.");
  return food;
}

async function importFood(source: OnlineSource, sourceId: string, serving: number | null): Promise<DbFood> {
  const where = { source_sourceId: { source, sourceId } };
  const existing = await db.food.findUnique({ where });
  if (existing && !existing.archivedAt) return existing; // keeps my corrections
  const { servings, barcode, ...food } = await getOnlineFood(source, sourceId);
  const chosen = serving === null ? undefined : servings[serving];
  if (serving !== null && !chosen) throw new UserError("That serving size is no longer listed. Go back and pick the food again.");
  const owner = await barcodeOwner(barcode, existing?.id);
  const data = {
    ...food,
    servingSize: chosen?.size ?? null,
    servingLabel: chosen?.label ?? null,
    barcode: owner ? null : barcode,
    archivedAt: null,
    correctedAt: null,
  };
  return db.food.upsert({ where, create: data, update: data });
}

/** The saved food, other than `id`, that already uses a barcode. A deleted food gives its barcode up. */
async function barcodeOwner(barcode: string | null, id?: string) {
  if (!barcode) return null;
  await db.food.updateMany({ where: { barcode, archivedAt: { not: null }, id: { not: id } }, data: { barcode: null } });
  return db.food.findFirst({ where: { barcode, id: { not: id } } });
}

/** A new entry like an old one, using the food's current values. */
function repeat(entry: LogEntry & { food: DbFood | null }) {
  const portion = { amount: entry.amount.toNumber(), unit: entry.unit };
  if (entry.food && allowedUnits(toFood(entry.food)).includes(portion.unit)) return entryFrom(entry.food, portion);
  // Quick adds, and foods that lost this unit when they were corrected, keep the old entry's values.
  const { id: _id, day: _day, meal: _meal, food: _food, createdAt: _created, updatedAt: _updated, ...copy } = entry;
  return copy;
}

/** Logs existing entries again: one from Recent, a whole meal or a whole day. */
export async function copyEntries(input: unknown) {
  return change(schemas.copyInput, input, async ({ day, meal, copies }) => {
    const rows = await db.logEntry.findMany({ where: { id: { in: copies.map((c) => c.from) } }, include: { food: true } });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const target = await dayOrToday(day);
    const now = Date.now();
    await insertEntries(
      copies.map(({ id, from }, i) => {
        const entry = byId.get(from);
        if (!entry) throw new UserError("Something you're copying was just deleted. Close this and try again.");
        return { ...repeat(entry), id, day: target, meal: meal ?? entry.meal, createdAt: new Date(now + i) }; // keeps the order
      }),
    );
  });
}

export async function deleteEntries(input: unknown) {
  return change(schemas.ids, input, async (ids) => {
    await db.logEntry.deleteMany({ where: { id: { in: ids } } });
  });
}

export async function saveMeal(input: unknown) {
  return change(schemas.saveMealInput, input, async ({ name, entryIds }) => {
    const entries = await db.logEntry.findMany({ where: { id: { in: entryIds } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    if (entries.length !== entryIds.length) throw new UserError("Something in this meal was just deleted. Close this and try again.");
    const items = entries.map((entry, position) => ({
      position,
      foodId: entry.foodId,
      name: entry.name,
      amount: entry.amount,
      unit: entry.unit,
      ...(entry.foodId ? {} : toNutrition(entry)),
    }));
    await db.savedMeal.create({ data: { name, items: { create: items } } });
  });
}

/** Here each copy's `from` is an item of the saved meal. */
export async function logSavedMeal(input: unknown) {
  return change(schemas.logSavedMealInput, input, async ({ day, meal, mealId, copies }) => {
    const rows = await db.savedMealItem.findMany({ where: { mealId }, include: { food: true } });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const target = await dayOrToday(day);
    const now = Date.now();
    await insertEntries(
      copies.map(({ id, from }, i) => {
        const item = byId.get(from);
        if (!item) throw new UserError("That saved meal just changed. Close this and try again.");
        const portion = { amount: item.amount.toNumber(), unit: item.unit };
        if (item.food && !allowedUnits(toFood(item.food)).includes(item.unit)) {
          throw new UserError(`${item.food.name} can't be logged in the unit this meal uses, because the food was changed. Remove it from the meal first.`);
        }
        const values = item.food ? entryFrom(item.food, portion) : { name: item.name, source: "MANUAL" as const, ...portion, ...toNutrition(item) };
        return { ...values, id, day: target, meal, createdAt: new Date(now + i) };
      }),
    );
  });
}

export async function updateMeal(input: unknown) {
  return change(schemas.updateMealInput, input, async ({ id, name, keep }) => {
    await db.$transaction([
      db.savedMealItem.deleteMany({ where: { mealId: id, id: { notIn: keep } } }),
      db.savedMeal.update({ where: { id }, data: { name } }),
    ]);
  });
}

export async function deleteMeal(input: unknown) {
  return change(schemas.entryInput.shape.id, input, async (id) => {
    await db.savedMeal.deleteMany({ where: { id } });
  });
}

export async function setFavorite(input: unknown) {
  return change(schemas.favoriteInput, input, async ({ id, isFavorite }) => {
    await db.food.update({ where: { id }, data: { isFavorite } });
  });
}

export async function quickAdd(input: unknown) {
  return change(schemas.quickAddInput, input, async ({ day, name, ...entry }) => {
    await db.logEntry.createMany({
      skipDuplicates: true,
      data: { ...entry, name: name || QUICK_ADD_NAME, day: await dayOrToday(day), source: "MANUAL" },
    });
  });
}

export async function editPortion(input: unknown) {
  return change(schemas.editPortionInput, input, async ({ id, meal, amount, unit }) => {
    const row = await db.logEntry.findUnique({ where: { id } });
    if (!row?.basis) throw new UserError("That entry no longer exists.");
    const entry = toEntry(row);
    // Uses the values copied when it was logged, not the food's current ones.
    const portion = portionOf(entry.base, { basis: row.basis, servingSize: entry.servingSize }, { amount, unit });
    await db.logEntry.update({ where: { id }, data: { meal, ...portion } });
  });
}

export async function editQuickAdd(input: unknown) {
  return change(schemas.editQuickAddInput, input, async ({ id, ...data }) => {
    const { count } = await db.logEntry.updateMany({ where: { id, basis: null }, data });
    if (!count) throw new UserError("That entry no longer exists.");
  });
}

export async function restoreEntry(input: unknown) {
  return change(schemas.entryInput, input, async ({ base: baseValues, day, ...entry }) => {
    await db.logEntry.createMany({
      skipDuplicates: true,
      data: { ...entry, day: toDbDate(day), ...base(baseValues) },
    });
  });
}

async function foodData({ per, servingUnit, servingSize, name, brand, barcode, servingLabel, ...values }: ReturnType<typeof schemas.foodInput.parse>, id?: string) {
  const owner = await barcodeOwner(barcode, id);
  if (owner) throw new UserError(`${owner.name} already has this barcode.`);
  const stored = toStored(values, per, { size: servingSize, unit: servingUnit });
  return { name, brand, barcode, servingLabel, basis: stored.basis, servingSize: stored.servingSize, ...stored.values };
}

export async function createFood(input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (food) =>
    toFood(await db.food.create({ data: { ...(await foodData(food)), source: "MANUAL" } })),
  );
}

export async function updateFood(id: string, input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (food) => {
    const where = { id: schemas.entryInput.shape.id.parse(id) };
    return toFood(await db.food.update({ where, data: { ...(await foodData(food, where.id)), correctedAt: new Date() } }));
  });
}

export async function setFoodArchived(input: unknown, archived: boolean) {
  return change(schemas.entryInput.shape.id, input, async (id) => {
    await db.food.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  });
}

export async function saveWeek(input: unknown) {
  return change(schemas.weekInput, input, async (week) => {
    const effectiveFrom = toDbDate(await getToday());
    const days = { create: week.map((targets, weekday) => ({ weekday, ...targets })) };
    // Saving twice in one day replaces today's plan. Older plans are never touched.
    await db.$transaction([
      db.targetPlan.deleteMany({ where: { effectiveFrom } }),
      db.targetPlan.create({ data: { effectiveFrom, days } }),
    ]);
  });
}

export async function saveOverride(input: unknown) {
  return change(schemas.overrideInput, input, async ({ day, targets }) => {
    if (day < (await getToday())) throw new UserError("Targets for past days can't be changed.");
    const where = { day: toDbDate(day) };
    if (targets) await db.targetOverride.upsert({ where, create: { ...where, ...targets }, update: targets });
    else await db.targetOverride.deleteMany({ where });
  });
}

export async function saveTimezone(input: unknown) {
  return change(schemas.timezoneInput, input, async (timezone) => {
    await db.settings.upsert({ where: { id: 1 }, create: { timezone }, update: { timezone } });
  });
}

export async function signIn(_: string | null, form: FormData): Promise<string | null> {
  const passcode = form.get("passcode");
  if (typeof passcode !== "string" || !passcode || passcode.length > 200) return "Enter your passcode.";
  if (!parsePasscodeHash(env.passcodeHash)) return "PASSCODE_HASH on the server isn't valid. The server log says why.";
  const list = await headers();
  // Railway sets X-Real-IP to the visitor's address.
  const address = list.get("x-real-ip") ?? list.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
  const key = addressKey(address, env.sessionSecret);
  const lockedUntil = await registerAttempt(db, key);
  if (lockedUntil) {
    const minutes = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000));
    return `Too many tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
  }
  if (!verifyPasscode(passcode, env.passcodeHash)) return "That passcode isn't right.";
  await clearAttempts(db, key);
  await startSession();
  redirect("/");
}

export async function signOut() {
  await endSession();
  redirect("/login");
}
