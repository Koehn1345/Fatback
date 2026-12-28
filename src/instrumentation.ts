/** Runs once when the server starts, so setup mistakes show in the logs before anyone runs into them. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { describePasscodeHash, parsePasscodeHash } = await import("./lib/passcode.mjs");
  const stored = process.env.PASSCODE_HASH ?? "";
  if (parsePasscodeHash(stored)) console.log("PASSCODE_HASH is valid.");
  else console.error(`PASSCODE_HASH is not valid: ${describePasscodeHash(stored)}. Run: npm run hash-passcode`);

  // Not awaited: the app has to start even when USDA is down.
  if (process.env.NODE_ENV === "production") void checkUsda();
}

async function checkUsda() {
  try {
    const { findUsdaBarcode, getUsdaFood, searchUsda } = await import("./lib/usda");
    const { basic, branded } = await searchUsda("banana");
    const food = basic[0] && (await getUsdaFood(basic[0].sourceId));
    const names = basic.slice(0, 3).map((f) => f.name).join("; ");
    console.log(`USDA search works: ${basic.length} basic foods (${names}), ${branded.length} branded, ${food?.servings.length ?? 0} serving sizes for the first.`);
    const barcode = branded.find((f) => f.barcode)?.barcode;
    if (barcode) console.log(`USDA barcode lookup ${(await findUsdaBarcode(barcode)) ? "works" : "found nothing for a listed product"}.`);
  } catch (error) {
    console.error(`USDA search doesn't work: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}
