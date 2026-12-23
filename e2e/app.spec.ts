// What people do with TabSplit: lay a table, write down what was shared, settle up, take it along and find it again.
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type Download, expect, type Page, test } from "@playwright/test";
import { unzipSync } from "fflate";
import stored from "./stored-by-version-1.json";
import { overflow, report, settle, shoot, sizes, watch } from "./site";

type Kept = { id: string; name: string; currency: string; members: { id: string; name: string }[]; entries: { id: string; description: string; amount: number; date: string; kind: string; currency: string; category: string }[]; repeats?: unknown[]; budgets?: Record<string, unknown> };
/** The groups as they are kept in the browser. */
const kept = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("tabsplit.groups") ?? '{"groups":[]}') as { groups: unknown[] }).groups) as Promise<Kept[]>;
const bytes = async (download: Download) => readFileSync(await download.path());
const download = async (page: Page, act: () => Promise<unknown>) => (await Promise.all([page.waitForEvent("download"), act()]))[0];
const line = (page: Page) => page.getByRole("textbox", { name: "What did you share?" });
const slip = (page: Page) => page.locator(".band-slip");
const balance = (page: Page, sentence: string) => page.locator(".band-plates").getByRole("button", { name: sentence, exact: true });
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Group sections" }).getByRole("link", { name, exact: true }).click();
const form = (page: Page) => page.locator("dialog.entry-dialog");
const share = async (page: Page, item: string) => {
  await page.getByRole("button", { name: "Share or save" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

/** A picture of a state, once nothing moves any more. */
async function picture(page: Page, name: string, fullPage = false): Promise<void> {
  await page.waitForTimeout(350);
  await shoot(page, name, fullPage);
}
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settle(page);
}
const serious = async (page: Page, within: string) => {
  const { violations } = await new AxeBuilder({ page }).include(within).analyze();
  return violations.filter((found) => found.impact === "serious" || found.impact === "critical").map((found) => `${found.id}: ${found.nodes[0]?.target.join(" ")} ${found.nodes[0]?.any[0]?.message ?? ""}`);
};

// What the page was like when something went wrong, beside the other pictures.
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  const name = `failed-${info.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}`;
  await shoot(page, name).catch(() => undefined);
  const state = await page
    .evaluate(() => ({
      address: location.href,
      focus: document.activeElement?.outerHTML.slice(0, 200),
      open: [...document.querySelectorAll("dialog[open], :popover-open")].map((element) => element.textContent?.slice(0, 200)),
      title: document.querySelector("h1")?.textContent,
    }))
    .catch(() => null);
  report(name, { state, errors: info.errors.map((error) => error.message?.slice(0, 600)) });
});

/* The front page ----------------------------------------------------------- */

const plate = (page: Page, name: string) => page.locator(".hero-table .plate", { has: page.locator(`input[value="${name}"]`) });
const sum = (page: Page, name: string) => plate(page, name).locator(".plate-sum");

test("a dish is dragged onto a plate, shared by tapping, and handed out with the keyboard alone", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/");
  const table = page.locator(".hero-table");
  await expect(sum(page, "Mira")).toHaveText("€17.61");
  await expect(table.getByRole("status")).toContainText("Tiramisu is still on the bill");

  // By mouse.
  const from = await table.locator('[data-dish="tiramisu"]').boundingBox();
  const to = await plate(page, "Mira").boundingBox();
  if (!from || !to) throw new Error("no dish or no plate");
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 80, from.y - 30, { steps: 6 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await picture(page, "tabsplit-drag");
  await page.mouse.up();
  await expect(table.getByRole("status")).toHaveText("Everything is on a plate, and the plates add up to €104.70.");
  await expect(sum(page, "Mira")).toHaveText("€26.63");

  // One more eats of it: a tap on the dish, then on the plate.
  await table.locator('[data-dish="tiramisu"] button').click();
  await table.getByRole("button", { name: "Jo had some of Tiramisu" }).click();
  await table.getByRole("button", { name: "Done" }).click();
  await expect(table.locator('[data-dish="tiramisu"]')).toContainText("Mira and Jo");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(table.locator('[data-dish="tiramisu"]')).toContainText("Mira");
  await expect(sum(page, "Mira")).toHaveText("€26.63");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(sum(page, "Mira")).toHaveText("€17.61");

  // And with keys: Enter picks the dish up, the arrows go along the plates, Escape goes back.
  await table.locator('[data-dish="tiramisu"] button').focus();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("button", { name: "Ana had some of Tiramisu" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await page.keyboard.press("Escape");
  await expect(table.locator('[data-dish="tiramisu"] button')).toBeFocused();
  await expect(table.locator('[data-dish="tiramisu"]')).toContainText("Tom and Jo");
  expect(problems).toEqual([]);
});

test("the table of the front page keeps its figures in another currency, and is still laid after a reload", async ({ page }) => {
  await open(page, "/");
  const table = page.locator(".hero-table");
  await table.getByRole("button", { name: "Edit the bill" }).click();
  await picture(page, "tabsplit-bill-edit");
  await table.getByRole("combobox", { name: "Currency" }).selectOption("JPY");
  // 11.50 and 9.00 become 12 and 9 yen, not 1,150 and 900.
  await expect(table.getByRole("textbox", { name: "Price of dish 2" })).toHaveValue("12");
  await expect(table.getByRole("textbox", { name: "Tip" })).toHaveValue("9");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(table.getByRole("textbox", { name: "Price of dish 2" })).toHaveValue("11.50");
  await table.getByRole("textbox", { name: "Name of dish 1" }).fill("Burrata");
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(table.locator(".dish").first()).toContainText("Burrata");
  await page.getByRole("button", { name: "Lay the table again" }).click();
  await expect(table.locator(".dish").first()).toContainText("Olives");
  await page.waitForTimeout(400);
  await page.reload();
  await settle(page);
  await expect(table.locator(".dish").first()).toContainText("Olives");
});

test("the text of a receipt is pasted into the bill, and writing goes on below it", async ({ page }) => {
  await open(page, "/");
  const table = page.locator(".hero-table");
  await table.getByRole("button", { name: "Edit the bill" }).click();
  await table.getByRole("button", { name: "Add a dish" }).click();
  await expect(table.getByRole("textbox", { name: "Name of dish 8" })).toBeFocused();
  await page.evaluate(() => navigator.clipboard.writeText("2x Espresso ..... 4,80 €\nGrappa 5.00\nTotal 104.70\nThank you!"));
  await page.keyboard.press("ControlOrMeta+v");
  // The empty line gives way. The total is not a dish: it would count everything twice.
  await expect(table.getByRole("textbox", { name: "Name of dish 8" })).toHaveValue("2x Espresso");
  await expect(table.getByRole("textbox", { name: "Price of dish 8" })).toHaveValue("4.80");
  await expect(table.getByRole("textbox", { name: "Name of dish 9" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Water");
  await expect(table.locator(".dish-edit")).toHaveCount(10);
  await expect(table.getByRole("textbox", { name: "Name of dish 10" })).toHaveValue("Water");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(table.locator(".dish-edit")).toHaveCount(9);
});

test("a whole receipt is read with its tax, tip and discount, and its own sums are the proof", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await page.locator("body").press("n");
  const dialog = form(page);
  await page.keyboard.type("Pasta night");
  await dialog.getByRole("radio", { name: "By dish" }).check({ force: true });
  const paste = async (text: string) => {
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await page.keyboard.press("ControlOrMeta+v");
  };
  await dialog.getByRole("textbox", { name: "Name of dish 1" }).focus();
  await paste("THE CROOKED FORK\nTable 4   23/12/2026 19:40\n2 x Pasta        24.00\nSalad             8.00\n10% discount     -3.20\nSubtotal         28.80\nTax 10%           2.88\nTip               4.32\nTOTAL            36.00\nVISA             36.00");
  await expect(page.getByText("2 dishes were read")).toBeVisible();
  await expect(page.getByText("The discount of €3.20 is taken off every dish in proportion. The sums on the receipt agree.")).toBeVisible();
  // 24.00 and 8.00 less a tenth, and what stands below the line goes where it belongs.
  expect(await dialog.locator(".dish-edit input").evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value))).toEqual(["2 x Pasta", "21.60", "Salad", "7.20"]);
  await expect(dialog.getByRole("textbox", { name: "Tax" })).toHaveValue("2.88");
  await expect(dialog.getByRole("textbox", { name: "Tip" })).toHaveValue("4.32");
  await expect(dialog.locator(".form-total")).toHaveText("€36.00");
  // A sum that does not fit is said, not swallowed.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await paste("Wine 9.00\nBread 2.50\nTotal 14.00");
  await expect(page.getByText("The receipt says €14.00, so look for a line that was read wrongly.")).toBeVisible();
});

test("the table of the front page becomes a group", async ({ page }) => {
  await open(page, "/");
  await plate(page, "Jo").locator("input").fill("Josephine");
  await page.getByRole("button", { name: "Keep this table as a group" }).click();
  // Nobody has the tiramisu yet: the message offers a way out.
  await page.getByRole("button", { name: "Share it between everyone" }).click();
  await page.getByRole("button", { name: "Keep this table as a group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🍕 The Crooked Fork");
  // Nobody was asked who paid, so it is said.
  await expect(page.getByText("Ana is noted as the one who paid. If it was someone else, change that in the entry.")).toBeVisible();
  await expect(slip(page)).toContainText("€104.70 spent");
  const [group] = await kept(page);
  expect(group.members.map((member) => member.name)).toEqual(["Ana", "Tom", "Mira", "Josephine"]);
  expect(group.entries.map((entry) => entry.amount)).toEqual([10470]);
});

/* A group ------------------------------------------------------------------- */

test("the sample is changed in one line, undone, redone, saved and found again", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🏖️ Lisbon long weekend");
  await expect(slip(page)).toHaveText("€1,224.48 spent€226.08 to settle");
  await expect(balance(page, "Maya gets back €153.70")).toBeVisible();
  // Looking at the sample does not put it among the groups of the visitor.
  expect(await kept(page)).toEqual([]);
  await picture(page, "tabsplit-group");

  await line(page).fill("pizza 24 Maya for all but Theo");
  const read = page.locator(".quick-read");
  await expect(read).toContainText("Pizza");
  await expect(read).toContainText("Maya, Jonas, and Priya");
  await expect(read).toContainText("€8.00 each");
  await expect(slip(page)).toContainText("€1,224.48 spent");
  await picture(page, "tabsplit-quick-line");
  await page.keyboard.press("Enter");
  await expect(slip(page)).toHaveText("€1,248.48 spent€234.08 to settle");
  await expect(line(page)).toHaveValue("");
  await expect(line(page)).toBeFocused();
  await expect(page.getByText("Expense added")).toBeVisible();

  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(slip(page)).toContainText("€1,224.48 spent");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(slip(page)).toContainText("€1,248.48 spent");

  const file = await download(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect(file.suggestedFilename()).toMatch(/^lisbon.*weekend.*\.json$/i);
  const saved = JSON.parse((await bytes(file)).toString()) as { app: string; group: Kept };
  expect(saved.app).toBe("tabsplit");
  expect(saved.group.entries).toHaveLength(13);
  expect(saved.group.entries.at(-1)).toMatchObject({ description: "Pizza", amount: 2400, category: "food" });

  await page.reload();
  await settle(page);
  await expect(slip(page)).toContainText("€1,248.48 spent");
  await expect(page.locator(".day").first()).toContainText("Pizza");
  // The visitor has a group now: the list of them takes the place of the sample.
  await page.getByRole("navigation").getByRole("link", { name: "My groups" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My groups");
  await expect(page.getByRole("link", { name: /Lisbon long weekend/ })).toContainText("€1,248.48 spent");
  expect(problems).toEqual([]);
});

test("one line knows strangers, transfers and other currencies, and waits for whoever looks something up", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/?sample=1");
  const read = page.locator(".quick-read");
  await line(page).fill("taxi 18 Maya for Zoe and Theo");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Who is meant? Nobody here has that name.")).toBeVisible();
  await expect(slip(page)).toContainText("€1,224.48 spent");
  await read.getByRole("button", { name: "Add Zoe to the group" }).click();
  await expect(read).toContainText("€9.00 each");
  // Another part of the group, and a reload, do not wipe the line.
  await tab(page, "Settle up");
  await tab(page, "Slips");
  await expect(line(page)).toHaveValue("taxi 18 Maya for Zoe and Theo");
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(line(page)).toHaveValue("taxi 18 Maya for Zoe and Theo");
  await line(page).press("Enter");
  await expect(slip(page)).toContainText("€1,242.48 spent");
  await expect(balance(page, "Zoe owes €9.00")).toBeVisible();

  // A repayment is no spending.
  await line(page).fill("Zoe paid Maya 9");
  await page.keyboard.press("Enter");
  await expect(balance(page, "Zoe is all square")).toBeVisible();
  await expect(slip(page)).toContainText("€1,242.48 spent");

  // A small sum and uneven shares: everybody's part is there to read before it is saved.
  await line(page).fill("groceries 4 x 10 Maya for Maya, Jonas x2 and Priya");
  await expect(read).toContainText("€40.00");
  await expect(read).toContainText("Maya €10.00, Jonas €20.00, Priya €10.00");

  // What does not divide is not called equal.
  await line(page).fill("ice cream 10 Maya for Maya, Jonas and Priya");
  await expect(read).toContainText("€3.33 or €3.34 each");
  await line(page).fill("beer 9 Maya for Maya, Jonas and Priya");
  await expect(read).toContainText("€3.00 each");

  // Another currency needs a rate: the form opens with all that was understood.
  await line(page).fill("museum $30 Theo");
  await page.keyboard.press("Enter");
  const dialog = form(page);
  await expect(dialog.getByRole("textbox", { name: "What was it?" })).toHaveValue("Museum");
  await expect(dialog.getByRole("textbox", { name: "How much?" })).toHaveValue("30.00");
  await dialog.getByRole("textbox", { name: "Exchange rate" }).fill("0.92");
  await expect(dialog.getByText("Counts as €27.60 in the group.")).toBeVisible();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(line(page)).toHaveValue("");
  await expect(slip(page)).toContainText("€1,270.08 spent");
  await expect(page.locator(".entry", { hasText: "Museum" })).toContainText("$30.00€27.60");
  await page.reload();
  await settle(page);
  await expect(line(page)).toHaveValue("");
  expect(problems).toEqual([]);
});

test("a bill is entered dish by dish", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/?sample=1");
  await page.locator("body").press("n");
  const dialog = form(page);
  await expect(dialog.getByRole("textbox", { name: "What was it?" })).toBeFocused();
  await picture(page, "tabsplit-form");
  await page.keyboard.type("Tapas bar");
  await dialog.getByRole("radio", { name: "By dish" }).check({ force: true });
  // The form follows the words: a bar is food and drink.
  await expect(dialog.getByRole("combobox", { name: "Category" })).toHaveValue("food");
  await expect(dialog.getByText("Write down what is on the bill.")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name of dish 1" }).fill("Croquetas");
  await page.keyboard.press("Enter");
  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Sherry");
  await page.keyboard.press("Enter");
  await page.keyboard.type("9.50");
  await dialog.getByRole("textbox", { name: "Tip" }).fill("10%");
  await expect(dialog.locator(".form-total")).toHaveText("€23.65");
  await picture(page, "tabsplit-form-bill");
  await dialog.getByRole("button", { name: "Hand out the dishes" }).click();

  // Not everything is on a plate yet.
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Every receipt line needs at least one person.")).toBeVisible();
  await dialog.getByRole("button", { name: /^Croquetas/ }).click();
  await dialog.getByRole("button", { name: "Everyone" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await dialog.getByRole("button", { name: "What Theo had" }).click();
  await dialog.getByRole("button", { name: /^Sherry/ }).click();
  await picture(page, "tabsplit-form-dishes");
  await dialog.getByRole("button", { name: "Done" }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(slip(page)).toContainText("€1,248.13 spent");
  const [group] = await kept(page);
  expect(group.entries.at(-1)).toMatchObject({ description: "Tapas bar", amount: 2365, category: "food" });
  expect(problems).toEqual([]);
});

test("dishes are written down as quickly as anybody can type", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await page.locator("body").press("n");
  const dialog = form(page);
  await page.keyboard.type("Long evening");
  await dialog.getByRole("radio", { name: "By dish" }).check({ force: true });
  await dialog.getByRole("textbox", { name: "Name of dish 1" }).focus();
  // One after the other without a pause, and from a round table to a long one.
  const wanted = Array.from({ length: 16 }, (_, i) => [`Dish ${i + 1}`, `${i + 1}.50`]);
  for (const [i, [name, price]] of wanted.entries()) {
    if (i) await page.keyboard.press("Enter");
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");
    await page.keyboard.type(price);
  }
  await expect(dialog.locator(".form-total")).toHaveText("€144.00");
  expect(await dialog.locator(".dish-edit input").evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value))).toEqual(wanted.flat());
});

test("an entry that is not finished survives a reload and a wrong click", async ({ page }) => {
  await open(page, "/app/?g=sample-lisbon");
  await page.getByRole("button", { name: /^Taxi from the airport/ }).click();
  const dialog = form(page);
  await dialog.getByRole("textbox", { name: "How much?" }).fill("48.50");
  await dialog.getByRole("textbox", { name: "Note (optional)" }).fill("Front seat");
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(dialog.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("Front seat");
  await expect(dialog.getByRole("textbox", { name: "How much?" })).toHaveValue("48.50");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Go on writing" }).click();
  await expect(dialog.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("Front seat");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(slip(page)).toContainText("€1,234.48 spent");
  await page.reload();
  await settle(page);
  await expect(dialog).toBeHidden();
});

test("splits by amounts, percent and shares add up before they are saved", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await page.locator("body").press("n");
  const dialog = form(page);
  await page.keyboard.type("Boat");
  // A thousand in German is a little more than one in English: the field does not change without a word.
  await dialog.getByRole("textbox", { name: "How much?" }).fill("1.234");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("textbox", { name: "How much?" })).toHaveValue("1.23");
  await expect(page.getByText("“1.234” was rounded to 1.23.")).toBeVisible();
  await dialog.getByRole("textbox", { name: "How much?" }).fill("100");
  await dialog.getByRole("radio", { name: "Amounts" }).check({ force: true });
  await dialog.locator(".split").getByRole("textbox", { name: "Maya" }).fill("40");
  await expect(dialog.getByText("€60.00 left to assign")).toBeVisible();
  await dialog.getByRole("button", { name: /^Give €60.00 to/ }).click();
  await expect(dialog.getByText("Adds up to €100.00")).toBeVisible();
  await dialog.getByRole("radio", { name: "Percent" }).check({ force: true });
  await dialog.locator(".split").getByRole("textbox", { name: "Theo" }).fill("120");
  await expect(dialog.getByText("20% too much")).toBeVisible();
  await dialog.locator(".split").getByRole("textbox", { name: "Theo" }).fill("12.5");
  await expect(dialog.getByText("87.5% left to assign")).toBeVisible();
  await dialog.getByRole("radio", { name: "Shares" }).check({ force: true });
  await dialog.getByRole("button", { name: "One share more for Priya" }).click();
  await expect(dialog.locator(".split li", { hasText: "Priya" })).toContainText("€40.00");
  await picture(page, "tabsplit-form-shares");
  // What was typed for another way to split is still there.
  await dialog.getByRole("radio", { name: "Amounts" }).check({ force: true });
  await expect(dialog.locator(".split").getByRole("textbox", { name: "Maya" })).toHaveValue("40.00");
  await dialog.getByRole("radio", { name: "Shares" }).check({ force: true });
  // Several people paid it.
  await dialog.getByRole("button", { name: "Several people" }).click();
  const payers = dialog.locator(".picker").first();
  await payers.getByRole("textbox", { name: "Jonas" }).fill("30");
  await expect(dialog.getByText("€70.00 still to account for")).toBeVisible();
  await payers.getByRole("textbox", { name: "Maya" }).fill("70");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(slip(page)).toContainText("€1,324.48 spent");
});

test("a payment is marked as paid, the knot is untied and every balance is explained", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/?g=sample-lisbon&tab=balances");
  await expect(page.getByRole("heading", { name: "3 payments settle everything" })).toBeVisible();
  await expect(page.getByText("Fewer payments are not possible.")).toBeVisible();
  await picture(page, "tabsplit-settle");
  await page.getByRole("button", { name: "Untie it" }).click();
  await expect(page.locator(".knot-payments li")).toHaveCount(3);
  await expect(page.locator(".knot-payments li").first()).toBeVisible();
  await page.waitForTimeout(1300);
  await picture(page, "tabsplit-settle-untied");
  await balance(page, "Theo owes €182.64").click();
  const theo = page.locator(".balances li", { hasText: "Theo" }).first();
  await expect(theo.getByRole("button", { name: /^Theo/ })).toBeFocused();
  await expect(theo).toContainText("Theo's share of expenses");
  await expect(theo).toContainText("−€182.64");
  await picture(page, "tabsplit-breakdown");
  await page.getByRole("button", { name: "Mark as paid: Theo pays Maya" }).click();
  await expect(page.getByRole("heading", { name: "2 payments settle everything" })).toBeVisible();
  await expect(balance(page, "Maya is all square")).toBeVisible();
  await expect(page.getByText("All balances add up to €0.00, as they should.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(balance(page, "Maya gets back €153.70")).toBeVisible();
  expect(problems).toEqual([]);
});

test("a double click does what one click does", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/?g=sample-lisbon&tab=settle");
  const title = page.getByRole("heading", { level: 2, name: /payments? settles? everything/ });
  await expect(title).toHaveText("3 payments settle everything");
  // The next payment moves up under the pointer. It is not marked as well.
  await page.getByRole("button", { name: /^Mark as paid/ }).first().dblclick();
  await expect(title).toHaveText("2 payments settle everything");
  expect((await kept(page))[0].entries.length).toBe(13);
  await page.getByRole("button", { name: "Untie it" }).dblclick();
  await expect(page.getByRole("button", { name: "Tangle it again" })).toBeVisible();
  await page.getByRole("button", { name: "Share or save" }).dblclick();
  await expect(page.getByRole("menuitem", { name: "Share link" })).toBeVisible();
  await page.keyboard.press("Escape");

  // A window that has just opened or closed does not get the second click either.
  await page.locator("body").press("n");
  const dialog = form(page);
  await dialog.getByRole("textbox", { name: "What was it?" }).fill("Ferry");
  await dialog.getByRole("textbox", { name: "How much?" }).fill("8");
  await dialog.getByRole("button", { name: "Save and add another" }).dblclick();
  await expect(dialog.getByRole("textbox", { name: "What was it?" })).toHaveValue("");
  await expect(dialog.locator("[aria-invalid=true]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect((await kept(page))[0].entries.length).toBe(14);

  await open(page, "/");
  const table = page.locator(".hero-table");
  await table.getByRole("button", { name: "Edit the bill" }).dblclick();
  await table.getByRole("button", { name: "Remove Olives" }).dblclick();
  await expect(table.locator(".dish-edit")).toHaveCount(6);
  // Two quick clicks on a stepper are still two.
  await page.getByRole("button", { name: "One person more" }).dblclick();
  await expect(page.locator(".stepper output")).toHaveText("6");
  expect(problems).toEqual([]);
});

test("the group leaves the app as text, link, table, workbook, backup and paper", async ({ page, context }) => {
  const problems = watch(page);
  await open(page, "/app/?sample=1");
  await share(page, "Text for the group chat");
  await page.getByRole("switch", { name: "With the balance of everyone" }).check();
  await picture(page, "tabsplit-chat");
  await page.getByRole("button", { name: "Copy the text" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(
    "Lisbon long weekend\nSpent together: €1,224.48\n\nMaya gets back €153.70\nJonas gets back €72.38\nPriya owes €43.44\nTheo owes €182.64\n\n3 payments settle everything\nPriya pays Jonas €43.44\nTheo pays Maya €153.70\nTheo pays Jonas €28.94",
  );
  await page.keyboard.press("Escape");

  await share(page, "Share link");
  await picture(page, "tabsplit-link");
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  // It opens the design it was made in.
  expect(link).toMatch(/\/app\/\?look=new#g=[\w-]+$/);
  await page.keyboard.press("Escape");

  const csv = (await bytes(await download(page, () => share(page, "Table of entries (CSV)")))).toString();
  expect(csv.split("\n")).toHaveLength(14);
  expect(csv).toContain("Pastéis de nata");
  const book = unzipSync(new Uint8Array(await bytes(await download(page, () => share(page, "Workbook for Excel (XLSX)")))));
  expect(Object.keys(book)).toContain("xl/workbook.xml");
  expect(Object.keys(book).filter((name) => /worksheets\/sheet\d+\.xml/.test(name)).length).toBeGreaterThan(2);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sheet h1")).toHaveText("Lisbon long weekend");
  await expect(page.locator(".sheet")).toContainText("Theo pays Maya€153.70");
  await expect(page.locator(".group-bar")).toBeHidden();
  await picture(page, "tabsplit-print", true);
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator(".sheet")).toHaveCount(0);

  // Somebody else opens the link, in a browser that knows nothing of the group.
  const other = await context.browser()?.newContext({ locale: "en-US" });
  if (!other) throw new Error("no browser");
  const friend = await other.newPage();
  await open(friend, link);
  await expect(friend.getByRole("heading", { name: "Someone shared a group with you" })).toBeVisible();
  await picture(friend, "tabsplit-shared");
  await friend.getByRole("button", { name: "Add to my groups" }).click();
  await expect(balance(friend, "Maya gets back €153.70")).toBeVisible();
  expect(new URL(friend.url()).hash).toBe("");
  expect(await kept(friend)).toHaveLength(1);
  await other.close();
  expect(problems).toEqual([]);
});

test("two copies of a group are merged", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await share(page, "Share link");
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.keyboard.press("Escape");
  await line(page).fill("ice cream 9 Priya");
  await page.keyboard.press("Enter");
  await expect(slip(page)).toContainText("€1,233.48 spent");
  await page.goto("/privacy/");
  await open(page, link);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("You already have Lisbon long weekend on this device.");
  await expect(dialog.getByRole("radio", { name: /^Merge/ })).toBeChecked();
  await expect(dialog).toContainText("Your copy already has everything that is in this one.");
  await dialog.getByRole("button", { name: "Merge" }).click();
  await expect(slip(page)).toContainText("€1,233.48 spent");
  expect(await kept(page)).toHaveLength(1);
});

test("a copy somebody else went on with says what it changes, and takes no budget away", async ({ page, context }) => {
  const problems = watch(page);
  const takeLink = async (from: Page) => {
    await share(from, "Share link");
    const link = await from.getByRole("textbox", { name: "Link", exact: true }).inputValue();
    await from.keyboard.press("Escape");
    return link;
  };
  await open(page, "/app/?sample=1");
  await line(page).fill("ice cream 9 Priya");
  await page.keyboard.press("Enter");
  await expect(slip(page)).toContainText("€1,233.48 spent");
  const first = await takeLink(page);
  // A budget is set here. The friend never hears of it, and has the later copy in the end.
  await tab(page, "Spending");
  await page.getByRole("button", { name: "Set a budget for Accommodation" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("700");
  await page.getByRole("button", { name: "Save the budget" }).click();
  const budgets = (await kept(page))[0].budgets;
  expect(budgets).toMatchObject({ lodging: { amount: 70000 } });

  // A friend goes on with the copy: one entry is changed, one is deleted, one is new.
  const other = await context.browser()?.newContext({ locale: "en-US" });
  if (!other) throw new Error("no browser");
  const friend = await other.newPage();
  await open(friend, first);
  await friend.getByRole("button", { name: "Add to my groups" }).click();
  await friend.getByRole("button", { name: /^Taxi from the airport/ }).click();
  await form(friend).getByRole("textbox", { name: "How much?" }).fill("48.50");
  await form(friend).getByRole("button", { name: "Save changes" }).click();
  await friend.getByRole("button", { name: "Actions for Pharmacy" }).click();
  await friend.getByRole("menuitem", { name: "Delete" }).click();
  await line(friend).fill("tram 3 Theo");
  await friend.keyboard.press("Enter");
  await expect(friend.locator(".entry")).toHaveCount(13);
  const second = await takeLink(friend);
  await other.close();

  await page.goto("/privacy/");
  await open(page, second);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("New entries: 1 (Tram)");
  await expect(dialog).toContainText("Updated: 1 (Taxi from the airport)");
  await expect(dialog).toContainText("Deleted: 1 (Pharmacy)");
  await picture(page, "tabsplit-merge");
  await dialog.getByRole("button", { name: "Merge" }).click();
  await expect(page.locator(".entry")).toHaveCount(13);
  expect((await kept(page))[0].budgets).toEqual(budgets);
  expect(problems).toEqual([]);
});

test("a backup opens beside the group or in its place", async ({ page }) => {
  await open(page, "/app/?sample=1");
  const backup = await bytes(await download(page, () => share(page, "Backup of the group (JSON)")));
  await line(page).fill("ice cream 9 Priya");
  await page.keyboard.press("Enter");
  await expect(slip(page)).toContainText("€1,233.48 spent");
  const dialog = page.getByRole("dialog", { name: "A group from a file" });
  const openFile = async () => {
    await tab(page, "Group");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a file" }).click()]);
    await chooser.setFiles({ name: "lisbon.json", mimeType: "application/json", buffer: backup });
    await expect(dialog).toContainText("You already have Lisbon long weekend on this device.");
  };
  await openFile();
  await dialog.getByRole("radio", { name: /^Replace/ }).check({ force: true });
  await picture(page, "tabsplit-replace");
  await dialog.getByRole("button", { name: "Replace" }).click();
  await expect(slip(page)).toContainText("€1,224.48 spent");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(slip(page)).toContainText("€1,233.48 spent");
  await openFile();
  await dialog.getByRole("radio", { name: /^Keep both/ }).check({ force: true });
  await dialog.getByRole("button", { name: "Keep both" }).click();
  await expect(slip(page)).toContainText("€1,224.48 spent");
  const groups = await kept(page);
  expect(groups.map((group) => group.entries.length).sort()).toEqual([12, 13]);
  expect(new Set(groups.map((group) => group.id)).size).toBe(2);
});

test("two tabs show the same groups, and neither wipes what the other has saved", async ({ page, context }) => {
  await open(page, "/app/?sample=1");
  await line(page).fill("ice cream 9 Priya");
  await page.keyboard.press("Enter");
  const other = await context.newPage();
  await open(other, "/app/?g=sample-lisbon");
  await line(other).fill("museum 12 Theo");
  await other.keyboard.press("Enter");
  await expect(slip(page)).toContainText("€1,245.48 spent");
  await line(page).fill("tram 3 Maya");
  await page.keyboard.press("Enter");
  await expect(slip(other)).toContainText("€1,248.48 spent");
  expect((await kept(page))[0].entries).toHaveLength(15);
});

test("nothing is called saved while the browser refuses to store it", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "tabsplit.groups" && document.documentElement.dataset.full) throw new DOMException("full", "QuotaExceededError");
      set.call(this, key, value);
    };
    document.documentElement.dataset.full = "yes";
  });
  await line(page).fill("pizza 9 Maya");
  await page.keyboard.press("Enter");
  await expect(slip(page)).toContainText("€1,233.48 spent");
  const warning = page.locator(".not-stored");
  await expect(warning).toContainText("Could not save to this device.");
  // Counted at once: a message goes away by itself, and then its absence proves nothing.
  expect(await page.getByText("Expense added").count()).toBe(0);
  expect(await kept(page)).toEqual([]);
  await picture(page, "tabsplit-not-stored");
  // Said once where it can be seen, and with the way to keep the work.
  await expect(page.getByText("Could not save to this device.")).toHaveCount(1);
  const backup = await download(page, () => warning.getByRole("button", { name: "Save a backup of the group" }).click());
  expect((await bytes(backup)).toString()).toContain('"description": "Pizza"');
  // A window in front of it hides the warning, so there a message says the same.
  await page.locator("body").press("n");
  await expect(form(page).getByRole("textbox", { name: "What was it?" })).toBeFocused();
  await page.keyboard.type("Beer");
  await form(page).getByRole("textbox", { name: "How much?" }).fill("4");
  await form(page).getByRole("button", { name: "Save and add another" }).click();
  await expect(form(page).getByText("Could not save to this device.")).toBeVisible();
  await form(page).getByRole("button", { name: "Close" }).first().click();
  await expect(form(page)).toBeHidden();
  // As soon as there is room again, everything is stored and the warning goes.
  await page.evaluate(() => delete document.documentElement.dataset.full);
  await line(page).fill("tram 3 Theo");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Expense added")).toBeVisible();
  await expect(page.getByText("Could not save to this device.")).toHaveCount(0);
  expect((await kept(page))[0].entries).toHaveLength(15);
});

test("everything that is stored goes with one button, and comes back with another", async ({ page }) => {
  // The window names only what there is to lose.
  await open(page, "/privacy/");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  const dialog = page.getByRole("dialog", { name: "Clear saved work" });
  await expect(dialog).toContainText("This removes everything you have started and not finished.");
  await expect(dialog).not.toContainText(/classic design|bring the groups back/);
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await open(page, "/app/?sample=1");
  await line(page).fill("ice cream 9 Priya");
  await page.keyboard.press("Enter");
  await line(page).fill("something begun");
  await page.waitForTimeout(1200);
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByText("There is 1 group in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(dialog).toContainText("You can bring the groups back until you close this page.");
  await expect(dialog).not.toContainText("classic design");
  await picture(page, "tabsplit-clear");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  expect(await kept(page)).toHaveLength(1);
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await dialog.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByText("There are no groups in this browser.")).toBeVisible();
  expect(await kept(page)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("There is 1 group in this browser.")).toBeVisible();
  expect((await kept(page))[0].entries).toHaveLength(13);
  // What was only begun is gone for good, as the window says.
  await open(page, "/app/?g=sample-lisbon");
  await expect(line(page)).toHaveValue("");
});

test("a file without a list is named in the message", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await tab(page, "Group");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a file" }).click()]);
  await chooser.setFiles({ name: "flat 2026.csv", mimeType: "text/csv", buffer: Buffer.from("") });
  const dialog = page.getByRole("dialog", { name: "There is no table in this file" });
  await expect(dialog).toContainText("flat 2026.csv");
});

test("a damaged link says what to do", async ({ page }) => {
  await open(page, "/app/#g=notagroup");
  await expect(page.getByRole("dialog")).toContainText("This share link is incomplete or damaged.");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🏖️ Lisbon long weekend");
});

const splitwise = `Date,Description,Category,Cost,Currency,Ana,Tom,Mira

2026-10-08,Dinner,Dining out,60.00,EUR,40.00,-20.00,-20.00
2026-10-09,Taxi,Taxi,15.00,EUR,-5.00,10.00,-5.00
2026-10-10,Tom paid Ana,Payment,20.00,EUR,-20.00,20.00,0.00
2026-10-12,Total balance, , ,EUR,15.00,10.00,-25.00
`;

test("a list from another app is brought in", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/");
  const opened = page.waitForEvent("filechooser");
  // Without a word in between, the key could be faster than the notice that the choice is made from here.
  await page.evaluate(() => undefined);
  await page.keyboard.press("ControlOrMeta+o");
  await (await opened).setFiles({ name: "beach house.csv", mimeType: "text/csv", buffer: Buffer.from(splitwise) });
  const dialog = page.getByRole("dialog", { name: "Bring in a list" });
  await expect(dialog.getByRole("textbox", { name: "What is it called?" })).toHaveValue("beach house");
  await expect(dialog.getByRole("combobox", { name: "What the column Cost holds" })).toHaveValue("amount");
  await expect(dialog.getByRole("combobox", { name: "What the column Mira holds" })).toHaveValue("person");
  await expect(dialog).toContainText("1 line is left out");
  await picture(page, "tabsplit-list");
  await dialog.getByRole("button", { name: "Add 3 entries" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🧾 beach house");
  await expect(balance(page, "Ana gets back €15.00")).toBeVisible();
  await expect(balance(page, "Mira owes €25.00")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).last().click();
  expect(await kept(page)).toEqual([]);
  expect(problems).toEqual([]);
});

const german = `Datum;Was;Betrag;Bezahlt von;Bemerkung
03.11.2026;Kaffee;12,40;Nina;
04.11.2026;Seife;3,10;Omi;für die Küche
05.11.2026;Lampe;;Nina;
`;

test("a list goes into a group that is there, and does not go in twice", async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("put")) localStorage.setItem("tabsplit.groups", value);
    sessionStorage.setItem("put", "yes");
  }, JSON.stringify(stored));
  await open(page, `/app/?g=${stored.groups[0].id}&tab=group`);
  const dialog = page.getByRole("dialog", { name: "Bring in a list" });
  const openFile = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a file" }).click()]);
    await chooser.setFiles({ name: "flat.csv", mimeType: "text/csv", buffer: Buffer.from(german) });
    await expect(dialog.getByRole("combobox", { name: "What the column Betrag holds" })).toHaveValue("amount");
  };
  await openFile();
  await expect(dialog.getByRole("group", { name: "Which day is 03.11.2026?" }).getByRole("radio", { name: "Nov 3, 2026" })).toBeChecked();
  await dialog.getByRole("combobox", { name: "What the column Bemerkung holds" }).selectOption("Note");
  await dialog.getByRole("combobox", { name: "Omi" }).selectOption("Omar");
  await expect(dialog.locator(".list-preview")).toContainText("£12.40");
  await dialog.getByText("1 line is left out").click();
  await expect(dialog.locator(".list-left")).toContainText("Lampe");
  await expect(dialog.locator(".list-left")).toContainText("the amount cannot be read, or is zero");
  await picture(page, "tabsplit-list-into");
  await dialog.getByRole("button", { name: "Add 2 entries" }).click();
  await expect(page.getByText("2 entries added")).toBeVisible();
  const [flat] = await kept(page);
  expect(flat.members).toHaveLength(3);
  expect(flat.entries.slice(-2)).toMatchObject([{ description: "Kaffee", amount: 1240, date: "2026-11-03" }, { description: "Seife", amount: 310, date: "2026-11-04", note: "für die Küche" }]);

  await tab(page, "Group");
  await openFile();
  await expect(dialog.getByText("Every line that can be read is already in the group.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Add the entries" })).toBeDisabled();
  // A list that does not name its currency is in that of the group it goes into.
  await dialog.getByRole("combobox", { name: "Put it into" }).selectOption("A new group");
  await dialog.getByRole("combobox", { name: "Currency of the group" }).selectOption("EUR, Euro");
  await expect(dialog.getByRole("textbox", { name: /^Exchange rate/ })).toHaveCount(0);
  await expect(dialog.locator(".list-preview")).toContainText("€12.40");
  expect(problems).toEqual([]);
});

test("a new group is laid out plate by plate, and comes back after it was deleted", async ({ page }) => {
  const problems = watch(page);
  await open(page, "/app/?new=1");
  await picture(page, "tabsplit-new");
  await page.getByRole("textbox", { name: "What is it called?" }).fill("Allotment 7");
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByText("Write at least two names, one on each plate.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name of person 1" })).toBeFocused();
  await page.keyboard.type("Bea");
  await page.keyboard.press("Enter");
  await page.keyboard.type("bea");
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByText("There are two people called bea.")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Quentin");
  await page.getByRole("radio", { name: "Green" }).check({ force: true });
  await page.getByRole("combobox", { name: "Currency" }).selectOption("JPY");
  // All of it is still there after a look at another page and after a reload.
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your groups stay on your device");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Name of person 2" })).toHaveValue("Quentin");
  await page.reload();
  await settle(page);
  await expect(page.getByRole("textbox", { name: "What is it called?" })).toHaveValue("Allotment 7");
  await expect(page.getByRole("textbox", { name: "Name of person 1" })).toHaveValue("Bea");
  await expect(page.getByRole("combobox", { name: "Currency" })).toHaveValue("JPY");
  await page.getByRole("button", { name: "Clear the plates" }).click();
  await expect(page.getByRole("textbox", { name: "Name of person 1" })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Clear the plates" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("textbox", { name: "Name of person 2" })).toHaveValue("Quentin");
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🧾 Allotment 7");
  await expect(page.getByRole("heading", { name: "Nothing on the table yet" })).toBeVisible();
  await line(page).fill("seeds 1500 Bea");
  await page.keyboard.press("Enter");
  await expect(balance(page, "Quentin owes ¥750")).toBeVisible();
  await tab(page, "Group");
  await picture(page, "tabsplit-group-tab");
  await expect(page.getByText("The group goes from this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Delete the group" }).click();
  await expect(page.getByText("Deleted “Allotment 7”")).toBeVisible();
  expect(await kept(page)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(page.getByRole("link", { name: /Allotment 7/ })).toBeVisible();
  expect(await kept(page)).toHaveLength(1);
  // The next group begins with empty plates.
  await open(page, "/app/?new=1");
  await page.waitForTimeout(400);
  await expect(page.getByRole("textbox", { name: "Name of person 1" })).toHaveValue("");
  expect(problems).toEqual([]);
});

test("the rent repeats, and a budget shows what is left", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-20T09:00:00Z"));
  await open(page, "/app/?new=1");
  await page.getByRole("textbox", { name: "What is it called?" }).fill("Flat above the bakery");
  await page.getByRole("textbox", { name: "Name of person 1" }).fill("Ivo");
  await page.getByRole("textbox", { name: "Name of person 2" }).fill("Suki");
  await page.getByRole("combobox", { name: "Currency" }).selectOption("EUR");
  await page.getByRole("button", { name: "Start the group" }).click();
  await page.locator("body").press("n");
  const dialog = form(page);
  await dialog.getByRole("textbox", { name: "What was it?" }).fill("Rent");
  await dialog.getByRole("textbox", { name: "How much?" }).fill("980");
  await dialog.getByLabel("Date", { exact: true }).fill("2026-10-31");
  await dialog.getByRole("combobox", { name: "Repeats" }).selectOption("Every month");
  // An end before the beginning would leave nothing at all.
  await dialog.getByLabel("Until (optional)").fill("2026-01-31");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("The last day lies before the first one. Choose a later one.")).toBeInViewport();
  await dialog.getByLabel("Until (optional)").fill("");
  await dialog.getByLabel("Date", { exact: true }).fill("");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText("Choose a date.")).toBeInViewport();
  await dialog.getByLabel("Date", { exact: true }).fill("2026-10-31");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  // The last day of each month: October and November are here, December is still to come.
  await expect(slip(page)).toContainText("€1,960.00 spent");
  expect((await kept(page))[0].entries.map((entry) => entry.date).sort()).toEqual(["2026-10-31", "2026-11-30"]);

  await page.clock.setFixedTime(new Date("2027-01-02T09:00:00Z"));
  await page.reload();
  await settle(page);
  await expect(page.getByText("1 repeating entry was due and is on the table now.")).toBeVisible();
  await expect(slip(page)).toContainText("€2,940.00 spent");

  await tab(page, "Spending");
  await page.getByRole("button", { name: "Set a budget for Rent" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("2500");
  await page.getByRole("radio", { name: "For the whole group" }).check({ force: true });
  await page.getByRole("button", { name: "Save the budget" }).click();
  await expect(page.locator(".categories")).toContainText("€2,940.00 of €2,500.00 for the whole group");
  await expect(page.locator(".categories")).toContainText("€440.00 too much");
  await picture(page, "tabsplit-spending-budget");
  await tab(page, "Group");
  await expect(page.locator(".rules")).toContainText("Next on Jan 31, 2027");
  await page.getByRole("button", { name: "Stop repeating" }).click();
  await expect(page.locator(".rules")).toHaveCount(0);
  await expect(slip(page)).toContainText("€2,940.00 spent");
});

test("groups of the classic design are here as they were, and nothing is written there", async ({ page }) => {
  const problems = watch(page);
  const text = JSON.stringify(stored);
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("put")) localStorage.setItem("tabsplit:v1", value);
    sessionStorage.setItem("put", "yes");
  }, text);
  await open(page, "/app/");
  await expect(page.getByRole("link", { name: /Flat 12b/ })).toContainText("Nina, Omar, and Lucía");
  // The example was only looked at over there. It is not one of their groups.
  expect((await kept(page)).map((group) => group.name)).toEqual(["Flat 12b"]);
  await picture(page, "tabsplit-overview");
  await page.getByRole("link", { name: /Flat 12b/ }).click();
  await expect(page.getByRole("button", { name: /^Hostel in Porto/ })).toBeVisible();
  await expect(page.locator(".entry")).toHaveCount(4);
  await page.getByRole("button", { name: /^Weekly shop/ }).click();
  await expect(form(page).getByRole("radio", { name: "Shares" })).toBeChecked();
  await expect(form(page).locator(".split").getByRole("textbox", { name: "Omar" })).toHaveValue("1.5");
  await page.keyboard.press("Escape");
  await line(page).fill("bin bags 4.20 Omar");
  await page.keyboard.press("Enter");
  await expect(page.locator(".entry")).toHaveCount(5);
  const groups = await kept(page);
  const before = stored.groups[0].entries.map((entry) => entry.id);
  expect(groups.find((group) => group.name === "Flat 12b")?.entries.map((entry) => entry.id).slice(0, before.length)).toEqual(before);
  expect(await page.evaluate(() => localStorage.getItem("tabsplit:v1"))).toBe(text);
  expect(problems).toEqual([]);
});

test("the list is searched and filtered, and an entry is copied and deleted", async ({ page }) => {
  await open(page, "/app/?sample=1");
  await page.locator("body").press("/");
  await expect(page.getByRole("searchbox", { name: "Search entries" })).toBeFocused();
  await page.keyboard.type("octopus");
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry")).toContainText("Seafood dinner");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("combobox", { name: "Type" }).selectOption("Transfers");
  await expect(page.locator(".entry")).toHaveCount(1);
  await page.getByRole("combobox", { name: "Person" }).selectOption("Priya");
  await expect(page.getByText("No entries match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".entry")).toHaveCount(12);
  await page.getByRole("button", { name: "Actions for Pharmacy" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await form(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".entry")).toHaveCount(13);
  await page.getByRole("button", { name: "Actions for Pharmacy" }).first().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.locator(".entry")).toHaveCount(12);
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(page.locator(".entry")).toHaveCount(13);
});

/* On a phone --------------------------------------------------------------- */

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("a dish finds its people by tapping", async ({ page }) => {
    await open(page, "/");
    const table = page.locator(".hero-table");
    // Only the name is a field, and it keeps to its plate. The middle of the plate chooses it.
    await plate(page, "Jo").locator("input").fill(long);
    expect.soft(await spilt(page, ".hero-table .plate")).toEqual([]);
    const ana = table.getByRole("button", { name: "What Ana had" });
    await ana.tap();
    await expect(ana).toHaveAttribute("aria-pressed", "true");
    await ana.tap();
    await expect(ana).toHaveAttribute("aria-pressed", "false");
    await table.locator('[data-dish="tiramisu"] button').tap();
    // The plates stay in sight while the bill moves on below them.
    await page.evaluate(() => window.scrollBy(0, 420));
    await expect(plate(page, "Ana")).toBeInViewport({ ratio: 1 });
    await expect(table.locator('[data-dish="tiramisu"]')).toBeInViewport({ ratio: 1 });
    await picture(page, "tabsplit-phone-scrolled");
    await table.getByRole("button", { name: "Ana had some of Tiramisu" }).tap();
    await table.getByRole("button", { name: "Tom had some of Tiramisu" }).tap();
    await picture(page, "tabsplit-phone-tapping");
    await table.getByRole("button", { name: "Done" }).tap();
    await expect(table.locator('[data-dish="tiramisu"]')).toContainText("Ana and Tom");
    await expect(table.getByRole("status")).toContainText("Everything is on a plate");
  });

  test("a bill inside a group is handed out by tapping", async ({ page }) => {
    const problems = watch(page);
    // A small phone, with the bars of its browser.
    await page.setViewportSize({ width: 375, height: 600 });
    await open(page, "/app/?sample=1");
    await page.getByRole("button", { name: /^Seafood dinner/ }).tap();
    const dialog = form(page);
    const wine = dialog.locator(".dish", { hasText: "Vinho verde" });
    // The plates stay in sight while the bill moves on below them.
    await wine.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(dialog.locator(".plate").first()).toBeInViewport({ ratio: 1 });
    await expect(wine).toBeInViewport({ ratio: 1 });
    await wine.getByRole("button").tap();
    await dialog.getByRole("button", { name: "Everyone", exact: true }).tap();
    await dialog.getByRole("button", { name: "Theo had some of Vinho verde" }).tap();
    await picture(page, "tabsplit-phone-bill");
    await dialog.getByRole("button", { name: "Done", exact: true }).tap();
    await expect(wine).toContainText("Maya, Jonas, and Priya");
    await dialog.getByRole("button", { name: "Save changes" }).tap();
    await expect(dialog).toBeHidden();
    await expect(slip(page)).toContainText("€1,224.48 spent");
    await expect(page.getByText("Changes saved")).toBeVisible();
    const dinner = (await kept(page))[0].entries.find((entry) => entry.description === "Seafood dinner") as unknown as { split: { items: { name: string; members: string[] }[] } };
    expect(dinner.split.items.find((item) => item.name === "Vinho verde")?.members).toEqual(["m-maya", "m-jonas", "m-priya"]);
    expect(problems).toEqual([]);
  });

  test("a new group begins with its plates, and says what is missing where it can be seen", async ({ page }) => {
    await open(page, "/app/?new=1");
    await picture(page, "tabsplit-phone-new", true);
    const first = page.getByRole("textbox", { name: "Name of person 1" });
    await expect(first).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Start the group" }).tap();
    await expect(first).toBeFocused();
    await expect(page.getByText("Write at least two names, one on each plate.")).toBeInViewport({ ratio: 1 });
    await page.keyboard.type("Bea");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Quentin");
    await page.keyboard.press("Enter");
    // Enter on an empty plate: that was everyone.
    await expect(page.getByRole("textbox", { name: "Name of person 3" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Nothing on the table yet" })).toBeVisible();
    expect((await kept(page))[0].members.map((member) => member.name)).toEqual(["Bea", "Quentin"]);
  });

  test("an entry is written, changed and found again", async ({ page }) => {
    const problems = watch(page);
    await open(page, "/app/");
    await picture(page, "tabsplit-phone-group");
    await page.getByRole("button", { name: "Add an expense" }).tap();
    const dialog = form(page);
    await dialog.getByRole("textbox", { name: "What was it?" }).fill("Tram 28");
    await dialog.getByRole("textbox", { name: "How much?" }).fill("12,40");
    await picture(page, "tabsplit-phone-form");
    await dialog.getByRole("button", { name: "Save", exact: true }).tap();
    await expect(slip(page)).toContainText("€1,236.88 spent");
    await page.getByRole("button", { name: "Undo" }).first().tap();
    await expect(slip(page)).toContainText("€1,224.48 spent");
    await page.getByRole("button", { name: "Redo" }).first().tap();
    await expect(slip(page)).toContainText("€1,236.88 spent");
    await tab(page, "Settle up");
    await expect(page.getByRole("heading", { name: "3 payments settle everything" })).toBeInViewport();
    await picture(page, "tabsplit-phone-settle", true);
    await tab(page, "Spending");
    await picture(page, "tabsplit-phone-spending", true);
    expect(await overflow(page)).toEqual([]);
    await page.reload();
    await settle(page);
    await expect(slip(page)).toContainText("€1,236.88 spent");
    expect(problems).toEqual([]);
  });
});

/* Accessible, and in every width ------------------------------------------- */

test("every part of a group is accessible", async ({ page }) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [name, address] of [["slips", "?sample=1"], ["settle", "?g=sample-lisbon&tab=settle"], ["spending", "?g=sample-lisbon&tab=insights"], ["group", "?g=sample-lisbon&tab=group"], ["new", "?new=1"]]) {
      await open(page, `/app/${address}`);
      expect.soft(await serious(page, "main"), `${name} in ${scheme}`).toEqual([]);
      await picture(page, `tabsplit-${name}-${scheme}`, true);
    }
    await open(page, "/app/?sample=1");
    await page.getByRole("button", { name: /^Seafood dinner/ }).click();
    await settle(page, 400);
    expect.soft(await serious(page, ".entry-dialog"), `form in ${scheme}`).toEqual([]);
    await picture(page, `tabsplit-form-${scheme}`);
  }
});

test("every window is accessible", async ({ page }) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const check = async (name: string, within = "dialog[open]") => {
      await settle(page, 350);
      expect.soft(await serious(page, within), `${name} in ${scheme}`).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.locator(within)).toHaveCount(0);
    };
    await open(page, "/app/?sample=1");
    await page.getByRole("button", { name: "Share or save" }).click();
    await check("the share menu", ":popover-open");
    await page.getByRole("button", { name: "Add something else" }).click();
    await check("the menu for other entries", ":popover-open");
    await share(page, "Text for the group chat");
    await check("the text for the chat");
    await share(page, "Share link");
    await check("the link");
    await tab(page, "Spending");
    await page.getByRole("button", { name: "Set a budget", exact: true }).click();
    await check("the budget");
  }
});

test("figures stand exactly under each other", async ({ page }) => {
  await open(page, "/app/?sample=1");
  const widths = await page.locator(".entry .sum").first().evaluate((element) =>
    ["1111", "8888", "0000"].map((text) => {
      element.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(element);
      return Math.round(range.getBoundingClientRect().width * 100) / 100;
    }),
  );
  expect(widths[0]).toBeGreaterThan(20);
  expect(new Set(widths).size, widths.join(", ")).toBe(1);
});

/** Words that stick out of the plate they stand on. */
const spilt = (page: Page, plate: string) =>
  page.evaluate(
    (selector) =>
      [...document.querySelectorAll(selector)].flatMap((one) => {
        const edge = one.getBoundingClientRect();
        return [...one.querySelectorAll(".small-name, .plate-name, .knot-seat > span, .sum")].filter((text) => {
          const { left, right, width } = text.getBoundingClientRect();
          return width > 2 && (left < edge.left + 1 || right > edge.right - 1);
        }).map((text) => text.textContent);
      }),
    plate,
  );

const long = "Bartholomäus-Maximilian von Hohenschwangau-Lautenschlager III";
test("long names and many people fit", async ({ page }) => {
  test.slow();
  const people = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, name: i ? `Person number ${i} of the choir` : long }));
  const group = { id: "crowd", name: `The annual meeting of the ${long} society`, currency: "KWD", emoji: "🎉", color: "violet", members: people, entries: Array.from({ length: 200 }, (_, i) => ({ id: `e${i}`, kind: "expense", description: `${i % 7 ? "Bus" : "An unusually long description of what was bought for the evening, with every detail"} ${i}`, amount: 1_234_567 + i, currency: "KWD", rate: 1, date: `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, category: "food", payers: [{ memberId: `p${i % 24}`, amount: 1_234_567 + i }], split: { type: "equal", members: people.map(({ id }) => id) }, createdAt: i, updatedAt: i })), deleted: {}, createdAt: 1, updatedAt: 1 };
  await page.addInitScript((value) => localStorage.setItem("tabsplit.groups", value), JSON.stringify({ groups: [group], unreadable: [] }));
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of width === 320 ? ["en", "de", "uk", "ar"] : ["en"]) {
      for (const part of ["", "settle", "insights", "group"]) {
        await open(page, `/app/?g=crowd&tab=${part}&lang=${lang}`);
        await expect(page.getByRole("heading", { level: 1 })).toContainText("annual meeting");
        expect.soft(await overflow(page), `${part || "slips"} in ${lang} at ${width}`).toEqual([]);
        expect.soft(await spilt(page, ".balance-plate"), `plates in ${lang} at ${width}`).toEqual([]);
        await expect.soft(page.locator(".balance-plate").nth(1), `second plate in ${lang} at ${width}`).toBeInViewport({ ratio: 0.99 });
        await expect.soft(slip(page), `the bill in ${lang} at ${width}`).toBeInViewport({ ratio: 0.99 });
        if (part === "settle" && lang === "en") await picture(page, `tabsplit-crowd-settle-${width}`, true);
      }
      // The form, with all of them around one bill.
      await page.locator("body").press("n");
      await form(page).locator(".split-ways input").last().check({ force: true });
      await expect(form(page).locator(".table .plate")).toHaveCount(24);
      const wider = await form(page).locator(".dialog-body").evaluate((one) => one.scrollWidth - one.clientWidth);
      expect.soft(wider, `form in ${lang} at ${width}`).toBeLessThanOrEqual(1);
      if (lang === "en" || lang === "ar") {
        await form(page).locator(".table").scrollIntoViewIfNeeded();
        await picture(page, `tabsplit-crowd-form-${width}-${lang}`);
      }
      await page.keyboard.press("Escape");
      if (lang === "en" || lang === "ar") await picture(page, `tabsplit-crowd-${width}-${lang}`);
    }
  }
});

/** Words that are broken in the middle. */
const torn = (page: Page, within: string) =>
  page.evaluate(
    (selector) =>
      [...document.querySelectorAll(selector)].flatMap((element) => {
        const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        for (let node = texts.nextNode(); node; node = texts.nextNode()) {
          for (const word of (node.nodeValue ?? "").matchAll(/[\p{L}\p{M}]{2,}/gu)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) found.push(word[0]);
          }
        }
        return found;
      }),
    within,
  );

test("no word on a key or a tab is torn apart on a narrow phone", async ({ page }) => {
  test.slow();
  for (const lang of ["de", "nl", "fr", "es", "it", "pl", "ru", "uk", "id"]) {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page, `/app/?g=sample-lisbon&tab=group&lang=${lang}`);
    const at = async (what: string, within: string) => {
      for (const width of [360, 320]) {
        await page.setViewportSize({ width, height: 780 });
        expect.soft(await torn(page, within), `${what} in ${lang} at ${width}`).toEqual([]);
        expect.soft(await overflow(page), `${what} in ${lang} at ${width}`).toEqual([]);
      }
    };
    await at("the group", ".tabs a, .people-add .btn");
    await page.locator("body").press("n");
    await expect(form(page)).toBeVisible();
    await at("the form", ".entry-dialog .segments label, .entry-dialog .dialog-foot .btn");
    if (lang === "de" || lang === "id") await picture(page, `tabsplit-form-320-${lang}`);
  }
});

test("a window leaves room for what is in it on a phone that is turned", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await open(page, "/app/?sample=1");
  await page.locator("body").press("n");
  const dialog = form(page);
  await expect(dialog.getByRole("textbox", { name: "What was it?" })).toBeInViewport({ ratio: 1 });
  const room = await dialog.evaluate((element) => Math.max(...[...element.querySelectorAll(".dialog-inner, .dialog-body")].filter((one) => /auto|scroll/.test(getComputedStyle(one).overflowY)).map((one) => one.clientHeight)));
  expect(room).toBeGreaterThan(320);
  await picture(page, "tabsplit-form-turned");
  await page.keyboard.type("Tea");
  await dialog.getByRole("textbox", { name: "How much?" }).fill("4");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(slip(page)).toContainText("€1,228.48 spent");
});

/**
 * Writes the front page into a frame piece by piece, as it comes over a slow line, and names what was in sight and has
 * moved. Every place where the page can be torn is tried, so it does not depend on how fast the machine is.
 */
const movedOnTheWay = (page: Page, width: number, height: number) =>
  page.evaluate(
    async ([wide, high]) => {
      const html = (await (await fetch("/")).text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      const [start, end] = [html.indexOf("<main"), html.lastIndexOf("</main>")];
      const frame = document.createElement("iframe");
      frame.style.cssText = `position: fixed; inset: 0 auto auto 0; width: ${wide}px; height: ${high}px; border: 0`;
      document.body.append(frame);
      const inside = frame.contentDocument as Document;
      inside.open();
      inside.write(html.slice(0, start));
      while (![...inside.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].every((one) => one.sheet)) await new Promise((done) => setTimeout(done, 30));
      await inside.fonts.ready;
      const places = () => {
        const all = [...inside.body.querySelectorAll(".hero, .hero *")].filter((one) => one.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions));
        return new Map(all.map((one) => [one, one.getBoundingClientRect()] as const).filter(([, box]) => box.width > 1 && box.height > 1 && box.top < high));
      };
      const moved = new Map<string, number>();
      let before = places();
      let at = start;
      for (const cut of [...[...html.slice(start, end).matchAll(/<[a-z]/g)].map((one) => start + one.index), end]) {
        inside.write(html.slice(at, cut));
        at = cut;
        for (const [one, box] of before) {
          const now = one.getBoundingClientRect();
          const far = Math.round(Math.max(Math.abs(now.left - box.left), Math.abs(now.top - box.top)));
          const name = `${one.tagName.toLowerCase()}.${one.classList[0] ?? ""}`;
          // A line that grows by a second row may shift its own dot by half of that.
          if (far > 24) moved.set(name, Math.max(moved.get(name) ?? 0, far));
        }
        before = places();
      }
      inside.close();
      frame.remove();
      return [...moved].map(([name, far]) => `${name} by ${far} px`);
    },
    [width, height] as const,
  );

test("the front page stands still, however much of it has arrived", async ({ page }) => {
  test.slow();
  await open(page, "/privacy/");
  const windows = [[390, 844], [1024, 768], [1440, 900]];
  for (const [width, height] of windows) expect.soft(await movedOnTheWay(page, width, height), `at ${width} px`).toEqual([]);
  // What is there in the end is the whole table: its cloth, its sentence and its bill.
  await open(page, "/");
  for (const [width, height] of windows) {
    await page.setViewportSize({ width, height });
    await expect.soft(page.locator(".hero .table-cloth"), `the cloth at ${width} px`).toHaveCSS("background-image", /^conic-gradient\(.*rgb/);
    await expect.soft(page.locator(".hero .lead"), `the sentence at ${width} px`).toBeVisible();
    await expect.soft(page.locator(".hero .table-slip"), `the bill at ${width} px`).toBeVisible();
  }
});

test("the front page and a new group hold in every width and language", async ({ page }) => {
  test.slow();
  const widths = { 1024: ["en", "de"], 768: ["en", "uk"], 360: ["en", "de", "uk", "ar"], 320: ["de", "uk", "ar"] };
  const pictures = ["home-1024-en", "home-768-uk", "home-360-de", "home-320-ar", "new-1024-de", "new-360-uk", "new-320-ar"];
  for (const [width, langs] of Object.entries(widths)) {
    await page.setViewportSize({ width: Number(width), height: 800 });
    for (const lang of langs) {
      for (const [name, address] of [["home", "/?"], ["new", "/app/?new=1&"], ["faq", "/faq/?"], ["privacy", "/privacy/?"]]) {
        await open(page, `${address}lang=${lang}`);
        expect.soft(await overflow(page), `${name} in ${lang} at ${width}`).toEqual([]);
        // The figures that prove the sums stay on their paper.
        if (name === "home") expect.soft(await page.locator(".proof").evaluate((one) => one.scrollWidth - (one.parentElement?.clientWidth ?? 0)), `the proof in ${lang} at ${width}`).toBeLessThanOrEqual(0);
        if (pictures.includes(`${name}-${width}-${lang}`)) await picture(page, `tabsplit-${name}-${width}-${lang}`, true);
      }
    }
  }
});
