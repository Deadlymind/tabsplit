import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { addReceipt, type Bill } from "./bill";
import { readReceipt } from "./receipt";

const lines = (...text: string[]) => text.join("\n");
/** The dishes as "name amount", in minor units. */
const dishes = (text: string, currency = "EUR") => readReceipt(text, currency).dishes.map(({ name, amount }) => `${name} ${amount}`);

afterEach(() => setDictionary("en", {}));

describe("the text of a receipt", () => {
  it("becomes one dish a line", () => {
    expect(readReceipt("Margherita  11.50\n2x Beer ..... 9.00 €\n\nThank you!\nWater €3\nSubtotal 23.50\nTotal: 23.50", "EUR")).toEqual({
      dishes: [
        { name: "Margherita", amount: 1150 },
        { name: "2x Beer", amount: 900 },
        { name: "Water", amount: 300 },
      ],
      tax: 0,
      tip: 0,
      discount: 0,
      fits: true,
      total: 2350,
      others: ["Subtotal", "Total"],
    });
  });
  it("keeps numbers that belong to the name", () => {
    expect(dishes("7up 2.50\nPizza no. 4 12.00\nHaus Riesling 2019 24.00")).toEqual(["7up 250", "Pizza no. 4 1200", "Haus Riesling 2019 2400"]);
    expect(dishes("Ramen 1,250", "JPY")).toEqual(["Ramen 1250"]);
  });
  it("puts tax and tip where they belong, and never a payment, a table or the time on the table", () => {
    // 23.00 + 4.50 + 4.00 = 31.50, with 2.20 tax 33.70, and with 4.00 tip 37.70.
    const paper = lines("THE CROOKED FORK", "12/08/2026 19:45", "Table 12", "Guests: 4", "Check #1042", "2x Margherita 23.00", "Beer 4.50", "Water $4.00", "Subtotal 31.50", "Tax 8% 2.20", "Total 33.70", "Tip 4.00", "Visa ****1234 37.70", "Change 0.00");
    const read = readReceipt(paper, "USD");
    expect(read.dishes.map((dish) => dish.amount)).toEqual([2300, 450, 400]);
    expect([read.tax, read.tip, read.discount, read.fits]).toEqual([220, 400, 0, true]);
    const bill = addReceipt<Pick<Bill, "dishes" | "tax" | "tip">>({ dishes: [], tax: 0, tip: 0 }, read);
    expect(bill.dishes.reduce((sum, dish) => sum + dish.amount, 0) + bill.tax + bill.tip).toBe(3770);
  });
  it("leaves out a tax that the prices contain already", () => {
    setDictionary("de", {});
    const paper = lines("Gasthaus zur Krone", "Hauptstr. 12", "12.08.2026 19:45 Uhr", "Tisch 5", "2 x Schnitzel 29,80 A", "Helles 0,5l 4,90 B", "Kaiserschmarrn 8,50 €", "Gesamt 43,20", "inkl. 19% MwSt 6,90", "Gegeben BAR 50,00", "Rückgeld 6,80");
    const read = readReceipt(paper, "EUR");
    expect(read.dishes).toEqual([{ name: "2 x Schnitzel", amount: 2980 }, { name: "Helles 0,5l", amount: 490 }, { name: "Kaiserschmarrn", amount: 850 }]);
    // The number of the house costs nothing: without it the dishes come to the total.
    expect([read.tax, read.fits, read.others.includes("Hauptstr")]).toEqual([0, true, true]);
    // Without a sum the word decides. "MwSt" is in the prices here, "Tax" comes on top there.
    expect(readReceipt("Suppe 5,00\nMwSt 7% 0,33", "EUR").tax).toBe(0);
    setDictionary("en", {});
    expect(readReceipt("Soup 5.00\nTax 0.40", "USD").tax).toBe(40);
    expect(readReceipt("Soup 5.00\nIncluding tax 0.40", "USD").tax).toBe(0);
  });
  it("takes a discount off every dish in proportion, however the minus is written", () => {
    // 5.00 off 30.00 is a sixth: 20.00 becomes 16.67 and 10.00 becomes 8.33.
    for (const line of ["Discount -5.00", "Discount −5.00", "Discount 5.00", "Lunch deal 5.00-", "Lunch deal (5.00)", "Voucher -€5.00", "Voucher €-5.00", "Coupon - 5.00"]) {
      const read = readReceipt(lines("Pizza 20.00", "Wine 10.00", line, "Total 25.00"), "EUR");
      expect(read.dishes, line).toEqual([{ name: "Pizza", amount: 1667 }, { name: "Wine", amount: 833 }]);
      expect([read.discount, read.fits], line).toEqual([500, true]);
    }
    // When the prices are lower already, it is not taken off twice.
    expect(readReceipt(lines("Pizza 20.00", "Wine 10.00", "You saved a discount of 5.00", "Total 30.00"), "EUR")).toMatchObject({ discount: 0, fits: true, dishes: [{ amount: 2000 }, { amount: 1000 }] });
    // More than the dishes cost cannot be taken off.
    expect(readReceipt("Pizza 4.00\nVoucher -10.00", "EUR")).toMatchObject({ discount: 0, dishes: [{ amount: 400 }], others: ["Voucher"] });
  });
  it("says when the sums on the paper are others", () => {
    expect(readReceipt("Pizza 12.00\nWine 1B.00\nTotal 30.00", "EUR")).toMatchObject({ fits: false, total: 3000 });
    expect(readReceipt("Pizza 12.00\nWine 18.00", "EUR").fits).toBeNull();
  });
  it("takes one tip and no suggestions", () => {
    const paper = lines("Pizza 20.00", "Wine 5.00", "Total 25.00");
    expect(readReceipt(`${paper}\nTip 5.00`, "USD")).toMatchObject({ tip: 500, others: ["Total"] });
    expect(readReceipt(`${paper}\nTip 18% 4.50\nTip 20% 5.00`, "USD")).toMatchObject({ tip: 0, others: ["Total", "Tip 18%", "Tip 20%"] });
  });
  it("reads a list that somebody typed", () => {
    expect(dishes("Pizza 12\nBeer 4.50\n- Wine - 18\n• Olives 3.20\nBar snacks 5.50\nTable water 3.00")).toEqual(["Pizza 1200", "Beer 450", "Wine 1800", "Olives 320", "Bar snacks 550", "Table water 300"]);
    expect(dishes("12.50\n8.00")).toEqual([" 1250", " 800"]);
    expect(dishes("Margherita\n11.50\nBeer\n9.00")).toEqual(["Margherita 1150", "Beer 900"]);
  });
  it("counts a dish once when the line below says how many there were", () => {
    expect(dishes("Cola 5.00\n  2 x 2.50\nPizza 9.00")).toEqual(["Cola 500", "Pizza 900"]);
    expect(dishes("Cola\n  2 x 2.50\nPizza 9.00")).toEqual(["2x Cola 500", "Pizza 900"]);
    expect(dishes("Cola\n  2 x 2.50  5.00\nPizza 9.00")).toEqual(["Cola 500", "Pizza 900"]);
  });
  it("does not take a day, a time or a telephone number for a price", () => {
    expect(dishes("12.08.2026\n2026-08-12\n12 Aug 2026\nAug 12, 2026\n19:45\n7:45 PM\nTel. 030 1234567\n+49 30 1234567\n030-1234567\nTea 2.00")).toEqual(["Tea 200"]);
  });
  it("knows the words of other languages, also those without Latin letters", () => {
    expect(readReceipt("Борщ 350.00\nПельмени 420.00\nИтого 770.00\nНаличными 1000.00\nСдача 230.00", "EUR")).toMatchObject({ dishes: [{ amount: 35000 }, { amount: 42000 }], fits: true });
    expect(readReceipt("ラーメン ¥1,250\nギョーザ 480円\n小計 1,730\n外税10% 173\n合計 ¥1,903\n現金 2,000\nお釣り 97", "JPY")).toMatchObject({ dishes: [{ name: "ラーメン", amount: 1250 }, { name: "ギョーザ", amount: 480 }], tax: 173, fits: true });
    setDictionary("fr", {});
    expect(readReceipt("Steak frites 18,50\nVin rouge 6,00\nTotal TTC 24,50\nDont TVA 10% 2,23\nCB 24,50", "EUR")).toMatchObject({ dishes: [{ amount: 1850 }, { amount: 600 }], tax: 0, fits: true });
    setDictionary("tr", {});
    expect(readReceipt("Mercimek 80,00\nİNDİRİM -8,00\nTOPLAM 72,00\nKDV %10 6,55\nNakit 100,00\nPara üstü 28,00", "TRY")).toMatchObject({ dishes: [{ name: "Mercimek", amount: 7200 }], discount: 800, tax: 0, fits: true });
  });
  it("keeps a whole price without cents", () => {
    expect(dishes("Rösti 18.-\nBier 5.50\nTotal CHF 23.50", "CHF")).toEqual(["Rösti 1800", "Bier 550"]);
  });
  it("adds to a bill and leaves the rest of it alone", () => {
    const bill = { title: "Dinner", dishes: [{ id: "a", name: "Bread", amount: 300, members: ["x"] }], tax: 10, tip: 0 };
    const next = addReceipt(bill, { dishes: [{ name: "Tea", amount: 200 }], tax: 5, tip: 50 });
    expect(next).toMatchObject({ title: "Dinner", tax: 15, tip: 50, dishes: [{ id: "a", members: ["x"] }, { name: "Tea", amount: 200, members: [] }] });
  });
});
