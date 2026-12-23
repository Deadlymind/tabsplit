// Groups that people keep in one design and look for in the other. Runs with both designs behind the real web server.
import { expect, type Page, test } from "@playwright/test";
import { button, listen, open, press, shows, stored } from "./both/steps";

type Group = { id: string; name: string; entries: { description: string; amount: number }[] };
/** What the classic design has saved, letter by letter. */
const savedThere = async (page: Page) => (await stored(page))["local tabsplit:v1"];
const groupsHere = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("tabsplit.groups") ?? '{"groups":[]}') as { groups: unknown[] }).groups) as Promise<Group[]>;

// The classic design.
async function groupThere(page: Page, name: string, people: string[]): Promise<void> {
  await open(page, "/app/", "classic");
  await page.getByRole("button", { name: "New group", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await dialog.getByRole("combobox", { name: "Currency" }).selectOption("EUR");
  for (const person of people) {
    await dialog.getByRole("textbox", { name: "People" }).fill(person);
    await page.keyboard.press("Enter");
  }
  await dialog.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}
async function entryThere(page: Page, what: string, amount: string, payer: string): Promise<void> {
  await page.getByRole("button", { name: /^Add expense/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Description" }).fill(what);
  await dialog.getByRole("textbox", { name: "Amount" }).fill(amount);
  await dialog.getByRole("radiogroup", { name: "Paid by" }).getByRole("radio", { name: new RegExp(payer) }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
async function changeThere(page: Page, what: string, amount: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^${what}`) }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Amount" }).fill(amount);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
}
/** Somebody who has written something there gets the new design in a tab of its own, because a half-written entry is not kept. */
async function pressBeside(page: Page): Promise<Page> {
  const opened = page.context().waitForEvent("page");
  await button(page, "classic").filter({ visible: true }).first().click();
  const beside = await opened;
  await shows(beside, "new");
  await shows(page, "classic");
  return beside;
}

// The new design.
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const slip = (page: Page) => page.locator(".band-slip");
const entries = (page: Page) => page.locator(".entry");
async function entryHere(page: Page, line: string): Promise<void> {
  await page.getByRole("textbox", { name: "What did you share?" }).fill(line);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Expense added")).toBeVisible();
}

test("a group goes on in the new design, and stays as it was in the classic one", async ({ page }) => {
  const faults = listen(page);
  await groupThere(page, "Cabin week", ["Ana", "Tom", "Mira"]);
  await entryThere(page, "Firewood", "12", "Ana");
  const before = await savedThere(page);

  const beside = await pressBeside(page);
  const more = listen(beside);
  await expect(title(beside)).toHaveText("🧾 Cabin week");
  await expect(slip(beside)).toContainText("€12.00 spent");
  // 12.00 by three: Ana gets 8.00 back.
  await expect(beside.locator(".band-plates").getByRole("button", { name: "Ana gets back €8.00" })).toBeVisible();
  await entryHere(beside, "soap 4.50 Tom");
  await expect(slip(beside)).toContainText("€16.50 spent");
  expect(await savedThere(beside)).toBe(before);

  // Both are open, and what is added over there comes along at once.
  await entryThere(page, "Candles", "6", "Mira");
  await expect(slip(beside)).toContainText("€22.50 spent");
  await expect(entries(beside)).toHaveCount(3);
  await page.getByRole("button", { name: "Actions for Firewood" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(slip(beside)).toContainText("€10.50 spent");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(slip(beside)).toContainText("€22.50 spent");

  // Over there everything is as it was left, without what was only written here.
  await beside.close();
  await open(page, `/app/${new URL(page.url()).search}`, "classic");
  await expect(page.getByRole("main")).toContainText("Candles");
  await expect(page.getByRole("main")).not.toContainText(/soap/i);
  await open(page, "/app/", "new");
  await expect(page.getByRole("link", { name: /Cabin week/ })).toHaveCount(1);
  expect((await groupsHere(page)).map((group) => group.entries.map((entry) => entry.amount).sort((a, b) => a - b))).toEqual([[450, 600, 1200]]);
  expect([...faults, ...more]).toEqual([]);
});

test("what is only typed in the classic design is still there after a look at the new one", async ({ page }) => {
  const faults = listen(page);
  // The calculator of its home page stores nothing.
  await open(page, "/", "classic");
  const total = page.getByRole("textbox", { name: "Bill total" });
  await total.fill("91.30");
  const beside = await pressBeside(page);
  await expect(beside).toHaveURL((address) => address.pathname === "/" && !address.searchParams.has("look"));
  await beside.close();
  await expect(total).toHaveValue("91.30");
  expect(faults).toEqual([]);
});

test("an expense that both designs have changed is named, and one step back brings what was here", async ({ page }) => {
  const faults = listen(page);
  await groupThere(page, "Cabin week", ["Ana", "Tom"]);
  await entryThere(page, "Firewood", "10", "Ana");
  await open(page, "/app/", "new");
  await page.getByRole("link", { name: /Cabin week/ }).click();
  await entryHere(page, "soap 4 Tom");
  await page.getByRole("button", { name: /^Firewood/ }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "How much?" }).fill("12");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(slip(page)).toContainText("€16.00 spent");

  // Later the same expense is changed over there, too.
  await open(page, "/app/", "classic");
  await page.getByRole("button", { name: /Cabin week/ }).click();
  await changeThere(page, "Firewood", "15");
  await open(page, "/app/", "new");
  await expect(page.getByText("Changed in both designs: Firewood")).toBeVisible();
  await expect(page.getByText("The later change counts. Undo brings back what was here before.")).toBeVisible();
  await page.getByRole("link", { name: /Cabin week/ }).click();
  await expect(slip(page)).toContainText("€19.00 spent");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(slip(page)).toContainText("€16.00 spent");

  // It has been said, and is settled.
  await page.reload();
  await expect(slip(page)).toContainText("€16.00 spent");
  await page.waitForTimeout(600);
  await expect(page.getByText("Changed in both designs: Firewood")).toHaveCount(0);
  expect(faults).toEqual([]);
});

test("a group deleted here is still there, and deleting everything empties both", async ({ page }) => {
  const faults = listen(page);
  await groupThere(page, "Cabin week", ["Ana", "Tom"]);
  await entryThere(page, "Firewood", "10", "Ana");
  const before = await savedThere(page);
  await open(page, "/app/", "new");
  await page.getByRole("link", { name: /Cabin week/ }).click();
  const address = page.url();
  await page.getByRole("navigation", { name: "Group sections" }).getByRole("link", { name: "Group", exact: true }).click();
  await expect(page.getByText("The group goes from this design and stays in the classic one.")).toBeVisible();
  await page.getByRole("button", { name: "Delete the group" }).click();
  await expect(page.getByText("Deleted “Cabin week”")).toBeVisible();
  await page.reload();
  expect(await groupsHere(page)).toEqual([]);
  expect(await savedThere(page)).toBe(before);

  // Whoever comes to it from the classic design is told where it is, and can have it back.
  await page.goto(address);
  await expect(title(page)).toHaveText("This group is only in the classic design");
  await page.getByRole("button", { name: "Add it again" }).click();
  await expect(slip(page)).toContainText("€10.00 spent");

  await open(page, "/privacy/", "new");
  await expect(page.getByText("There is 1 group in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByRole("dialog")).toContainText("The classic design loses them as well.");
  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByText("There are no groups in this browser.")).toBeVisible();
  expect(Object.keys(await stored(page)).filter((name) => /^local tabsplit/.test(name))).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("There is 1 group in this browser.")).toBeVisible();
  expect(await savedThere(page)).toBe(before);

  await page.getByRole("button", { name: "Clear saved work" }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByText("There are no groups in this browser.")).toBeVisible();
  await open(page, "/app/", "classic");
  await expect(title(page)).toHaveText("Start a tab");
  expect(faults).toEqual([]);
});

test("the button leads to what the other design has", async ({ page }) => {
  const faults = listen(page);
  // The example is there in both, and looking at it makes no group of theirs.
  await open(page, "/app/?sample=1", "new");
  await expect(title(page)).toHaveText("🏖️ Lisbon long weekend");
  await press(page, "new");
  await expect(title(page)).toHaveText("Lisbon long weekend");
  await press(page, "classic");
  await expect(title(page)).toHaveText("🏖️ Lisbon long weekend");
  await expect(slip(page)).toContainText("€1,224.48 spent");
  expect(await groupsHere(page)).toEqual([]);

  // A group that only this design has is not called missing over there: its list opens.
  await open(page, "/app/?new=1", "new");
  await page.getByRole("textbox", { name: "Name of person 1" }).fill("Ana");
  await page.getByRole("textbox", { name: "Name of person 2" }).fill("Tom");
  await page.getByRole("textbox", { name: "What is it called?" }).fill("Book club");
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(title(page)).toHaveText("🧾 Book club");
  await press(page, "new");
  await expect(title(page)).toHaveText("My groups");
  await expect(page.getByText("This group is not on this device")).toHaveCount(0);
  await press(page, "classic");
  await expect(page.getByRole("link", { name: /Book club/ })).toBeVisible();
  expect(faults).toEqual([]);
});

test("links open in the design that made them, and old links in both", async ({ page, browser }) => {
  const faults = listen(page);
  await groupThere(page, "Cabin week", ["Ana", "Tom"]);
  await entryThere(page, "Firewood", "10", "Ana");
  await page.getByRole("navigation", { name: "Group sections" }).getByRole("button", { name: "Group", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Create a share link" }).click();
  const old = await page.getByRole("textbox", { name: "Share link" }).inputValue();
  expect(old).toMatch(/\/app\/#g=/);
  await open(page, "/app/", "new");
  await page.getByRole("link", { name: /Cabin week/ }).click();
  await page.getByRole("button", { name: "Share or save" }).click();
  await page.getByRole("menuitem", { name: "Share link" }).click();
  const made = await page.getByRole("dialog").getByRole("textbox", { name: "Link", exact: true }).inputValue();
  expect(made).toMatch(/\/app\/\?look=new#g=/);

  for (const [link, design] of [[old, "classic"], [old, "new"], [made, "new"]] as const) {
    const context = await browser.newContext({ baseURL: new URL(page.url()).origin, ignoreHTTPSErrors: true });
    const friend = await context.newPage();
    const wrong = listen(friend);
    // Somebody who has chosen the new design before opens an old link in it.
    if (link === old && design === "new") await open(friend, "/", "new");
    await friend.goto(link);
    await shows(friend, design);
    await expect(friend.getByRole("heading", { name: "Someone shared a group with you" })).toBeVisible();
    await friend.getByRole("button", { name: /^Add to my groups/ }).click();
    await expect(title(friend)).toContainText("Cabin week");
    await expect(friend.getByRole("main")).toContainText("€10.00");
    await expect(friend).toHaveURL((address) => address.hash === "" && !address.searchParams.has("look"));
    expect(wrong).toEqual([]);
    await context.close();
  }
  expect(faults).toEqual([]);
});

test("the classic design reads thousands the way the language writes them", async ({ page }) => {
  const faults = listen(page);
  await groupThere(page, "Cabin week", ["Ana", "Tom"]);
  // The address says which group is open.
  await page.goto(`/app/?${new URLSearchParams({ ...Object.fromEntries(new URL(page.url()).searchParams), lang: "de" })}`);
  await shows(page, "classic");
  await expect(title(page)).toHaveText("Cabin week");
  await page.getByRole("button", { name: /^Ausgabe hinzufügen/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Beschreibung" }).fill("Neues Dach");
  // This used to be one euro and 23 cents.
  await dialog.getByRole("textbox", { name: "Betrag" }).fill("1.234");
  await dialog.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Neues Dach/ })).toContainText(/1\.234,00\s€/);
  expect(faults).toEqual([]);
});
