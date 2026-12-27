/**
 * Reads a number someone typed. Blank is null (unknown); anything that isn't
 * a non-negative number is undefined (a mistake to point out).
 */
export function parseAmount(text: string): number | null | undefined {
  let t = text.trim();
  if (t === "") return null;
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replaceAll(",", "");
  else t = t.replace(",", ".");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return undefined;
  return Number(t);
}
