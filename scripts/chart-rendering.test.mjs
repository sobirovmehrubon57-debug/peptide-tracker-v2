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

test("absolute plasma concentration chart is based on source-backed human PK parameters and dated completed injections", () => {
  const rendererStart = app.indexOf("function renderHalfLifeReference()");
  const rendererEnd = app.indexOf("\nfunction fillChartSelect()", rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart);
  const renderer = app.slice(rendererStart, rendererEnd);
  for (const fragment of [
    "PKModel.resolveParameters",
    "PKModel.buildConcentrationScenarios",
    "PKModel.sumPlasmaConcentrationMgPerL",
    "concentrationEligible",
    "apparentVolumeL",
    "record.status==='done'",
    "record.datetimeISO",
    "doseToMg(record.dose,record.unit)",
    "Вклад каждой завершённой записи в выбранный момент",
    "мг/л",
    "Tmax"
  ]) assert.ok(renderer.includes(fragment), "missing renderer fragment: " + fragment);
});

test("unknown human Tmax, apparent volume, route or half-life blocks absolute concentration", () => {
  const model = readFileSync(resolve(root,"js/pk-model.js"),"utf8");
  assert.ok(model.includes("const provenanceOk = provenance.halfLife && provenance.tmax && exposureEvidenceOk"));
  assert.ok(model.includes("const concentrationEligible = !!(provenanceOk && modelParametersOk)"));
  assert.ok(model.includes("volumeBasis === 'V/F'"));
  assert.ok(app.includes("if(!parameters.concentrationEligible)"));
  assert.ok(app.includes("PKModel.routeMatches(item.route,human.route)"));
  assert.ok(app.includes("PKModel.routeMatches(record.route||item.route,human.route)"));
});

test("PK model UI labels the estimate, the plasma concentration unit and its limits",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes("Tmax — время максимальной концентрации в плазме"));
  assert.ok(html.includes("концентрация в плазме, мг/л"));
  assert.ok(html.includes("не результат лабораторного анализа крови"));
  assert.ok(html.includes("не масса вещества во всём организме"));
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

test("PK curve excludes future plans and skipped entries, and documents incompatible route and units",()=>{
  const start=app.indexOf("function renderHalfLifeReference()");
  const end=app.indexOf("\nfunction fillChartSelect()",start);
  const renderer=app.slice(start,end);
  for(const fragment of [
    "record.status==='done'",
    "record.status==='pending'",
    "record.status==='skipped'",
    "doseToMg(record.dose,record.unit)",
    "record.datetimeISO",
    "routeExcluded",
    "unitExcluded"
  ]) assert.ok(renderer.includes(fragment), "missing journal guard: " + fragment);
});

test("human and user-entered half-life values are displayed in separate registry groups",()=>{
  for(const fragment of [
    "function renderHalfLifeRegistry()",
    "Подтверждённый человеческий t½",
    "Пользовательские значения t½",
    "Личное значение — не подтверждено; не используется в модели",
    "Нет подтверждённых данных на людях",
    "PKModel.resolveParameters(item)",
    "const items=peptides.filter(item=>item&&item.catalogVisible!==false)",
    "Нет подтверждённых данных на людях",
    "Личное значение — не подтверждено; не используется в модели",
    "data-compound-id"
  ]) assert.ok(app.includes(fragment), "missing registry fragment: " + fragment);
});

test("PK timeline uses UTC and excludes dose records outside the human evidence dose range",()=>{
  assert.match(app,/timeZone:'UTC'/);
  assert.match(app,/doseRangeMg/);
  assert.match(app,/doseExcluded/);
  assert.match(app,/реальные дата\/время \(UTC\)/);
  assert.ok(app.includes("pkTimeLabel(selectedTime)"));
});

test("selected historical time reports per-dose contribution and change through the present",()=>{
  for(const fragment of [
    "В выбранный момент",
    "Изменение от выбранной точки до сейчас",
    "const contributions=events.map",
    "formatMgPerLRange(atSelection)"
  ]) assert.ok(app.includes(fragment), "missing historical chart fragment: " + fragment);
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


test("personal journal graph uses saved injection records and does not depend on PK values",()=>{
  assert.match(app,/renderJournalTimeline\(\);\s*renderHalfLifeReference\(\);/);
  assert.match(app,/JournalTimeline\.selectRecords\(injections, pep\.id/);
  assert.match(app,/JournalTimeline\.nearestRecord/);
  assert.match(app,/JournalTimeline\.summarize/);
  assert.match(app,/function fillChartSelect\(\)[\s\S]*?new Set\(latestFirst\.map\(record => record\.peptideId\)/);
  assert.match(app,/setSyncStatus\("synced"\)/);
});
