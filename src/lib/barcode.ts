/** Any printed form of a barcode as 14 digits, so UPC-A and its EAN-13 form match. Null if it isn't one. */
export function normalizeBarcode(code: string | null | undefined): string | null {
  const digits = (code ?? "").replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,14})$/.test(digits) || /^0+$/.test(digits)) return null;
  const full = digits.padStart(14, "0");
  // Check digit: weights 3,1,3,1... from the left of the 14 digits must add up to a multiple of 10.
  const sum = [...full].reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return sum % 10 === 0 ? full : null;
}
