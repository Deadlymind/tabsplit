/** The features, as a trattoria would print them. */
export const MENU: { course: string; dishes: { name: string; about: string }[] }[] = [
  {
    course: "To start",
    dishes: [
      { name: "Groups without accounts", about: "Make a group for a trip, a flat or a night out. Add people by name; nobody signs up for anything." },
      { name: "One line for an expense", about: "Write “pizza 24 Ana for all but Tom”, check what was understood, and it is on the list." },
      { name: "Lists from other apps", about: "Bring a CSV file from Splitwise or a spreadsheet, and say what each column holds." },
      { name: "Share without a server", about: "Send a link that carries the whole group, or a JSON file. The other side can merge or replace." },
    ],
  },
  {
    course: "Mains",
    dishes: [
      { name: "Five ways to split", about: "Equally, by exact amounts, by percentages, by shares, or line by line from the receipt." },
      { name: "A table for every bill", about: "Put each dish on a plate. Tax and tip follow each person's subtotal." },
      { name: "Several payers", about: "Two cards on one bill? Record what each person put in and split the total as usual." },
      { name: "Settle up with fewer payments", about: "A list and diagram show who pays whom so you can settle up with fewer payments." },
      { name: "Any currency, your rate", about: "Enter an expense in another currency with the rate you actually paid. No rate lookups, no network." },
    ],
  },
  {
    course: "On the side",
    dishes: [
      { name: "Repeating expenses", about: "Write the rent or the internet bill down once. It adds itself when it is due." },
      { name: "Budgets", about: "Set a limit for a category, by month or for the whole trip, and see what is left of it." },
      { name: "Words for the group chat", about: "Who pays whom, in plain sentences that are ready to paste." },
      { name: "Transfers and refunds", about: "Record repayments between people, and money that came back such as a returned deposit." },
      { name: "CSV, XLSX and print", about: "Export every entry to a spreadsheet, or print a clean summary of balances and payments." },
      { name: "A hundred steps back", about: "Undo and redo every change, a deleted group too, until you close the page." },
    ],
  },
];
