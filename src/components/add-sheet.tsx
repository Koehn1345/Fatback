"use client";

import { useState } from "react";
import { copyEntries, deleteEntries, logFood, logSavedMeal, logUsda, quickAdd } from "@/app/actions";
import type { Food, MyFood, Recent, SavedMeal } from "@/lib/data";
import type { Day, Meal } from "@/lib/dates";
import { kcal, MEAL_LABEL, portionLabel } from "@/lib/format";
import { basePortion, type Measure, nutritionFor, type Nutrition, type Portion, sumNutrition } from "@/lib/nutrition";
import type { UsdaFood } from "@/lib/usda-parse";
import { copiesOf } from "./copies";
import { FavoriteButton } from "./favorite-button";
import { Choice, FormError, MealChoice, NutritionFields, nutritionText, readNutrition, TextField, useError } from "./fields";
import { FoodForm } from "./food-form";
import { type Loaded, searchFoods, useUsdaFood, useUsdaSearch } from "./food-search";
import { PortionPicker, portionText, readPortion } from "./portion-picker";
import { SavedMealEditor } from "./saved-meal-editor";
import { IconButton, Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

type Tab = "recent" | "favorites" | "meals" | "quick";
type Step =
  | { name: "pick" }
  | { name: "new" }
  | { name: "portion"; food: Food; portion: Portion }
  | { name: "usda"; food: UsdaFood }
  | { name: "meal"; id: string };

type Props = { day: Day | null; initialMeal: Meal; foods: MyFood[]; recents: Recent[]; meals: SavedMeal[]; onClose: () => void };

export function AddSheet({ day, initialMeal, foods, recents, meals, onClose }: Props) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [meal, setMeal] = useState(initialMeal);
  const [tab, setTab] = useState<Tab>("recent");
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [search, setSearch] = useState("");
  const [error, setError] = useError();
  const usda = useUsdaSearch(search);
  const back = () => {
    setError(null);
    setStep({ name: "pick" });
  };

  function added(ids: string[], name: string) {
    onClose();
    toast({ message: `Added ${name} to ${MEAL_LABEL[meal].toLowerCase()}`, undo: () => deleteEntries(ids) });
  }

  function log(food: Food, portion: Portion) {
    const id = crypto.randomUUID();
    run(() => logFood({ id, day, meal, foodId: food.id, ...portion }), () => added([id], food.name), setError);
  }

  function logFromUsda(food: UsdaFood, serving: number | null, portion: Portion) {
    const id = crypto.randomUUID();
    run(() => logUsda({ id, day, meal, fdcId: food.fdcId, serving, ...portion }), () => added([id], food.name), setError);
  }

  function logAgain({ from, name }: Recent) {
    const id = crypto.randomUUID();
    run(() => copyEntries({ day, meal, copies: [{ id, from }] }), () => added([id], name), setError);
  }

  function logMeal({ id: mealId, name, items }: SavedMeal) {
    const copies = copiesOf(items);
    run(() => logSavedMeal({ day, meal, mealId, copies }), () => added(copies.map((c) => c.id), name), setError);
  }

  const mealChoice = <MealChoice value={meal} onChange={setMeal} />;
  const logLabel = pending ? "Adding…" : `Add to ${MEAL_LABEL[meal].toLowerCase()}`;

  if (step.name === "new") {
    return (
      <Sheet title="New food" onClose={onClose} onBack={back}>
        <FoodForm initialName={search.trim()} onSaved={(food) => setStep({ name: "portion", food, portion: basePortion(food) })} />
      </Sheet>
    );
  }
  if (step.name === "portion") {
    const { food } = step;
    return (
      <Sheet title={food.name} onClose={onClose} onBack={back} action={<FavoriteButton food={food} />}>
        <div className="flex flex-col gap-4">
          {mealChoice}
          <LogPortion values={food} measure={food} servingLabel={food.servingLabel} initial={step.portion} {...{ pending, logLabel }} onLog={(portion) => log(food, portion)} />
          <FormError>{error}</FormError>
        </div>
      </Sheet>
    );
  }
  if (step.name === "usda") {
    return (
      <Sheet title={step.food.name} onClose={onClose} onBack={back}>
        <div className="flex flex-col gap-4">
          {mealChoice}
          <UsdaPortion fdcId={step.food.fdcId} {...{ pending, logLabel }} onLog={logFromUsda} />
          <FormError>{error}</FormError>
        </div>
      </Sheet>
    );
  }
  const openMeal = step.name === "meal" && meals.find((m) => m.id === step.id);
  if (openMeal) {
    return (
      <Sheet title={openMeal.name} onClose={onClose} onBack={back}>
        <div className="flex flex-col gap-4">
          {mealChoice}
          <FormError>{error}</FormError>
          <button className="btn-primary" disabled={pending} onClick={() => logMeal(openMeal)}>
            {logLabel}
          </button>
          <SavedMealEditor meal={openMeal} onDone={back} />
        </div>
      </Sheet>
    );
  }

  const searching = search.trim() !== "";
  const openFood = (food: MyFood) => setStep({ name: "portion", food, portion: food.portion });
  const foodRow = (food: MyFood) => (
    <Row
      key={food.id}
      name={food.name}
      details={[foodKcal(food, food.portion), portionLabel(food.portion, food.servingLabel), food.brand]}
      disabled={pending}
      onLog={() => log(food, food.portion)}
      onOpen={() => openFood(food)}
      openLabel={`Change portion of ${food.name}`}
    />
  );
  const byId = new Map(foods.map((f) => [f.id, f]));
  const favorites = foods.filter((f) => f.isFavorite);

  return (
    <Sheet title="Add" onClose={onClose}>
      {/* A steady height keeps the search box still while results come and go. */}
      <div className={`flex flex-col gap-3 ${searching ? "min-h-[calc(100dvh-var(--keyboard)-8rem)]" : ""}`}>
        {mealChoice}
        <input type="search" aria-label="Search foods" placeholder="Search foods" value={search} onChange={(e) => setSearch(e.target.value)} className="field" autoComplete="off" enterKeyHint="search" />
        <FormError>{error}</FormError>
        {searching ? (
          <SearchResults search={search} foods={foods} usda={usda} foodRow={foodRow} onOpen={(food) => setStep({ name: "usda", food })} />
        ) : (
          <>
            <Choice<Tab>
              label="How to add"
              value={tab}
              onChange={setTab}
              options={[
                { value: "recent", label: "Recent" },
                { value: "favorites", label: "Favorites" },
                { value: "meals", label: "Meals" },
                { value: "quick", label: "Quick add" },
              ]}
            />
            {tab === "recent" && (
              <Rows empty="Foods you log show up here, ready to add again with one tap. Search above to find your first one.">
                {recents.map((recent) => {
                  const food = recent.foodId && byId.get(recent.foodId);
                  return food ? (
                    foodRow(food)
                  ) : (
                    <Row key={recent.from} name={recent.name} details={[kcal(recent.calories), "Quick add"]} disabled={pending} onLog={() => logAgain(recent)} />
                  );
                })}
              </Rows>
            )}
            {tab === "favorites" && <Rows empty="Tap the star on a food to keep it here.">{favorites.map(foodRow)}</Rows>}
            {tab === "meals" && (
              <Rows empty="To save a meal, tap the three dots next to it on the day screen.">
                {meals.map((saved) => (
                  <Row
                    key={saved.id}
                    name={saved.name}
                    details={[mealKcal(saved), `${saved.items.length} ${saved.items.length === 1 ? "item" : "items"}`]}
                    disabled={pending}
                    onLog={() => logMeal(saved)}
                    onOpen={() => setStep({ name: "meal", id: saved.id })}
                    openLabel={`Open ${saved.name}`}
                  />
                ))}
              </Rows>
            )}
            {tab === "quick" && <QuickAdd day={day} meal={meal} onAdded={(id, name) => added([id], name)} />}
          </>
        )}
        {(searching || tab === "recent") && (
          <button onClick={() => setStep({ name: "new" })} className="btn-quiet">
            New food
          </button>
        )}
      </div>
    </Sheet>
  );
}

const foodKcal = (food: Nutrition & Measure, portion: Portion) => kcal(nutritionFor(food, food, portion).calories);

function mealKcal({ items }: SavedMeal) {
  const { value, unknown } = sumNutrition(items).calories;
  return unknown === items.length ? kcal(null) : kcal(value).replace(" ", unknown ? "+ " : " ");
}

function Rows({ empty, children }: { empty: string; children: React.ReactNode[] }) {
  return children.length ? <ul className="min-h-24 divide-y divide-line">{children}</ul> : <p className="min-h-24 py-4 text-muted">{empty}</p>;
}

/** Tapping the row logs it. The button beside it opens it first. */
function Row({ name, details, disabled, onLog, onOpen, openLabel }: { name: string; details: (string | null)[]; disabled: boolean; onLog: () => void; onOpen?: () => void; openLabel?: string }) {
  return (
    <li className="flex items-center">
      <button aria-label={`Add ${name}`} onClick={onLog} disabled={disabled} className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-left disabled:opacity-50">
        <PlusIcon />
        <RowText name={name} details={details} />
      </button>
      {onOpen && <IconButton label={openLabel!} icon="M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5v5M8 13.5v5" onClick={onOpen} />}
    </li>
  );
}

const RowText = ({ name, details }: { name: string; details: (string | null)[] }) => (
  <span className="min-w-0 flex-1">
    <span className="block truncate font-medium">{name}</span>
    <span className="block truncate text-sm text-muted">{details.filter(Boolean).join(" · ")}</span>
  </span>
);

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" className="size-6 shrink-0 fill-none stroke-accent stroke-2" strokeLinecap="round" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

function SearchResults({ search, foods, usda, foodRow, onOpen }: { search: string; foods: MyFood[]; usda: Loaded<{ basic: UsdaFood[]; branded: UsdaFood[] }>; foodRow: (f: MyFood) => React.ReactNode; onOpen: (f: UsdaFood) => void }) {
  const results = usda.state === "done" ? usda.data : { basic: [], branded: [] };
  const byUsdaId = new Map(foods.flatMap((f) => (f.usdaId ? [[f.usdaId, f] as const] : [])));
  const isSaved = (f: UsdaFood) => byUsdaId.has(f.fdcId);
  // A USDA food I already saved is listed as mine, with my corrections and portion.
  const savedHits = [...results.basic, ...results.branded].flatMap((f) => byUsdaId.get(f.fdcId) ?? []);
  const mine = [...new Set([...searchFoods(foods, search), ...savedHits])].sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0));
  const sections = [
    { title: "Basic foods", foods: results.basic.filter((f) => !isSaved(f)) },
    { title: "Brands", foods: results.branded.filter((f) => !isSaved(f)) },
  ].filter((s) => s.foods.length > 0);

  return (
    <div className="flex flex-col gap-3">
      {mine.length > 0 && (
        <section>
          <h3 className="text-sm font-bold text-muted">My foods</h3>
          <ul className="divide-y divide-line">{mine.map(foodRow)}</ul>
        </section>
      )}
      {sections.map((section) => (
        <section key={section.title}>
          <h3 className="text-sm font-bold text-muted">{section.title}</h3>
          <ul className="divide-y divide-line">
            {section.foods.map((food) => {
              // Basic foods are compared per 100 g, brands by their serving.
              const [serving] = food.brand || food.basis === "PER_100ML" ? food.servings : [];
              const measure = { basis: food.basis, servingSize: serving?.size ?? null };
              const portion = basePortion(measure);
              return (
                <li key={food.fdcId}>
                  <button onClick={() => onOpen(food)} className="flex min-h-15 w-full items-center gap-2 py-2 text-left">
                    <RowText name={food.name} details={[kcal(nutritionFor(food, measure, portion).calories), serving ? servingText(serving, food) : portionLabel(portion, null), food.brand]} />
                    <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-muted stroke-2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p role="status" className="text-sm text-muted">
        {usda.state === "loading" && "Searching USDA…"}
        {usda.state === "error" && usda.error}
        {usda.state === "idle" && mine.length === 0 && "Keep typing to search USDA."}
        {usda.state === "done" && (sections.length ? "Basic foods and brands come from USDA FoodData Central." : `Nothing ${mine.length ? "else " : ""}found in USDA.`)}
      </p>
    </div>
  );
}

const servingText = ({ label, size }: { label: string | null; size: number }, { basis }: { basis: UsdaFood["basis"] }) =>
  [label, portionLabel({ amount: size, unit: basis === "PER_100ML" ? "ML" : "G" }, null)].filter(Boolean).join(", ");

function UsdaPortion({ fdcId, pending, logLabel, onLog }: { fdcId: string; pending: boolean; logLabel: string; onLog: (food: UsdaFood, serving: number | null, portion: Portion) => void }) {
  const loaded = useUsdaFood(fdcId);
  const [chosen, setChosen] = useState(0);
  if (loaded.state === "error") return <FormError>{loaded.error}</FormError>;
  if (loaded.state !== "done") return <p className="py-6 text-muted">Loading from USDA…</p>;
  const food = loaded.data;
  const serving = food.servings[chosen];
  const measure = { basis: food.basis, servingSize: serving?.size ?? null };
  return (
    <>
      {food.brand && <p className="-my-2 text-sm text-muted">{food.brand}</p>}
      {food.servings.length > 1 && (
        <label className="block text-sm font-medium">
          Serving size
          <select value={chosen} onChange={(e) => setChosen(Number(e.target.value))} className="field mt-1 font-normal">
            {food.servings.map((s, i) => (
              <option key={i} value={i}>
                {servingText(s, food)}
              </option>
            ))}
          </select>
        </label>
      )}
      <LogPortion key={chosen} values={food} measure={measure} servingLabel={serving?.label ?? null} initial={basePortion(measure)} {...{ pending, logLabel }} onLog={(portion) => onLog(food, serving ? chosen : null, portion)} />
    </>
  );
}

function LogPortion({ values, measure, servingLabel, initial, pending, logLabel, onLog }: { values: Nutrition; measure: Measure; servingLabel: string | null; initial: Portion; pending: boolean; logLabel: string; onLog: (p: Portion) => void }) {
  const [text, setText] = useState(() => portionText(initial));
  const portion = readPortion(text);
  return (
    <>
      <PortionPicker {...{ values, measure, servingLabel }} value={text} onChange={setText} />
      <button className="btn-primary" disabled={!portion || pending} onClick={() => portion && onLog(portion)}>
        {logLabel}
      </button>
    </>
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
