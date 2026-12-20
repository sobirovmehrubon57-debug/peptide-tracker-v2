import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(resolve(root, "js/catalog-enhancements.js"), "utf8");
const catalogSource = readFileSync(resolve(root, "js/catalog-data.js"), "utf8");
const ctx = createContext({ window: {} });
runInContext(catalogSource, ctx);
runInContext(source, ctx);
const UX = ctx.window.PT_CATALOG_UX;

function makeStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

const items = [
  { id: "d18", name: "Tirzepatide", aliases: ["Mounjaro", "Мунджаро", "тирзепатид"] },
  { id: "d20", name: "Semaglutide", aliases: ["Ozempic", "Wegovy", "семаглутид"] },
  { id: "d30", name: "Erdafitinib", aliases: ["Balversa", "JNJ-42756493"] },
  { id: "d39", name: "MOTS-c", aliases: ["MOTS C"] },
  { id: "d1", name: "BPC-157", aliases: ["Body Protection Compound-157"] },
  { id: "d11", name: "GHK-Cu", aliases: ["Copper tripeptide-1", "GHK Cu"] }
];

test("normalization transliterates Russian input into Latin search terms", () => {
  assert.equal(UX.normalize("ТИРЗЕПАТИД"), "tirzepatid");
  assert.equal(UX.normalize("Мунджаро"), "mundzharo");
});

test("catalog fuzzy search matches Russian aliases, English names and minor typos", () => {
  assert.ok(UX.searchScore(items[0], "тирзепатид") > 0);
  assert.ok(UX.searchScore(items[0], "mounjaro") > 0);
  assert.ok(UX.searchScore(items[1], "ozempic") > 0);
  assert.ok(UX.searchScore(items[0], "tirzepatde") > 0);
  assert.equal(UX.searchScore(items[2], "semaglutide"), 0);
});

test("compact search handles peptide aliases when punctuation is omitted", () => {
  assert.ok(UX.searchScore(items[4], "BPC157") > 0);
  assert.ok(UX.searchScore(items[4], "BPC-157") > 0);
  assert.ok(UX.searchScore(items[5], "GHKCU") > 0);
  assert.ok(UX.searchScore(items[5], "GHK-Cu") > 0);
  assert.ok(UX.searchScore(items[3], "MOTSc") > 0);
  assert.equal(UX.searchScore(items[4], "GHKCU"), 0);
});

test("multi-token fuzzy search requires every token to match the record", () => {
  assert.ok(UX.searchScore(items[2], "erdafitinib balversa") > 0);
  assert.equal(UX.searchScore(items[2], "erdafitinib wegovy"), 0);
});

test("favorites toggle, persistence and ordering are deterministic", () => {
  const storage = makeStorage();
  assert.deepEqual(Array.from(UX.getFavorites(storage)), []);
  const added = UX.toggleFavorite("d18", storage);
  assert.equal(added.ok, true);
  assert.equal(added.favorite, true);
  assert.deepEqual(Array.from(UX.getFavorites(storage)), ["d18"]);
  const removed = UX.toggleFavorite("d18", storage);
  assert.equal(removed.favorite, false);
  assert.deepEqual(Array.from(UX.getFavorites(storage)), []);
});

test("recently viewed list moves the newest item to the front and is capped at five", () => {
  const storage = makeStorage();
  ["a","b","c","d","e","f","c"].forEach(id => UX.addRecent(id, storage, 5));
  assert.deepEqual(Array.from(UX.getRecent(storage, 5)), ["c","f","e","d","b"]);
});

test("deep links resolve IDs, aliases, names and Telegram start_param variants", () => {
  assert.equal(UX.resolveCompound(items, "d30"), "d30");
  assert.equal(UX.resolveCompound(items, "Erdafitinib"), "d30");
  assert.equal(UX.resolveCompound(items, "compound_d30"), "d30");
  assert.equal(UX.resolveCompound(items, "compound=d30"), "d30");
  assert.equal(UX.resolveCompound(items, "Ozempic"), "d20");
  assert.equal(UX.resolveCompound(items, "unknown-compound"), null);
});

test("large-text preference persists and gracefully handles unavailable storage", () => {
  const storage = makeStorage();
  assert.equal(UX.getLargeText(storage), false);
  assert.equal(UX.setLargeText(true, storage), true);
  assert.equal(UX.getLargeText(storage), true);
  const blocked = { getItem(){ throw new Error("blocked"); }, setItem(){ throw new Error("blocked"); } };
  assert.equal(UX.getLargeText(blocked), false);
  assert.equal(UX.setLargeText(false, blocked), false);
});

test("app integrates favorites, recent cards, deep links and field-level sources without card share actions", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  assert.ok(html.includes('js/catalog-enhancements.js'));
  assert.ok(html.includes('id="catalogFavoritesToggle"'));
  assert.ok(html.includes('id="catalogRecent"'));
  assert.ok(html.includes('id="btnTextSize"'));
  assert.ok(app.includes("openCompoundDeepLink"));
  assert.ok(!app.includes("sharePepCard"));
  assert.ok(!app.includes('id="pep-share"'));
  assert.ok(!app.includes('id="pep-copy-link"'));
  assert.ok(app.includes("human.fieldSources"));
  assert.ok(app.includes("CatalogUX.searchScore"));
});

test("catalog cards expose separate accessible open and favorite buttons",()=>{
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  assert.ok(app.includes("setAttribute('role','group')"));
  assert.ok(app.includes("catalog-open-btn"));
  assert.ok(app.includes("catalog-fav-btn"));
  assert.equal(app.includes("setAttribute('role','button')"), false);
});


test("injection-picker recents are separate from recently opened catalogue cards", () => {
  const storage = makeStorage();
  UX.addRecent("d18", storage);
  UX.addInjectionRecent("d20", storage);
  UX.addInjectionRecent("d1", storage);
  assert.deepEqual(Array.from(UX.getRecent(storage, 5)), ["d18"]);
  assert.deepEqual(Array.from(UX.getInjectionRecent(storage, 5)), ["d1", "d20"]);
  UX.addInjectionRecent("d20", storage);
  assert.deepEqual(Array.from(UX.getInjectionRecent(storage, 5)), ["d20", "d1"]);
  ["d18","d30","d39","d11","d1"].forEach(id => UX.addInjectionRecent(id, storage, 5));
  assert.deepEqual(Array.from(UX.getInjectionRecent(storage, 5)), ["d1","d11","d39","d30","d18"]);
});


test("D-prime search uses real catalogue records and blocks short-token false positives", () => {
  const catalog = ctx.window.PT_CATALOG;
  const records = catalog.DEFAULT_PEPTIDES.concat(catalog.DEFAULT_COMPOUNDS).map(item => ({
    ...item,
    actionClassLabel: item.actionClassLabel || catalog.ACTION_CLASSES[item.actionClass] || ""
  }));
  const recordText = item => [
    item.name, item.aliases, item.synonyms, item.searchTerms, item.target, item.mechanism
  ].flat().filter(Boolean).join(" ").toLowerCase();
  const byText = fragment => records.find(item => recordText(item).includes(fragment.toLowerCase()));
  const ghrp2 = records.find(item => item.name === "GHRP-2");
  const ghrp6 = records.find(item => item.name === "GHRP-6");
  const somatropin = byText("somatropin");
  const aod9604 = records.find(item => item.name === "AOD-9604");
  const glp2 = byText("glp-2");
  const tirzepatide = records.find(item => item.name === "Tirzepatide");
  assert.ok(ghrp2 && ghrp6 && somatropin && aod9604 && glp2 && tirzepatide,
    "expected real catalogue records for all regression cases");

  assert.ok(UX.searchScore(ghrp2, "GHRP") > 0);
  assert.ok(UX.searchScore(ghrp6, "GHRP") > 0);
  assert.equal(UX.searchScore(somatropin, "GHRP"), 0);
  assert.equal(UX.searchScore(aod9604, "GHRP"), 0);
  assert.equal(UX.searchScore(ghrp2, "GHRH"), 0);
  assert.equal(UX.searchScore(ghrp6, "GHRH"), 0);
  assert.equal(UX.searchScore(glp2, "GLP-1"), 0);
  assert.ok(UX.searchScore(tirzepatide, "tirzepatde") > 0);
});

test("GHRH receptor query finds real GHRH analogues without fuzzy action-class leakage", () => {
  const catalog = ctx.window.PT_CATALOG;
  const records = catalog.DEFAULT_PEPTIDES.concat(catalog.DEFAULT_COMPOUNDS).map(item => {
    const metadata = catalog.LEGACY_CATALOG_META[item.id] || {};
    const merged = { ...item, ...metadata };
    merged.actionClassLabel = merged.actionClassLabel || catalog.ACTION_CLASSES[merged.actionClass] || "";
    return merged;
  });
  const candidates = records.filter(item =>
    /^(CJC-1295|CJC-1295 \(без DAC\)|Mod GRF 1-29|Sermorelin|Tesamorelin)$/i.test(item.name)
  );
  assert.ok(candidates.length >= 2, "expected real GHRH analogue records");
  assert.ok(candidates.some(item => UX.searchScore(item, "GHRH receptor") > 0));
});

test("actionClassLabel is searchable only by its complete normalized label", () => {
  const catalog = ctx.window.PT_CATALOG;
  const records = catalog.DEFAULT_PEPTIDES.concat(catalog.DEFAULT_COMPOUNDS).map(item => ({
    ...item,
    actionClassLabel: item.actionClassLabel || catalog.ACTION_CLASSES[item.actionClass] || ""
  }));
  const item = records.find(record => record.actionClassLabel === catalog.ACTION_CLASSES.growth_hormone_axis);
  assert.ok(item, "expected a real record assigned to the growth-hormone action class");
  assert.ok(UX.searchScore(item, item.actionClassLabel) > 0);
  assert.equal(UX.searchScore(item, "GHRP"), 0);
});

test("catalog and injection picker both route searches through CatalogUX.searchScore", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  assert.match(app, /function catalogSearchScore\\(item, query\\)\\s*\\{\\s*return CatalogUX\\.searchScore\\(item, query\\);\\s*\\}/);
  assert.match(app, /catalogSearchScore\\(p, q\\)\\s*>\\s*0/);
  assert.match(app, /catalogSearchScore\\(p,query\\)/);
  assert.ok(app.includes("function renderPepOptions("));
});
