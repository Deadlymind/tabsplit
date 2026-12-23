import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "TabSplit splits group expenses entirely in your browser. No accounts, no server, no database and no tracking. Your groups stay on your device unless you share them.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "TabSplit never receives your data. Groups, names, expenses and notes are stored in your own browser and all the calculations happen there. We run no servers that could see them, no database and no user accounts.",
    ],
  },
  {
    title: "What is stored, and where",
    body: [
      "Everything you enter is saved in your browser's local storage on the device you are using, so that it is still there next time you open the site. It stays until you delete the group, clear the site's data in your browser settings, or the browser removes it (private windows discard it when closed).",
      "Because the data lives only on your device, we cannot recover it for you. Export a group as a file if you want a backup.",
    ],
  },
  {
    title: "Share links",
    body: [
      "A share link contains a compressed copy of one group in the part of the address after the # sign. Browsers do not send that part to any server, so opening a link does not upload the group to us or to anyone else.",
      "The copy travels with the link. Anyone who gets the link, including through a chat app, an email or a screenshot of the address, can read everything in that group: names, expenses, amounts and notes. Only send it to people who should see it. Links are snapshots and cannot be revoked once sent.",
      "When TabSplit opens a share link it removes the data from the address bar straight away, so that it is not left in the visible address or copied by accident. The original link may still be kept in your browser history and in the app you received it through.",
    ],
  },
  {
    title: "Files you export and import",
    body: [
      "JSON, CSV and XLSX exports and the printable summary are generated on your device and saved through your browser's normal download or print function. Importing a file reads it locally with the browser's File API; the file is not uploaded.",
    ],
  },
  {
    title: "Money",
    body: [
      "TabSplit only does arithmetic. It never moves money, never asks for bank or card details and does not connect to payment services. Exchange rates are typed in by you; none are looked up.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "None. TabSplit does not collect, store or transmit the contents of your groups or any personal information, and it has no analytics.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. Those logs never contain your groups.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "TabSplit does not use tracking or advertising cookies. Two things are kept in your browser's local storage: your groups, as described above, and your light or dark theme preference.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded. The open-source library used to compress share links and build spreadsheet files (fflate) is bundled with the site and runs locally.",
    ],
  },
  {
    title: "Other people's information",
    body: [
      "A group usually contains the names of friends, family or flatmates and what they spent. Please share groups only with the people in them.",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-semibold text-brand-ink">Privacy</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 19, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand-ink/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        <p className="text-[15px]">
          <strong>Your groups stay on your device.</strong> TabSplit has no backend: it cannot see, store or share what you enter.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-bold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
