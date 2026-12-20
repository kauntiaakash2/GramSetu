import { expect, it } from "vitest";
import { amount } from "./data";

it("converts editable quantities and costs without rounding an invalid entry", () => {
  expect(amount("0.001", 3)).toBe(1);
  expect(amount("0.29", 2)).toBe(29);
  expect(amount("0", 2)).toBe(0);
  for (const invalid of ["", "-1", "2e3", "1.0001", "999999999999999999"])
    expect(amount(invalid, 3)).toBeNaN();
});
