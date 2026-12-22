import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../i18n";
import { changeDish } from "../lib/split/bill";
import { billInLanguage, billToKeep, SAMPLE_BILL } from "./sample-bill";

afterEach(() => setDictionary("en", {}));

describe("the bill on the front page", () => {
  it("speaks the language of the page and is kept without it", () => {
    setDictionary("de", { Olives: "Oliven", "The Crooked Fork": "Zur krummen Gabel" });
    const shown = billInLanguage(SAMPLE_BILL, "de");
    expect(shown.title).toBe("Zur krummen Gabel");
    expect(shown.dishes.map((dish) => dish.name).slice(0, 2)).toEqual(["Oliven", "Margherita"]);
    expect(billToKeep(shown, "de")).toEqual(SAMPLE_BILL);
  });
  it("leaves alone what somebody has written over it", () => {
    setDictionary("de", { Olives: "Oliven" });
    const mine = changeDish(billInLanguage(SAMPLE_BILL, "de"), "olives", { name: "Nachos", amount: 500 });
    const kept = billToKeep(mine, "de");
    expect(kept.dishes[0]).toMatchObject({ name: "Nachos", amount: 500 });
    expect(billInLanguage(kept, "de").dishes[0].name).toBe("Nachos");
  });
});
