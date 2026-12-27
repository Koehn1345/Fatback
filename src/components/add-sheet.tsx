"use client";

import { useMemo, useState } from "react";
import { deleteEntry, logFood, quickAdd } from "@/app/actions";
import type { Food } from "@/lib/data";
import type { Day, Meal } from "@/lib/dates";
import { kcal, MEAL_LABEL, portionLabel } from "@/lib/format";
import { basePortion, nutritionFor, type Portion } from "@/lib/nutrition";
import { Choice, FormError, MealChoice, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { FoodForm } from "./food-form";
import { PortionPicker, portionText, readPortion } from "./portion-picker";
import { IconButton, Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

type Step = { name: "pick" } | { name: "new" } | { name: "portion"; food: Food };

export function AddSheet({ day, initialMeal, foods, onClose }: { day: Day | null; initialMeal: Meal; foods: Food[]; onClose: () => void }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [meal, setMeal] = useState(initialMeal);
  const [mode, setMode] = useState<"foods" | "quick">(foods.length ? "foods" : "quick");
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [search, setSearch] = useState("");
  const [error, setError] = useError();

  function added(id: string, name: string) {
    onClose();
    toast({ message: `Added ${name} to ${MEAL_LABEL[meal].toLowerCase()}`, undo: () => deleteEntry(id) });
  }

  function log(food: Food, portion: Portion) {
    const id = crypto.randomUUID();
    run(() => logFood({ id, day, meal, foodId: food.id, ...portion }), () => added(id, food.name), setError);
  }

  if (step.name === "new") {
    return (
      <Sheet title="New food" onClose={onClose} onBack={() => setStep({ name: "pick" })}>
        <FoodForm initialName={search} onSaved={(food) => setStep({ name: "portion", food })} />
      </Sheet>
    );
  }
  if (step.name === "portion") {
    return (
      <Sheet title={step.food.name} onClose={onClose} onBack={() => setStep({ name: "pick" })}>
        <LogPortion food={step.food} pending={pending} meal={meal} setMeal={setMeal} onLog={(portion) => log(step.food, portion)} />
        <FormError>{error}</FormError>
      </Sheet>
    );
  }

  return (
    <Sheet title="Add" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <MealChoice value={meal} onChange={setMeal} />
        <FormError>{error}</FormError>
        <Choice label="How to add" value={mode} onChange={setMode} options={[{ value: "foods", label: "My foods" }, { value: "quick", label: "Quick add" }]} />
        {mode === "foods" ? (
          <FoodPicker {...{ foods, search, setSearch, pending }} onLog={(food) => log(food, basePortion(food))} onOpen={(food) => setStep({ name: "portion", food })} onNew={() => setStep({ name: "new" })} />
        ) : (
          <QuickAdd day={day} meal={meal} onAdded={added} />
        )}
      </div>
    </Sheet>
  );
}

function FoodPicker({ foods, search, setSearch, pending, onLog, onOpen, onNew }: { foods: Food[]; search: string; setSearch: (s: string) => void; pending: boolean; onLog: (f: Food) => void; onOpen: (f: Food) => void; onNew: () => void }) {
  const found = useMemo(() => searchFoods(foods, search), [foods, search]);
  return (
    <>
      {foods.length > 0 && (
        <input type="search" aria-label="Search my foods" placeholder="Search my foods" value={search} onChange={(e) => setSearch(e.target.value)} className="field" autoComplete="off" />
      )}
      <ul className="min-h-24 divide-y divide-line">
        {found.map((food) => {
          const portion = basePortion(food);
          return (
            <li key={food.id} className="flex items-center">
              <button onClick={() => onOpen(food)} className="min-h-14 min-w-0 flex-1 py-2 text-left">
                <span className="block truncate font-medium">{food.name}</span>
                <span className="block truncate text-sm text-muted">
                  {[kcal(nutritionFor(food, food, portion).calories), portionLabel(portion, food.servingLabel), food.brand].filter(Boolean).join(" · ")}
                </span>
              </button>
              <span className="text-accent">
                <IconButton label={`Add ${food.name}`} icon="M12 5v14M5 12h14" onClick={() => onLog(food)} disabled={pending} />
              </span>
            </li>
          );
        })}
        {found.length === 0 && <li className="py-4 text-muted">{foods.length ? `No foods match "${search}".` : "You haven't saved any foods yet."}</li>}
      </ul>
      <button onClick={onNew} className="btn-quiet">
        New food
      </button>
    </>
  );
}

/** Every word has to appear in the name or brand, in any order. */
export function searchFoods(foods: Food[], search: string) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return foods.filter((f) => words.every((w) => `${f.name} ${f.brand ?? ""}`.toLowerCase().includes(w)));
}

function LogPortion({ food, meal, setMeal, pending, onLog }: { food: Food; meal: Meal; setMeal: (m: Meal) => void; pending: boolean; onLog: (p: Portion) => void }) {
  const [text, setText] = useState(() => portionText(basePortion(food)));
  const portion = readPortion(text);
  return (
    <div className="flex flex-col gap-4">
      <MealChoice value={meal} onChange={setMeal} />
      <PortionPicker values={food} measure={food} servingLabel={food.servingLabel} value={text} onChange={setText} />
      <button className="btn-primary" disabled={!portion || pending} onClick={() => portion && onLog(portion)}>
        {pending ? "Adding…" : `Add to ${MEAL_LABEL[meal].toLowerCase()}`}
      </button>
    </div>
  );
}

function QuickAdd({ day, meal, onAdded }: { day: Day | null; meal: Meal; onAdded: (id: string, name: string) => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [name, setName] = useState("");
  const [values, setValues] = useState(() => nutritionText(null));

  function save(e: React.FormEvent) {
    e.preventDefault();
    const read = readNutrition(values);
    if ("error" in read) return setError(read.error);
    const id = crypto.randomUUID();
    run(() => quickAdd({ id, day, meal, name, ...read.values }), () => onAdded(id, name.trim() || "Quick add"), setError);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <NutritionFields value={values} onChange={setValues} />
      <TextField label="Name (optional)" value={name} onChange={setName} autoComplete="off" />
      <p className="-mt-2 text-sm text-muted">Only calories are needed. Anything left blank counts as unknown.</p>
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Adding…" : `Add to ${MEAL_LABEL[meal].toLowerCase()}`}
      </button>
    </form>
  );
}
