import "server-only";
import { isSignedIn } from "./auth";
import { LookupError } from "./lookup";

/** Answers a signed-in request with JSON, turning lookup problems into a message the app can show. */
export async function lookupRoute(run: () => Promise<unknown>): Promise<Response> {
  if (!(await isSignedIn())) return Response.json({ error: "You're signed out. Reload the app to sign in." }, { status: 401 });
  try {
    return Response.json(await run());
  } catch (error) {
    if (error instanceof LookupError) return Response.json({ error: error.message }, { status: 502 });
    throw error;
  }
}
