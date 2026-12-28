/** Runs once when the server starts, so setup mistakes show in the logs before anyone runs into them. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { describePasscodeHash, parsePasscodeHash } = await import("./lib/passcode.mjs");
  const stored = process.env.PASSCODE_HASH ?? "";
  if (parsePasscodeHash(stored)) console.log("PASSCODE_HASH is valid.");
  else console.error(`PASSCODE_HASH is not valid: ${describePasscodeHash(stored)}. Run: npm run hash-passcode`);

  // Not awaited: the app has to start even when these are down.
  if (process.env.NODE_ENV === "production") {
    void checkUsda();
    void checkOpenFoodFacts();
  }
}

async function checkOpenFoodFacts() {
  const contact = process.env.OFF_CONTACT_EMAIL?.trim() ? "contact email set" : "OFF_CONTACT_EMAIL is not set";
  try {
    const { findOffBarcode } = await import("./lib/off");
    const food = await findOffBarcode("00049000006346"); // a can of Coca-Cola
    console.log(`Open Food Facts answers: ${food?.name ?? "test product not found"} (${contact}).`);
  } catch (error) {
    console.error(`Open Food Facts doesn't work: ${error instanceof Error ? error.message : "unknown error"} (${contact})`);
  }
}

async function checkUsda() {
  try {
    const { findUsdaBarcode, getUsdaFood, searchUsda } = await import("./lib/usda");
    const { basic, branded } = await searchUsda("banana");
    const food = basic[0] && (await getUsdaFood(basic[0].sourceId));
    const names = basic.slice(0, 3).map((f) => f.name).join("; ");
    console.log(`USDA search works: ${basic.length} basic foods (${names}), ${branded.length} branded, count units for the first: ${food?.units.map((u) => `${u.name} ${u.size} g`).join("; ") || "none"}.`);
    const barcode = branded.find((f) => f.barcode)?.barcode;
    if (barcode) console.log(`USDA barcode lookup ${(await findUsdaBarcode(barcode)) ? "works" : "found nothing for a listed product"}.`);
  } catch (error) {
    console.error(`USDA search doesn't work: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}
