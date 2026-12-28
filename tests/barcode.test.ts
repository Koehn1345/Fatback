import { expect, it } from "vitest";
import { normalizeBarcode } from "@/lib/barcode";

it("treats UPC-A, EAN-13 and GTIN-14 forms of one code as the same", () => {
  const forms = ["049000006346", "0049000006346", "00049000006346", "0 49000 00634 6"];
  expect(new Set(forms.map(normalizeBarcode))).toEqual(new Set(["00049000006346"]));
});

it("keeps different codes apart", () => {
  expect(normalizeBarcode("4006381333931")).toBe("04006381333931");
  expect(normalizeBarcode("96385074")).toBe("00000096385074");
});

it("rejects misreads and things that aren't barcodes", () => {
  for (const bad of ["049000006347", "12345", "", null, undefined, "000000000000", "abc049000006346"]) expect(normalizeBarcode(bad)).toBeNull();
});
