"use client";

import { kcal, NUTRIENT_LABEL, number, UNIT_LABEL } from "@/lib/format";
import { allowedUnits, basePortion, convertPortion, type Measure, type Nutrition, nutritionFor, type Portion, round, type Unit } from "@/lib/nutrition";
import { parseAmount } from "@/lib/parse";
import { Choice, NumberField } from "./fields";

export type PortionText = { amount: string; unit: Unit };
export const portionText = (p: Portion): PortionText => ({ amount: String(round(p.amount, 2)), unit: p.unit });

/** The typed portion, or null while it isn't a usable number. */
export function readPortion({ amount, unit }: PortionText): Portion | null {
  const n = parseAmount(amount);
  return n ? { amount: n, unit } : null;
}

export function PortionPicker({ values, measure, servingLabel, value, onChange }: { values: Nutrition; measure: Measure; servingLabel: string | null; value: PortionText; onChange: (v: PortionText) => void }) {
  const units = allowedUnits(measure);
  const portion = readPortion(value);
  const one = basePortion(measure, value.unit);
  const total = portion && nutritionFor(values, measure, portion);
  const size = measure.servingSize && `${number(measure.servingSize, 1)} ${measure.basis === "PER_100ML" ? "ml" : "g"}`;
  const servingName = [servingLabel, size].filter(Boolean).join(", ");

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-2">
        {[0.5, 1, 1.5, 2].map((x) => {
          const amount = String(round(one.amount * x, 2));
          return (
            <button key={x} type="button" aria-pressed={value.amount === amount} onClick={() => onChange({ ...value, amount })} className="btn-quiet px-0 aria-pressed:border-accent aria-pressed:text-accent">
              {x}x
            </button>
          );
        })}
      </div>
      <NumberField label={value.unit === "SERVING" ? "Servings" : `Amount (${UNIT_LABEL[value.unit]})`} value={value.amount} onChange={(amount) => onChange({ ...value, amount })} hint={value.unit === "SERVING" && servingName ? `1 serving is ${servingName}` : undefined} />
      {units.length > 1 && (
        <Choice
          label="Unit"
          value={value.unit}
          options={units.map((u) => ({ value: u, label: u === "SERVING" ? "Servings" : UNIT_LABEL[u] }))}
          onChange={(unit) => onChange(portion ? portionText(convertPortion(measure, portion, unit)) : { ...value, unit })}
        />
      )}
      <div className="rounded-xl bg-bg p-3">
        <p className="text-xl font-bold tabular-nums">{total ? kcal(total.calories) : "Enter an amount"}</p>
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
