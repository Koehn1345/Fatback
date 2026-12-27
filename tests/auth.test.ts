import { describe, expect, it } from "vitest";
import { hashPasscode, verifyPasscode } from "@/lib/passcode.mjs";
import { createToken, isValidToken, SESSION_SECONDS } from "@/lib/session-token";

describe("passcode", () => {
  it("accepts only the right passcode", () => {
    const hash = hashPasscode("correct horse");
    expect(hash).not.toContain("correct");
    expect(verifyPasscode("correct horse", hash)).toBe(true);
    expect(verifyPasscode("correct horsf", hash)).toBe(false);
    expect(hashPasscode("correct horse")).not.toBe(hash);
  });

  it("refuses a malformed hash", () => {
    expect(() => verifyPasscode("x", "hunter2")).toThrow(/hash-passcode/);
  });
});

describe("session cookie", () => {
  const now = Date.UTC(2026, 11, 27);
  const token = createToken("key", now);

  it("lasts a year", () => {
    expect(isValidToken(token, "key", now)).toBe(true);
    expect(isValidToken(token, "key", now + SESSION_SECONDS * 1000 - 1000)).toBe(true);
    expect(isValidToken(token, "key", now + SESSION_SECONDS * 1000)).toBe(false);
  });

  it("rejects tampering and a changed key", () => {
    const [version, expires, signature] = token.split(".");
    expect(isValidToken(`${version}.${Number(expires) + 1}.${signature}`, "key", now)).toBe(false);
    expect(isValidToken(token, "other key", now)).toBe(false);
    for (const bad of [undefined, "", "v1", "..."]) expect(isValidToken(bad, "key", now)).toBe(false);
  });
});
