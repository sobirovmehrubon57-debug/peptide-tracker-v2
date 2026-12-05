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

test("apparent-compartment amount chart is based on source-backed human PK parameters and dated completed injections", () => {
  const rendererStart = app.indexOf("function renderHalfLifeReference()");
  const rendererEnd = app.indexOf("\nfunction fillChartSelect()", rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart);
  const renderer = app.slice(rendererStart, rendererEnd);
  for (const fragment of [
    "PKModel.resolveParameters",
    "PKModel.buildConcentrationScenarios",
    "PKModel.sumApparentAmountMg",
    "concentrationEligible",
    "apparentVolumeL",
    "record.status==='done'",
    "record.datetimeISO",
    "doseToMg(record.dose,record.unit)",
    "Вклад каждой завершённой записи в модельное количество",
    "мг-экв.",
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

test("PK model UI labels the apparent-compartment amount and explains what it does not mean",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes("Tmax остаётся временем пика концентрации в плазме"));
  assert.ok(html.includes("расчётное количество в модельном распределительном компартменте"));
  assert.ok(html.includes("мг-экв."));
  assert.ok(html.includes("apparent V/F"));
  assert.ok(html.includes("не точная суммарная масса препарата во всех тканях и органах"));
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

test("PK timeline uses device-local time and excludes dose records outside the human evidence dose range",()=>{
  assert.match(app,/function pkTimeLabel\(ts\)[\s\S]*?toLocaleString\('ru-RU',\{day:/);
  assert.match(app,/toLocaleDateString\('ru-RU',\{day:/);
  assert.match(app,/toLocaleTimeString\('ru-RU',\{hour:/);
  assert.doesNotMatch(app,/timeZone:'UTC'/);
  assert.match(app,/doseRangeMg/);
  assert.match(app,/doseExcluded/);
  assert.match(app,/Время отображается по часовому поясу устройства/);
  assert.ok(app.includes("pkTimeLabel(selectedTime)"));
});

test("selected historical time reports per-dose contribution and change through the present",()=>{
  for(const fragment of [
    "Количество в выбранный момент",
    "Изменение от выбранной точки до сейчас",
    "const contributions=events.map",
    "formatModelAmountMgRange(atSelection)"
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
  assert.ok(app.includes("Модельное количество · мг-экв. · "));
});


test("personal journal graph uses saved injection records and does not depend on PK values",()=>{
  assert.match(app,/renderJournalTimeline\(\);\s*renderHalfLifeReference\(\);/);
  assert.match(app,/JournalTimeline\.selectRecords\(injections, pep\.id/);
  assert.match(app,/JournalTimeline\.nearestRecord/);
  assert.match(app,/JournalTimeline\.summarize/);
  assert.match(app,/function fillChartSelect\(\)[\s\S]*?new Set\(latestFirst\.map\(record => record\.peptideId\)/);
  assert.match(app,/setSyncStatus\("synced"\)/);
});


test("injection search uses a hidden form value and large native radio-label rows",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.match(html,/<select id="f-pep" hidden aria-hidden="true"/);
  assert.ok(html.includes('id="f-pep-results"'));
  assert.ok(html.includes('role="radiogroup"'));
  assert.ok(app.includes("row.className='pep-search-result';"));
  assert.ok(app.includes("radio.type='radio';"));
  assert.ok(app.includes("radio.name='f-pep-choice';"));
  assert.ok(app.includes("peptideResults.addEventListener('change'"));
  assert.ok(app.includes("$('#f-pep').dispatchEvent(new Event('change'"));
  assert.ok(app.includes("addEventListener('input',refreshInjectionPeptideSearch)"));
  assert.ok(app.includes("addEventListener('search',refreshInjectionPeptideSearch)"));
});

test("injection search handles punctuation-free peptide aliases",()=>{
  const ux=readFileSync(resolve(root,"js/catalog-enhancements.js"),"utf8");
  assert.ok(ux.includes("const compactQuery = q.replace"));
  assert.ok(ux.includes("compactText.includes(compactQuery)"));
});

test("journal timeline is independent from eligibility for the scientific PK model",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes("Хронология записей — доступна и без PK-модели"));
  assert.match(app,/function renderChartNow\(\)[\s\S]*?renderJournalTimeline\(\);\s*renderHalfLifeReference\(\);/);
  assert.ok(html.includes("Научная PK-модель"));
});

test("PK chart does not claim an uncertainty band when only one nominal profile is available",()=>{
  assert.ok(app.includes("const curveExplanation = scenarios.length === 1"));
  assert.ok(app.includes("статистический диапазон неопределённости не построен"));
  assert.ok(app.includes("а не доверительный интервал"));
});


test("picker separates personal tracking, compound class and focus area",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  assert.ok(html.includes('id="f-picker-form"'));
  assert.ok(html.includes('id="f-picker-type"'));
  assert.ok(html.includes('id="f-picker-focus"'));
  assert.ok(html.includes("Класс вещества"));
  assert.ok(html.includes("<label>Область"));
  assert.ok(app.includes("entry.p.catalogVisible!==false||entry.p.id===includeId"));
  assert.equal(app.includes("entry.p.trackable !== false"),false);
  assert.ok(app.includes("entry.p.focusAreas.includes(focus)"));
  assert.ok(app.includes("return !!item && item.scheduleEligible !== false;"));
  assert.ok(app.includes("Личный учёт"));
  assert.ok(app.includes("Область не указана"));
  assert.ok(app.includes("catalogDevelopmentLabel"));
  assert.equal(app.includes("item.actionClassLabel||'Направление не указано'"),false);
});

test("oral tablet and capsule entries store quantity, per-unit strength and total active amount",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  for(const id of ["f-oral-form","f-oral-count","f-oral-strength","f-oral-strength-unit","f-oral-dose-preview"])
    assert.ok(html.includes('id="'+id+'"'));
  for(const fragment of [
    "quantity,strength,strengthUnit",
    "dose:quantity*strength",
    "dosageForm:doseDetails.dosageForm",
    "recordedDoseLabel(i)",
    "Личный учёт и планирование доступны"
  ]) assert.ok(app.includes(fragment), "missing oral/catalogue fragment: "+fragment);
});


test("all scheduling-eligible catalogue entries can return to pending and be reused in schedules and templates",()=>{
  assert.ok(app.includes("function canScheduleCompound(item)"));
  assert.ok(app.includes("return !!item && item.scheduleEligible !== false;"));
  assert.ok(app.includes("const addable = t.items.filter(item => canScheduleCompound"));
  assert.ok(app.includes("canScheduleCompound(byId(peptides,i.peptideId))"));
  assert.ok(app.includes("Нет доступных для расписания записей"));
  assert.equal(app.includes("if (status==='pending'&&!canScheduleCompound"),false);
  assert.equal(app.includes("Для этой карточки доступна только личная история"),false);
  assert.equal(app.includes("Только история"),false);
});
