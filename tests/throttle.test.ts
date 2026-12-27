import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { clearAttempts, MAX_GLOBAL, MAX_PER_ADDRESS, registerAttempt } from "@/lib/throttle";

const url = process.env.TEST_DATABASE_URL;

/** Needs a migrated, disposable Postgres database. Skipped without one. */
describe.skipIf(!url)("sign-in rate limit", () => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  beforeEach(() => db.loginThrottle.deleteMany());
  afterAll(() => db.$disconnect());

  it("locks an address after the limit, even for parallel tries", async () => {
    const tries = await Promise.all(Array.from({ length: 20 }, () => registerAttempt(db, "a")));
    expect(tries.filter((locked) => locked === null)).toHaveLength(MAX_PER_ADDRESS);
    expect(await registerAttempt(db, "b")).toBeNull();
  });

  it("unlocks once the wait is over", async () => {
    for (let i = 0; i <= MAX_PER_ADDRESS; i++) await registerAttempt(db, "a");
    expect(await registerAttempt(db, "a")).toBeInstanceOf(Date);
    await db.loginThrottle.update({ where: { key: "a" }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect(await registerAttempt(db, "a")).toBeNull();
  });

  it("forgets old failures and successful sign-ins", async () => {
    for (let i = 0; i < MAX_PER_ADDRESS; i++) await registerAttempt(db, "a");
    await db.loginThrottle.update({ where: { key: "a" }, data: { windowStart: new Date(Date.now() - 16 * 60_000) } });
    expect(await registerAttempt(db, "a")).toBeNull();
    await clearAttempts(db, "a");
    expect(await db.loginThrottle.count()).toBe(0);
  });

  it("limits guesses spread over many addresses", async () => {
    const tries = await Promise.all(Array.from({ length: MAX_GLOBAL + 10 }, (_, i) => registerAttempt(db, `ip${i}`)));
    expect(tries.filter((locked) => locked === null)).toHaveLength(MAX_GLOBAL);
  });
});
