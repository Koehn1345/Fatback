/** Runs once when the server starts, so a bad PASSCODE_HASH shows in the logs before anyone signs in. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { describePasscodeHash, parsePasscodeHash } = await import("./lib/passcode.mjs");
  const stored = process.env.PASSCODE_HASH ?? "";
  if (parsePasscodeHash(stored)) console.log("PASSCODE_HASH is valid.");
  else console.error(`PASSCODE_HASH is not valid: ${describePasscodeHash(stored)}. Run: npm run hash-passcode`);
}
