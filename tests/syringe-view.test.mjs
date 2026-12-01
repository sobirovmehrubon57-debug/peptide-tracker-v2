import test from "node:test";
import assert from "node:assert/strict";
import { renderSyringe, renderZoom } from "../js/syringe-view.mjs";
import { SYRINGES } from "../js/syringe-core.mjs";

test("main syringe SVG has responsive viewport and accessible image semantics",()=>{
 const svg=renderSyringe(SYRINGES[2],12.5);
 assert.match(svg,/<svg[^>]*viewBox="0 0 940 238"/);
 assert.match(svg,/preserveAspectRatio="xMidYMid meet"/);
 assert.match(svg,/role="img"/);
 assert.match(svg,/aria-label="Схематичная модель/);
});
test("main SVG contains syringe body, piston, rod, needle and dose marker",()=>{
 const svg=renderSyringe(SYRINGES[1],20);
 for(const cls of ["sv-barrel","sv-piston","sv-rod","sv-needle","sv-marker","sv-tick-label"])assert.ok(svg.includes(cls),`missing ${cls}`);
});
test("SVG contains no inline style attributes or executable markup",()=>{
 const svg=renderSyringe(SYRINGES[0],10);
 assert.doesNotMatch(svg,/\sstyle=/i);
 assert.doesNotMatch(svg,/<script|onload=|onerror=/i);
});
test("U-40 and U-100 model labels remain explicit",()=>{
 assert.match(renderSyringe(SYRINGES[3],10),/U-40/);
 assert.match(renderSyringe(SYRINGES[0],10),/U-100/);
});
test("zoom SVG is accessible and preserves the exact marker",()=>{
 const svg=renderZoom(SYRINGES[2],12.5);
 assert.match(svg,/<svg[^>]*viewBox="0 0 360 124"/);
 assert.match(svg,/preserveAspectRatio="xMidYMid meet"/);
 assert.match(svg,/role="img"/);
 assert.match(svg,/12\.5 U/);
});
test("zoom SVG has safe informative states for invalid and over-capacity results",()=>{
 assert.match(renderZoom(SYRINGES[0],NaN),/Введите значения/);
 assert.match(renderZoom(SYRINGES[2],31),/Значение выходит за пределы шкалы/);
});

test("compact 0.3 ml scale keeps major labels spaced at readable 10-unit intervals",()=>{const svg=renderSyringe(SYRINGES[2],12);const labels=[...svg.matchAll(/class="sv-tick-label">(\d+)</g)].map(m=>Number(m[1]));assert.deepEqual(labels,[0,10,20,30])});
test("0.5 ml model uses spaced major labels while retaining minor graduations",()=>{const svg=renderSyringe(SYRINGES[1],12);const labels=[...svg.matchAll(/class="sv-tick-label">(\d+)</g)].map(m=>Number(m[1]));assert.deepEqual(labels,[0,10,20,30,40,50]);assert.equal((svg.match(/class="sv-tick /g)||[]).length,51)});

test("dynamic syringe model label is escaped before SVG insertion",()=>{const hostile={...SYRINGES[0],label:"<script>alert(1)</script>"};const svg=renderSyringe(hostile,5);assert.doesNotMatch(svg,/<script>/);assert.match(svg,/&lt;script&gt;/)});

test("dose marker is a shape with non-zero width",()=>{
 const svg=renderSyringe(SYRINGES[2],12.5);
 const match=svg.match(/<rect[^>]*class="sv-marker[^"]*"[^>]*>/);
 assert.ok(match,"sv-marker rect present");
 const width=Number(match[0].match(/width="([0-9.]+)"/)?.[1]);
 assert.ok(width>0,"marker must have positive width");
});
test("zoom dose marker is a shape with non-zero width",()=>{
 const svg=renderZoom(SYRINGES[2],12.5);
 const match=svg.match(/<rect[^>]*class="sv-marker[^"]*"[^>]*>/);
 assert.ok(match,"zoom sv-marker rect present");
 const width=Number(match[0].match(/width="([0-9.]+)"/)?.[1]);
 assert.ok(width>0,"zoom marker must have positive width");
});
