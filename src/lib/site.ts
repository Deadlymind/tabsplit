export const SITE = {
  name: "TabSplit",
  title: "TabSplit: split the tab, not the friendship",
  description:
    "Put every dish on the right plate, and shared costs on the right people. Tip and tax spread themselves, a weekend of small debts comes down to a few payments, and every sum adds up to the cent. Free, without an account, and your data stays in your browser.",
  source: "https://github.com/Deadlymind/tabsplit",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};

/** The tool itself. Share links are this path plus `#g=…`. */
export const APP_PATH = "/app/";
