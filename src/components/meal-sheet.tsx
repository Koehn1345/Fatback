"use client";

import { useState } from "react";
import { copyEntries, deleteEntries, saveMeal } from "@/app/actions";
import { addDays, type Day, formatDay, isDay, type Meal } from "@/lib/dates";
import { MEAL_LABEL } from "@/lib/format";
import type { Entry } from "@/lib/schemas";
import { copiesOf } from "./copies";
import { FormError, MealChoice, TextField, useError } from "./fields";
import { Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

/** Copies a logged meal to another day or meal, or saves it to log again later. */
export function MealSheet({ meal, entries, day, today, onClose }: { meal: Meal; entries: Entry[]; day: Day; today: Day; onClose: () => void }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [toDay, setToDay] = useState(day === today ? addDays(today, 1) : today);
  const [toMeal, setToMeal] = useState(meal);
  const [name, setName] = useState("");
  const dayName = toDay === today ? "today" : isDay(toDay) ? formatDay(toDay, { weekday: "short", month: "short", day: "numeric" }) : "";

  function copy() {
    if (!isDay(toDay)) return setError("Pick a date to copy to.");
    const copies = copiesOf(entries);
    run(() => copyEntries({ day: toDay, meal: toMeal, copies }), () => {
      onClose();
      toast({ message: `Copied to ${MEAL_LABEL[toMeal].toLowerCase()}, ${dayName}`, undo: () => deleteEntries(copies.map((c) => c.id)) });
    }, setError);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => saveMeal({ name, entryIds: entries.map((entry) => entry.id) }), () => {
      onClose();
      toast({ message: `Saved ${name.trim()}. Find it under Add > Meals.` });
    }, setError);
  }

  return (
    <Sheet title={MEAL_LABEL[meal]} onClose={onClose}>
      <FormError>{error}</FormError>
      <section className="flex flex-col gap-3">
        <h3 className="font-bold">Copy this meal</h3>
        <TextField label="To" type="date" value={toDay} onChange={setToDay} />
        <MealChoice value={toMeal} onChange={setToMeal} />
        <button className="btn-primary" disabled={pending} onClick={copy}>
          Copy to {MEAL_LABEL[toMeal].toLowerCase()}
          {dayName && `, ${dayName}`}
        </button>
      </section>
      <form onSubmit={save} className="mt-6 flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="font-bold">Save it to log again</h3>
        <TextField label="Meal name" value={name} onChange={setName} autoComplete="off" />
        <button className="btn-quiet" disabled={pending || !name.trim()}>
          Save meal
        </button>
      </form>
    </Sheet>
  );
}
