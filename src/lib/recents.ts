/** What a quick add is called when it isn't given a name. */
export const QUICK_ADD_NAME = "Quick add";

const HALF_LIFE_DAYS = 7;
const DAY_MS = 86_400_000;

export type Logged = { id: string; foodId: string | null; name: string; calories: number | null; loggedAt: number };

/** The same food, or the same quick add typed again. */
const keyOf = (e: Logged) => e.foodId ?? `${e.name.toLowerCase()}|${e.calories}`;

/**
 * The latest entry for each thing eaten, recent and frequent ones first.
 * Every time it was logged counts for 1, halving each week.
 */
export function rankRecents<T extends Logged>(entries: T[], now: number): T[] {
  const groups = new Map<string, { latest: T; score: number }>();
  for (const entry of entries) {
    const score = 0.5 ** (Math.max(0, now - entry.loggedAt) / DAY_MS / HALF_LIFE_DAYS);
    const group = groups.get(keyOf(entry));
    if (!group) groups.set(keyOf(entry), { latest: entry, score });
    else {
      group.score += score;
      if (entry.loggedAt > group.latest.loggedAt) group.latest = entry;
    }
  }
  return [...groups.values()].sort((a, b) => b.score - a.score || b.latest.loggedAt - a.latest.loggedAt).map((g) => g.latest);
}
