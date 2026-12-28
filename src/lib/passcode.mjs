import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const N = 2 ** 15;
const R = 8;
const P = 1;
const derive = (passcode, salt, n, r, p) =>
  scryptSync(passcode.normalize("NFKC"), salt, 32, { N: n, r, p, maxmem: 256 * n * r });

/** @param {string} passcode */
export function hashPasscode(passcode) {
  const salt = randomBytes(16);
  const hash = derive(passcode, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64url"), hash.toString("base64url")].join(":");
}

/**
 * Finds the hash in a pasted value, ignoring line breaks, quotes or a leading
 * "PASSCODE_HASH=". Returns null if there isn't a complete one.
 * @param {string} stored
 */
export function parsePasscodeHash(stored) {
  const match = stored.replace(/\s+/g, "").match(/scrypt:(\d+):(\d+):(\d+):([\w-]{22}):([\w-]{43})/);
  if (!match) return null;
  const [, n, r, p, salt, hash] = match;
  return {
    n: Number(n),
    r: Number(r),
    p: Number(p),
    salt: Buffer.from(salt, "base64url"),
    hash: Buffer.from(hash, "base64url"),
  };
}

/**
 * What a bad value looks like, without any of its content, so it is safe to log.
 * @param {string} stored
 */
export function describePasscodeHash(stored) {
  const value = stored.trim();
  return `${value.length} characters (expected 83), ${value.split(":").length} parts between colons (expected 6), ${
    value.startsWith("scrypt:") ? "starts" : "doesn't start"
  } with "scrypt:"`;
}

/**
 * @param {string} passcode
 * @param {string} stored
 */
export function verifyPasscode(passcode, stored) {
  const parsed = parsePasscodeHash(stored);
  if (!parsed) throw new Error("PASSCODE_HASH is not valid. Run: npm run hash-passcode");
  return timingSafeEqual(parsed.hash, derive(passcode, parsed.salt, parsed.n, parsed.r, parsed.p));
}
