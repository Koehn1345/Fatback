"use client";

import { useState } from "react";
import { createFood, updateFood } from "@/app/actions";
import type { Food } from "@/lib/data";
import { nutritionFor, round } from "@/lib/nutrition";
import { parseAmount } from "@/lib/parse";
import type { FoodInput } from "@/lib/schemas";
import { Choice, FormError, NumberField, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { useAction } from "./toast";

type Per = FoodInput["per"];
type SizeUnit = FoodInput["servingUnit"];

export function FoodForm({ food, initialName = "", onSaved }: { food?: Food; initialName?: string; onSaved: (food: Food) => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const hasServing = !food || food.basis === "PER_SERVING" || food.servingSize !== null;
  const [per, setPer] = useState<Per>(hasServing ? "SERVING" : food.basis === "PER_100G" ? "100G" : "100ML");
  const [name, setName] = useState(food?.name ?? initialName);
  const [brand, setBrand] = useState(food?.brand ?? "");
  const [servingLabel, setServingLabel] = useState(food?.servingLabel ?? "");
  const [servingSize, setServingSize] = useState(food?.servingSize ? String(round(food.servingSize)) : "");
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>(food?.basis === "PER_100ML" ? "ML" : "G");
  const [values, setValues] = useState(() =>
    nutritionText(food ? (hasServing ? nutritionFor(food, food, { amount: 1, unit: "SERVING" }) : food) : null),
  );
  const servingUnit = per === "100G" ? "G" : per === "100ML" ? "ML" : sizeUnit;

  function save(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const read = readNutrition(values);
    const size = parseAmount(servingSize);
    if ("error" in read) return setError(read.error);
    if (size === undefined) return setError("Serving size needs to be a number.");
    const input: FoodInput = { name, brand, per, servingLabel, servingSize: size, servingUnit, ...read.values };
    run(() => (food ? updateFood(food.id, input) : createFood(input)), onSaved, setError);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4 pb-2">
      <TextField label="Name" value={name} onChange={setName} autoComplete="off" autoFocus={!food} />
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
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save food"}
      </button>
    </form>
  );
}
