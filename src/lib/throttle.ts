import { createHmac } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

export const WINDOW_MINUTES = 15;
export const MAX_PER_ADDRESS = 5;
/** Backstop for someone guessing from many addresses at once. */
export const MAX_GLOBAL = 30;
const GLOBAL = "global";

type Db = Pick<PrismaClient, "$queryRaw" | "loginThrottle">;

export const addressKey = (address: string, secret: string) =>
  createHmac("sha256", secret).update(address).digest("base64url");

/**
 * Counts one attempt and says whether it may go ahead. Counting comes before
 * checking the passcode, in one statement, so parallel guesses can't slip by.
 */
async function count(db: Db, key: string, limit: number): Promise<Date | null> {
  const [row] = await db.$queryRaw<{ lockedUntil: Date | null }[]>`
    INSERT INTO "LoginThrottle" AS t ("key", "failures", "windowStart") VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "failures" = CASE
        WHEN t."lockedUntil" > now() THEN t."failures"
        WHEN t."lockedUntil" IS NOT NULL OR t."windowStart" < now() - make_interval(mins => ${WINDOW_MINUTES}::int) THEN 1
        ELSE t."failures" + 1 END,
      "windowStart" = CASE
        WHEN t."lockedUntil" > now() THEN t."windowStart"
        WHEN t."lockedUntil" IS NOT NULL OR t."windowStart" < now() - make_interval(mins => ${WINDOW_MINUTES}::int) THEN now()
        ELSE t."windowStart" END,
      "lockedUntil" = CASE
        WHEN t."lockedUntil" > now() THEN t."lockedUntil"
        WHEN t."lockedUntil" IS NOT NULL OR t."windowStart" < now() - make_interval(mins => ${WINDOW_MINUTES}::int) THEN NULL
        WHEN t."failures" + 1 > ${limit}::int THEN now() + make_interval(mins => ${WINDOW_MINUTES}::int)
        ELSE NULL END
    RETURNING "lockedUntil"`;
  return row.lockedUntil;
}

/** Returns when to try again, or null if this attempt is allowed. */
export async function registerAttempt(db: Db, key: string): Promise<Date | null> {
  return (await count(db, key, MAX_PER_ADDRESS)) ?? (await count(db, GLOBAL, MAX_GLOBAL));
}

export async function clearAttempts(db: Db, key: string) {
  await db.loginThrottle.deleteMany({ where: { key: { in: [key, GLOBAL] } } });
}
