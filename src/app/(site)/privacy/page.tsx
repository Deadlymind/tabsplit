import type { Metadata } from "next";
import { DesignNote } from "@/design/DesignSwitch";
import { ClearSavedWork } from "@/work/ClearSavedWork";
import "../../article.css";

export const metadata: Metadata = {
  title: "Privacy",
  description: "TabSplit splits group expenses entirely in your browser: no accounts, no server and no tracking. What is stored on your device, and how to clear it.",
  alternates: { canonical: "/privacy/" },
};

export default function PrivacyPage() {
  return (
    <div className="wrap article">
      <div className="article-head">
        <h1>Your groups stay on your device</h1>
        <p className="lead">TabSplit never receives your data. Groups, names, expenses and notes are stored in your own browser and all the calculations happen there. We run no servers that could see them, no database and no user accounts.</p>
        <p className="muted">Last changed in December 2026.</p>
      </div>
      <div className="policy">
        <section>
          <h2>What is stored, and where</h2>
          <p>Your groups are kept in the storage of this browser, so that they are still there next time you open the site. They stay until you delete them, clear the site&apos;s data in your browser settings, or the browser removes them. Private windows discard them when they are closed.</p>
          <p>Beside them are the table you laid on the home page, what you have begun and not finished, and your choice of language and of light or dark. After your first visit the browser also keeps a copy of the app itself, so that it opens without a connection.</p>
          <p>Groups you made in the classic design are here as well, and so is what you add to them over there. What you change here stays here: the classic design keeps its own copy as it is.</p>
          <DesignNote />
          <p>Because the data lives only on your device, we cannot recover it for you. Export a group as a file if you want a backup.</p>
          <ClearSavedWork />
        </section>
        <section>
          <h2>Share links</h2>
          <p>A share link contains a compressed copy of one group in the part of the address after the # sign. Browsers do not send that part to any server, so opening a link does not upload the group to us or to anyone else.</p>
          <p>The copy travels with the link. Anyone who gets the link, including through a chat app, an email or a screenshot of the address, can read everything in that group: names, expenses, amounts and notes. Only send it to people who should see it. Links are snapshots and cannot be revoked once sent.</p>
          <p>When TabSplit opens a share link it removes the data from the address bar straight away, so that it is not left in the visible address or copied by accident. The original link may still be kept in your browser history and in the app you received it through.</p>
        </section>
        <section>
          <h2>Files you export and import</h2>
          <p>Backups, spreadsheets and the printed summary are made on your device and saved by your browser. A file you open is read on your device and is not uploaded.</p>
        </section>
        <section>
          <h2>Money</h2>
          <p>TabSplit only does arithmetic. It never moves money, never asks for bank or card details and does not connect to payment services. Exchange rates are typed in by you; none are looked up.</p>
        </section>
        <section>
          <h2>What we can see</h2>
          <p>Nothing of your groups. There are no analytics, no advertising and no tracking cookies, and no scripts from other companies are loaded.</p>
          <p>The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. Those logs never contain your groups.</p>
        </section>
        <section>
          <h2>Other people&apos;s information</h2>
          <p>A group usually contains the names of friends, family or flatmates and what they spent. Please share groups only with the people in them.</p>
        </section>
      </div>
    </div>
  );
}
