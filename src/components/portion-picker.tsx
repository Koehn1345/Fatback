"use client";

import { type CountUnit, unitName } from "@/lib/count-units";
import { type FoodPortion, measureOf, weightUnits } from "@/lib/food-portion";
import { kcal, NUTRIENT_LABEL, number, portionLabel, UNIT_LABEL } from "@/lib/format";
import { type Basis, convertPortion, type Nutrition, nutritionFor, round, type Unit } from "@/lib/nutrition";
import { parseAmount } from "@/lib/parse";
import type { PortionInput } from "@/lib/schemas";
import { Choice, NumberField, TextField } from "./fields";
import { useEstimate } from "./food-search";

type Countable = { basis: Basis; units: CountUnit[] };

/** What's typed so far. A null `count` means a unit the food doesn't have yet, described by `added`. */
export type PortionText = {
  mode: "WEIGHT" | "COUNT";
  amount: string;
  weight: Unit;
  count: string | null;
  added: { name: string; size: string; isEstimate: boolean };
};

/** Starts from a portion. Without one the amount is blank, because there's nothing safe to assume. */
export function portionText({ basis, units }: Countable, portion: FoodPortion | null): PortionText {
  const counted = portion?.unit === "SERVING";
  return {
    mode: counted || basis === "PER_SERVING" ? "COUNT" : "WEIGHT",
    amount: portion ? String(round(portion.amount, 2)) : "",
    weight: portion && !counted ? portion.unit : (weightUnits(basis)[0] ?? "G"),
    count: (counted && portion.count) || (units[0]?.name ?? null),
    added: { name: "each", size: "", isEstimate: false },
  };
}

/** The food's units, plus the one being added once its weight is typed. */
function withAdded({ basis, units }: Countable, { count, added }: PortionText) {
  const size = parseAmount(added.size);
  const unit = count === null && size ? { name: unitName(added.name || "each"), size, isEstimate: added.isEstimate } : null;
  return { food: { basis, units: unit ? [...units, unit] : units }, unit };
}

/** The typed portion, or null while something is missing. */
export function readPortion(food: Countable, text: PortionText): PortionInput | null {
  const amount = parseAmount(text.amount);
  if (!amount) return null;
  if (text.mode === "WEIGHT") return { amount, unit: text.weight, count: null, newUnit: null };
  if (text.count !== null) return { amount, unit: "SERVING", count: text.count, newUnit: null };
  const { unit } = withAdded(food, text);
  return unit && { amount, unit: "SERVING", count: unit.name, newUnit: unit };
}

const NEW = "new unit"; // the option's value; real ones start with "="

/** `estimateFor` is the food's name if its weight could be looked up, and null for branded foods. */
export function PortionPicker({ values, food: { basis, units }, estimateFor, canAdd, value, onChange }: { values: Nutrition; food: Countable; estimateFor: string | null; canAdd: boolean; value: PortionText; onChange: (v: PortionText) => void }) {
  const { food } = withAdded({ basis, units }, value);
  const portion = readPortion({ basis, units }, value);
  const measure = measureOf(food, portion?.count ?? null);
  const total = portion && nutritionFor(values, measure, portion);
  const counting = value.mode === "COUNT";
  const weights = weightUnits(basis);
  const unitText = basis === "PER_100ML" ? "ml" : "g";
  const adding = counting && value.count === null;

  /** Keeps the same quantity when it's known. */
  function switchMode(mode: PortionText["mode"]) {
    if (mode === value.mode) return;
    if (mode === "WEIGHT") {
      const same = portion && convertPortion(measure, portion, value.weight);
      return onChange({ ...value, mode, amount: same ? String(same.amount) : "" });
    }
    const unit = units.find((u) => u.name === value.count);
    const same = portion && unit && convertPortion({ basis, servingSize: unit.size }, portion, "SERVING");
    onChange({ ...value, mode, count: value.count ?? units[0]?.name ?? null, amount: same?.amount ? String(same.amount) : "1" });
  }

  return (
    <div className="flex flex-col gap-3">
      <Choice
        label="Measure by"
        value={value.mode}
        onChange={switchMode}
        options={[
          { value: "WEIGHT", label: basis === "PER_100ML" ? "Volume" : "Weight", disabled: basis === "PER_SERVING" },
          { value: "COUNT", label: "Count" },
        ]}
      />
      {basis === "PER_SERVING" && <p className="text-sm text-muted">This label gives no weight, so it can only be logged by count.</p>}
      {counting && (
        <div className="grid grid-cols-4 gap-2">
          {["0.5", "1", "1.5", "2"].map((amount) => (
            <button key={amount} type="button" aria-pressed={value.amount === amount} onClick={() => onChange({ ...value, amount })} className="btn-quiet px-0 aria-pressed:border-accent aria-pressed:text-accent">
              {amount}
            </button>
          ))}
        </div>
      )}
      <NumberField label={counting ? "How many" : `Amount (${UNIT_LABEL[value.weight]})`} value={value.amount} onChange={(amount) => onChange({ ...value, amount })} />
      {!counting && (
        <Choice
          label="Unit"
          value={value.weight}
          options={weights.map((u) => ({ value: u, label: UNIT_LABEL[u] }))}
          onChange={(weight) => onChange({ ...value, weight, amount: portion ? String(convertPortion(measure, portion, weight).amount) : value.amount })}
        />
      )}
      {counting && units.length > 0 && (units.length > 1 || canAdd) && (
        <label className="block text-sm font-medium">
          Unit
          <select aria-label="Unit" value={value.count === null ? NEW : `=${value.count}`} onChange={(e) => onChange({ ...value, count: e.target.value === NEW ? null : e.target.value.slice(1) })} className="field mt-1 font-normal">
            {units.map((u) => (
              <option key={u.name} value={`=${u.name}`}>
                {basis === "PER_SERVING" ? u.name : `${u.name}, ${number(u.size, 1)} ${unitText}${u.isEstimate ? " (estimate)" : ""}`}
              </option>
            ))}
            {canAdd && <option value={NEW}>Add a unit…</option>}
          </select>
        </label>
      )}
      {adding && <NewUnit value={value.added} onChange={(added) => onChange({ ...value, added })} {...{ basis, estimateFor }} />}
      <div className="rounded-xl bg-bg p-3" aria-live="polite">
        <p className="text-xl font-bold tabular-nums">{total ? kcal(total.calories) : adding && value.amount ? `Enter what 1 ${basis === "PER_100ML" ? "holds" : "weighs"}` : "Enter an amount"}</p>
        {portion && counting && <p className="text-sm text-muted">{portionLabel(portion, measure)}</p>}
        <dl className="mt-1 grid grid-cols-4 gap-2 text-sm">
          {(["proteinG", "carbsG", "sugarG", "fatG"] as const).map((n) => (
            <div key={n}>
              <dt className="text-muted">{NUTRIENT_LABEL[n]}</dt>
              <dd className="tabular-nums">{!total ? "–" : total[n] === null ? "Unknown" : `${number(total[n], 1)} g`}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** Asks what 1 weighs. The answer is saved to the food with the entry, so it's asked once. */
function NewUnit({ value, onChange, basis, estimateFor }: { value: PortionText["added"]; onChange: (v: PortionText["added"]) => void; basis: Basis; estimateFor: string | null }) {
  const isLiquid = basis === "PER_100ML";
  const loaded = useEstimate(isLiquid ? null : estimateFor);
  const estimate = loaded.state === "done" ? loaded.data : null;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line p-3">
      <h3 className="font-bold">What does 1 {isLiquid ? "hold" : "weigh"}?</h3>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Unit name" value={value.name} onChange={(name) => onChange({ ...value, name })} autoComplete="off" />
        <NumberField label={isLiquid ? "1 holds (ml)" : "1 weighs (g)"} value={value.size} onChange={(size) => onChange({ ...value, size, isEstimate: false })} />
      </div>
      {estimate && (
        <button type="button" className="btn-quiet py-2 text-left text-sm" onClick={() => onChange({ name: estimate.unit.name, size: String(estimate.unit.size), isEstimate: true })}>
          Use estimate from USDA: 1 {estimate.unit.name}, {number(estimate.unit.size, 1)} g
        </button>
      )}
      <p className="text-sm text-muted">Saved with this food, so you only enter it once.</p>
    </section>
  );
}
