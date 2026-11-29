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

test("Tmax-aware PK chart models single doses, repeat scenarios, and the administration journal", () => {
  const rendererStart = app.indexOf("function renderHalfLifeReference()");
  const rendererEnd = app.indexOf("\nfunction fillChartSelect()", rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart);
  const renderer = app.slice(rendererStart, rendererEnd);
  assert.match(renderer, /PKModel\.resolveParameters/);
  assert.match(renderer, /PKModel\.buildScenarios/);
  assert.match(renderer, /PKModel\.sumDoseResponses/);
  assert.match(renderer, /PKModel\.simulateRepeated/);
  assert.match(renderer, /tmaxHours/);
  assert.match(renderer, /injections/);
  assert.match(renderer, /Человеческий t½ не установлен/);
  assert.ok(app.includes("renderHalfLifeReference();\n  const pep = byId(peptides"));
});

test("residual dose model only accepts a scalar human half-life, never a range midpoint", () => {
  assert.match(app, /function hasScalarHumanPK\(item\)\s*\{[\s\S]*?Number\.isFinite\(Number\(item\.halfLifeHours\)\)/);
  assert.match(app, /if \(!hasScalarHumanPK\(item\)\) return \{ value: null/);
});

test("residual-dose curve rejects values that are published only as half-life ranges",()=>{
  assert.match(app,/const reportedRange=PKModel\.parseTmaxText\(human\.halfLifeText\)/);
  assert.match(app,/return !\(reportedRange&&reportedRange\[0\]<reportedRange\[1\]\)/);
});
test("journal timestamps are not mapped to plasma curves when Tmax is unknown",()=>{
  assert.match(app,/const journal=journalRequested&&!!parameters\.tmaxHours/);
  assert.match(app,/Журнал не привязан к этой кривой/);
});

test("PK model UI clearly distinguishes relative plasma model from body mass and clinical effect",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.match(html,/Tmax — время максимальной концентрации в плазме/);
  assert.match(html,/не количество вещества в мг в организме/);
  assert.match(html,/пропорциональную дозе кинетику/);
});

test("journal-linked curve requires human Tmax and a matching administration route", () => {
  assert.match(app, /PKModel\.routeMatches\(item\.route,human\.route\)/);
  assert.match(app, /PKModel\.routeMatches\(record\.route\|\|item\.route,human\.route\)/);
  assert.match(app, /journalRequested&&!journalRouteCompatible/);
});

test("PK timeline can be scrubbed by touch and by the accessible range control",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes('id="pkTimelineSlider"'));
  assert.ok(html.includes('id="pkTimelineReadout"'));
  assert.ok(html.includes('id="pkInjectionBreakdown"'));
  assert.ok(app.includes("pkTimelineCanvas.addEventListener('pointerdown'"));
  assert.ok(app.includes("pkTimelineCanvas.addEventListener('pointermove'"));
  assert.ok(app.includes("pkTimelineCanvas.addEventListener('pointerup'"));
  assert.ok(app.includes("pkTimelineSlider.addEventListener('input'"));
  assert.ok(app.includes("setPointerCapture"));
  assert.ok(html.includes("touch-action:pan-y"));
});

test("PK curve is built from completed saved injection records and keeps pending/skipped separate",()=>{
  const start=app.indexOf("function renderHalfLifeReference()");
  const end=app.indexOf("\nfunction fillChartSelect()",start);
  const renderer=app.slice(start,end);
  assert.match(renderer,/record\.status==='done'/);
  assert.match(renderer,/record\.status==='pending'/);
  assert.match(renderer,/record\.status==='skipped'/);
  assert.match(renderer,/doseToMg\(record\.dose,record\.unit\)/);
  assert.match(renderer,/record\.datetimeISO/);
  assert.match(renderer,/Вклад завершённых инъекций в выбранный момент/);
});

test("chart redraws immediately when an injection is marked done, skipped or pending",()=>{
  const start=app.indexOf("function setStatus(");
  const end=app.indexOf("\n/* ================= Экран",start);
  const handler=app.slice(start,end);
  assert.ok(handler.includes("saveAll()"));
  assert.ok(handler.includes("drawChart()"));
});

test("range-only PK records use the integrated time-series panel, not the obsolete scalar residual panel",()=>{
  assert.match(app,/const canModel = hasScalarHumanPK\(pep\)/);
  assert.match(app,/if \(legacyPlot\) legacyPlot\.hidden = true/);
  assert.match(app,/if \(legacySummary\) legacySummary\.hidden = true/);
  assert.match(app,/if \(legacyPlot\) legacyPlot\.hidden = false/);
  assert.ok(app.includes("PK-профиль · "));
});

test("selected historical time reports per-dose contribution and change through the present",()=>{
  assert.ok(app.includes("В выбранный момент"));
  assert.ok(app.includes("изменение от выбранной точки до сейчас"));
  assert.ok(app.includes("contributions=events.map") || app.includes("const contributions=events.map"));
  assert.ok(app.includes("pkPercentRange(values)"));
});


test("personal journal graph uses saved injection records and does not depend on PK values",()=>{
  assert.match(app,/renderJournalTimeline\(\);\s*renderHalfLifeReference\(\);/);
  assert.match(app,/JournalTimeline\.selectRecords\(injections, pep\.id/);
  assert.match(app,/JournalTimeline\.nearestRecord/);
  assert.match(app,/JournalTimeline\.summarize/);
  assert.match(app,/function fillChartSelect\(\)[\s\S]*?new Set\(latestFirst\.map\(record => record\.peptideId\)/);
  assert.match(app,/setSyncStatus\("synced"\)/);
});
