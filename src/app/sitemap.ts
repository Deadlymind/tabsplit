import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { PAGES } from "@/shell/pages";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PAGES.map(({ href }) => ({ url: `${SITE.url}${href}`, lastModified }));
}
