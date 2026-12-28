"use client";

import { useState } from "react";
import { createFood, updateFood } from "@/app/actions";
import type { Food } from "@/lib/data";
import { nutritionFor, round } from "@/lib/nutrition";
import { displayBarcode } from "@/lib/barcode";
import { parseAmount } from "@/lib/parse";
import type { FoodInput } from "@/lib/schemas";
import { Choice, FormError, NumberField, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { useAction } from "./toast";

type Per = FoodInput["per"];
type SizeUnit = FoodInput["servingUnit"];

/** What the form starts with. */
export type FoodDraft = Omit<Food, "id" | "isFavorite" | "usdaId">;

/** Edits `food`, or creates a new one starting from `draft`. */
export function FoodForm({ food, draft, initialName = "", initialBarcode = "", onSaved }: { food?: Food; draft?: FoodDraft; initialName?: string; initialBarcode?: string; onSaved: (food: Food) => void }) {
  const start = food ?? draft;
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const hasServing = !start || start.basis === "PER_SERVING" || start.servingSize !== null;
  const [per, setPer] = useState<Per>(hasServing ? "SERVING" : start.basis === "PER_100G" ? "100G" : "100ML");
  const [name, setName] = useState(start?.name ?? initialName);
  const [brand, setBrand] = useState(start?.brand ?? "");
  const [barcode, setBarcode] = useState(displayBarcode(start?.barcode ?? initialBarcode));
  const [servingLabel, setServingLabel] = useState(start?.servingLabel ?? "");
  const [servingSize, setServingSize] = useState(start?.servingSize ? String(round(start.servingSize)) : "");
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>(start?.basis === "PER_100ML" ? "ML" : "G");
  const [values, setValues] = useState(() =>
    nutritionText(start ? (hasServing ? nutritionFor(start, start, { amount: 1, unit: "SERVING" }) : start) : null),
  );
  const servingUnit = per === "100G" ? "G" : per === "100ML" ? "ML" : sizeUnit;

  function save(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const read = readNutrition(values);
    const size = parseAmount(servingSize);
    if ("error" in read) return setError(read.error);
    if (size === undefined) return setError("Serving size needs to be a number.");
    const input: FoodInput = { name, brand, barcode, per, servingLabel, servingSize: size, servingUnit, ...read.values };
    run(() => (food ? updateFood(food.id, input) : createFood(input)), onSaved, setError);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4 pb-2">
      <TextField label="Name" value={name} onChange={setName} autoComplete="off" autoFocus={!start?.name} />
      <TextField label="Brand (optional)" value={brand} onChange={setBrand} autoComplete="off" />
      <div>
        <p className="mb-1 text-sm font-medium">Nutrition below is for</p>
        <Choice<Per>
          label="Nutrition below is for"
          value={per}
          onChange={setPer}
          options={[
            { value: "SERVING", label: "1 serving" },
            { value: "100G", label: "100 g" },
            { value: "100ML", label: "100 ml" },
          ]}
        />
      </div>
      <NutritionFields value={values} onChange={setValues} />
      <p className="-mt-2 text-sm text-muted">Leave a value blank if you don't know it.</p>
      <TextField label="Serving name (optional)" placeholder="1 slice" value={servingLabel} onChange={setServingLabel} autoComplete="off" />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <NumberField label={`Serving size (${servingUnit === "G" ? "g" : "ml"}, optional)`} value={servingSize} onChange={setServingSize} />
        </div>
        {per === "SERVING" && (
          <div className="w-32">
            <Choice<SizeUnit> label="Serving size unit" value={sizeUnit} onChange={setSizeUnit} options={[{ value: "G", label: "g" }, { value: "ML", label: "ml" }]} />
          </div>
        )}
      </div>
      {per === "SERVING" && servingSize.trim() === "" && (
        <p className="-mt-2 text-sm text-muted">Without a size, you can log this food by serving but not by weight.</p>
      )}
      <TextField label="Barcode (optional)" inputMode="numeric" value={barcode} onChange={setBarcode} autoComplete="off" />
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save food"}
      </button>
    </form>
  );
}
