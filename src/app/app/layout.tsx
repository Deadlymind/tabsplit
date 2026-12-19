import { SiteHeader } from "@/components/site/site-header";

/** The tool has the site header but no footer: on a phone the bottom of the screen belongs to the tab bar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
    </>
  );
}
