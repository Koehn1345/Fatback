"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodType } from "zod";
import { endSession, requireAuth, startSession } from "@/lib/auth";
import { type Food, getToday, toEntry, toFood, toNutrition } from "@/lib/data";
import { type Day, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { type Measure, type Nutrition, nutritionFor, type Portion, allowedUnits, toStored } from "@/lib/nutrition";
import { parsePasscodeHash, verifyPasscode } from "@/lib/passcode.mjs";
import * as schemas from "@/lib/schemas";
import { addressKey, clearAttempts, registerAttempt } from "@/lib/throttle";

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
    if (error instanceof UserError) return { ok: false, error: error.message };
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

export async function logFood(input: unknown) {
  return change(schemas.logFoodInput, input, async ({ id, day, meal, foodId, amount, unit }) => {
    const row = await db.food.findUnique({ where: { id: foodId } });
    if (!row) throw new UserError("That food no longer exists.");
    const food = toFood(row);
    const { basis, servingSize, servingLabel, name, brand } = food;
    // The id comes from the phone, so sending the same tap twice changes nothing.
    await db.logEntry.createMany({
      skipDuplicates: true,
      data: {
        id,
        day: await dayOrToday(day),
        meal,
        foodId,
        name,
        brand,
        source: row.source,
        ...portionOf(food, food, { amount, unit }),
        basis,
        ...base(toNutrition(row)),
        servingSize,
        servingLabel,
      },
    });
  });
}

export async function quickAdd(input: unknown) {
  return change(schemas.quickAddInput, input, async ({ day, name, ...entry }) => {
    await db.logEntry.createMany({
      skipDuplicates: true,
      data: { ...entry, name: name || "Quick add", day: await dayOrToday(day), source: "MANUAL" },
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

export async function deleteEntry(input: unknown) {
  return change(schemas.entryInput.shape.id, input, async (id) => {
    await db.logEntry.deleteMany({ where: { id } });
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

function foodData({ per, servingUnit, servingSize, name, brand, servingLabel, ...values }: ReturnType<typeof schemas.foodInput.parse>) {
  const stored = toStored(values, per, { size: servingSize, unit: servingUnit });
  return { name, brand, servingLabel, basis: stored.basis, servingSize: stored.servingSize, ...stored.values };
}

export async function createFood(input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (food) =>
    toFood(await db.food.create({ data: { ...foodData(food), source: "MANUAL" } })),
  );
}

export async function updateFood(id: string, input: unknown): Promise<Result<Food>> {
  return change(schemas.foodInput, input, async (food) => {
    const where = { id: schemas.entryInput.shape.id.parse(id) };
    return toFood(await db.food.update({ where, data: { ...foodData(food), correctedAt: new Date() } }));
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
