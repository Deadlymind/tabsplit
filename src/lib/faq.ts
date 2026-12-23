/** The questions of the FAQ page, also handed to search engines. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is TabSplit really free?",
    a: "Yes. TabSplit is free to use with no account, no ads and no paid tier. It is a static website that runs in your browser, and the only limit is the storage your browser gives it, which holds thousands of expenses.",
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
    q: "Why is a group missing in the classic design?",
    a: "The two designs keep their groups apart. Groups from the classic design are taken over here, together with everything you add to them there. It does not work the other way round: the classic design shows only what was saved in it. Change the design again with the button at the top of the page, and all your groups are back.",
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
    a: "Yes. A link can contain up to 30,000 characters. Some chat and email apps cut long links short, so TabSplit warns you above 2,000 characters. For larger groups, send the JSON file instead. The character limit only applies to links.",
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
    a: "Amounts are kept as whole cents. Each person's exact share is rounded down, and the cents left over are handed out one each, first to whoever lost the largest fraction to rounding. When that is a tie, as in every equal split, the expense itself decides who comes first, much like drawing lots, so it is not always the same person. Working it out again gives the same answer, and shares always add up to exactly the amount paid.",
  },
  {
    q: "How does settle up work?",
    a: "TabSplit subtracts each person’s share from what they paid and works out how to bring every balance to zero. If 16 people or fewer have a nonzero balance, it finds the fewest possible payments. For larger groups, it still uses fewer payments than there are people with an open balance. Marking a payment as paid records a transfer in the group.",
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
    a: "Yes. Export your group as JSON to import it again later. You can also download entries as CSV, create an Excel workbook with entries, balances and suggested payments, or print a summary. Your device generates all the files.",
  },
  {
    q: "Does it work on my phone, and offline?",
    a: "Yes to both. On a phone the plates stay in view while the bill scrolls, and TabSplit can be added to your home screen. After your first visit it also opens without a connection.",
  },
  {
    q: "I deleted something by mistake. Can I get it back?",
    a: "Yes. Undo takes back the last hundred changes one by one, a deleted group or a whole import too, until you close or reload the page. After that the deletion is permanent on that device, unless you have a backup or someone else has a copy of the group.",
  },
  {
    q: "Can I bring my expenses from another app?",
    a: "Yes. Save them there as a CSV file and open it in TabSplit. The columns of Splitwise are recognised, for other lists you say what each column holds. Before anything is added you see what the entries will look like, and which lines cannot be used and why.",
  },
  {
    q: "What can I write in the line for a new expense?",
    a: "What it was, how much, who paid and who it was for, such as “pizza 24 Ana for all but Tom”. Currencies, small sums such as “4 x 12.50”, days like “yesterday” and “every month” are understood as well. Whatever you leave out is guessed from the last entries, and you see the result before it is saved.",
  },
  {
    q: "How do repeating expenses work?",
    a: "Choose how often an expense comes back, and TabSplit adds it on the day it is due. There is no server that could do this while the app is closed, so entries that came due in the meantime are added the next time you open it.",
  },
  {
    q: "What is the quick bill splitter on the home page?",
    a: "A calculator for a single bill: type the total, the number of people and a tip percentage, and optionally give people uneven shares. It saves nothing. Use a group when there is more than one expense or you need to know who owes whom over time.",
  },
];
