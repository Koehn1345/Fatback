import { normalizeBarcode } from "@/lib/barcode";
import { lookUpBarcode } from "@/lib/barcode-lookup";
import { LookupError } from "@/lib/lookup";
import { lookupRoute } from "@/lib/lookup-route";

export const GET = (_: Request, { params }: { params: Promise<{ code: string }> }) =>
  lookupRoute(async () => {
    const barcode = normalizeBarcode((await params).code);
    if (!barcode) throw new LookupError("That isn't a valid barcode. Check the number and try again.");
    return lookUpBarcode(barcode);
  });
