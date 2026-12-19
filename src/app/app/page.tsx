import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = {
  title: "My groups",
  description:
    "Create a group, add expenses and see who owes whom. Split equally, by amounts, percentages, shares or receipt lines, and settle up with the fewest payments. Everything stays in your browser.",
  alternates: { canonical: "/app/" },
};

export default function AppPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-8 print:max-w-none print:p-0">
      <AppShell />
    </div>
  );
}
