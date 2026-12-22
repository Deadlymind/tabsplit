import type { ReactNode } from "react";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main id="content">{children}</main>
      <Footer />
    </>
  );
}
