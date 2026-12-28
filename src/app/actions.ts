"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodType } from "zod";
import type { LogEntry, Prisma } from "@/generated/prisma/client";
import { endSession, requireAuth, startSession } from "@/lib/auth";
import { type CountUnit, labelUnits, unitName } from "@/lib/count-units";
import { type DbFood, type Food, getToday, toEntry, toFood, toNutrition, toPortion, withUnits } from "@/lib/data";
import { type Day, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { findUnit, type FoodPortion, measureOf, startingPortion } from "@/lib/food-portion";
import { LookupError } from "@/lib/lookup";
import { type Basis, type Measure, type Nutrition, nutritionFor, type Portion, allowedUnits, toStored } from "@/lib/nutrition";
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

/** Saves a new count unit to a food if the portion comes with one, then names it as the one being counted. */
async function readPortion(row: DbFood, { newUnit, ...portion }: schemas.PortionInput): Promise<{ row: DbFood; portion: FoodPortion }> {
  if (!newUnit || portion.unit !== "SERVING") return { row, portion };
  if (row.basis === "PER_SERVING") throw new UserError("Add a weight to this food before adding count units by weight.");
  const existing = findUnit(toFood(row).units, newUnit.name);
  if (existing && existing.size !== newUnit.size) throw new UserError(`This food already has "${existing.name}". Pick it from the list, or use another name.`);
  if (!existing) {
    const position = Math.max(-1, ...row.units.map((u) => u.position)) + 1;
    row.units.push(await db.foodUnit.create({ data: { ...newUnit, foodId: row.id, position } }));
  }
  return { row, portion: { ...portion, count: existing?.name ?? newUnit.name } };
}

/** Everything a new entry copies from a food. */
function entryFrom(row: DbFood, portion: FoodPortion) {
  const food = toFood(row);
  const { name, brand } = food;
  const { basis, servingSize, servingLabel } = measureOf(food, portion.unit === "SERVING" ? portion.count : null);
  if (portion.unit === "SERVING" && servingSize === null) throw new UserError("That count unit was changed. Go back and pick the food again.");
  return {
    foodId: row.id,
    name,
    brand,
    source: row.source,
    ...portionOf(food, { basis, servingSize }, portion),
    basis,
    ...base(toNutrition(row)),
    servingSize,
    servingLabel,
    foodUnitId: findUnit(food.units, servingLabel)?.id ?? null,
  };
}

// Entry ids come from the phone, so sending the same tap twice changes nothing.
const insertEntries = (data: Prisma.LogEntryCreateManyInput[]) => db.logEntry.createMany({ skipDuplicates: true, data });

export async function logFood(input: unknown) {
  return change(schemas.logFoodInput, input, async ({ id, day, meal, foodId, ...portion }) => {
    const food = await db.food.findUnique({ where: { id: foodId }, include: withUnits });
    if (!food) throw new UserError("That food no longer exists.");
    const read = await readPortion(food, portion);
    await insertEntries([{ id, day: await dayOrToday(day), meal, ...entryFrom(read.row, read.portion) }]);
  });
}

/** Logs a food found online, saving it to my foods the first time. */
export async function logOnline(input: unknown) {
  return change(schemas.logOnlineInput, input, async ({ id, day, meal, source, sourceId, ...portion }) => {
    const { row, portion: read } = await readPortion(await importFood(source, sourceId), portion);
    await insertEntries([{ id, day: await dayOrToday(day), meal, ...entryFrom(row, read) }]);
  });
}

async function getOnlineFood(source: OnlineSource, sourceId: string) {
  const food = source === "USDA" ? await getUsdaFood(sourceId) : await findOffBarcode(sourceId);
  if (!food) throw new UserError("That product is no longer listed. Go back and add it by hand.");
  return food;
}

async function importFood(source: OnlineSource, sourceId: string): Promise<DbFood> {
  const where = { source_sourceId: { source, sourceId } };
  const existing = await db.food.findUnique({ where, include: withUnits });
  if (existing && !existing.archivedAt) return existing; // keeps my corrections
  const { units, barcode, ...food } = await getOnlineFood(source, sourceId);
  const owner = await barcodeOwner(barcode, existing?.id);
  const data = {
    ...food,
    ...firstServing(food.basis, units),
    unitsLoadedAt: new Date(),
    barcode: owner ? null : barcode,
    archivedAt: null,
    correctedAt: null,
  };
  const saved = await db.food.upsert({ where, create: data, update: data });
  await addUnits(saved.id, existing?.units ?? [], units);
  return db.food.findUniqueOrThrow({ where, include: withUnits });
}

/** The version of the app before count units reads these two columns, so they stay right in case of a rollback. */
const firstServing = (basis: Basis, [first]: { name: string; size: number }[]) => ({
  servingSize: basis === "PER_SERVING" ? null : (first?.size ?? null),
  servingLabel: first?.name ?? null,
});

/** Adds the units a food doesn't have yet, by name or by size, after its own. */
async function addUnits(foodId: string, own: { name: string; size: Prisma.Decimal; position: number }[], units: CountUnit[]) {
  const next = Math.max(-1, ...own.map((u) => u.position)) + 1;
  const missing = units.filter((u) => !findUnit(own, u.name) && !own.some((o) => o.size.toNumber() === u.size));
  await db.foodUnit.createMany({ skipDuplicates: true, data: missing.map((unit, i) => ({ ...unit, foodId, position: next + i })) });
}

/** Looks up the rest of the count units for a food saved before it could have more than one. */
export async function loadUnits(input: unknown) {
  return change(schemas.entryInput.shape.id, input, async (id) => {
    const food = await db.food.findUnique({ where: { id }, include: withUnits });
    if (!food || food.unitsLoadedAt) return;
    const label = food.servingSize === null ? [] : labelUnits(food.servingLabel, food.servingSize.toNumber());
    const units = food.source === "USDA" && food.sourceId ? (await getUsdaFood(food.sourceId)).units : label;
    // A food I corrected to another basis keeps only its own units.
    const fits = food.basis !== "PER_SERVING" && (food.source !== "USDA" || food.correctedAt === null || food.basis === "PER_100G");
    if (fits) await addUnits(id, food.units, units);
    await db.food.update({ where: { id }, data: { unitsLoadedAt: new Date() } });
  });
}

/** The saved food, other than `id`, that already uses a barcode. A deleted food gives its barcode up. */
async function barcodeOwner(barcode: string | null, id?: string) {
  if (!barcode) return null;
  await db.food.updateMany({ where: { barcode, archivedAt: { not: null }, id: { not: id } }, data: { barcode: null } });
  return db.food.findFirst({ where: { barcode, id: { not: id } } });
}

/** A new entry like an old one, using the food's current values. */
function repeat(entry: LogEntry & { food: DbFood | null }) {
  const food = entry.food && toFood(entry.food);
  const portion = food && toPortion(food, entry);
  if (entry.food && portion && startingPortion(food, portion) === portion) return entryFrom(entry.food, portion);
  // Quick adds, and foods that lost this unit when they were corrected, keep the old entry's values.
  const { id: _id, day: _day, meal: _meal, food: _food, createdAt: _created, updatedAt: _updated, ...copy } = entry;
  return copy;
}

/** Logs existing entries again: one from Recent, a whole meal or a whole day. */
export async function copyEntries(input: unknown) {
  return change(schemas.copyInput, input, async ({ day, meal, copies }) => {
    const rows = await db.logEntry.findMany({ where: { id: { in: copies.map((c) => c.from) } }, include: { food: { include: withUnits } } });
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
      foodUnitId: entry.foodUnitId,
      ...(entry.foodId ? {} : toNutrition(entry)),
    }));
    await db.savedMeal.create({ data: { name, items: { create: items } } });
  });
}

/** Here each copy's `from` is an item of the saved meal. */
export async function logSavedMeal(input: unknown) {
  return change(schemas.logSavedMealInput, input, async ({ day, meal, mealId, copies }) => {
    const rows = await db.savedMealItem.findMany({ where: { mealId }, include: { food: { include: withUnits } } });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const target = await dayOrToday(day);
    const now = Date.now();
    await insertEntries(
      copies.map(({ id, from }, i) => {
        const item = byId.get(from);
        if (!item) throw new UserError("That saved meal just changed. Close this and try again.");
        const food = item.food && toFood(item.food);
        const portion = food && toPortion(food, item);
        if (item.food && portion && startingPortion(food, portion) !== portion) {
          throw new UserError(`${item.food.name} can't be logged in the unit this meal uses, because the food was changed. Open the meal and set its portion again.`);
        }
        const values = item.food && portion ? entryFrom(item.food, portion) : { name: item.name, source: "MANUAL" as const, amount: item.amount, unit: item.unit, ...toNutrition(item) };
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

/** Changes how much of a food a saved meal has. */
export async function editMealItem(input: unknown) {
  return change(schemas.editMealItemInput, input, async ({ id, ...input }) => {
    const item = await db.savedMealItem.findUnique({ where: { id }, include: { food: { include: withUnits } } });
    if (!item?.food) throw new UserError("That saved meal just changed. Close this and try again.");
    const { row, portion } = await readPortion(item.food, input);
    const { amount, unit, foodUnitId } = entryFrom(row, portion);
    await db.savedMealItem.update({ where: { id }, data: { amount, unit, foodUnitId } });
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
  return change(schemas.editPortionInput, input, async ({ id, meal, ...input }) => {
    const row = await db.logEntry.findUnique({ where: { id }, include: { food: { include: withUnits } } });
    if (!row?.basis) throw new UserError("That entry no longer exists.");
    const entry = toEntry(row);
    // Uses the values copied when it was logged, not the food's current ones. The same goes for the unit it was counted in.
    let counted = { servingSize: entry.servingSize, servingLabel: entry.servingLabel, foodUnitId: entry.foodUnitId };
    const isOwnUnit = !input.newUnit && (entry.servingSize !== null || row.basis === "PER_SERVING") && input.count === unitName(entry.servingLabel);
    if (input.unit === "SERVING" && !isOwnUnit) {
      if (!row.food || row.food.basis !== row.basis) throw new UserError("That count unit can't be used for this entry, because the food was changed.");
      const { row: food, portion } = await readPortion(row.food, input);
      const { servingSize, servingLabel, foodUnitId } = entryFrom(food, portion);
      counted = { servingSize, servingLabel, foodUnitId };
    }
    const portion = portionOf(entry.base, { basis: row.basis, servingSize: counted.servingSize }, input);
    await db.logEntry.update({ where: { id }, data: { meal, ...portion, ...counted } });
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

type FoodValues = ReturnType<typeof schemas.foodInput.parse>;

/** Turns the food form into what gets stored: the food itself, and its count units in order. */
async function readFood({ per, sizeUnit, units: rows, name, brand, barcode, ...values }: FoodValues, id?: string) {
  const owner = await barcodeOwner(barcode, id);
  if (owner) throw new UserError(`${owner.name} already has this barcode.`);
  const size = per === "SERVING" ? (rows[0]?.size ?? null) : null;
  const stored = toStored(values, per, { size, unit: sizeUnit });

  const filled = rows.filter((row, i) => row.id || row.name || row.size !== null || (i === 0 && per === "SERVING"));
  const units = filled.flatMap((row, i): (CountUnit & { id: string | null })[] => {
    const first = row === rows[0];
    const unitSize = stored.basis === "PER_SERVING" && first ? 1 : row.size;
    if (unitSize === null) throw new UserError(row.name ? `Enter what 1 ${unitName(row.name)} weighs, or clear its name.` : "Enter what 1 of each count unit weighs.");
    if (!row.name && !first) throw new UserError("Name each count unit.");
    // A new "6 cookies" also makes "cookie", unless I listed it myself.
    const [unit, piece] = labelUnits(row.name, unitSize);
    const extra = row.id || !piece || filled.some((r) => findUnit([piece], unitName(r.name))) ? [] : [{ ...piece, id: null }];
    return [{ ...unit, id: row.id }, ...(i === 0 ? extra : [])];
  });
  const repeated = units.find((unit, i) => findUnit(units.slice(0, i), unit.name));
  if (repeated) throw new UserError(`"${repeated.name}" is listed twice. Give each count unit its own name.`);
  return { food: { name, brand, barcode, basis: stored.basis, ...stored.values, ...firstServing(stored.basis, units) }, units };
}

export async function createFood(input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (values) => {
    const { food, units } = await readFood(values);
    const create = units.map(({ id: _id, ...unit }, position) => ({ ...unit, position }));
    return toFood(await db.food.create({ data: { ...food, source: "MANUAL", unitsLoadedAt: new Date(), units: { create } }, include: withUnits }));
  });
}

export async function updateFood(id: string, input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (values) => {
    const where = { id: schemas.entryInput.shape.id.parse(id) };
    const { food, units } = await readFood(values, where.id);
    return db.$transaction(async (tx) => {
      const old = await tx.foodUnit.findMany({ where: { foodId: where.id } });
      const byId = new Map(old.map((u) => [u.id, u]));
      const kept = units.filter((u) => u.id && byId.has(u.id));
      if (kept.length < old.length) throw new UserError("This food's count units just changed. Close this and open the food again.");
      // Names are unique per food, so they step aside first in case two were swapped.
      for (const u of kept) await tx.foodUnit.update({ where: { id: u.id! }, data: { name: u.id! } });
      for (const { id, name, size } of kept) {
        const before = byId.get(id!)!;
        const isEstimate = before.isEstimate && before.size.toNumber() === size;
        await tx.foodUnit.update({ where: { id: id! }, data: { name, size, isEstimate } });
      }
      const next = Math.max(-1, ...old.map((u) => u.position)) + 1;
      const added = units.filter((u) => !u.id);
      await tx.foodUnit.createMany({ data: added.map(({ id: _id, ...unit }, i) => ({ ...unit, foodId: where.id, position: next + i })) });
      return toFood(await tx.food.update({ where, data: { ...food, correctedAt: new Date() }, include: withUnits }));
    });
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
