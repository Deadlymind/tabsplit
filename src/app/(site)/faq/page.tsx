import type { Metadata } from "next";
import Link from "next/link";
import { FAQ } from "@/lib/faq";
import { APP_PATH } from "@/lib/site";
import "../../article.css";

export const metadata: Metadata = {
  title: "FAQ",
  description: "How TabSplit splits a bill, keeps your groups on your device, works out who pays whom, and what happens to the odd cent.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <div className="wrap article">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="article-head">
        <h1>Frequently asked questions</h1>
        <p className="lead">How TabSplit splits expenses, keeps your data on your device and works out who pays whom.</p>
        <Link href={`${APP_PATH}?sample=1`} className="btn btn-main">
          Explore the sample group
        </Link>
      </div>
      <div className="questions">
        {FAQ.map(({ q, a }, i) => (
          <details key={q} open={i === 0}>
            <summary>
              <h2>{q}</h2>
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
