import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { APP_PATH } from "@/lib/site";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers about TabSplit, the free in-browser group expense splitter: privacy, sharing without a server, split types, the leftover cent, settling up, currencies and exports.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="text-sm font-semibold text-brand-ink">FAQ</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Frequently asked questions</h1>
      <p className="mt-4 text-lg text-muted-foreground">How TabSplit splits expenses, keeps your data on your device and works out who pays whom.</p>
      <Accordion type="single" collapsible defaultValue="item-0" className="mt-10 rounded-2xl border bg-card px-5">
        {faqs.map((f, i) => (
          <AccordionItem key={f.q} value={`item-${i}`}>
            <AccordionTrigger className="min-h-12 text-base">{f.q}</AccordionTrigger>
            <AccordionContent className="text-[15px] leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="mt-12 flex flex-col items-start gap-3 rounded-2xl border bg-muted/40 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-bold">Rather see it than read about it?</div>
          <div className="text-sm text-muted-foreground">The sample group has every kind of split in it, ready to poke at.</div>
        </div>
        <Button asChild className="h-11 px-5">
          <Link href={`${APP_PATH}?sample=1`}>
            Explore the sample group <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
