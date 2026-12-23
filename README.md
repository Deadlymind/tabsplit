![The start page of TabSplit: a round table with a red gingham cloth, a plate for each of four friends and the restaurant bill in the middle, beside the headline "Who had the tiramisu?"](.github/screenshot.jpg)

# TabSplit

Put every dish on the right plate and shared costs on the right people. TabSplit splits a restaurant bill, a weekend away or the costs of a flat to the cent, and works out the few payments that settle everything. Free, without an account, and nothing leaves your browser.

**[tabsplit.deadlymind.com](https://tabsplit.deadlymind.com)**

## What it can do

**At the table**

- The bill lies in the middle and everyone has a plate. Drag a dish onto a plate, or tap the dish and then everyone who had some, or do it all with the keyboard. Each plate shows its sum at once.
- Shared dishes split themselves, and tax and tip follow what each person ate.
- Paste the text of a whole receipt into the name of a dish. Dishes, tax, tip and a discount find their places, and the sums on the receipt tell whether every line was read correctly.
- The same table opens for an itemised bill inside a group, and a table laid on the front page becomes a group with one press.

**Writing down expenses**

- One line is enough: `pizza 24 Ana for all but Tom`, `taxi 18.50 Tom yesterday`, `museum 4 x 12.50 Mira`, `rent 900 Mira every month`. What was understood is shown before it is saved. The line reads amounts, currencies, names, dates, rhythms, repayments and refunds in English, the most common of these words in twelve other languages, and amounts and names in all of them.
- Five ways to split: equally, by amounts, by percent, by shares or dish by dish. Several people can have paid. What is still missing is shown with a button that gives it to the right people.
- Income, refunds and repayments between two people. Any expense can be in another currency with the rate you paid.
- Repeating expenses, for example the rent on the last day of each month. What came due while the page was closed is added on the next visit.
- What was typed survives a reload, and closing the form by mistake can be taken back. Undo and redo cover the last hundred changes, a deleted group too.

**Settling up**

- Who owes whom is a knot of small debts. One press unties it, and only the payments that are needed are left. With 16 open balances or fewer it is proven that there is no shorter list.
- Every balance can be taken apart down to the last entry.
- *Mark as paid* records the repayment.
- A text for the group chat, a printed summary (or PDF), a CSV table and an Excel workbook.

**Keeping an eye on it**

- Spending by category, person and month, with budgets by month or for the whole group.
- Search and filters for long lists.

**Together, without a server**

- A link carries the whole group inside itself. Whoever opens it can add the group or merge it with their copy, and sees beforehand which entries that adds, changes or deletes.
- Lists from other apps come in as CSV. The columns of Splitwise are recognised, for others you choose what each column holds, and every line that cannot be used is named with the reason.

TabSplit only does the sums. It never moves money and has no connection to banks or payment apps.

## Privacy

There is no account, no server that receives your data and no tracking. Groups are in the `localStorage` of your browser. A share link holds its group in the part after the `#`, which browsers do not send to any server. After the first visit the app also opens without a connection. Clearing the data of the site deletes your groups, so keep a backup. The button that changes between the two designs sets one cookie, which holds nothing but that choice.

## How it is built

A static site: Next.js 16 with the App Router, React 19 and TypeScript, exported to plain files. The design is hand-written CSS without a component library; the gingham is a single conic gradient. The only other libraries are [fflate](https://github.com/101arrowz/fflate) for the links and the workbook, [Lucide](https://lucide.dev) for the icons and next-themes.

Parts that may be interesting:

- **Whole cents only.** Every amount is a whole number of the smallest unit of its currency (cents, yen, fils). See [the sums](#how-the-sums-are-made) below.
- **The shortest list of payments.** `settle.ts` looks for the largest number of subsets of people whose balances cancel out among themselves, with dynamic programming over all subsets. Each subset of *k* people needs *k* − 1 payments, so more subsets mean fewer payments.
- **The knot.** `knot/shape.ts` lays one strand of twine for each small debt. Which payment a strand turns into is decided beforehand, so untying it is one continuous movement and not a change of pictures.
- **Reading a sentence.** `quick-entry.ts` takes known pieces out of the line one after the other (names, money, dates, rhythm, "for all but"), guesses the rest from the last entries, and says where each piece came from. Names of a group win over words.
- **A group in a link.** `share.ts` packs a group into as few characters as possible, compresses it and checks every field when it is read again. Merging goes entry by entry: the newer version wins, and deletions are remembered.
- **Two designs, one address.** The button at the top of the page changes between this design and the classic one. Groups of the classic design are read and never written. What is new over there is merged in entry by entry, against what it looked like the last time, and an entry that was changed on both sides is named.
- **One undo for all groups.** A hundred steps back and forth, a whole import or a deleted group is one of them. When another tab has saved something, this one takes it over first, so no step back wipes the work of the other.
- **Translated without a rebuild.** The English text is the key of a dictionary for each language, loaded when it is needed. 20 languages, Arabic and Urdu from right to left.

```
src/
  app/        the pages: home, app (the groups), faq, privacy
  home/       the sections of the front page
  table/      the table: plates, bill, dragging
  knot/       the knot of debts, drawn and untied
  work/       the workspace: slips, entry form, settle up, spending, imports
  parts/      windows, menus, fields and labels
  lib/split/  the engine without any interface: sums, payments, dates, reading, import and export
  kit/        shared by all Loadout apps: command palette, undo, files, offline
e2e/          browser tests
```

### How the sums are made

1. The exact share of each person is rounded down to a whole cent.
2. The cents that are left over go to whoever lost the largest fraction by rounding.
3. When that is a tie, as in every equal split, the odd cent goes around the table, and the id of the expense decides who comes first. So it is not always the same person, and the same expense always gives the same answer.

The same rule is used for percentages, shares, tax, tip and exchange rates. The shares of an expense therefore always add up to its total, and the balances of a group to zero.

## Development

Node 22.13, 24 or 26.

```bash
npm install
npm run dev         # http://localhost:3000
npm run build       # the finished site in out/
npm run lint
npm run typecheck
npm test            # unit tests of the engine
npm run e2e         # browser tests with the site in out/, needs Chrome
```

Every push to `main` builds the site and publishes it. Set `NEXT_PUBLIC_SITE_URL` to build it for another address. A static host that serves `404.html` for unknown addresses is all it takes.

The fonts Lilita One, Nunito and Noto Sans are under the SIL Open Font License.

TabSplit is part of [Loadout](https://deadlymind.com/en/loadout), a set of free tools that run in the browser.
