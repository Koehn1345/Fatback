"use client";

import { useState } from "react";
import { deleteMeal, updateMeal } from "@/app/actions";
import type { SavedMeal } from "@/lib/data";
import { kcal, portionLabel } from "@/lib/format";
import { FormError, TextField, useError } from "./fields";
import { IconButton } from "./sheet";
import { useAction } from "./toast";

/** Renames a saved meal, takes items out of it or deletes it. */
export function SavedMealEditor({ meal, onDone }: { meal: SavedMeal; onDone: () => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [name, setName] = useState(meal.name);
  const [items, setItems] = useState(meal.items);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== meal.name || items.length !== meal.items.length;

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => updateMeal({ id: meal.id, name, keep: items.map((i) => i.id) }), onDone, setError);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 border-t border-line pt-4">
      <TextField label="Meal name" value={name} onChange={setName} autoComplete="off" />
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex items-center">
            <span className="min-w-0 flex-1 py-2">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-sm text-muted">
                {[kcal(item.calories), item.isFood ? portionLabel(item, item.servingLabel) : "Quick add"].join(" · ")}
              </span>
            </span>
            {items.length > 1 && <IconButton label={`Remove ${item.name}`} icon="M6 6l12 12M18 6L6 18" onClick={() => setItems(items.filter((i) => i !== item))} />}
          </li>
        ))}
      </ul>
      <FormError>{error}</FormError>
      {changed && (
        <button className="btn-quiet" disabled={pending || !name.trim()}>
          Save changes
        </button>
      )}
      <button type="button" className="btn text-over" disabled={pending} onClick={() => (confirming ? run(() => deleteMeal(meal.id), onDone, setError) : setConfirming(true))}>
        {confirming ? "Tap again to delete this meal" : "Delete saved meal"}
      </button>
    </form>
  );
}
