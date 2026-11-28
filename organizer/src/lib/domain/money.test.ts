import { describe, expect, it } from "vitest";
import { centsToInput, formatMoney, parseMoneyToCents } from "./money";

describe("parseMoneyToCents", () => {
  it("accepts comma and dot decimals and spaces", () => {
    expect(parseMoneyToCents("25")).toBe(2500);
    expect(parseMoneyToCents("25,5")).toBe(2550);
    expect(parseMoneyToCents("25.05")).toBe(2505);
    expect(parseMoneyToCents("1 234,56")).toBe(123456);
  });

  it("rejects negative, too precise or non-numeric input", () => {
    expect(parseMoneyToCents("-5")).toBeNull();
    expect(parseMoneyToCents("1.234")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("centsToInput / formatMoney", () => {
  it("formats cents for inputs and display", () => {
    expect(centsToInput(2550)).toBe("25.50");
    expect(formatMoney(2550, "EUR", "de-DE")).toBe("25,50 €");
  });
});
