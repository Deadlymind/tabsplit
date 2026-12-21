import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  ChartPie,
  Coins,
  Divide,
  FileSpreadsheet,
  FlaskConical,
  Globe,
  HandCoins,
  Link2,
  ListChecks,
  Percent,
  ReceiptText,
  Scale,
  Search,
  ShieldCheck,
  Smartphone,
  Undo2,
  Users,
  Waypoints,
  Weight,
} from "lucide-react";
import { QuickSplitter, ReceiptAmount } from "@/components/landing/quick-splitter";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { APP_PATH, siteConfig } from "@/lib/site";

const features = [
  { icon: Users, title: "Groups without accounts", text: "Make a group for a trip, a flat or a night out. Add people by name; nobody signs up for anything." },
  { icon: Divide, title: "Five ways to split", text: "Equally, by exact amounts, by percentages, by shares, or line by line from the receipt." },
  { icon: ReceiptText, title: "Itemised receipts", text: "Assign each line to the people who had it. Tax and tip follow each person's subtotal." },
  { icon: Coins, title: "Several payers", text: "Two cards on one bill? Record what each person put in and split the total as usual." },
  { icon: Scale, title: "Balances that explain themselves", text: "See who is owed and who owes, then open anyone to see exactly how their figure came about." },
  { icon: Waypoints, title: "Settle up in few payments", text: "TabSplit finds the smallest set of payments that clears every debt, as a list and a diagram." },
  { icon: ArrowLeftRight, title: "Transfers and refunds", text: "Record repayments between people, and money that came back such as a returned deposit." },
  { icon: Globe, title: "Any currency, your rate", text: "Enter an expense in another currency with the rate you actually paid. No rate lookups, no network." },
  { icon: ChartPie, title: "Totals and charts", text: "Spending by category and by person, and a month-by-month summary." },
  { icon: Search, title: "Search and filters", text: "Find an entry by text, or narrow the list by person, category, type and date." },
  { icon: Link2, title: "Share without a server", text: "Send a link that carries the whole group, or a JSON file. The other side can merge or replace." },
  { icon: FileSpreadsheet, title: "CSV, XLSX and print", text: "Export every entry to a spreadsheet, or print a clean summary of balances and payments." },
  { icon: Smartphone, title: "Made for phones", text: "Big touch targets, a fast add-expense flow, and it installs to the home screen like an app." },
  { icon: Undo2, title: "Undo", text: "Deleted the wrong thing? Every deletion can be undone on the spot." },
  { icon: ShieldCheck, title: "Private by design", text: "There is no backend. Your groups live in your browser and go nowhere unless you share them." },
];

const steps = [
  { icon: Users, title: "Make a group", text: "Name it, pick a currency and add the people. That is the whole setup." },
  { icon: ListChecks, title: "Add what was paid", text: "What it was, how much, who paid, who it was for. Most expenses take a few seconds." },
  { icon: HandCoins, title: "Settle up", text: "See who owes whom and the few payments that clear everything. Mark each one as paid." },
];

const splitTypes = [
  { icon: Divide, title: "Equally", text: "Tick who was in. €100 between three is €33.34, €33.33 and €33.33." },
  { icon: Coins, title: "Exact amounts", text: "Type what each person owes. One tap gives whatever is left to the people you skipped." },
  { icon: Percent, title: "Percentages", text: "40 / 30 / 30, or anything that adds up to 100." },
  { icon: Weight, title: "Shares", text: "Weights: a couple takes 2 shares, a child takes half." },
  { icon: ReceiptText, title: "Itemised", text: "Receipt lines per person, with tax and tip spread in proportion." },
];

/** Illustrative figures for the hero graphic; they match the sample group. */
const heroLines = [
  { label: "Apartment, 3 nights", who: "Maya paid", amount: "642.00" },
  { label: "Seafood dinner", who: "Theo paid · itemised", amount: "133.48" },
  { label: "Hire car to Sintra", who: "Jonas paid · 40/30/30", amount: "97.00" },
];
const heroBalances = [
  { name: "Maya", amount: "+153.70", positive: true },
  { name: "Jonas", amount: "+72.38", positive: true },
  { name: "Priya", amount: "−43.44", positive: false },
  { name: "Theo", amount: "−182.64", positive: false },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-12 bg-brand px-6 text-base font-semibold text-brand-foreground hover:bg-brand/85";

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-ruled pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:pt-24">
          <div className="space-y-7">
            <p className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-sm">
              <ShieldCheck className="size-4 text-brand-ink" /> No sign-up. Your data never leaves your device.
            </p>
            <h1 className="text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl">
              Split the tab, <span className="box-decoration-clone rounded-lg bg-brand px-2 text-brand-foreground">not the friendship.</span>
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              TabSplit keeps track of who paid what on trips, in shared flats and at dinner, shows who owes whom, and works out the fewest payments to settle up. Free, and entirely in
              your browser.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild className={brandButton}>
                <Link href={APP_PATH}>
                  Start a group <ArrowRight className="rtl:rotate-180" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
                <Link href={`${APP_PATH}?sample=1`}>
                  <FlaskConical /> Explore a sample group
                </Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Just one bill to divide?{" "}
              <Link href="/#quick-split" className="font-medium text-foreground underline underline-offset-4">
                Use the quick splitter below
              </Link>
              .
            </p>
          </div>

          <div className="mx-auto w-full max-w-sm -rotate-1 drop-shadow-[0_18px_40px_rgba(0,0,0,0.16)]" aria-hidden="true">
            <div className="receipt-edge bg-card px-6 pt-7 text-card-foreground">
              <div className="pb-7">
                <div className="text-center">
                  <div className="text-3xl">🏖️</div>
                  <div className="mt-1 font-heading text-lg font-extrabold">Lisbon long weekend</div>
                  <div className="text-xs tracking-widest text-muted-foreground uppercase">4 people · EUR</div>
                </div>
                <div className="mt-5 space-y-3 border-y border-dashed border-foreground/30 py-4 text-sm">
                  {heroLines.map((l) => (
                    <div key={l.label}>
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium">{l.label}</span>
                        <span className="leader" />
                        <span className="num"><ReceiptAmount value={l.amount} /></span>
                      </div>
                      <div className="text-xs text-muted-foreground">{l.who}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-1.5 text-sm">
                  {heroBalances.map((b) => (
                    <div key={b.name} className="flex items-baseline gap-2">
                      <span>{b.name}</span>
                      <span className="text-xs text-muted-foreground">{b.positive ? "is owed" : "owes"}</span>
                      <span className="leader" />
                      <span className={`num font-medium ${b.positive ? "text-pos" : "text-neg"}`}><ReceiptAmount value={b.amount} /></span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-lg bg-brand px-3 py-2.5 text-center text-sm font-semibold text-brand-foreground">3 payments settle everything</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick splitter */}
      <section id="quick-split" className="scroll-mt-16 border-y bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-semibold text-brand-ink">Quick bill splitter</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">One bill, right now</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Type the total, say how many of you there are and add a tip. For a one-off, this is all you need; nothing is saved.
          </p>
          <div className="mt-10">
            <QuickSplitter />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <p className="text-sm font-semibold text-brand-ink">How it works</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">From “I&apos;ll get this one” to all square</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="num flex size-9 items-center justify-center rounded-full bg-foreground text-sm font-medium text-background">{i + 1}</span>
                <s.icon className="size-5 text-brand-ink" />
              </div>
              <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Split types */}
      <section className="border-y bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div>
              <p className="text-sm font-semibold text-brand-ink">Fair to the cent</p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Every cent is accounted for</h2>
              <p className="mt-3 text-muted-foreground">
                Amounts are stored as whole cents, never as fractions, so totals cannot drift. When a split does not divide evenly, each share is rounded down and the leftover cents go
                one each to the people whose share lost the most to rounding. In a tie, the extra cent goes round the table, starting with a different person for each expense, so nobody
                is always the one who pays it.
              </p>
              <p className="mt-3 text-muted-foreground">The result: what people owe always adds up to exactly what was paid, and all balances add up to zero.</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {splitTypes.map((s) => (
                <li key={s.title} className="rounded-2xl border bg-card p-4">
                  <s.icon className="size-5 text-brand-ink" />
                  <h3 className="mt-3 font-bold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:px-6 sm:py-20">
        <p className="text-sm font-semibold text-brand-ink">Features</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Everything a shared tab needs</h2>
        <ul className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <f.icon className="size-5" />
              </span>
              <div>
                <h3 className="font-bold">{f.title}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Privacy */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="grid gap-6 rounded-3xl bg-foreground p-7 text-background sm:p-10 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">It does the arithmetic. That is all.</h2>
            <p className="mt-3 opacity-80">
              TabSplit has no server, no accounts and no tracking. It never moves money and does not connect to banks or payment apps. Groups are saved in your browser; a share link
              carries a copy inside the link itself, so think before you post one.
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <Button asChild className={brandButton}>
              <Link href={APP_PATH}>
                Start a group <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
            <Link href="/privacy/" className="text-sm underline underline-offset-4 opacity-80 hover:opacity-100">
              Read the privacy policy
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ teaser */}
      <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-6 sm:pb-28">
        <h2 className="text-center text-3xl font-extrabold tracking-tight">Common questions</h2>
        <dl className="mt-8 divide-y rounded-2xl border">
          {faqs.slice(0, 4).map((f) => (
            <div key={f.q} className="p-5">
              <dt className="font-bold">{f.q}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 text-center">
          <Button asChild variant="outline" className="h-11 px-5">
            <Link href="/faq/">
              All questions <ArrowRight className="rtl:rotate-180" />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
