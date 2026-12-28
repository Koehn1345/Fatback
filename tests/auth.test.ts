import { describe, expect, it } from "vitest";
import { describePasscodeHash, hashPasscode, parsePasscodeHash, verifyPasscode } from "@/lib/passcode.mjs";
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
    const hash = hashPasscode("correct horse");
    for (const bad of ["", hash.slice(0, -1), hash.replace("scrypt:", "")]) expect(parsePasscodeHash(bad)).toBeNull();
  });

  it("accepts a hash pasted with quotes, its name or line breaks", () => {
    const hash = hashPasscode("correct horse");
    for (const pasted of [`"${hash}"`, `PASSCODE_HASH=${hash}`, ` ${hash}\n`, `${hash.slice(0, 40)}\n${hash.slice(40)}`]) {
      expect(verifyPasscode("correct horse", pasted)).toBe(true);
      expect(verifyPasscode("wrong", pasted)).toBe(false);
    }
  });

  it("describes a bad value without revealing it", () => {
    expect(describePasscodeHash(hashPasscode("x"))).toMatch(/^83 characters .* 6 parts .* starts with/);
    expect(describePasscodeHash("hunter2")).not.toContain("hunter2");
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
