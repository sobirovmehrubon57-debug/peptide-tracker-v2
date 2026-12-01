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
    { id: "u100-1ml", label: "1 мл", units: "100 U" },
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

test("model selector remains visible in Telegram light and dark themes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.locator("#screen-vials").evaluate((el) => el.classList.add("active"));
  await page.locator("#syringeVisualCard").evaluate((el) => { el.open = true; });

  const themes = [
    {
      name: "light",
      params: {
        bg_color: "#ffffff",
        secondary_bg_color: "#f0f2f5",
        text_color: "#17212b",
        hint_color: "#708499",
        link_color: "#2481cc",
        button_color: "#2481cc"
      }
    },
    {
      name: "dark",
      params: {
        bg_color: "#17212b",
        secondary_bg_color: "#232e3c",
        text_color: "#f5f5f5",
        hint_color: "#8b9bb4",
        link_color: "#6ab3f3",
        button_color: "#5288c1"
      }
    }
  ];

  for (const theme of themes) {
    await page.evaluate((params) => {
      if (!window.Telegram?.WebApp || typeof window.applyTheme !== "function") {
        throw new Error("Telegram theme API or applyTheme() is unavailable");
      }
      window.Telegram.WebApp.themeParams = params;
      window.applyTheme();
    }, theme.params);

    const selector = page.locator("#sv-model-seg");
    const activeButton = selector.locator("button.on").first();
    await expect(selector).toBeVisible();
    await expect(activeButton).toBeVisible();
    await expect(activeButton).toHaveAttribute("aria-pressed", "true");

    const styles = await activeButton.evaluate((el) => {
      const button = getComputedStyle(el);
      const label = getComputedStyle(el.querySelector("small"));
      return {
        color: button.color,
        backgroundColor: button.backgroundColor,
        borderColor: button.borderColor,
        labelColor: label.color,
        opacity: button.opacity
      };
    });
    console.log(`Telegram ${theme.name} active model selector styles`, styles);

    await selector.scrollIntoViewIfNeeded();
    await selector.screenshot({
      path: `test-results/syringe-model-seg-${theme.name}-320px.png`,
      animations: "disabled",
      caret: "hide"
    });
  }
});

test("overflow state keeps syringe marker and warnings visible", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.locator("#screen-vials").evaluate((el) => el.classList.add("active"));
  await page.locator("#syringeVisualCard").evaluate((el) => { el.open = true; });

  await page.locator('#sv-model-seg button[data-id="u100-03ml"]').click();
  await page.locator("#sv-vial").fill("5");
  await page.locator("#sv-final-volume").fill("2");
  await page.locator("#sv-target-unit").selectOption("mg");
  await page.locator("#sv-target").fill("0.775");

  const syringe = page.locator("#sv-syringe");
  const svg = syringe.locator("svg");
  const marker = svg.locator(".sv-marker");
  const warning = svg.locator(".sv-overflow");
  const explanation = page.locator("#sv-unit-note");

  await expect(marker).toBeVisible();
  await expect(marker).toHaveClass(/sv-marker-over/);
  await expect(svg.locator(".sv-marker-head")).toHaveClass(/sv-marker-over/);
  await expect(svg.locator(".sv-liquid-over")).toBeVisible();
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("Объём превышает вместимость шприца");
  await expect(explanation).toBeVisible();
  await expect(explanation).toContainText("превышает вместимость шприца");
  await expect(page.locator("#sv-zoom svg")).toBeVisible();
  await expect(page.locator("#sv-zoom svg")).toContainText("Значение выходит за пределы шкалы");

  const diagnostic = await marker.evaluate((el) => ({
    markerFill: getComputedStyle(el).fill,
    markerHeadFill: getComputedStyle(el.parentElement.querySelector(".sv-marker-head")).fill,
    warningFill: getComputedStyle(el.ownerSVGElement.querySelector(".sv-overflow")).fill
  }));
  console.log("Syringe overflow visual styles", diagnostic);

  await syringe.scrollIntoViewIfNeeded();
  await syringe.screenshot({
    path: "test-results/syringe-overflow-320px.png",
    animations: "disabled",
    caret: "hide"
  });
  await page.locator("#sv-zoom").screenshot({
    path: "test-results/syringe-overflow-zoom-320px.png",
    animations: "disabled",
    caret: "hide"
  });
  await explanation.screenshot({
    path: "test-results/syringe-overflow-note-320px.png",
    animations: "disabled",
    caret: "hide"
  });
});

