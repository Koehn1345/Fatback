/** A calendar day as YYYY-MM-DD. Never a moment in time. */
export type Day = string;

export const DEFAULT_TIMEZONE = "America/Los_Angeles";
export const MEALS = ["BREAKFAST", "LUNCH", "DINNER", "SNACKS"] as const;
export type Meal = (typeof MEALS)[number];

function localParts(timezone: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

export function localDay(timezone: string, now = new Date()): Day {
  const p = localParts(timezone, now);
  return `${p.year}-${p.month}-${p.day}`;
}

export function mealAt(timezone: string, now = new Date()): Meal {
  const p = localParts(timezone, now);
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  if (minutes < 10 * 60 + 30) return "BREAKFAST";
  if (minutes < 15 * 60) return "LUNCH";
  if (minutes < 17 * 60) return "SNACKS";
  if (minutes < 21 * 60) return "DINNER";
  return "SNACKS";
}

/** Days are stored in DATE columns, which Prisma reads as midnight UTC. */
export const toDbDate = (day: Day) => new Date(`${day}T00:00:00Z`);
export const fromDbDate = (date: Date): Day => date.toISOString().slice(0, 10);

export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toDbDate(value);
  return !Number.isNaN(date.getTime()) && fromDbDate(date) === value;
}

export function addDays(day: Day, n: number): Day {
  const date = toDbDate(day);
  date.setUTCDate(date.getUTCDate() + n);
  return fromDbDate(date);
}

/** 0 = Sunday ... 6 = Saturday */
export const weekdayOf = (day: Day) => toDbDate(day).getUTCDay();

export function formatDay(day: Day, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(toDbDate(day));
}

export function isTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
