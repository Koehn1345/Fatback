import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_SECONDS = 365 * 24 * 60 * 60;

const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload).digest("base64url");

export function createToken(key: string, now = Date.now()) {
  const payload = `v1.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${payload}.${sign(payload, key)}`;
}

export function isValidToken(token: string | undefined, key: string, now = Date.now()) {
  if (!token) return false;
  const cut = token.lastIndexOf(".");
  const payload = token.slice(0, cut);
  const actual = Buffer.from(token.slice(cut + 1));
  const expected = Buffer.from(sign(payload, key));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  const [version, expires] = payload.split(".");
  return version === "v1" && Number(expires) * 1000 > now;
}
