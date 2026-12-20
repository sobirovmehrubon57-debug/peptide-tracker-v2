import { test, expect } from '@playwright/test';
async function installAxe(page) {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
}

async function auditWcag(page, surface) {
  await page.evaluate(async () => {
    const activeScreen = document.querySelector('.screen.active');
    if (!activeScreen) return;
    const pending = activeScreen.getAnimations({ subtree: true }).filter(animation => {
      const timing = animation.effect && animation.effect.getComputedTiming
        ? animation.effect.getComputedTiming()
        : null;
      return animation.playState !== 'finished' && (!timing || timing.iterations !== Infinity);
    });
    await Promise.all(pending.map(animation => animation.finished.catch(() => {})));
  });
  const violations = await page.evaluate(async () => {
    const results = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
      }
    });
    return results.violations.map(violation => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.map(node => ({
        target: node.target,
        failureSummary: node.failureSummary
      }))
    }));
  });
  expect(violations, 'axe-core WCAG A/AA violations on ' + surface).toEqual([]);
}


async function auditVisibleControls(page, surface) {
  const issues = await page.evaluate(() => {
    const selector = 'button, a[href], input, select, textarea, [role="button"], [role="link"]';
    const visible = element => {
      if (!element.getClientRects().length) return false;
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || node.getAttribute('aria-hidden') === 'true') return false;
      }
      return true;
    };
    const text = value => String(value || '').replace(/\s+/g, ' ').trim();
    const referencedText = element => {
      const ids = text(element.getAttribute('aria-labelledby')).split(' ').filter(Boolean);
      return ids.map(id => document.getElementById(id)?.textContent || '').join(' ');
    };
    const nameFor = element => {
      const aria = text(element.getAttribute('aria-label'));
      if (aria) return aria;
      const labelledBy = text(referencedText(element));
      if (labelledBy) return labelledBy;
      const labels = element.labels ? [...element.labels].map(label => label.textContent).join(' ') : '';
      if (text(labels)) return labels;
      const wrappingLabel = element.closest('label')?.textContent || '';
      if (text(wrappingLabel)) return wrappingLabel;
      const title = text(element.getAttribute('title'));
      if (title) return title;
      if (element.matches('button, a[href], [role="button"], [role="link"]')) {
        const content = text(element.innerText || element.textContent);
        if (content) return content;
        const imageAlt = [...element.querySelectorAll('img[alt]')].map(img => img.alt).join(' ');
        if (text(imageAlt)) return imageAlt;
        const svgTitle = [...element.querySelectorAll('svg title')].map(node => node.textContent).join(' ');
        if (text(svgTitle)) return svgTitle;
      }
      if (element instanceof HTMLInputElement && ['button', 'submit', 'reset', 'image'].includes(element.type)) {
        return text(element.value || element.alt);
      }
      return '';
    };
    return [...document.querySelectorAll(selector)]
      .filter(visible)
      .filter(element => !nameFor(element))
      .map(element => ({
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        type: element.getAttribute('type') || null,
        role: element.getAttribute('role') || null
      }));
  });
  expect(issues, 'Visible controls without an accessible name on ' + surface).toEqual([]);
}

async function expectActiveScreenHeading(page, screen) {
  const heading = page.locator('#screen-' + screen + ' .screen-title').first();
  await expect(heading).toBeVisible();
  await expect(heading).toHaveAttribute('role', 'heading');
  await expect(heading).toHaveAttribute('aria-level', '2');
}

test('primary screens expose named navigation, headings and labelled controls', async ({ page }) => {
  test.setTimeout(60_000); // P0 diagnostic: distinguish axe runtime from the default 30s test budget.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await installAxe(page);
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });

  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toHaveCount(1);
  await auditVisibleControls(page, 'initial screen');
  await auditWcag(page, 'initial screen');

  for (const screen of ['today', 'history', 'peptides', 'vials']) {
    await page.locator('#nav button[data-screen="' + screen + '"]').click();
    await expect(page.locator('#screen-' + screen)).toHaveClass(/active/);
    await expectActiveScreenHeading(page, screen);
    await auditVisibleControls(page, screen);
    await auditWcag(page, screen);
  }

  await page.locator('#nav button[data-screen="history"]').click();
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  await expect(page.locator('#screen-chart')).toHaveClass(/active/);
  await expectActiveScreenHeading(page, 'chart');
  await expect(page.locator('#chartTitle')).toHaveAttribute('role', 'heading');
  await expect(page.locator('#chartTitle')).toHaveAttribute('aria-level', '3');
  await auditVisibleControls(page, 'personal chart');
  await auditWcag(page, 'personal chart');

  await page.locator('#btnStats').click();
  await expect(page.locator('#screen-stats')).toHaveClass(/active/);
  await expectActiveScreenHeading(page, 'stats');
  await auditVisibleControls(page, 'statistics');
  await auditWcag(page, 'statistics');

  await page.locator('#btnSettings').click();
  await expect(page.locator('#screen-settings')).toHaveClass(/active/);
  await expectActiveScreenHeading(page, 'settings');
  await auditVisibleControls(page, 'settings');
  await auditWcag(page, 'settings');
  await page.locator('#btnBackupToggle').click();
  await auditVisibleControls(page, 'expanded backup settings');
  await auditWcag(page, 'expanded backup settings');
});

test('entry, own-catalogue and stock dialogs expose labelled controls', async ({ page }) => {
  test.setTimeout(60_000); // P0 diagnostic: distinguish axe runtime from the default 30s test budget.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await installAxe(page);
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });

  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  await expect(page.locator('#mInj')).toBeVisible();
  await auditVisibleControls(page, 'new journal entry dialog');
  await auditWcag(page, 'new journal entry dialog');
  await page.keyboard.press('Escape');

  await page.locator('#nav button[data-screen="peptides"]').click();
  await page.locator('#btnAddPeptide').click();
  await expect(page.locator('#mPepForm')).toBeVisible();
  await auditVisibleControls(page, 'own catalogue entry dialog');
  await auditWcag(page, 'own catalogue entry dialog');
  await page.keyboard.press('Escape');

  await page.locator('#nav button[data-screen="vials"]').click();
  await page.locator('#btnAddVial').click();
  await expect(page.locator('#mVial')).toBeVisible();
  await auditVisibleControls(page, 'vial stock dialog');
  await auditWcag(page, 'vial stock dialog');
  await page.locator('#v-kind [data-k="supply"]').click();
  await expect(page.locator('#v-supplybox')).toBeVisible();
  await auditVisibleControls(page, 'consumable stock dialog');
  await auditWcag(page, 'consumable stock dialog');
});

test('open Ipamorelin molecular card is accessible and its graph has a text alternative', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await installAxe(page);
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="peptides"]').click();
  await page.locator('#catalogSearch').fill('Ipamorelin');
  const card = page.locator('.catalog-card').filter({
    has: page.locator('.catalog-open-btn', { hasText: /^Ipamorelin$/ })
  });
  await expect(card).toBeVisible();
  await card.locator('.catalog-open-btn').click();

  const dialog = page.locator('#mPepCard');
  await expect(dialog.locator('#pepCardBody h2')).toHaveText('Ipamorelin');
  const svg = dialog.locator('.catalog-network-svg');
  await expect(svg).toHaveAttribute('aria-hidden', 'true');
  await expect(svg.locator('a, button, [tabindex]:not([tabindex="-1"])')).toHaveCount(0);

  const relatedList = dialog.locator('.catalog-related-list');
  const relatedButtons = relatedList.getByRole('button');
  await expect(relatedButtons.first()).toBeVisible();
  await expect(relatedButtons.first()).toHaveAccessibleName(/.+/);
  await expect(relatedList.getByRole('button', { name: 'CJC-1295 + Ipamorelin' })).toHaveCount(1);

  const violations = await page.evaluate(async () => {
    const target = document.querySelector('#mPepCard');
    const results = await window.axe.run(target, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
    });
    return results.violations.map(violation => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary }))
    }));
  });
  expect(violations, 'axe-core WCAG A/AA violations on open Ipamorelin molecular card').toEqual([]);
});
