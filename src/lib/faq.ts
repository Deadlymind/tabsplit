export const faqs: { q: string; a: string }[] = [
  {
    q: "Is TabSplit really free?",
    a: "Yes. TabSplit is free to use with no account, no ads, no limit on groups or expenses and no paid tier. It is a static website that runs in your browser.",
  },
  {
    q: "Do I or my friends need an account?",
    a: "No. You make a group, type people's names and start adding expenses. Nobody signs up, and nobody else has to install or open anything unless you want to share the group with them.",
  },
  {
    q: "Where is my data stored?",
    a: "In your own browser's local storage, on the device you are using. TabSplit has no server and no database, so nothing you enter is uploaded. Clearing your browser's site data, or using a private window, removes the groups, so export a group as a file if you want a backup.",
  },
  {
    q: "How do I share a group with the others if there is no server?",
    a: "Two ways. A share link packs a compressed snapshot of the group into the link itself, after the # sign, which browsers do not send to any server. Or export the group as a JSON file and send that. Whoever opens either one gets their own copy and can merge it with a copy they already have, or replace it.",
  },
  {
    q: "Is a share link private?",
    a: "Anyone who has the link can see everything in that group: names, expenses, amounts and notes. Treat it like the data itself, and only send it to the people in the group. A link is a snapshot from the moment you made it and does not update afterwards.",
  },
  {
    q: "Is there a size limit for share links?",
    a: "Yes. The whole group has to fit in the link, and links longer than 30,000 characters are refused. Long before that, some chat and mail apps cut long links short, so TabSplit warns you above 2,000 characters. For bigger groups, export the JSON file instead; it has no limit.",
  },
  {
    q: "Two of us added expenses separately. Can we combine them?",
    a: "Yes, if you both started from the same group (one of you shared it with the other). Send your link or file across and choose Merge when importing. Entries are matched by an internal id: new ones are added from both sides, the most recently edited version of each entry wins, and an entry deleted on one side stays deleted unless it was edited later on the other.",
  },
  {
    q: "What ways of splitting an expense are there?",
    a: "Five. Equally between the people you tick; by exact amounts; by percentages; by shares (weights, so someone with 2 shares pays twice as much as someone with 1); and itemised, where you assign receipt lines to people and tax and tip are spread in proportion to each person's subtotal. An expense can also have several payers.",
  },
  {
    q: "What happens to the leftover cent when a bill does not divide evenly?",
    a: "Amounts are kept as whole cents. Each person's exact share is rounded down, and the cents left over are handed out one each, first to whoever lost the largest fraction to rounding. When that is a tie, as in every equal split, the extra cent goes round the table starting with a different person for each expense, so the same person does not pay it every time. Shares always add up to exactly the amount paid.",
  },
  {
    q: "How does settle up work?",
    a: "TabSplit adds up everyone's balance (what they paid minus their share) and then looks for the smallest number of payments that brings every balance to zero. For groups with up to 16 people who have an open balance it finds the true minimum; for larger groups it uses a simpler method that needs at most one payment fewer than the number of people. Marking a suggested payment as paid records a transfer in the group.",
  },
  {
    q: "Does TabSplit send or request money?",
    a: "No. TabSplit only does the arithmetic. It never moves money and has no links to banks, cards or payment apps. You pay each other however you normally would and then mark the payment as paid.",
  },
  {
    q: "Can I use more than one currency in a group?",
    a: "Yes. Each group has one currency that balances are kept in, and any expense can be entered in a different currency together with the exchange rate you type in, for example the rate your card statement shows. TabSplit does not look rates up, because that would need a network request.",
  },
  {
    q: "How do I record a refund or money that came back?",
    a: "Use the Income type. Say who received the money and who it should be shared between, exactly like an expense in reverse. A returned deposit, a cashback or a sold item all work this way.",
  },
  {
    q: "Can I get my data out?",
    a: "Yes. Export a group as a JSON file (which can be imported again), as CSV or as an Excel workbook with entries, balances and suggested payments, or print a summary. Everything is generated on your device.",
  },
  {
    q: "Does it work on my phone, and offline?",
    a: "It is built for phones first, with large touch targets and a quick add-expense flow, and it can be added to your home screen. Once the page has loaded, all the calculations work without a connection; a page that has not been loaded before still needs the internet to open.",
  },
  {
    q: "I deleted something by mistake. Can I get it back?",
    a: "Right after deleting an entry, a person or a group you get an Undo button. After that the deletion is permanent on that device, unless someone else has a copy of the group you can import.",
  },
  {
    q: "What is the quick bill splitter on the home page?",
    a: "A calculator for a single bill: type the total, the number of people and a tip percentage, and optionally give people uneven shares. It saves nothing. Use a group when there is more than one expense or you need to know who owes whom over time.",
  },
];
