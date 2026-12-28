"use client";

import { useState } from "react";
import { createFood, updateFood } from "@/app/actions";
import type { CountUnit } from "@/lib/count-units";
import type { Food } from "@/lib/data";
import { nutritionFor, type Nutrition, round } from "@/lib/nutrition";
import { displayBarcode } from "@/lib/barcode";
import { parseAmount } from "@/lib/parse";
import type { FoodInput } from "@/lib/schemas";
import { Choice, FormError, NumberField, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { useAction } from "./toast";

type Per = FoodInput["per"];
type SizeUnit = FoodInput["sizeUnit"];
/** A count unit being edited. `size` is null until it's typed over, so its own value can follow the label's. */
type UnitRow = { key: string; id: string | null; name: string; size: string | null; was: number | null; isEstimate: boolean };
const newRow = (): UnitRow => ({ key: crypto.randomUUID(), id: null, name: "", size: "", was: null, isEstimate: false });

/** What the form starts with. */
export type FoodDraft = Pick<Food, "name" | "brand" | "barcode" | "basis" | keyof Nutrition> & { units: (CountUnit & { id?: string })[] };

/** Edits `food`, or creates a new one starting from `draft`. */
export function FoodForm({ food, draft, initialName = "", initialBarcode = "", onSaved }: { food?: Food; draft?: FoodDraft; initialName?: string; initialBarcode?: string; onSaved: (food: Food) => void }) {
  const start: FoodDraft | undefined = food ?? draft;
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const first = start?.units[0];
  // Label values belong to the serving. Others open per 100 g, so correcting what an egg weighs doesn't change what 100 g of egg has.
  const isLabel = start?.brand || start?.barcode || first?.name.startsWith("serving");
  const hasServing = !start || start.basis === "PER_SERVING" || Boolean(first && isLabel);
  const hadWeights = start !== undefined && start.basis !== "PER_SERVING";
  const [per, setPer] = useState<Per>(hasServing ? "SERVING" : start.basis === "PER_100G" ? "100G" : "100ML");
  const [name, setName] = useState(start?.name ?? initialName);
  const [brand, setBrand] = useState(start?.brand ?? "");
  const [barcode, setBarcode] = useState(displayBarcode(start?.barcode ?? initialBarcode));
  const [rows, setRows] = useState<UnitRow[]>(() =>
    start?.units.length
      ? start.units.map((u, i) => ({ key: u.id ?? String(i), id: u.id ?? null, name: u.name, size: i === 0 ? (hadWeights ? String(round(u.size)) : "") : null, was: u.size, isEstimate: u.isEstimate }))
      : [{ ...newRow(), key: "first" }],
  );
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>(start?.basis === "PER_100ML" ? "ML" : "G");
  const [values, setValues] = useState(() =>
    nutritionText(start ? (hasServing ? nutritionFor(start, { basis: start.basis, servingSize: first?.size ?? null }, { amount: 1, unit: "SERVING" }) : start) : null),
  );
  const unit = per === "100G" ? "G" : per === "100ML" ? "ML" : sizeUnit;
  const unitText = unit === "G" ? "g" : "ml";
  // Without a weight for the first unit, the others can only be parts of it: a cookie is 0.5 of "2 cookies".
  const firstSize = parseAmount(rows[0].size ?? "") || null;
  const hasWeights = per !== "SERVING" || firstSize !== null;
  function sizeText({ size, was }: UnitRow) {
    if (size !== null || was === null) return size ?? "";
    if (hasWeights === hadWeights) return String(round(was));
    const whole = hadWeights ? first?.size : firstSize;
    return whole ? String(round(hadWeights ? was / whole : was * whole)) : "";
  }
  const change = (key: string, changes: Partial<UnitRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...changes } : r)));

  function save(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const read = readNutrition(values);
    const units = rows.map((row) => ({ id: row.id, name: row.name, size: parseAmount(sizeText(row)) }));
    if ("error" in read) return setError(read.error);
    if (units.some((u) => u.size === undefined)) return setError("What 1 weighs needs to be a number.");
    const input: FoodInput = { name, brand, barcode, per, sizeUnit: unit, units: units.map((u) => ({ ...u, size: u.size ?? null })), ...read.values };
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
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-bold">Count units</legend>
        <p className="-mt-2 text-sm text-muted">Ways to count this food, such as egg or slice, and what 1 {unit === "G" ? "weighs" : "holds"}.</p>
        {per === "SERVING" && (
          <Choice<SizeUnit> label="Serving size unit" value={sizeUnit} onChange={setSizeUnit} options={[{ value: "G", label: "Weigh in g" }, { value: "ML", label: "Measure in ml" }]} />
        )}
        {rows.map((row, i) => {
          const isServing = i === 0 && per === "SERVING";
          const sizeLabel = !hasWeights && !isServing ? "Servings in 1" : `1 ${unit === "G" ? "weighs" : "holds"} (${unitText})`;
          return (
            <div key={row.key} role="group" aria-label={isServing ? "1 serving" : `Count unit ${i + 1}`}>
              <div className="grid grid-cols-2 gap-3">
                <TextField label={isServing ? "Serving name" : "Unit name"} placeholder={isServing ? "serving" : "slice"} value={row.name} onChange={(name) => change(row.key, { name })} autoComplete="off" />
                <NumberField label={sizeLabel} value={sizeText(row)} onChange={(size) => change(row.key, { size })} />
              </div>
              {row.isEstimate && row.size === null && <p className="mt-1 text-sm text-muted">This weight is an estimate. Type over it to correct it.</p>}
            </div>
          );
        })}
        {!hasWeights && <p className="text-sm text-muted">Without a weight, you can log this food by count but not by weight.</p>}
        <button type="button" className="btn-quiet" onClick={() => setRows([...rows, newRow()])}>
          Add a count unit
        </button>
      </fieldset>
      <TextField label="Barcode (optional)" inputMode="numeric" value={barcode} onChange={setBarcode} autoComplete="off" />
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save food"}
      </button>
    </form>
  );
}
