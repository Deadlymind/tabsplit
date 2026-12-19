export type Category = { id: string; label: string; /** CSS colour used in charts and chips. */ color: string };

/** Fixed list so that totals from different devices line up after an import or a merge. */
export const CATEGORIES: Category[] = [
  { id: "food", label: "Food & drink", color: "var(--cat-1)" },
  { id: "groceries", label: "Groceries", color: "var(--cat-2)" },
  { id: "transport", label: "Transport", color: "var(--cat-3)" },
  { id: "lodging", label: "Accommodation", color: "var(--cat-4)" },
  { id: "rent", label: "Rent", color: "var(--cat-5)" },
  { id: "utilities", label: "Bills & utilities", color: "var(--cat-6)" },
  { id: "fun", label: "Entertainment", color: "var(--cat-7)" },
  { id: "shopping", label: "Shopping", color: "var(--cat-8)" },
  { id: "health", label: "Health", color: "var(--cat-9)" },
  { id: "other", label: "Other", color: "var(--cat-10)" },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryOf(id: string): Category {
  return BY_ID.get(id) ?? BY_ID.get("other")!;
}

/** Colours for members (avatars, bars, diagram), assigned by position in the group. */
export const MEMBER_COLORS = [
  "var(--cat-3)",
  "var(--cat-1)",
  "var(--cat-7)",
  "var(--cat-2)",
  "var(--cat-5)",
  "var(--cat-8)",
  "var(--cat-4)",
  "var(--cat-6)",
  "var(--cat-9)",
  "var(--cat-10)",
];

export function memberColor(index: number): string {
  return MEMBER_COLORS[((index % MEMBER_COLORS.length) + MEMBER_COLORS.length) % MEMBER_COLORS.length];
}
