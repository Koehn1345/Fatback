/** Any printed form of a barcode as 14 digits, so UPC-A and its EAN-13 form match. Null if it isn't one. */
export function normalizeBarcode(code: string | null | undefined): string | null {
  const digits = (code ?? "").replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,14})$/.test(digits) || /^0+$/.test(digits)) return null;
  const upc = digits.length === 8 ? expandUpcE(digits) : null;
  if (upc && hasValidCheckDigit(upc)) return upc;
  const full = digits.padStart(14, "0");
  return hasValidCheckDigit(full) ? full : null;
}

/** Weights 3,1,3,1... from the left of the 14 digits must add up to a multiple of 10. */
const hasValidCheckDigit = (full: string) => [...full].reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 3 : 1), 0) % 10 === 0;

/**
 * UPC-E, the short code on cans and small packages, squeezes the zeros out of a
 * UPC-A code. It always starts with 0 or 1; other 8-digit codes are EAN-8.
 */
function expandUpcE(code: string): string | null {
  const [system, a, b, c, d, e, last, check] = code;
  if (system !== "0" && system !== "1") return null;
  const middle =
    last <= "2" ? `${a}${b}${last}0000${c}${d}${e}` : last === "3" ? `${a}${b}${c}00000${d}${e}` : last === "4" ? `${a}${b}${c}${d}00000${e}` : `${a}${b}${c}${d}${e}0000${last}`;
  return `00${system}${middle}${check}`;
}

/** The 14-digit form the way packages print it: 12 digits (UPC-A), 13 (EAN-13) or 8 (EAN-8). */
export function displayBarcode(barcode: string) {
  if (barcode.startsWith("000000")) return barcode.slice(6);
  return barcode.replace(/^0{1,2}/, "");
}
