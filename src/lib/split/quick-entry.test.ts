import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { type QuickEntry, readQuick } from "./quick-entry";
import { QUICK_WORDS } from "./quick-words";
import type { Group } from "./types";

const group: Pick<Group, "members" | "currency"> = {
  currency: "EUR",
  members: [
    { id: "ana", name: "Ana" },
    { id: "tom", name: "Tom" },
    { id: "mira", name: "Mira" },
    { id: "jo", name: "Jo" },
  ],
};
// A Tuesday.
const today = "2026-12-22";
const read = (line: string, patch: Partial<typeof group> = {}, lang = "en") => readQuick(line, { ...group, ...patch }, { today, lang });
/** Only the parts that differ from "everybody shares, nobody is named". */
const short = (line: string, patch?: Partial<typeof group>) => {
  const { kind, description, amount, payers, people } = read(line, patch);
  return [kind, description, amount, payers.join(" "), people?.join(" ") ?? "all"].join(" | ");
};

afterEach(() => setDictionary("en", {}));

describe("one line becomes an entry", () => {
  it("understands the example from the brief", () => {
    const entry = read("pizza 24 Ana for all but Tom");
    expect(entry).toMatchObject({ kind: "expense", description: "Pizza", amount: 2400, currency: "EUR", payers: ["ana"], people: ["ana", "mira", "jo"], day: null, strangers: [] } satisfies Partial<QuickEntry>);
    expect(entry.read).toEqual([
      { part: "what", text: "pizza" },
      { part: "amount", text: "24" },
      { part: "payer", text: "Ana" },
      { part: "people", text: "all" },
      { part: "people", text: "Tom" },
    ]);
  });
  it.each([
    ["pizza 24", "expense | Pizza | 2400 |  | all"],
    ["24 pizza", "expense | Pizza | 2400 |  | all"],
    ["Ana paid 24 for pizza", "expense | Pizza | 2400 | ana | all"],
    ["Ana paid 24.50 for pizza with Tom", "expense | Pizza | 2450 | ana | ana tom"],
    ["pizza 24 paid by Ana for Tom and Mira", "expense | Pizza | 2400 | ana | tom mira"],
    ["pizza for Tom, Mira & Jo 24 Ana", "expense | Pizza | 2400 | ana | tom mira jo"],
    ["Ana and Tom paid 30 for the taxi", "expense | Taxi | 3000 | ana tom | all"],
    ["taxi 30 Ana and Tom", "expense | Taxi | 3000 | ana | ana tom"],
    ["petrol 50 ana, tom and jo split", "expense | Petrol | 5000 | ana | ana tom jo"],
    ["hotel 3 nights 240 Ana for Tom, Jo and me", "expense | Hotel 3 nights | 24000 | ana | ana tom jo"],
    ["groceries 41,20 Mira for everyone except Ana and Jo", "expense | Groceries | 4120 | mira | tom mira"],
    ["wine 18 Tom without Jo", "expense | Wine | 1800 | tom | ana tom mira"],
    ["bread and cheese 12 Jo", "expense | Bread and cheese | 1200 | jo | all"],
    ["present for grandma 30 Ana", "expense | Present for grandma | 3000 | ana | all"],
    ["Tom's birthday cake 32 Ana for all but Tom", "expense | Tom's birthday cake | 3200 | ana | ana mira jo"],
    ["pizza 24 Ana Tom Mira", "expense | Pizza | 2400 | ana | ana tom mira"],
    ["for Ana, Tom and Jo museum 45 mira", "expense | Museum | 4500 | mira | ana tom jo"],
    ["nothing but chips 6 tom", "expense | Nothing but chips | 600 | tom | all"],
    ["split between Ana and Jo: petrol 50, Ana paid", "expense | Petrol | 5000 | ana | ana jo"],
    // Everybody who is named is heard: those before "for" paid.
    ["lunch 20.05 Ana and Tom for Mira and Jo", "expense | Lunch | 2005 | ana tom | mira jo"],
    ["lunch 20 Ana, Tom for all but Mira", "expense | Lunch | 2000 | ana tom | ana tom jo"],
    ["lunch 20 Ana and Tom for all", "expense | Lunch | 2000 | ana tom | ana tom mira jo"],
    ["Tom lunch 20 by Ana for Mira", "expense | Lunch | 2000 | ana | tom mira"],
  ])("%s", (line, wanted) => expect(short(line)).toBe(wanted));

  it("takes the price and not a number that counts something", () => {
    expect(short("3 beers 12 Ana")).toBe("expense | 3 beers | 1200 | ana | all");
    expect(short("2 pizzas 24")).toBe("expense | 2 pizzas | 2400 |  | all");
    expect(short("12 for 3 pizzas Ana")).toBe("expense | 3 pizzas | 1200 | ana | all");
    expect(short("bus 42 3.50 Tom")).toBe("expense | Bus 42 | 350 | tom | all");
    expect(short("7up 2.50 Jo")).toBe("expense | 7up | 250 | jo | all");
    expect(short("room 101 €240 Ana")).toBe("expense | Room 101 | 24000 | ana | all");
    expect(short("10% off jacket 80 Mira")).toBe("expense | 10% off jacket | 8000 | mira | all");
  });
  it("reads currencies as signs and codes, and takes a dollar for the dollar of the group", () => {
    expect(read("taxi £20 Tom")).toMatchObject({ amount: 2000, currency: "GBP", description: "Taxi" });
    expect(read("ramen 1,200 JPY Ana")).toMatchObject({ amount: 1200, currency: "JPY", description: "Ramen" });
    expect(read("coffee 4.5 usd")).toMatchObject({ amount: 450, currency: "USD" });
    expect(read("coffee $4.5", { currency: "AUD" })).toMatchObject({ amount: 450, currency: "AUD" });
    expect(read("coffee $4.5")).toMatchObject({ amount: 450, currency: "USD" });
    // Three small letters in front of a number are a word, not a currency.
    expect(read("pen 3 Ana")).toMatchObject({ description: "Pen", amount: 300, currency: "EUR" });
  });
  it("reads the words people use for money", () => {
    expect(read("ramen 1200 yen Ana")).toMatchObject({ amount: 1200, currency: "JPY", description: "Ramen", payers: ["ana"] });
    expect(read("taxi 20 euros Tom", { currency: "USD" })).toMatchObject({ amount: 2000, currency: "EUR", description: "Taxi" });
    expect(read("coffee 4 dollars", { currency: "AUD" })).toMatchObject({ amount: 400, currency: "AUD", description: "Coffee" });
    expect(read("taxi A$20 Tom")).toMatchObject({ amount: 2000, currency: "AUD", description: "Taxi" });
    expect(read("thali Rs. 500 Ana")).toMatchObject({ amount: 50000, currency: "INR", description: "Thali" });
    // Pounds are also a weight, and the Euro is also a tournament.
    expect(read("pie 12 pounds Ana")).toMatchObject({ amount: 1200, currency: "GBP", description: "Pie" });
    expect(read("beef 2 pounds 12 Ana")).toMatchObject({ amount: 1200, currency: "EUR", description: "Beef 2 pounds" });
    expect(read("Euro 2028 tickets 60 Ana")).toMatchObject({ amount: 6000, currency: "EUR", description: "Euro 2028 tickets" });
    // "Fr." is a Friday, unless the group counts in francs.
    expect(read("Taxi Fr. 24 Ana", { currency: "CHF" }, "de")).toMatchObject({ amount: 2400, currency: "CHF", description: "Taxi" });
    expect(read("Kino Fr. 24 Ana", {}, "de")).toMatchObject({ amount: 2400, currency: "EUR" });
  });
  it("works out a small sum", () => {
    expect(short("tickets 4 x 12.50 Tom")).toBe("expense | Tickets | 5000 | tom | all");
    expect(short("tickets 4x12.50 Tom")).toBe("expense | Tickets | 5000 | tom | all");
    expect(short("snacks 12 + 8.50 + 3 Ana")).toBe("expense | Snacks | 2350 | ana | all");
    expect(short("cheese 0.35 x 3.30 Ana")).toBe("expense | Cheese | 116 | ana | all");
    expect(read("museum 4 x €12.50 Ana", { currency: "USD" })).toMatchObject({ amount: 5000, currency: "EUR", description: "Museum" });
    expect(short("2x4 planks 12 Ana")).toBe("expense | 2x4 planks | 1200 | ana | all");
    expect(short("3 x beer 4.50 Ana")).toBe("expense | 3 x beer | 450 | ana | all");
    expect(read("999999999 x 999999999 Ana").amount).toBeNull();
    setDictionary("de", {});
    expect(read("Kino 3 x 9,90 Ana", {}, "de")).toMatchObject({ amount: 2970, description: "Kino" });
  });
  it("knows who is meant by with, me and only", () => {
    expect(short("pizza 24 Ana with Tom")).toBe("expense | Pizza | 2400 | ana | ana tom");
    expect(short("pizza 24 Ana for all but me")).toBe("expense | Pizza | 2400 | ana | tom mira jo");
    expect(short("pizza 24 Ana for everyone except Tom and me")).toBe("expense | Pizza | 2400 | ana | mira jo");
    expect(short("pizza 24 Ana only Tom")).toBe("expense | Pizza | 2400 | ana | tom");
    // Nobody is named as the payer: the guess that follows has to count them in, or out.
    expect(read("pizza 24 with Tom")).toMatchObject({ payers: [], people: ["tom"], payerToo: true });
    expect(read("pizza 24 for me")).toMatchObject({ payers: [], people: null, payerToo: true });
    expect(read("pizza 24 for all but me")).toMatchObject({ payers: [], payerToo: false });
    expect(read("pizza 24 Ana with Tom").payerToo).toBeNull();
    setDictionary("de", {});
    expect(read("Pizza 24 Ana für alle außer mir", {}, "de")).toMatchObject({ people: ["tom", "mira", "jo"], description: "Pizza" });
  });
  it("reads dates in figures, and leaves alone what can mean two days", () => {
    expect(read("dinner 45 Mira 24/12")).toMatchObject({ day: "2026-12-24", amount: 4500, description: "Dinner" });
    expect(read("dinner 45 Mira 12/24/2026")).toMatchObject({ day: "2026-12-24", amount: 4500 });
    expect(read("dinner 12.12. 45 Mira")).toMatchObject({ day: "2026-12-12", amount: 4500, description: "Dinner" });
    expect(read("dinner 45 Mira 3/4")).toMatchObject({ day: null, amount: 4500, description: "Dinner 3/4" });
    expect(read("24/7 parking 12 Jo")).toMatchObject({ day: null, amount: 1200, description: "24/7 parking" });
    // A price at the end of a sentence stays a price.
    expect(read("pizza 12.10. Ana paid")).toMatchObject({ day: null, amount: 1210, payers: ["ana"] });
    expect(read("room 45 12.10 Tom")).toMatchObject({ day: null, amount: 1210, description: "Room 45" });
    setDictionary("de", {});
    expect(read("Essen 45 Mira 24.12", {}, "de")).toMatchObject({ day: "2026-12-24", amount: 4500, description: "Essen" });
    expect(read("Essen 12.12. 45,50 Mira", {}, "de")).toMatchObject({ day: "2026-12-12", amount: 4550 });
    expect(read("2 Pizzen 24.12 Ana", {}, "de")).toMatchObject({ day: null, amount: 2412, description: "2 Pizzen" });
    setDictionary("ja", {});
    expect(read("ラーメン 1200 Ana 12/24", { currency: "JPY" }, "ja")).toMatchObject({ day: "2026-12-24", amount: 1200 });
  });
  it("understands days, also over the turn of the year", () => {
    expect(read("yesterday pizza 24 Ana")).toMatchObject({ day: "2026-12-21", description: "Pizza", payers: ["ana"] });
    expect(read("pizza 24 Ana on Friday")).toMatchObject({ day: "2026-12-18", description: "Pizza" });
    expect(read("pizza 24 Ana tuesday")).toMatchObject({ day: "2026-12-22" });
    expect(read("train 31 Dec 40 Tom")).toMatchObject({ day: "2026-12-31", amount: 4000, description: "Train" });
    expect(read("train 40 Tom 3 january")).toMatchObject({ day: "2027-01-03", amount: 4000 });
    expect(read("train 40 Tom 12 oct")).toMatchObject({ day: "2026-10-12", amount: 4000 });
    expect(read("train 40 Tom 2026-11-30")).toMatchObject({ day: "2026-11-30", amount: 4000 });
    expect(read("Sunday roast 40 Ana")).toMatchObject({ day: null, description: "Sunday roast" });
  });
  it("knows repayments and refunds", () => {
    expect(read("Tom paid Ana 20")).toMatchObject({ kind: "transfer", payers: ["tom"], to: "ana", amount: 2000, people: null });
    expect(read("Tom paid Ana back 20.50")).toMatchObject({ kind: "transfer", payers: ["tom"], to: "ana", amount: 2050 });
    expect(read("Jo gave Mira 15")).toMatchObject({ kind: "transfer", payers: ["jo"], to: "mira" });
    expect(read("Ana lent Tom 20")).toMatchObject({ kind: "transfer", payers: ["ana"], to: "tom" });
    expect(read("Tom owes Ana 20")).toMatchObject({ kind: "transfer", payers: ["ana"], to: "tom", amount: 2000 });
    expect(read("Tom → Ana 20")).toMatchObject({ kind: "transfer", payers: ["tom"], to: "ana" });
    expect(read("Ana paid Tom's ticket 12")).toMatchObject({ kind: "expense", payers: ["ana"], description: "Tom's ticket" });
    expect(read("refund train tickets 40 Ana")).toMatchObject({ kind: "income", payers: ["ana"], amount: 4000, description: "Refund train tickets" });
    expect(read("Ana got back 40 for the deposit")).toMatchObject({ kind: "income", payers: ["ana"], description: "Deposit" });
    expect(read("Ana got 40 back for the tickets")).toMatchObject({ kind: "income", payers: ["ana"], description: "Tickets", amount: 4000 });
    expect(read("Tom gave Ana 20 back")).toMatchObject({ kind: "transfer", payers: ["tom"], to: "ana", description: "" });
    expect(read("Tom paid Ana back 20 for the taxi")).toMatchObject({ kind: "transfer", description: "Taxi" });
  });
  it("takes a minus for money that came back, as the app writes it itself", () => {
    expect(short("deposit -30 Ana")).toBe("income | Deposit | 3000 | ana | all");
    for (const line of ["deposit −30 Ana", "deposit −€30.00 Ana", "deposit €-30 Ana", "-30 deposit Ana", "deposit –30.00 € Ana"]) expect(read(line), line).toMatchObject({ kind: "income", amount: 3000, currency: "EUR", description: "Deposit", payers: ["ana"] });
    // A dash is no minus.
    expect(short("pizza - 24 Ana")).toBe("expense | Pizza | 2400 | ana | all");
    expect(short("3-4 beers 12 Ana")).toBe("expense | 3-4 beers | 1200 | ana | all");
    expect(short("T-shirt 12 Ana")).toBe("expense | T-shirt | 1200 | ana | all");
  });
  it("hears that something comes back", () => {
    expect(read("rent 900 Tom every month")).toMatchObject({ every: "month", description: "Rent", payers: ["tom"], people: null });
    expect(read("weekly shop 60 Mira")).toMatchObject({ every: "week", description: "Shop" });
    expect(read("rent 900 Tom").every).toBeNull();
    setDictionary("fr", {});
    expect(read("loyer 900 Tom tous les mois", {}, "fr")).toMatchObject({ every: "month", people: null, description: "Loyer" });
  });
  it("reads uneven shares", () => {
    expect(read("groceries 50 Ana for Ana, Tom x2 and Jo")).toMatchObject({ people: ["ana", "tom", "jo"], weights: { tom: 200 } });
    expect(read("groceries 50 Ana, Tom x1.5", {}).weights).toEqual({ tom: 150 });
    // Also with a space or the real sign, and never as the price.
    expect(read("groceries 50 Ana for Ana, Tom x 2 and Jo")).toMatchObject({ amount: 5000, weights: { tom: 200 }, people: ["ana", "tom", "jo"] });
    expect(read("groceries 50 Ana for Ana, Tom ×2 and Jo")).toMatchObject({ amount: 5000, weights: { tom: 200 }, people: ["ana", "tom", "jo"] });
  });
  it("finds names whatever their case, accents and length", () => {
    const members = [{ id: "z", name: "Zoë" }, { id: "mj", name: "Mary Jane" }, { id: "m", name: "Mark" }, { id: "k1", name: "Kim Lee" }, { id: "k2", name: "Kim Roe" }];
    expect(read("cinema 30 zoe for mary jane and mark", { members })).toMatchObject({ payers: ["z"], people: ["mj", "m"] });
    expect(read("cinema 30 Mary", { members })).toMatchObject({ payers: ["mj"], description: "Cinema" });
    // Two people are called Kim: the first name alone does not say who is meant.
    expect(read("cinema 30 Kim", { members })).toMatchObject({ payers: [], description: "Cinema Kim" });
    expect(read("cinema 30 kim roe", { members })).toMatchObject({ payers: ["k2"] });
  });
  it("says when somebody is not in the group", () => {
    expect(read("pizza 24 Ana for Tom and Zed")).toMatchObject({ people: ["tom"], strangers: ["Zed"] });
    expect(read("pizza 24 Ana for all but Zed")).toMatchObject({ strangers: ["Zed"] });
  });
  it("stays calm with nothing, nonsense and a line without an amount", () => {
    expect(read("")).toMatchObject({ amount: null, description: "", payers: [], people: null });
    expect(read("   ,,, ")).toMatchObject({ amount: null });
    expect(read("pizza Ana")).toMatchObject({ amount: null, description: "Pizza", payers: ["ana"] });
    expect(read("0 pizza")).toMatchObject({ amount: null });
    expect(read("99999999999999999 pizza")).toMatchObject({ amount: null });
    expect(read("Ana Ana Ana 5")).toMatchObject({ payers: ["ana"], amount: 500 });
  });
});

describe("other languages", () => {
  it("understands the example it shows in each of them", () => {
    for (const [lang, words] of Object.entries(QUICK_WORDS)) {
      setDictionary(lang, {});
      const entry = read(words.example, {}, lang);
      expect(entry.amount, lang).toBe(2400);
      expect(entry.payers, lang).toEqual(["ana"]);
      expect(entry.description.length, lang).toBeGreaterThan(1);
      expect(entry.strangers, lang).toEqual([]);
      const without = words.example.includes("Tom") ? ["ana", "mira", "jo"] : null;
      expect(entry.people, lang).toEqual(without);
    }
  });
  it("reads numbers the way they are written there", () => {
    setDictionary("de", {});
    expect(read("Miete 1.250 Ana", {}, "de")).toMatchObject({ amount: 125000, payers: ["ana"], description: "Miete" });
    expect(read("Tanken 48,90 von Tom für Ana und Tom gestern", {}, "de")).toMatchObject({ amount: 4890, payers: ["tom"], people: ["ana", "tom"], day: "2026-12-21", description: "Tanken" });
    setDictionary("fr", {});
    expect(read("loyer 1 200 Ana", {}, "fr")).toMatchObject({ amount: 120000, payers: ["ana"], description: "Loyer" });
    setDictionary("pl", {});
    expect(read("piwo 18 Ana bez Toma", {}, "pl")).toMatchObject({ amount: 1800, payers: ["ana"], people: ["ana", "mira", "jo"], description: "Piwo" });
    setDictionary("ar", {});
    expect(read("بيتزا ٢٤٫٥ Ana", {}, "ar")).toMatchObject({ amount: 2450, payers: ["ana"], description: "بيتزا" });
    setDictionary("ja", {});
    expect(read("ラーメン 1200 Ana", { currency: "JPY" }, "ja")).toMatchObject({ amount: 1200, payers: ["ana"], description: "ラーメン" });
    expect(read("ラーメン 1200円 Ana", {}, "ja")).toMatchObject({ amount: 1200, currency: "JPY", description: "ラーメン" });
    setDictionary("zh", {});
    expect(read("披萨 24元 Ana", {}, "zh")).toMatchObject({ amount: 2400, currency: "CNY", description: "披萨" });
    setDictionary("uk", {});
    expect(read("вечеря 1 200 грн Ana", {}, "uk")).toMatchObject({ amount: 120000, currency: "UAH", description: "Вечеря" });
    setDictionary("id", {});
    expect(read("nasi Rp24.000 Ana", {}, "id")).toMatchObject({ amount: 2400000, currency: "IDR", description: "Nasi" });
  });
});
