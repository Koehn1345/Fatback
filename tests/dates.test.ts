import { describe, expect, it } from "vitest";
import { addDays, fromDbDate, isDay, localDay, mealAt, toDbDate, weekdayOf } from "@/lib/dates";

const LA = "America/Los_Angeles";
const at = (iso: string) => new Date(iso);

describe("day boundaries", () => {
  it("changes day at local midnight, not UTC midnight", () => {
    expect(localDay(LA, at("2026-12-28T07:59:59Z"))).toBe("2026-12-27");
    expect(localDay(LA, at("2026-12-28T08:00:00Z"))).toBe("2026-12-28");
    expect(localDay("Asia/Tokyo", at("2026-12-27T15:00:00Z"))).toBe("2026-12-28");
  });

  it("follows daylight saving time", () => {
    expect(localDay(LA, at("2026-03-08T07:59:00Z"))).toBe("2026-03-07"); // PST, UTC-8
    expect(localDay(LA, at("2026-03-09T06:59:00Z"))).toBe("2026-03-08"); // PDT, UTC-7
    expect(localDay(LA, at("2026-03-09T07:00:00Z"))).toBe("2026-03-09");
    expect(localDay(LA, at("2026-11-02T07:59:00Z"))).toBe("2026-11-01"); // back to PST
  });

  it("steps by calendar day across DST, months and leap years", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("survives the trip to a DATE column", () => {
    expect(fromDbDate(toDbDate("2026-12-27"))).toBe("2026-12-27");
    expect(weekdayOf("2026-12-27")).toBe(0);
  });

  it("rejects dates that don't exist", () => {
    expect(isDay("2026-12-27")).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "12/27/2026", "", null]) expect(isDay(bad)).toBe(false);
  });
});

describe("meal by time of day", () => {
  it.each([
    ["00:30", "BREAKFAST"],
    ["10:29", "BREAKFAST"],
    ["10:30", "LUNCH"],
    ["14:59", "LUNCH"],
    ["15:00", "SNACKS"],
    ["17:00", "DINNER"],
    ["21:00", "SNACKS"],
  ])("%s is %s", (time, meal) => {
    expect(mealAt(LA, at(`2026-12-27T${time}:00-08:00`))).toBe(meal);
  });
});
