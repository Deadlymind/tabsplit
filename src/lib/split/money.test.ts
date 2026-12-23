import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { validateEntry } from "./compute";
import { decimalMark, formatMoney, parseAmount, parseRate, plainMoney, shortMoney, signedMoney, toFieldText, wasRounded } from "./money";
import type { Entry } from "./types";

afterEach(() => setDictionary("en", {}));

describe("amounts in the language of the page", () => {
  it("knows the sign before the cents", () => {
    expect(["en", "de", "fr", "pt", "tr", "ru", "ja", "hi", "ar"].map((lang) => decimalMark(lang))).toEqual([".", ",", ",", ",", ",", ",", ".", ".", "."]);
  });
  it("reads three digits behind one sign as the language means them", () => {
    expect(parseAmount("1.234", 2, ",")).toBe(123400);
    expect(parseAmount("1.234", 2, ".")).toBe(123);
    expect(parseAmount("1,234", 2, ".")).toBe(123400);
    expect(parseAmount("1,234", 2, ",")).toBe(123);
    expect(parseAmount("1.234,56", 2, ",")).toBe(123456);
    expect(parseAmount("1.234.567", 2, ",")).toBe(123456700);
  });
  it("does the same where a currency has three places", () => {
    expect(parseAmount("1,200", 3, ".")).toBe(1200000);
    expect(parseAmount("1.200", 3, ".")).toBe(1200);
    expect(parseAmount("1,200", 3, ",")).toBe(1200);
    expect(parseAmount("1.200", 3, ",")).toBe(1200000);
    // A zero in front, or more digits, is no thousand in any language.
    expect(parseAmount("0,125", 3, ".")).toBe(125);
    expect(parseAmount("1,2345", 3, ".")).toBe(1235);
  });
  it("still reads a dot typed on a number pad as the decimal sign", () => {
    expect(parseAmount("12.5", 2, ",")).toBe(1250);
    expect(parseAmount("12.50", 2, ",")).toBe(1250);
    expect(parseAmount("0.125", 3, ",")).toBe(125);
  });
  it("does not take a zero in front for thousands", () => {
    expect(parseAmount("0,125", 2, ".")).toBe(13);
    expect(parseAmount("0.999", 2, ",")).toBe(100);
  });
  it("follows the chosen language by itself", () => {
    setDictionary("de", {});
    expect(parseAmount("1.250", 2)).toBe(125000);
    expect(toFieldText(125050, 2)).toBe("1250,50");
    expect(parseAmount(toFieldText(125050, 2), 2)).toBe(125050);
    expect(formatMoney(125050, "EUR")).toBe("1.250,50\u00a0€");
  });
  it("writes every amount into a field so that it reads the same again", () => {
    for (const mark of [".", ","] as const)
      for (const decimals of [0, 2, 3]) for (const minor of [1, 9, 10, 125, 999, 1000, 1234, 99999, 1234567]) expect(parseAmount(toFieldText(minor, decimals, mark), decimals, mark), `${minor} ${decimals} ${mark}`).toBe(minor);
  });
  it("tells when cents were rounded away", () => {
    expect(wasRounded("1.234", 2, ".")).toBe(true);
    expect(wasRounded("1.230", 2, ".")).toBe(false);
    expect(wasRounded("1.234", 2, ",")).toBe(false);
    expect(wasRounded("2.5", 0, ".")).toBe(true);
    expect(wasRounded("abc", 2, ".")).toBe(false);
  });
});

describe("money on a small plate", () => {
  it("keeps a sign of one letter and leaves out a longer one", () => {
    expect(shortMoney(123456, "EUR", "en")).toBe("€1,234.56");
    expect(shortMoney(1234567, "KWD", "en")).toBe("1,234.567");
    expect(shortMoney(5000, "CAD", "en")).toBe("50.00");
    expect(shortMoney(5000, "PLN", "pl")).toBe("50,00");
  });
  it("leaves no invisible marks behind", () => {
    expect(shortMoney(1234567, "KWD", "ar-u-nu-latn")).toBe("1,234.567");
  });
  it("leaves the currency out for a table that names it once", () => {
    expect(plainMoney(129125, "EUR", { locale: "en" })).toBe("1,291.25");
    expect(plainMoney(129125, "EUR", { locale: "de" })).toBe("1.291,25");
    expect(plainMoney(38700, "EUR", { sign: true, locale: "de" })).toBe("+387,00");
    expect(plainMoney(-9336, "EUR", { sign: true, locale: "en" })).toBe("−93.36");
    expect(plainMoney(0, "EUR", { sign: true, locale: "en" })).toBe("0.00");
    expect(plainMoney(1500, "JPY", { locale: "en" })).toBe("1,500");
  });
});

describe("balances", () => {
  it("carry a plus or a true minus where the language puts it", () => {
    expect(signedMoney(-18264, "EUR", { locale: "en" })).toBe("−€182.64");
    expect(signedMoney(15370, "EUR", { locale: "en" })).toBe("+€153.70");
    expect(signedMoney(-18264, "EUR", { locale: "de" })).toBe("−182,64\u00a0€");
    expect(signedMoney(0, "EUR", { locale: "en" })).toBe("€0.00");
    expect(formatMoney(-18264, "EUR", "en")).toBe("−€182.64");
  });
  it("lose a long currency together with its blank", () => {
    expect(signedMoney(-823077, "KWD", { locale: "en", short: true })).toBe("−823.077");
    expect(signedMoney(5000, "CAD", { locale: "nl", short: true })).toBe("+50,00");
  });
  it("keep the mark that holds the sign in front in Arabic", () => {
    expect(signedMoney(-823077, "KWD", { locale: "ar-u-nu-latn", short: true })).toMatch(/\u200e−823\.077$/u);
  });
});

describe("exchange rates", () => {
  it("reads both decimal signs and refuses what is no rate", () => {
    expect(parseRate("1.17", ".")).toBe(1.17);
    expect(parseRate("1,17", ".")).toBe(1.17);
    expect(parseRate("0,0062", ",")).toBe(0.0062);
    expect(parseRate("17,500", ".")).toBe(17500);
    for (const wrong of ["", "0", "-1", "abc", "1/2"]) expect(parseRate(wrong, "."), wrong).toBeNull();
  });
  it("does not let an entry count for nothing without a word", () => {
    const members = [{ id: "a", name: "Ana" }];
    const entry: Entry = { id: "e", kind: "expense", description: "Tea", amount: 5, currency: "JPY", rate: 0.0006, date: "2026-12-01", category: "food", payers: [{ memberId: "a", amount: 5 }], split: { type: "equal", members: ["a"] }, createdAt: 0, updatedAt: 0 };
    expect(validateEntry(entry, { currency: "EUR", members }).map((issue) => issue.code)).toEqual(["rate"]);
    expect(validateEntry({ ...entry, rate: 0.0062 }, { currency: "EUR", members })).toEqual([]);
    expect(validateEntry({ ...entry, amount: 1e12, payers: [{ memberId: "a", amount: 1e12 }], rate: 1e8 }, { currency: "EUR", members }).map((issue) => issue.code)).toEqual(["rate"]);
  });
});
