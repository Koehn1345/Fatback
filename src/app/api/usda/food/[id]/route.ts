import { fdcId } from "@/lib/schemas";
import { getUsdaFood, UsdaError } from "@/lib/usda";
import { usdaRoute } from "@/lib/usda-route";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  usdaRoute(async () => {
    const id = fdcId.safeParse((await params).id);
    if (!id.success) throw new UsdaError("That isn't a USDA food.");
    return getUsdaFood(id.data);
  });
