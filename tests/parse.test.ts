import { expect, it } from "vitest";
import { parseAmount } from "@/lib/parse";

it.each([
  ["", null],
  ["  ", null],
  ["12", 12],
  ["1.5", 1.5],
  ["1,5", 1.5],
  [".5", 0.5],
  ["1,200", 1200],
  ["0", 0],
  ["-3", undefined],
  ["1e5", undefined],
  ["12g", undefined],
  [".", undefined],
])("reads %j as %j", (text, value) => {
  expect(parseAmount(text)).toBe(value);
});
