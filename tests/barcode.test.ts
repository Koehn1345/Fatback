import { expect, it } from "vitest";
import { displayBarcode, normalizeBarcode } from "@/lib/barcode";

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

it("expands the short UPC-E codes on cans", () => {
  expect(normalizeBarcode("04904500")).toBe(normalizeBarcode("049000000450")); // ends in 0
  expect(normalizeBarcode("01234531")).toBe(normalizeBarcode("012300000451")); // ends in 3
  expect(normalizeBarcode("01234543")).toBe(normalizeBarcode("012340000053")); // ends in 4
  expect(normalizeBarcode("04252614")).toBe(normalizeBarcode("042100005264")); // ends in 1
  expect(normalizeBarcode("01234565")).toBe(normalizeBarcode("012345000065")); // ends in 5-9
});

it("shows a barcode the way the package does", () => {
  for (const printed of ["049000006346", "4006381333931", "96385074"]) expect(displayBarcode(normalizeBarcode(printed)!)).toBe(printed);
});
