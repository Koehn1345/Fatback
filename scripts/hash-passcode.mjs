import { randomBytes } from "node:crypto";
import { hashPasscode } from "../src/lib/passcode.mjs";

const MIN_LENGTH = 6;

/** Reads a line without showing it. */
function ask(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const { stdin } = process;
    let value = "";
    stdin.setRawMode?.(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") process.exit(130);
        if (char === "\r" || char === "\n") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        value = char === "\u007f" || char === "\b" ? value.slice(0, -1) : value + char;
      }
    };
    stdin.on("data", onData);
  });
}

const passcode = await ask(`Choose a passcode (at least ${MIN_LENGTH} characters, hidden while you type): `);
if (passcode.length < MIN_LENGTH) {
  console.error(`Too short. Use at least ${MIN_LENGTH} characters.`);
  process.exit(1);
}
if (process.stdin.isTTY && (await ask("Type it again: ")) !== passcode) {
  console.error("Those didn't match. Nothing was created.");
  process.exit(1);
}
console.log(`\nPASSCODE_HASH=${hashPasscode(passcode)}`);
console.log(`\nIf you don't have a SESSION_SECRET yet, use this one:\nSESSION_SECRET=${randomBytes(32).toString("base64url")}`);
