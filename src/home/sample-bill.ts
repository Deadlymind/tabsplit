import type { Bill } from "@/lib/split/bill";

const [ANA, TOM, MIRA, JO] = ["ana", "tom", "mira", "jo"];

/** The dinner on the front page. The place, the people and the prices are made up. */
export const SAMPLE_BILL: Bill = {
  id: "sample-dinner",
  title: "The Crooked Fork",
  currency: "EUR",
  people: [
    { id: ANA, name: "Ana" },
    { id: TOM, name: "Tom" },
    { id: MIRA, name: "Mira" },
    { id: JO, name: "Jo" },
  ],
  dishes: [
    { id: "olives", name: "Olives", amount: 450, members: [ANA, TOM, MIRA, JO] },
    { id: "margherita", name: "Margherita", amount: 1150, members: [ANA] },
    { id: "carbonara", name: "Carbonara", amount: 1400, members: [TOM] },
    { id: "gnocchi", name: "Gnocchi", amount: 1350, members: [MIRA] },
    { id: "risotto", name: "Risotto", amount: 1500, members: [JO] },
    { id: "wine", name: "House red", amount: 2100, members: [ANA, TOM, JO] },
    { id: "tiramisu", name: "Tiramisu", amount: 750, members: [] },
  ],
  tax: 870,
  tip: 900,
  payerId: ANA,
};
