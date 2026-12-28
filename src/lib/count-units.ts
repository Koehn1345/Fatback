/** A way to count a food. `size` is what 1 holds: grams, or ml for liquids. For foods with no known weight it's servings. */
export type CountUnit = { name: string; size: number; isEstimate: boolean };

const SERVING = "serving";
const WEIGHT = /^(g|gr|grams?|kg|mg|ml|l|lbs?|pounds?|oz|onz|ounces?|fl\.? ?oz)\b\.?/i;
const VOLUME = /^(cups?|tbsp|tablespoons?|tsp|teaspoons?|fl\.? ?oz|fluid ounces?|pints?|quarts?|gallons?|liters?|cubic inch(es)?)\b/i;
const SIZE = /^(extra small|small|medium|extra large|large|jumbo)(?=$|[,\s]*\(|,)/i;

/** "1 1/2 cups" is 1.5 and "cups". A label without a number is about 1. */
function splitLabel(label: string): { count: number; name: string } {
  const text = label.trim().replace(/^(about|approx\.?|approximately|~)\s*/i, "");
  const [, whole, top, bottom, decimal, rest] = /^(?:(?:(\d+)[ -]+)?(\d+)\/(\d+)|(\d+(?:\.\d+)?|\.\d+))\s*(.*)$/.exec(text) ?? [];
  if (rest === undefined) return { count: 1, name: text };
  const count = decimal ? Number(decimal) : Number(whole ?? 0) + Number(top) / Number(bottom);
  return Number.isFinite(count) && count > 0 ? { count, name: rest } : { count: 1, name: text };
}

/** Changes the word that is counted: "large egg (raw)" has "egg", "cup, sliced" has "cup". */
function changeNoun(name: string, change: (word: string) => string) {
  const [, head, tail] = /^([^,(]*?)(\s*[,(].*)?$/.exec(name)!;
  return head.replace(/[a-z]+$/i, change) + (tail ?? "");
}

export const singular = (name: string) =>
  changeNoun(name, (word) => {
    if (/(cook|brown|smooth|vegg|^p)ies$/i.test(word)) return word.slice(0, -1);
    if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
    if (/(ch|sh|ss|x|tomato|potato)es$/i.test(word)) return word.slice(0, -2);
    if (/(loa|lea|hal)ves$/i.test(word)) return `${word.slice(0, -3)}f`;
    return /[^su]s$/i.test(word) ? word.slice(0, -1) : word;
  });

const plural = (name: string) =>
  changeNoun(name, (word) => {
    if (/^(each|tbsp|tsp|oz|pkg|small|medium|large|jumbo)$/i.test(word) || /[^s]s$/i.test(word)) return word;
    if (/(ch|sh|ss|x|tomato|potato)$/i.test(word)) return `${word}es`;
    if (/(loa|lea|hal)f$/i.test(word)) return `${word.slice(0, -1)}ves`;
    return /[^aeiou]y$/i.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`;
  });

/** "2 large eggs", "0.5 cup, sliced" */
export const countLabel = (amount: string, name: string) => `${amount} ${Number(amount.replaceAll(",", "")) > 1 ? plural(name) : name}`;

/** The name of one, from a serving label: "1 slice" is "slice", but "6 cookies" is a serving of them. */
export function unitName(label: string | null): string {
  const { count, name } = splitLabel(label ?? "");
  if (!name) return SERVING;
  return (count === 1 ? name : `${SERVING} (${label!.trim()})`).slice(0, 100);
}

/** Count units from a label's serving: the serving, plus one piece if it says how many it holds. */
export function labelUnits(label: string | null, size: number): CountUnit[] {
  const { count, name } = splitLabel(label ?? "");
  const unit = (name: string, size: number): CountUnit => ({ name: name.slice(0, 100), size: Math.max(0.001, Math.round(size * 1000) / 1000), isEstimate: false });
  if (!name || WEIGHT.test(name)) return [unit(SERVING, size)];
  const serving = unit(unitName(label), size);
  return count === 1 ? [serving] : [serving, unit(singular(name), size / count)];
}

/** "large" says little on its own, so "Egg, whole, raw" makes it "large egg". */
function nameSize(unit: string, food: string) {
  const [noun] = food.split(",");
  return /^[a-z]+$/i.test(noun) ? unit.replace(SIZE, (size) => `${size} ${singular(noun).toLowerCase()}`) : unit;
}

/** What people count first: single items of an ordinary size, then servings, then cups and spoons. */
function rank(name: string) {
  if (VOLUME.test(name)) return 3;
  if (/\bserving\b/i.test(name)) return 2;
  return /^(extra small|small)\b/i.test(name) ? 1 : 0;
}

/** Count units from USDA's household portions, such as "0.5 cup" at 60 g. Plain weights are left out. */
export function portionUnits(portions: { label: string; size: number }[], food: string): CountUnit[] {
  const units = new Map<string, CountUnit>();
  for (const { label, size } of portions) {
    const { count, name } = splitLabel(label);
    // "fl oz" stays: with its weight in grams it is a useful way to measure milk.
    if (!name || (WEIGHT.test(name) && !VOLUME.test(name))) continue;
    const [unit] = labelUnits(nameSize(count === 1 ? name : singular(name), food), size / count);
    const key = unit.name.toLowerCase();
    if (!units.has(key)) units.set(key, unit);
  }
  return [...units.values()].sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 30);
}

const words = (name: string) => name.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(singular);
const PLAIN = new Set(["raw", "fresh", "whole", "nfs", "ripe", "with", "skin", "all", "commercial", "variety", "type", "plain", "grade", "a"]);

/** Whether a USDA food is plainly the same thing as mine: "Bananas, raw" is a banana, "Egg, yolk, raw" isn't an egg. */
export function isSameFood(mine: string, usda: string) {
  const wanted = words(mine);
  const found = words(usda);
  return wanted.length > 0 && wanted.every((w) => found.includes(w)) && found.every((w) => wanted.includes(w) || PLAIN.has(w));
}
