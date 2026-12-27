import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "./env";
import { createToken, isValidToken, SESSION_SECONDS } from "./session-token";

const production = process.env.NODE_ENV === "production";
const COOKIE = production ? "__Host-session" : "session";

/** Includes the passcode hash, so changing the passcode signs out every device. */
const signingKey = () => `${env.sessionSecret}:${env.passcodeHash}`;

export async function isSignedIn() {
  return isValidToken((await cookies()).get(COOKIE)?.value, signingKey());
}

/** Call first in every page and server action. */
export async function requireAuth() {
  if (!(await isSignedIn())) redirect("/login");
}

export async function startSession() {
  (await cookies()).set(COOKIE, createToken(signingKey()), {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).set(COOKIE, "", { httpOnly: true, secure: production, sameSite: "lax", path: "/", maxAge: 0 });
}
