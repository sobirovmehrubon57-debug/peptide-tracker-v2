import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const context = createContext({ window: {}, encodeURIComponent });
runInContext(readFileSync(resolve(root, "js/catalog-data.js"), "utf8"), context);
runInContext(readFileSync(resolve(root, "js/catalog-education.js"), "utf8"), context);
const catalogue = context.window.PT_CATALOG;
const education = context.window.PT_CATALOG_EDUCATION;
const records = [...catalogue.DEFAULT_PEPTIDES, ...catalogue.DEFAULT_COMPOUNDS];

test("every built-in catalogue entry has its own education and safety profile", () => {
  assert.equal(records.length, 68);
  assert.equal(education.count, records.length);
  assert.deepEqual([...education.ids].sort(), records.map(item => item.id).sort());
  for (const item of records) {
    const info = education.get(item.id);
    assert.ok(info, item.name);
    for (const field of ["useContext", "evidence", "safety", "studyContext"]) {
      assert.equal(typeof info[field], "string", item.name + " " + field);
      assert.ok(info[field].trim().length > 30, item.name + " " + field);
    }
    assert.ok(Array.isArray(info.sources) && info.sources.length > 0, item.name + " sources");
    for (const source of info.sources) {
      assert.ok(source.label && source.label.trim(), item.name + " source label");
      assert.match(source.url, /^https:\/\//, item.name + " source URL");
    }
  }
});

test("clinical study duration is explicitly separated from a personal course", () => {
  for (const item of records) {
    const text = education.get(item.id).studyContext;
    assert.match(text, /не рекомендуемый курс|не является рекомендуемым курсом|не универсальная длительность лечения/i, item.name);
  }
  assert.match(education.get("d19").studyContext, /80 недель/);
  assert.match(education.get("d48").studyContext, /192 недель/);
});

test("education records do not carry prescription schedule or preparation fields", () => {
  for (const item of records) {
    const info = education.get(item.id);
    for (const forbidden of ["dose", "typicalDose", "frequency", "cycle", "stack", "reconstitution", "storage"]) {
      assert.equal(Object.hasOwn(info, forbidden), false, item.name + " " + forbidden);
    }
  }
});

test("catalogue detail renderer displays educational notes and verified HTTPS references", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const readme = readFileSync(resolve(root, "README.md"), "utf8");
  assert.ok(html.includes('js/catalog-education.js'));
  assert.ok(app.includes("function catalogEducationMarkup(item)"));
  assert.ok(app.includes("catalogEducationMarkup(p)"));
  assert.ok(app.includes("info.sources"));
  assert.ok(readme.includes("published study design and duration"));
  assert.ok(readme.includes("never be presented as a recommended personal course"));
});
