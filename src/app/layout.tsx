import type { Metadata, Viewport } from "next";
import { Lilita_One, Nunito } from "next/font/google";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { SITE } from "@/lib/site";
import { Shell } from "@/shell/Shell";
import { LanguageRuntime } from "./language";
import "./globals.css";

// The lettering of a trattoria sign. Without the usual stand-in, so that letters it does not have come from Nunito.
const lilita = Lilita_One({ subsets: ["latin"], weight: "400", display: "swap", variable: "--font-lilita", adjustFontFallback: false });
const nunito = Nunito({ subsets: ["latin"], display: "swap", variable: "--font-nunito" });

const card = { url: "/social/en.png", width: 1200, height: 630 };

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: SITE.name, title: SITE.title, description: SITE.description, url: "/", images: [card] },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description, images: [card.url] },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fffdfb" },
    { media: "(prefers-color-scheme: dark)", color: "#1e1210" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth" className={`${lilita.variable} ${nunito.variable}`}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
