import "server-only";
import { type CountUnit, isSameFood } from "./count-units";
import { fetchJson, LookupError } from "./lookup";
import type { OnlineFood } from "./online-food";
import { cleanQuery, findByBarcode, parseUsdaFood, parseUsdaSearch, plainestFirst } from "./usda-parse";

const API = "https://api.nal.usda.gov/fdc/v1";

async function request(path: string, search?: object): Promise<unknown> {
  const key = process.env.USDA_API_KEY?.trim();
  if (!key) throw new LookupError("USDA search isn't set up yet. Add USDA_API_KEY on the server.");
  const { status, body } = await fetchJson("USDA", API + path, {
    method: search ? "POST" : "GET",
    headers: { "X-Api-Key": key, ...(search && { "Content-Type": "application/json" }) },
    body: search && JSON.stringify(search),
  });
  if (status === 200) return body;
  if (status === 429) throw new LookupError("USDA's hourly search limit is used up.");
  if (status === 401 || status === 403) throw new LookupError("USDA rejected the API key. Check USDA_API_KEY on the server.");
  if (status === 404) throw new LookupError("USDA no longer lists that food.");
  throw new LookupError("USDA isn't working right now.");
}

export type UsdaResults = { basic: OnlineFood[]; branded: OnlineFood[] };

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
export async function getUsdaFood(fdcId: string): Promise<OnlineFood> {
  const food = parseUsdaFood(await request(`/food/${fdcId}`));
  if (!food) throw new LookupError("USDA's details for that food can't be read.");
  return food;
}

/** What 1 of a food weighs, from a USDA food that is plainly the same thing. Null when there's no clear match. */
export async function estimateUnit(name: string): Promise<{ from: string; unit: CountUnit } | null> {
  const query = cleanQuery(name);
  if (!query) return null;
  const search = { query, dataType: ["Foundation", "SR Legacy", "Survey (FNDDS)"], pageSize: 50, requireAllWords: true };
  const matches = plainestFirst(parseUsdaSearch(await request("/foods/search", search))).filter((food) => isSameFood(name, food.name));
  for (const { sourceId, name: from } of matches.slice(0, 2)) {
    const [unit] = (await getUsdaFood(sourceId)).units;
    if (unit) return { from, unit: { ...unit, isEstimate: true } };
  }
  return null;
}

/** `barcode` is in its 14-digit form. USDA lists codes with varying leading zeros, so each form is tried. */
export async function findUsdaBarcode(barcode: string): Promise<OnlineFood | null> {
  const query = [barcode, barcode.slice(1), barcode.slice(2)].join(" ");
  return findByBarcode(await request("/foods/search", { query, dataType: ["Branded"], pageSize: 25 }), barcode);
}
