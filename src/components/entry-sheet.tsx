"use client";

import { useState } from "react";
import { deleteEntries, editPortion, editQuickAdd, restoreEntry } from "@/app/actions";
import { unitName } from "@/lib/count-units";
import type { Food } from "@/lib/data";
import { findUnit } from "@/lib/food-portion";
import type { Entry } from "@/lib/schemas";
import { FormError, MealChoice, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { useAllUnits } from "./food-search";
import { PortionPicker, portionText, readPortion } from "./portion-picker";
import { Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

export function EntrySheet({ entry, food, onClose }: { entry: Entry; food: Food | null; onClose: () => void }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [meal, setMeal] = useState(entry.meal);
  const [name, setName] = useState(entry.name);
  const [values, setValues] = useState(() => nutritionText(entry));
  const { id, basis } = entry;
  const measured = basis && { basis, units: unitsFor(entry, food) };
  const [text, setText] = useState(() => measured && portionText(measured, { ...entry, count: entry.unit === "SERVING" ? unitName(entry.servingLabel) : null }));
  useAllUnits(food);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (measured && text) {
      const portion = readPortion(measured, text);
      if (!portion) return setError("Enter an amount more than zero, and what 1 weighs if it asks.");
      return run(() => editPortion({ id, meal, ...portion }), onClose, setError);
    }
    const read = readNutrition(values);
    if ("error" in read) return setError(read.error);
    run(() => editQuickAdd({ id, meal, name, ...read.values }), onClose, setError);
  }

  const remove = () =>
    run(() => deleteEntries([id]), () => {
      onClose();
      toast({ message: `Deleted ${entry.name}`, undo: () => restoreEntry(entry) });
    }, setError);

  return (
    <Sheet title={entry.name} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <MealChoice value={meal} onChange={setMeal} />
        {measured && text ? (
          <PortionPicker values={entry.base} food={measured} estimateFor={entry.brand ? null : entry.name} canAdd={food?.basis === basis && basis !== "PER_SERVING"} value={text} onChange={setText} />
        ) : (
          <>
            <NutritionFields value={values} onChange={setValues} />
            <TextField label="Name" value={name} onChange={setName} autoComplete="off" />
          </>
        )}
        <FormError>{error}</FormError>
        <button className="btn-primary" disabled={pending}>
          Save
        </button>
        <button type="button" className="btn text-over" disabled={pending} onClick={remove}>
          Delete
        </button>
      </form>
    </Sheet>
  );
}

/** The unit this entry was counted in, as it was then, followed by the food's other units. */
function unitsFor(entry: Entry, food: Food | null) {
  const own = entry.servingSize !== null || entry.basis === "PER_SERVING" ? [{ name: unitName(entry.servingLabel), size: entry.servingSize ?? 1, isEstimate: false }] : [];
  const others = food && food.basis === entry.basis ? food.units.filter((u) => !findUnit(own, u.name)) : [];
  return [...own, ...others];
}
