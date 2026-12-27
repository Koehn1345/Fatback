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
 * @param {string} passcode
 * @param {string} stored
 */
export function verifyPasscode(passcode, stored) {
  const [scheme, n, r, p, salt, hash] = stored.trim().split(":");
  if (scheme !== "scrypt" || !hash) throw new Error("PASSCODE_HASH is not valid. Run: npm run hash-passcode");
  const expected = Buffer.from(hash, "base64url");
  const actual = derive(passcode, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
