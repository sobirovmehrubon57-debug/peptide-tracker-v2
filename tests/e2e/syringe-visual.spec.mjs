import { test, expect } from "@playwright/test";

test("ordinary syringe visual remains readable and contained on narrow iPhone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.locator("#screen-vials").evaluate((el) => el.classList.add("active"));
  await page.locator("#syringeVisualCard").evaluate((el) => { el.open = true; });

  await page.locator("#sv-vial").fill("5");
  await page.locator("#sv-final-volume").fill("2");
  await page.locator("#sv-target").fill("125");
  await page.locator("#sv-target-unit").selectOption("mcg");

  for (const model of [
    { id: "u100-1ml", label: "1,0 мл", units: "100 U" },
    { id: "u100-03ml", label: "0,3 мл", units: "30 U" },
    { id: "u100-05ml", label: "0,5 мл", units: "50 U" }
  ]) {
    await page.locator(`#sv-model-seg button[data-id="${model.id}"]`).click();
    await expect(page.locator("#sv-scale-caption")).toContainText(model.label);
    await expect(page.locator("#sv-scale-caption")).toContainText(model.units);
    const svg = page.locator("#sv-syringe svg");
    await expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMid meet");
    await expect(svg).toHaveAttribute("role", "img");
    await expect(svg.locator(".sv-marker")).toBeVisible();
    await expect(svg.locator(".sv-marker-head")).toHaveAttribute("d", /M/);
    await expect(svg.locator(".sv-tip")).toHaveAttribute("d", /M/);
    await expect(svg.locator(".sv-piston")).toBeVisible();
    await expect(page.locator("#sv-zoom svg")).toBeVisible();
    const layout = await page.locator("#sv-syringe").evaluate((el) => ({
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth
    }));
    expect(layout.clientWidth).toBeGreaterThan(0);
    expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
    await page.locator("#sv-syringe").scrollIntoViewIfNeeded();
    await page.locator("#sv-syringe").screenshot({ path: `test-results/syringe-${model.id}-320px.png` });
  }

  await page.locator("#sv-target").fill("-1");
  await expect(page.locator("#sv-error")).toContainText("Значение должно быть больше нуля");
  await page.locator("#sv-target").fill("125");

  await page.evaluate(() => {
    window.Telegram = { WebApp: { showPopup: (options, callback) => {
      window.__lastSyringePopup = options;
      window.__lastSyringePopupCallback = callback;
    } } };
  });
  await page.locator(`#sv-model-seg button[data-id="u40-1ml"]`).click();
  await expect(page.locator("#sv-scale-caption")).toContainText("U-100");
  expect(await page.evaluate(() => window.__lastSyringePopup.title)).toBe("Выбран шприц U-40");
  await page.evaluate(() => window.__lastSyringePopupCallback("cancel"));
  await expect(page.locator("#sv-scale-caption")).toContainText("U-100");
  await page.locator(`#sv-model-seg button[data-id="u40-1ml"]`).click();
  await page.evaluate(() => window.__lastSyringePopupCallback("ok"));
  await expect(page.locator("#sv-scale-caption")).toContainText("U-40");
});
