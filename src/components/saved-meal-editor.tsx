"use client";

import { useState } from "react";
import { deleteMeal, editMealItem, updateMeal } from "@/app/actions";
import type { Food, SavedMeal, SavedMealItem } from "@/lib/data";
import { startingPortion } from "@/lib/food-portion";
import { kcal, portionLabel } from "@/lib/format";
import { FormError, TextField, useError } from "./fields";
import { useAllUnits } from "./food-search";
import { PortionPicker, portionText, readPortion } from "./portion-picker";
import { IconButton } from "./sheet";
import { useAction } from "./toast";

/** Renames a saved meal, changes portions in it, takes items out of it or deletes it. */
export function SavedMealEditor({ meal, onDone }: { meal: SavedMeal; onDone: () => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [name, setName] = useState(meal.name);
  const [removed, setRemoved] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const items = meal.items.filter((i) => !removed.includes(i.id));
  const edited = items.find((i) => i.id === editing);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== meal.name || removed.length > 0;

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(() => updateMeal({ id: meal.id, name, keep: items.map((i) => i.id) }), onDone, setError);
  }

  if (edited?.food) return <ItemPortion item={edited} food={edited.food} onDone={() => setEditing(null)} />;
  return (
    <form onSubmit={save} className="flex flex-col gap-3 border-t border-line pt-4">
      <TextField label="Meal name" value={name} onChange={setName} autoComplete="off" />
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex items-center">
            <button type="button" disabled={!item.food} aria-label={`Change portion of ${item.name}`} onClick={() => setEditing(item.id)} className="min-w-0 flex-1 py-2 text-left">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-sm text-muted">{[kcal(item.calories), item.food ? portionLabel(item, item) : "Quick add"].join(" · ")}</span>
            </button>
            {items.length > 1 && <IconButton label={`Remove ${item.name}`} icon="M6 6l12 12M18 6L6 18" onClick={() => setRemoved([...removed, item.id])} />}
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

function ItemPortion({ item, food, onDone }: { item: SavedMealItem; food: Food; onDone: () => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [text, setText] = useState(() => portionText(food, startingPortion(food, item)));
  const portion = readPortion(food, text);
  useAllUnits(food);
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4">
      <h3 className="font-bold">{item.name}</h3>
      <PortionPicker values={food} food={food} estimateFor={food.brand ? null : food.name} canAdd={food.basis !== "PER_SERVING"} value={text} onChange={setText} />
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={!portion || pending} onClick={() => portion && run(() => editMealItem({ id: item.id, ...portion }), onDone, setError)}>
        Save portion
      </button>
      <button className="btn-quiet" onClick={onDone}>
        Cancel
      </button>
    </section>
  );
}
