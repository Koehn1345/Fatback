import "server-only";
import { cleanQuery, parseUsdaFood, parseUsdaSearch, plainestFirst, type UsdaFood } from "./usda-parse";

const API = "https://api.nal.usda.gov/fdc/v1";
const TIMEOUT_MS = 8000;
const CACHE_MS = 60 * 60 * 1000;
const CACHE_SIZE = 300;

/** Carries a message that is fine to show. */
export class UsdaError extends Error {}

const cache = new Map<string, { at: number; body: unknown }>();

async function request(path: string, search?: object): Promise<unknown> {
  const key = process.env.USDA_API_KEY?.trim();
  if (!key) throw new UsdaError("USDA search isn't set up yet. Add USDA_API_KEY on the server.");
  const cacheKey = path + JSON.stringify(search ?? null);
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.body;

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(API + path, {
      method: search ? "POST" : "GET",
      headers: { "X-Api-Key": key, ...(search && { "Content-Type": "application/json" }) },
      body: search && JSON.stringify(search),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    body = response.ok ? await response.json() : null;
  } catch (error) {
    console.error("USDA request failed:", error instanceof Error ? error.name : "unknown error");
    throw new UsdaError("USDA isn't responding right now. Your own foods still work.");
  }
  if (!response.ok) {
    console.error(`USDA answered ${response.status}`);
    if (response.status === 429) throw new UsdaError("USDA's hourly search limit is used up. Your own foods still work.");
    if (response.status === 401 || response.status === 403) throw new UsdaError("USDA rejected the API key. Check USDA_API_KEY on the server.");
    if (response.status === 404) throw new UsdaError("USDA no longer lists that food.");
    throw new UsdaError("USDA isn't working right now. Your own foods still work.");
  }
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
  cache.set(cacheKey, { at: Date.now(), body });
  return body;
}

export type UsdaResults = { basic: UsdaFood[]; branded: UsdaFood[] };

/** Basic foods (banana) and branded ones are asked for separately, or brands would crowd everything else out. */
export async function searchUsda(query: string): Promise<UsdaResults> {
  const words = cleanQuery(query);
  if (!words) return { basic: [], branded: [] };
  const search = (dataType: string[], pageSize: number) =>
    request("/foods/search", { query: words, dataType, pageSize, requireAllWords: true }).then(parseUsdaSearch);
  const [basic, branded] = await Promise.all([search(["Foundation", "SR Legacy", "Survey (FNDDS)"], 50), search(["Branded"], 20)]);
  return { basic: plainestFirst(basic).slice(0, 15), branded };
}

/** Everything USDA has on one food, including its serving sizes. */
export async function getUsdaFood(fdcId: string): Promise<UsdaFood> {
  const food = parseUsdaFood(await request(`/food/${fdcId}`));
  if (!food) throw new UsdaError("USDA's details for that food can't be read.");
  return food;
}
