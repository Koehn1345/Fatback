import { lookupRoute } from "@/lib/lookup-route";
import { estimateUnit } from "@/lib/usda";

/** What 1 of a food probably weighs, or null. `name` is the food's name. */
export const GET = (request: Request) =>
  lookupRoute(() => estimateUnit((new URL(request.url).searchParams.get("name") ?? "").slice(0, 200)));
