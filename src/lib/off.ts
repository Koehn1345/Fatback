import "server-only";
import { fetchJson, LookupError } from "./lookup";
import { parseOffProduct } from "./off-parse";
import type { OnlineFood } from "./online-food";

const API = "https://world.openfoodfacts.org/api/v3.6/product";
const FIELDS = "code,product_name,product_name_en,generic_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutrition";
/** Open Food Facts allows 15 a minute and bans apps that go over. */
const PER_MINUTE = 12;
const recent: number[] = [];

function userAgent() {
  const email = process.env.OFF_CONTACT_EMAIL?.trim();
  return email ? `Fattrack/1.0 (${email})` : "Fattrack/1.0";
}

/** `barcode` is in its 14-digit form. Null if Open Food Facts doesn't have it. */
export async function findOffBarcode(barcode: string): Promise<OnlineFood | null> {
  const now = Date.now();
  while (recent.length && now - recent[0] > 60_000) recent.shift();
  if (recent.length >= PER_MINUTE) throw new LookupError("That's a lot of scans in a minute. Wait a moment before the next one.");
  recent.push(now);

  // They key products by 13 digits, or 8 for the short codes on small packages.
  const code = barcode.startsWith("000000") ? barcode.slice(6) : barcode.replace(/^0/, "");
  const { status, body } = await fetchJson("Open Food Facts", `${API}/${code}.json?fields=${FIELDS}`, { headers: { "User-Agent": userAgent() } }, [200, 404]);
  if (status === 404) return null;
  if (status === 429) throw new LookupError("Open Food Facts is limiting lookups right now.");
  if (status !== 200) throw new LookupError("Open Food Facts isn't working right now.");
  return parseOffProduct(body);
}
