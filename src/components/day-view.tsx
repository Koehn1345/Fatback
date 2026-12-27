"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Food } from "@/lib/data";
import { addDays, type Day, formatDay, mealAt, MEALS } from "@/lib/dates";
import { kcal, MEAL_LABEL, number, portionLabel } from "@/lib/format";
import { sumNutrition } from "@/lib/nutrition";
import type { Entry } from "@/lib/schemas";
import type { Targets } from "@/lib/targets";
import { AddSheet } from "./add-sheet";
import { EntrySheet } from "./entry-sheet";
import { IconButton } from "./sheet";
import { Summary } from "./summary";

type Props = {
  day: Day;
  today: Day;
  /** True when the page shows whatever today is, rather than a chosen date. */
  followsToday: boolean;
  timezone: string;
  entries: Entry[];
  targets: Targets | null;
  foods: Food[];
};

export function DayView({ day, today, followsToday, timezone, entries, targets, foods }: Props) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const go = (to: Day) => router.push(to === today ? "/" : `/?day=${to}`, { scroll: false });
  const swipe = useSwipe((direction) => go(addDays(day, direction)));
  const relative = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : day === addDays(today, 1) ? "Tomorrow" : null;

  return (
    <div {...swipe} className="min-h-[70dvh] touch-pan-y">
      <header className="mb-3 flex items-center justify-between">
        <IconButton label="Previous day" icon="M15 5l-7 7 7 7" onClick={() => go(addDays(day, -1))} />
        <div className="text-center">
          <h1 className="text-xl font-bold">{relative ?? formatDay(day, { weekday: "long" })}</h1>
          <p className="text-sm text-muted">{formatDay(day, { weekday: relative ? "short" : undefined, month: "short", day: "numeric", year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" })}</p>
        </div>
        <IconButton label="Next day" icon="M9 5l7 7-7 7" onClick={() => go(addDays(day, 1))} />
      </header>
      {day !== today && (
        <Link href="/" className="btn-quiet mb-3">
          Back to today
        </Link>
      )}

      <Summary totals={sumNutrition(entries)} targets={targets} day={day} canSetTargets={day >= today} />

      {MEALS.map((meal) => {
        const items = entries.filter((e) => e.meal === meal);
        const { calories } = sumNutrition(items);
        return (
          <section key={meal} className="mt-5">
            <h2 className="flex items-baseline justify-between px-1 font-bold">
              {MEAL_LABEL[meal]}
              {items.length > 0 && (
                <span className="text-sm font-medium text-muted tabular-nums">
                  {number(calories.value)}
                  {calories.unknown > 0 && "+"} kcal
                </span>
              )}
            </h2>
            {items.length === 0 ? (
              <p className="px-1 py-2 text-muted">Nothing logged</p>
            ) : (
              <ul className="card mt-1 divide-y divide-line">
                {items.map((entry) => (
                  <li key={entry.id}>
                    <button onClick={() => setEditing(entry)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{entry.name}</span>
                        {entry.basis && (
                          <span className="block truncate text-sm text-muted">
                            {[portionLabel(entry, entry.servingLabel), entry.brand].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-muted tabular-nums">{kcal(entry.calories)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 bg-linear-to-t from-bg from-60% px-4 pt-6 pb-3">
        <button onClick={() => setAdding(true)} className="btn-primary pointer-events-auto mx-auto min-h-16 w-full max-w-lg rounded-2xl text-lg">
          Add
        </button>
      </div>

      {adding && <AddSheet day={followsToday ? null : day} initialMeal={mealAt(timezone)} foods={foods} onClose={() => setAdding(false)} />}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Sideways swipes change the day. Edge swipes are left to the browser's back gesture. */
function useSwipe(onSwipe: (direction: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: React.TouchEvent) {
      const { clientX: x, clientY: y } = e.touches[0];
      const nearEdge = x < 24 || x > window.innerWidth - 24;
      const inSheet = (e.target as Element).closest("dialog");
      start.current = e.touches.length > 1 || nearEdge || inSheet ? null : { x, y };
    },
    onTouchEnd(e: React.TouchEvent) {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x;
      const dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
    },
    onTouchCancel() {
      start.current = null;
    },
  };
}
