"use client";

import { useState } from "react";
import { setFoodArchived } from "@/app/actions";
import type { MyFood } from "@/lib/data";
import { firstPortion } from "@/lib/food-portion";
import { searchFoods, useAllUnits } from "./food-search";
import { FavoriteButton } from "./favorite-button";
import { foodSummary } from "./food-summary";
import { FoodForm } from "./food-form";
import { Sheet } from "./sheet";
import { useAction, useToast } from "./toast";

export function FoodList({ foods }: { foods: MyFood[] }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<MyFood | "new" | null>(null);
  const found = searchFoods(foods, search);
  const close = () => setOpen(null);
  const loading = useAllUnits(open === "new" ? null : open);
  const current = open && open !== "new" ? (foods.find((f) => f.id === open.id) ?? open) : null;

  const remove = (food: MyFood) =>
    run(() => setFoodArchived(food.id, true), () => {
      close();
      toast({ message: `Deleted ${food.name}`, undo: () => setFoodArchived(food.id, false) });
    }, (message) => {
      close(); // toasts sit behind an open sheet
      toast({ message });
    });

  return (
    <>
      <h1 className="mb-3 text-2xl font-bold">Foods</h1>
      <button onClick={() => setOpen("new")} className="btn-primary w-full">
        New food
      </button>
      {foods.length === 0 ? (
        <p className="mt-4 text-muted">Foods you create show up here, ready to log again.</p>
      ) : (
        <>
          <input type="search" aria-label="Search my foods" placeholder="Search my foods" value={search} onChange={(e) => setSearch(e.target.value)} className="field mt-3 bg-card" autoComplete="off" />
          {found.length === 0 ? (
            <p className="mt-4 text-muted">No foods match &quot;{search}&quot;.</p>
          ) : (
            <ul className="card mt-3 divide-y divide-line">
              {found.map((food) => (
                <li key={food.id}>
                  <button onClick={() => setOpen(food)} className="min-h-14 w-full px-4 py-2 text-left">
                    <span className="block truncate font-medium">{food.name}</span>
                    <span className="block truncate text-sm text-muted">
                      {[foodSummary(food, firstPortion(food)), food.brand].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {open === "new" && (
        <Sheet title="New food" onClose={close}>
          <FoodForm onSaved={close} />
        </Sheet>
      )}
      {current && (
        <Sheet title="Edit food" onClose={close} action={<FavoriteButton food={current} />}>
          <p className="mb-3 text-sm text-muted">Changes apply from now on. Food you already logged keeps its old values.</p>
          {loading ? <p className="py-6 text-muted">Loading count units…</p> : <FoodForm food={current} onSaved={close} />}
          <button className="btn w-full text-over" disabled={pending} onClick={() => remove(current)}>
            Delete food
          </button>
        </Sheet>
      )}
    </>
  );
}
