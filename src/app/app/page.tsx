import type { Metadata } from "next";
import { Suspense } from "react";
import { Workspace } from "@/work/Workspace";

export const metadata: Metadata = {
  title: "My groups",
  description: "Lay a table for your group, write down what was paid in one line, and see who owes whom. Everything stays in your browser.",
  alternates: { canonical: "/app/" },
};

/** What stands in the page before the browser has read the groups it keeps. */
function Opening() {
  return (
    <div className="group opening">
      <div className="group-bar">
        <div className="wrap">
          <h1>My groups</h1>
        </div>
      </div>
      <div className="cloth band" />
      <div className="wrap group-part">
        <p>The groups are read from this browser. They are not stored anywhere else.</p>
        <noscript>TabSplit works in the browser itself and needs JavaScript for it.</noscript>
      </div>
    </div>
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<Opening />}>
      <Workspace />
    </Suspense>
  );
}
