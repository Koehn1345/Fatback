"use client";

import { useEffect, useRef, useState } from "react";
import { loadUnits } from "@/app/actions";
import type { Food, MyFood } from "@/lib/data";
import type { BarcodeResult } from "@/lib/barcode-lookup";
import type { CountUnit } from "@/lib/count-units";
import type { OnlineFood } from "@/lib/online-food";
import type { UsdaResults } from "@/lib/usda";

/** Every word has to appear in the name or brand, in any order. */
export function searchFoods(foods: MyFood[], search: string) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return foods.filter((f) => words.every((w) => `${f.name} ${f.brand ?? ""}`.toLowerCase().includes(w)));
}

/** GETs JSON from the app's own API, or throws an Error with a message to show. */
async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  let response: Response;
  let body: { error?: string } & T;
  try {
    response = await fetch(url, { signal });
    body = await response.json();
  } catch {
    throw new Error("Couldn't connect. Check your internet connection.");
  }
  if (!response.ok) throw new Error(body.error ?? "Something went wrong.");
  return body;
}

export type Loaded<T> = { state: "idle" | "loading" } | { state: "error"; error: string } | { state: "done"; data: T };

/** Loads a URL after `delay` ms, dropping the answer if the URL has changed by then. */
function useJson<T>(url: string | null, delay = 0): Loaded<T> {
  const [result, setResult] = useState<{ url: string; loaded: Loaded<T> } | null>(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const finish = (loaded: Loaded<T>) => !controller.signal.aborted && setResult({ url, loaded });
    const timer = setTimeout(
      () => getJson<T>(url, controller.signal).then((data) => finish({ state: "done", data }), (e: Error) => finish({ state: "error", error: e.message })),
      delay,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, delay]);
  if (!url) return { state: "idle" };
  return result?.url === url ? result.loaded : { state: "loading" };
}

/** Waits for a pause in typing, since USDA limits searches per hour. */
export function useUsdaSearch(search: string) {
  const query = search.trim().replace(/\s+/g, " ").toLowerCase();
  return useJson<UsdaResults>(query.length < 3 ? null : `/api/usda/search?q=${encodeURIComponent(query)}`, 450);
}

export const useUsdaFood = (fdcId: string) => useJson<OnlineFood>(`/api/usda/food/${fdcId}`);
/** What 1 of a food probably weighs. Null when USDA has no clear match. */
export const useEstimate = (name: string | null) => useJson<{ from: string; unit: CountUnit } | null>(name && `/api/estimate?name=${encodeURIComponent(name)}`);
export const useBarcode = (code: string) => useJson<BarcodeResult>(`/api/barcode/${encodeURIComponent(code)}`);

/** Foods saved before they had count units get the rest of them the first time they're opened. True while that runs. */
export function useAllUnits(food: Food | null) {
  const asked = useRef(new Set<string>());
  const [finished, setFinished] = useState<string | null>(null);
  const id = food && !food.unitsLoaded ? food.id : null;
  useEffect(() => {
    if (!id || asked.current.has(id)) return;
    asked.current.add(id);
    // If this fails the food still works with the units it has, and the next opening tries again.
    loadUnits(id).catch(() => {}).finally(() => setFinished(id));
  }, [id]);
  return id !== null && finished !== id;
}
