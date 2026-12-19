export const siteConfig = {
  name: "TabSplit",
  tagline: "Free group expense splitter for trips, flatmates and shared bills",
  description:
    "Split group expenses in your browser for free. Add who paid and who it was for, split equally, by amounts, percentages, shares or receipt lines, see who owes whom and settle up with the fewest payments. No account, and your data never leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "expense splitter",
    "split bills with friends",
    "group expense tracker",
    "who owes who calculator",
    "settle up calculator",
    "split trip costs",
    "flatmate bills splitter",
    "bill splitter with tip",
    "split receipt by item",
    "free expense sharing app no sign up",
  ],
};

export const navLinks = [
  { href: "/#quick-split", label: "Quick split" },
  { href: "/#features", label: "Features" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];

/** The tool itself. Share links are this path plus `#g=…`. */
export const APP_PATH = "/app/";
