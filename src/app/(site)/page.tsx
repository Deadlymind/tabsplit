import { Hero } from "@/home/Hero";
import { MENU } from "@/home/menu";
import { MenuCard } from "@/home/MenuCard";
import { QuickSplit } from "@/home/QuickSplit";
import { Sentence } from "@/home/Sentence";
import { Weekend } from "@/home/Weekend";
import { SITE } from "@/lib/site";
import "@/home/home.css";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE.name,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any (web browser)",
  description: SITE.description,
  url: SITE.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: MENU.flatMap(({ dishes }) => dishes.map(({ name }) => name)),
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <Weekend />
      <Sentence />
      <QuickSplit />
      <MenuCard />
    </>
  );
}
