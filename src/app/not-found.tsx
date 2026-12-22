import type { Metadata } from "next";
import Link from "next/link";
import { APP_PATH } from "@/lib/site";
import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import "./article.css";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="content" className="wrap article lost">
        <div className="lost-plate cloth" aria-hidden="true">
          <span />
        </div>
        <div className="article-head">
          <h1>This plate is empty</h1>
          <p className="lead">There is no page at this address. The link may be broken, or the page may have moved. Your groups are where you left them.</p>
          <div className="article-actions">
            <Link href={APP_PATH} className="btn btn-main">
              My groups
            </Link>
            <Link href="/" className="btn">
              Home
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
