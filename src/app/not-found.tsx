import { LanguageMenu } from "./language";
import Link from "next/link";
import { LogoMark } from "@/components/site/logo";
import { Button } from "@/components/ui/button";
import { APP_PATH } from "@/lib/site";

export const metadata = {
  title: { absolute: "Page not found · TabSplit" },
  robots: { index: false },
};
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-24 text-center">
      <LogoMark className="size-10" />
      <div>
        <p className="text-sm font-semibold text-brand-ink">404</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
          This page could not be found
        </h1>
        <p className="mt-2 text-muted-foreground">
          The link may be broken, or the page may have moved.
        </p>
      </div>
      <div className="flex gap-3">
        <Button asChild variant="outline" className="h-11 px-4">
          <Link href="/">Home</Link>
        </Button>
        <Button asChild className="h-11 px-4">
          <Link href={APP_PATH}>Open my groups</Link>
        </Button>
      </div>
      <div className="ld-missing gap-2 [&_.ld-lang]:px-3!">
        <LanguageMenu />
      </div>
    </main>
  );
}
