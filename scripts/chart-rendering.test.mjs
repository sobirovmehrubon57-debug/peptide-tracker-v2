import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(resolve(root, "js/app.js"), "utf8");

test("canvas graph is rendered by one custom renderer, not multiple Chart.js instances", () => {
  assert.equal((app.match(/function renderChartNow\(/g) || []).length, 1);
  assert.equal((app.match(/function chartPlaceholder\(/g) || []).length, 1);
  assert.equal((app.match(/function drawChart\(/g) || []).length, 1);
  assert.equal(app.includes("new Chart("), false);
});

test("navigation and rapid filter changes coalesce chart rendering in requestAnimationFrame", () => {
  assert.match(app, /function drawChart\(\)\s*\{\s*if \(chartDrawFrame\) cancelAnimationFrame\(chartDrawFrame\);\s*chartDrawFrame = requestAnimationFrame/);
  assert.match(app, /if \(name !== 'chart' && chartDrawFrame\)\s*\{ cancelAnimationFrame\(chartDrawFrame\)/);
  assert.match(app, /if \(!screen \|\| !screen\.classList\.contains\('active'\)\) return;/);
});

test("only one resize listener and one timeframe click handler are registered", () => {
  assert.equal((app.match(/window\.addEventListener\(['"]resize['"]/g) || []).length, 1);
  assert.equal((app.match(/querySelectorAll\('#chartTimeframe button'\)\.forEach\(b => b\.onclick/g) || []).length, 1);
});

test("renderer reveals and measures the canvas before sizing it for device pixel ratio", () => {
  const rendererStart = app.indexOf("function renderChartNow()");
  const rendererEnd = app.indexOf("\nfunction drawChart()", rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart);
  const renderer = app.slice(rendererStart, rendererEnd);
  const reveal = renderer.indexOf("showChartCanvas();");
  const measure = renderer.indexOf("canvas.getBoundingClientRect()");
  const size = renderer.indexOf("canvas.width = W * dpr; canvas.height = H * dpr;");
  assert.ok(reveal >= 0 && measure > reveal && size > measure);
  assert.ok(renderer.includes("ctx.setTransform(dpr,0,0,dpr,0,0)"));
  assert.equal(renderer.includes("ctx.scale(dpr"), false);
});

test("unknown or unverified human half-life never reaches the plotted canvas", () => {
  const rendererStart = app.indexOf("function renderChartNow()");
  const rendererEnd = app.indexOf("\nfunction drawChart()", rendererStart);
  const renderer = app.slice(rendererStart, rendererEnd);
  const gate = renderer.indexOf("const canModel = hasScalarHumanPK(pep)");
  const reject = renderer.indexOf("if (!canModel)");
  const reveal = renderer.indexOf("showChartCanvas();");
  assert.ok(gate >= 0 && reject > gate && reveal > reject);
});

test("time-based PK panel uses absorption/Tmax, selected elapsed time and repeated-dose scenarios",()=>{
  assert.ok(app.includes("function fillHalfLifeInputs(item)"));
  assert.ok(app.includes("function renderHalfLifeReference()"));
  assert.ok(app.includes("PK_MODEL.singleDoseFraction"));
  assert.ok(app.includes("PK_MODEL.repeatedDoseFraction"));
  assert.ok(app.includes("PK_MODEL.accumulationSummary"));
  assert.ok(app.includes("human.tmaxHoursRange"));
  assert.ok(app.includes("Через 3 дня после пика"));
  assert.ok(app.includes("не мг/мл и не количество вещества"));
});
test("catalogue is grouped by action class and has an all-items reset control",()=>{
  assert.ok(app.includes("catalog-group-heading"));
  assert.ok(app.includes("catalogGrouping"));
  assert.ok(app.includes("btnCatalogReset"));
  assert.ok(app.includes("totalVisible = peptides.filter(p => p.catalogVisible !== false).length"));
});
test("PK model script is included before the main app",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes('js/pk-model.js?v=20261129-pk-time-v2'));
  assert.ok(html.indexOf("js/pk-model.js")<html.indexOf("js/app.js"));
});
