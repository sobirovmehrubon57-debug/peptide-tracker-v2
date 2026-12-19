import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const html = readFileSync(resolve(root, "index.html"), "utf8");
const app = readFileSync(resolve(root, "js/app.js"), "utf8");
const css = readFileSync(resolve(root, "css/app.css"), "utf8");
const designCss = readFileSync(resolve(root, "css/design-system.css"), "utf8");

test("catalogue exposes quick category shortcuts without removing the full filters", () => {
  assert.match(html, /id="catalogCategoryShortcuts"/);
  assert.match(html, /id="catalogCategory"/);
  assert.match(html, /id="catalogActionClass"/);
  assert.match(html, /id="catalogStatus"/);
  assert.match(html, /id="catalogFocusArea"/);
  assert.match(html, /id="catalogFilterDetails"/);
  assert.match(html, /id="catalogFilterSummary"/);
  assert.match(html, /id="catalogResetFilters"/);
  assert.match(html, /id="catalogSearch"[^>]*enterkeyhint="search"/);
});

test("quick category shortcuts use the existing catalogue category filter", () => {
  assert.match(app, /function renderCatalogCategoryShortcuts\(\)/);
  assert.match(app, /button\.dataset\.catalogCategory = category\.value/);
  assert.match(app, /\$\('#catalogCategory'\)\.value = button\.dataset\.catalogCategory/);
  assert.match(app, /renderCatalogCategoryShortcuts\(\);/);
  for (const value of ["all", "peptide", "small_molecule", "hormone", "blend", "other"]) {
    assert.ok(app.includes("value:'" + value + "'"), "missing shortcut category " + value);
  }
});

test("catalogue shortcuts remain horizontally scrollable and keyboard visible on mobile", () => {
  assert.match(css, /\.catalog-category-shortcuts\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.catalog-category-chip:focus-visible/);
  assert.match(css, /\.catalog-filter-details/);
});


test("catalogue E2E keeps the expandable filter controls discoverable", () => {
  assert.match(html, /<details[^>]*id="catalogFilterDetails"/);
  assert.match(html, /<summary[^>]*>[\s\S]*Фильтры и уточнение/);
});


test("Molecular Intelligence catalogue controls and metrics are present", () => {
  for (const id of ["catalogIntelligenceMetrics", "catalogEvidenceGrade", "catalogHumanPk", "catalogSources", "catalogProfile"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /catalog-intelligence\\.js\\?v=/);
  assert.match(app, /function renderCatalogIntelligenceOverview\\(\\)/);
  assert.match(app, /CatalogIntelligence\\.matches/);
  assert.match(app, /catalogRelatedMarkup\\(p\\)/);
  assert.match(designCss, /\\.catalog-intelligence-hero/);
  assert.match(designCss, /\\.catalog-network-svg/);
  assert.match(designCss, /\\.catalog-profile-track/);
});
