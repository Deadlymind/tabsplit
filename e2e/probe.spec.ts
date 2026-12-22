// Only for one run: why a dish was lost once while it was typed quickly.
import { expect, test } from "@playwright/test";
import { report, settle } from "./site";

for (const way of ["effect", "sync"])
  for (let n = 0; n < 10; n++)
    test(`probe ${way} ${n}`, async ({ page }) => {
      test.setTimeout(170_000);
      await page.addInitScript((kind) => {
        localStorage.setItem("probe", kind);
        const log: string[] = [];
        (window as unknown as { probe: string[] }).probe = log;
        const name = (target: EventTarget | null) => (target instanceof HTMLElement ? `${target.tagName.toLowerCase()}[${target.getAttribute("aria-label") ?? target.id}]` : String(target));
        const at = () => performance.now().toFixed(1);
        for (const type of ["keydown", "keypress", "beforeinput", "input", "focusin", "focusout"]) {
          window.addEventListener(type, (event) => log.push(`${at()} ${type} ${(event as KeyboardEvent).key ?? (event as InputEvent).data ?? ""} ${name(event.target)}`), true);
        }
        window.addEventListener("blur", (event) => event.target === window && log.push(`${at()} the window lost the focus`), true);
      }, way);
      const bad: string[] = [];
      let rounds = 0;
      const until = Date.now() + 45_000;
      while (Date.now() < until && !bad.length) {
        rounds++;
        await page.goto("/app/?sample=1");
        await settle(page);
        await page.locator("body").press("n");
        const dialog = page.locator("dialog.entry-dialog");
        await expect(dialog.getByRole("textbox", { name: "What was it?" })).toBeFocused();
        await page.keyboard.type("Tapas bar");
        await dialog.getByRole("radio", { name: "By dish" }).check({ force: true });
        await expect(dialog.getByRole("combobox", { name: "Category" })).toHaveValue("food");
        await expect(dialog.getByText("Write down what is on the bill.")).toBeVisible();
        await dialog.getByRole("textbox", { name: "Name of dish 1" }).fill("Croquetas");
        await page.keyboard.press("Enter");
        await page.keyboard.type("12");
        await page.keyboard.press("Enter");
        await page.keyboard.type("Sherry");
        await page.keyboard.press("Enter");
        await page.keyboard.type("9.50");
        for (let i = 3; i < 9; i++) {
          await page.keyboard.press("Enter");
          await page.keyboard.type(`Dish${i}`);
          await page.keyboard.press("Enter");
          await page.keyboard.type(`${i}`);
        }
        await dialog.getByRole("textbox", { name: "Tip" }).fill("10%");
        await page.waitForTimeout(150);
        const fields = await dialog.locator(".dish-edit input").evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value));
        const wanted = "Croquetas,12.00,Sherry,9.50,Dish3,3.00,Dish4,4.00,Dish5,5.00,Dish6,6.00,Dish7,7.00,Dish8,8.00";
        if (fields.join() !== wanted) bad.push(fields.join(), ...(await page.evaluate(() => (window as unknown as { probe: string[] }).probe.slice(-420))));
      }
      report(`probe-${way}-${n}`, { rounds, bad });
      expect(bad.slice(0, 1), `round ${rounds}`).toEqual([]);
    });
