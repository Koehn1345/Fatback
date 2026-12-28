"use client";

import { useState } from "react";
import { deleteEntries, editPortion, editQuickAdd, restoreEntry } from "@/app/actions";
import type { Entry } from "@/lib/schemas";
import { FormError, MealChoice, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { PortionPicker, portionText, readPortion } from "./portion-picker";
import { Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

export function EntrySheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [meal, setMeal] = useState(entry.meal);
  const [name, setName] = useState(entry.name);
  const [values, setValues] = useState(() => nutritionText(entry));
  const [text, setText] = useState(() => portionText(entry));
  const { id, basis, servingSize, servingLabel } = entry;

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (basis) {
      const portion = readPortion(text);
      if (!portion) return setError("Enter an amount more than zero.");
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
        {basis ? (
          <PortionPicker values={entry.base} measure={{ basis, servingSize }} servingLabel={servingLabel} value={text} onChange={setText} />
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
