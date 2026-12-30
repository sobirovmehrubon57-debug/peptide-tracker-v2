import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const app = readFileSync(new URL('js/app.js', root), 'utf8');
const css = readFileSync(new URL('css/mobile-native-experience.css', root), 'utf8');

test('mobile native experience stylesheet is loaded after the existing design system', () => {
  const designSystem = html.indexOf('css/design-system.css');
  const mobileStyles = html.indexOf('css/mobile-native-experience.css');
  assert.ok(designSystem >= 0, 'design system stylesheet must exist');
  assert.ok(mobileStyles > designSystem, 'mobile refinements must load after the design system');
});

test('keyboard state is reflected on the document root', () => {
  assert.match(app, /root\.classList\.toggle\('keyboard-open',\s*keyboardOpen\)/);
  assert.match(css, /html\.keyboard-open\s+nav/);
});

test('Telegram theme changes update native color scheme and extended palette', () => {
  for (const token of ['theme-light', 'theme-dark', '--tg-button', '--tg-button-text', '--tg-secondary-text', '--tg-section-bg', '--tg-destructive-text']) {
    assert.ok(app.includes(token), 'missing theme token: ' + token);
  }
  assert.match(app, /TG\.onEvent\('themeChanged',\s*applyTheme\)/);
});

test('foldable segment and reduced-motion fallbacks are present', () => {
  assert.match(css, /horizontal-viewport-segments:\s*2/);
  assert.match(css, /vertical-viewport-segments:\s*2/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('Telegram BackButton follows screen history and gives modal close priority', () => {
  assert.match(app, /function syncTelegramBackButton\(\)/);
  assert.match(app, /function handleTelegramBack\(\)/);
  assert.match(app, /screenNavigationHistory\.pop\(\)/);
  assert.match(app, /show\(previous, \{ skipHistory: true \}\)/);
  assert.match(app, /document\.querySelector\('\.modal\.open'\)/);
  assert.match(app, /haptic\('light'\); show\(b\.dataset\.screen\)/);
});
