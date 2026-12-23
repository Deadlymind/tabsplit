# TabSplit

**Live site: [tabsplit.deadlymind.com](https://tabsplit.deadlymind.com)**

A free group expense splitter for trips, flatmates and shared bills that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: groups are stored on the user's device and every balance is worked out there.

TabSplit only does the arithmetic. It never moves money and does not connect to banks or payment apps.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/tabsplit/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Groups**: a name, a currency, an emoji and a colour, and members added by name. Keep as many groups as you like. Nobody signs up.
- **Expenses**: description, amount, date, category, who paid (one person, or several with an amount each) and how it is split:
  - equally among the people you tick
  - exact amounts
  - percentages
  - shares (weights, such as 2 : 1 : 1)
  - itemised: assign receipt lines to people, with tax and tip spread in proportion to each person's subtotal
- **Splits that add up**: the form shows what is left to assign and offers a one-tap fix for the remainder.
- **Income, refunds and transfers**: record money that came back to the group, and payments between members.
- **Balances**: what each person is owed or owes, with a breakdown of how the figure came about (paid, own share, repayments, refunds) and every entry behind it.
- **Settle up**: the smallest number of payments that clears every balance, as a list and a diagram. "Mark as paid" records the transfer.
- **Several currencies in one group**: an expense in another currency takes an exchange rate you type in. There are no rate lookups and no network requests.
- **Activity**: every entry, grouped by day, with search and filters by person, category, type and date. Edit, duplicate or delete, with undo.
- **Insights**: totals per category and per person with charts, and a month-by-month summary.
- **Quick bill splitter** on the landing page: total, number of people, tip percentage and optional uneven shares. Nothing is saved.
- **Sharing without a server**
  - Export a group as a JSON file and import it on another device.
  - Create a share link that carries a compressed snapshot of the group in the URL hash. The app warns that anyone with the link can see the data, and refuses links that would be too long to travel safely.
  - Importing a group you already have offers to merge the two copies, replace yours, or keep both. Merging keeps the newer version of each entry and respects deletions.
- **Export**: entries as CSV, or an XLSX workbook with entries, balances and the settle-up plan. A printable summary is built in.
- **Phone friendly**: large touch targets, a full-screen add-expense form, a bottom tab bar, and a web manifest so it can be added to the home screen.
- **Sample group**: a fictional weekend trip that uses every kind of split.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml` and `robots.txt`.

## How the money maths works

Every amount is an integer number of minor units (cents for USD, whole yen for JPY, fils for KWD), so sums never drift the way floating point does.

When an amount does not divide evenly, the leftover cents are handed out by one rule, used everywhere (equal splits, percentages, shares, itemised tax and tip, and currency conversion):

1. Each person's exact share is rounded down to a whole cent.
2. The cents left over are given out one at a time, first to whoever lost the largest fraction to rounding.
3. When the fractions are tied, which is always the case in an equal split, the extra cents go round the table starting from a position derived from the expense itself. The same person is not the one paying the odd cent every time, and recalculating always gives the same answer.

The shares of an expense therefore always add up to its total exactly, and the balances of a group always add up to zero.

Settle up finds the true minimum number of payments for groups with up to 16 people who have an open balance, by splitting them into the largest number of sub-groups that settle among themselves. Larger groups fall back to pairing the biggest debtor with the biggest creditor, which is close to the minimum.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · fflate · Lucide icons · next-themes · Sonner · Vitest

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/app/?sample=1 to load the sample group.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/`                                   |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm test`          | Runs the unit tests (Vitest)                                         |
| `npm run check`     | Runs lint, type check, tests and build together                      |

The unit tests cover every split type, the leftover-cent rule, several payers, currency conversion, the settlement algorithm (balances sum to zero and the suggested payments clear every balance), share links, merging and the exports.

`node scripts/make-assets.mjs` regenerates the Open Graph image and the app icons in `public/`. It uses `sharp`, which Next.js already installs.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://tabsplit.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/app/` maps to `/app/index.html`), so no rewrites are needed.

`scripts/fix-export.mjs` runs after every build (npm `postbuild`). Next.js 16 writes the per-segment link-prefetch files into nested folders when the build runs on Windows, which makes in-site link clicks request files that are not there. The script renames them to the file names the browser asks for. It does nothing on macOS and Linux, where the export is already correct.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/tabsplit`, add `basePath: "/tabsplit"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update `APP_PATH` in `src/lib/site.ts`, the absolute asset paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

## Project structure

```
src/
  app/
    (site)/               Landing page, FAQ and privacy (shared header and footer)
    app/                  The expense app: group list and group view
    layout.tsx            Root layout, metadata, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    app/                  Group list, entry form, activity, balances, settle up, insights, sharing
    landing/              Quick bill splitter
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    split/
      money.ts            Minor units, parsing, formatting, the leftover-cent rule
      compute.ts          Shares, balances, breakdowns, validation, fixing remainders
      settle.ts           Fewest payments that clear every balance
      stats.ts            Totals by category, person and month; search and filters
      share.ts            JSON files, share links, merging two copies of a group
      export.ts           CSV and XLSX export
      quick.ts            The landing page bill splitter
      sample.ts           The fictional sample group
      *.test.ts           Unit tests
    store.ts              Groups in localStorage, shared across tabs
    use-url.ts            Which group and tab are open, kept in the query string
scripts/
  fix-export.mjs          Post-build fix for static exports built on Windows
  make-assets.mjs         Generates the Open Graph image and icons
public/                   Open Graph image and app icons
```

An expense, an income and a transfer are the same record with a different `kind`, and all three go through one function that turns payers and a split into each member's net change. Balances, breakdowns, statistics and exports are all derived from that, so they cannot disagree.

## Privacy

Nothing a user enters is sent anywhere. The app is static HTML, CSS and JavaScript. Groups are saved in the browser's `localStorage`, together with the light or dark theme preference. A share link holds its data after the `#` in the URL, which browsers do not send to the server; anyone who is given the link can read the group, so share it with the same care as the data.

## Limitations

- Groups live in one browser on one device. Clearing site data removes them, so export a group to keep a backup. There is no live sync: people exchange a link or a file and merge.
- Merging matches people and entries by their internal ids, so it is meant for copies of the same group, not for two groups that were created separately.
- Exchange rates are typed in by hand and fixed per expense. Balances are kept in the group's currency only.
- Share links are limited to 30,000 characters, which is a few hundred entries. Larger groups are shared as a JSON file.
- The app needs the network to load. There is no service worker, so it does not open offline, although it keeps working once the page is loaded.
- The CSV and XLSX exports are for records and cannot be imported back; use the JSON file for that.
