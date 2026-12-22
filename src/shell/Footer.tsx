import Link from "next/link";
import { SITE } from "@/lib/site";

export function Footer() {
  return (
    <footer className="site-foot">
      <div className="wrap">
        <p>Your groups stay in this browser. Nobody else sees them unless you share them.</p>
        <nav aria-label="Footer">
          <Link href="/privacy/">Privacy</Link>
          <Link href="/faq/">FAQ</Link>
          <a href={SITE.source}>Source on GitHub</a>
          <a href="https://deadlymind.com/en/loadout" translate="no">
            Loadout
          </a>
        </nav>
      </div>
    </footer>
  );
}
