"use client";

import { useId, useState } from "react";
import { MEALS, type Meal } from "@/lib/dates";
import { MEAL_LABEL, NUTRIENT_LABEL } from "@/lib/format";
import { mapNutrients, type Nutrient, type Nutrition, NUTRIENTS, round } from "@/lib/nutrition";
import { parseAmount } from "@/lib/parse";

export function TextField({ label, value, onChange, hint, ...rest }: { label: string; value: string; onChange: (v: string) => void; hint?: string } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={hint && `${id}-hint`} className="field" {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export const NumberField = (props: React.ComponentProps<typeof TextField>) => (
  <TextField inputMode="decimal" autoComplete="off" enterKeyHint="done" onFocus={(e) => e.target.select()} {...props} />
);

/** One choice from a few. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; disabled?: boolean }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-bg p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className="min-h-11 rounded-lg px-1 text-sm font-medium text-muted aria-checked:bg-card aria-checked:font-semibold aria-checked:text-ink aria-checked:shadow-sm disabled:opacity-40"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const MealChoice = ({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) => (
  <Choice label="Meal" value={value} onChange={onChange} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
);

export type NutritionText = Record<Nutrient, string>;
type AnyNutrition = Record<Nutrient, number | null>;

export const nutritionText = (n: AnyNutrition | null, places = 2): NutritionText =>
  mapNutrients((key) => (n?.[key] == null ? "" : String(round(n[key], places))));

/** Typed text to numbers, or the name of the first field that isn't a number. */
export function readNutrition(text: NutritionText): { values: Nutrition } | { error: string } {
  const values = mapNutrients((n) => parseAmount(text[n]));
  const bad = NUTRIENTS.find((n) => values[n] === undefined);
  return bad ? { error: `${NUTRIENT_LABEL[bad]} needs to be a number.` } : { values: values as Nutrition };
}

/** Sugar sits next to carbs, because it's part of them. */
export function NutritionFields({ value, onChange }: { value: NutritionText; onChange: (v: NutritionText) => void }) {
  const field = (n: Nutrient, label: string) => (
    <NumberField key={n} label={label} value={value[n]} onChange={(v) => onChange({ ...value, [n]: v })} />
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">{field("calories", "Calories")}</div>
      {field("proteinG", "Protein (g)")}
      {field("fatG", "Fat (g)")}
      {field("carbsG", "Carbs (g)")}
      {field("sugarG", "Sugar, part of carbs (g)")}
    </div>
  );
}

export const FormError = ({ children }: { children: string | null }) => (
  <p role="alert" className="text-over empty:hidden">
    {children}
  </p>
);

export const useError = () => useState<string | null>(null);
