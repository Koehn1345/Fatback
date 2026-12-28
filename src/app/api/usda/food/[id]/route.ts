import { LookupError } from "@/lib/lookup";
import { lookupRoute } from "@/lib/lookup-route";
import { getUsdaFood } from "@/lib/usda";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  lookupRoute(async () => {
    const { id } = await params;
    if (!/^\d{1,12}$/.test(id)) throw new LookupError("That isn't a USDA food.");
    return getUsdaFood(id);
  });
