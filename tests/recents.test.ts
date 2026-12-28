import { expect, it } from "vitest";
import { rankRecents } from "@/lib/recents";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 28);
const log = (id: string, foodId: string | null, daysAgo: number, name = foodId ?? "x", calories: number | null = 100) => ({ id, foodId, name, calories, loggedAt: now - daysAgo * DAY });

it("puts frequent foods first, and recent ones ahead of old ones", () => {
  const entries = [log("1", "oats", 1), log("2", "oats", 2), log("3", "oats", 3), log("4", "soup", 0), log("5", "cake", 30), log("6", "cake", 31)];
  expect(rankRecents(entries, now).map((e) => e.foodId)).toEqual(["oats", "soup", "cake"]);
});

it("lists each food once, using its latest entry", () => {
  expect(rankRecents([log("old", "oats", 5), log("new", "oats", 1), log("mid", "oats", 3)], now).map((e) => e.id)).toEqual(["new"]);
});

it("groups the same quick add but not a different one", () => {
  const entries = [log("1", null, 2, "Burrito", 900), log("2", null, 1, "burrito", 900), log("3", null, 3, "Burrito", 700)];
  expect(rankRecents(entries, now).map((e) => e.id)).toEqual(["2", "3"]);
});
