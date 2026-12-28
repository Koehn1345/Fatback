"use client";

import { useState } from "react";
import type { MyFood } from "@/lib/data";
import { formatDay } from "@/lib/dates";
import { kcal, MEAL_LABEL, portionLabel } from "@/lib/format";
import type { Entry } from "@/lib/schemas";
import { EntrySheet } from "./entry-sheet";

/** Older entries that may only be 100 g because the app used to suggest it. */
export function HundredGramEntries({ entries, foods }: { entries: Entry[]; foods: MyFood[] }) {
  const [open, setOpen] = useState<Entry | null>(null);
  return (
    <section className="card mt-4">
      <div className="p-4 pb-2">
        <h2 className="font-bold">Logged at exactly 100 g</h2>
        <p className="mt-1 text-sm text-muted">Check that these were really 100 g. Tap one to change it. If it&apos;s right, leave it as it is.</p>
      </div>
      <ul className="divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button onClick={() => setOpen(entry)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{entry.name}</span>
                <span className="block truncate text-sm text-muted">
                  {[formatDay(entry.day, { month: "short", day: "numeric" }), MEAL_LABEL[entry.meal], portionLabel(entry, entry)].join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-muted tabular-nums">{kcal(entry.calories)}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <EntrySheet entry={open} food={foods.find((f) => f.id === open.foodId) ?? null} onClose={() => setOpen(null)} />}
    </section>
  );
}
