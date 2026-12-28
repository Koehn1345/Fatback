import "server-only";
import { isSignedIn } from "./auth";
import { UsdaError } from "./usda";

/** Answers a signed-in request with JSON, turning USDA problems into a message the app can show. */
export async function usdaRoute(run: () => Promise<unknown>): Promise<Response> {
  if (!(await isSignedIn())) return Response.json({ error: "You're signed out. Reload the app to sign in." }, { status: 401 });
  try {
    return Response.json(await run());
  } catch (error) {
    if (error instanceof UsdaError) return Response.json({ error: error.message }, { status: 502 });
    throw error;
  }
}
