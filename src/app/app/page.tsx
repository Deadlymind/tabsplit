import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My groups",
  description: "Lay a table for your group, write down what was paid in one line, and see who owes whom. Everything stays in your browser.",
  alternates: { canonical: "/app/" },
};

export default function AppPage() {
  return (
    <div className="wrap">
      <h1>My groups</h1>
    </div>
  );
}
