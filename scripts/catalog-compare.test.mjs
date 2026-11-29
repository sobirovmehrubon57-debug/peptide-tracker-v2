import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const compareSource=readFileSync(resolve(root,"js/compare.js"),"utf8");
const ctx=createContext({window:{}});
runInContext(compareSource,ctx);
const Compare=ctx.window.PT_COMPARE;

const liraglutide={
 id:"d23",name:"Liraglutide",catalogType:"peptide",catalogStatus:"approved",
 regulatoryStatus:"Approved for specific indications",target:"GLP-1R",
 mechanism:"GLP-1 receptor agonist",route:"subcutaneous",pkEvidence:"label",
 sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=example-lira",
 pkDetails:{human:{
  status:"reported",halfLifeText:"13 ч",route:"SC",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=example-lira",
  confidenceLabel:"Высокий: официальная инструкция",note:"Значение зависит от формы."
 },nonclinical:[]}
};
const semaglutide={
 id:"d20",name:"Semaglutide",catalogType:"peptide",catalogStatus:"approved",
 regulatoryStatus:"Approved for specific indications",target:"GLP-1R",
 mechanism:"GLP-1 receptor agonist",route:"subcutaneous",pkEvidence:"label",
 sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=example-sema",
 pkDetails:{human:{
  status:"reported",halfLifeText:"~1 неделя (168 ч)",route:"SC",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=example-sema",
  confidenceLabel:"Высокий: официальная инструкция"
 },nonclinical:[]}
};
const noHumanPK={
 id:"d1",name:"BPC-157",catalogType:"peptide",catalogStatus:"research",
 regulatoryStatus:"Research",target:"Not established",mechanism:"Not established",route:"other",pkEvidence:"preclinical",
 pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ не установлен."},nonclinical:[{species:"Rat",halfLifeText:"5.3 мин"}]}
};

test("comparison rows show class, status, target, mechanism, route and human PK",()=>{
 const rows=Compare.rows(liraglutide,semaglutide);
 const keys=rows.map(row=>row.key);
 for(const key of ["class","status","regulatoryStatus","target","mechanism","route","humanT12","pkEvidence","pkNote"]) assert.ok(keys.includes(key),key);
 assert.equal(rows.find(row=>row.key==="humanT12").left.value,"13 ч");
 assert.equal(rows.find(row=>row.key==="humanT12").right.value,"~1 неделя (168 ч)");
 assert.equal(rows.find(row=>row.key==="humanT12").different,true);
});

test("identical fields are not highlighted as differences",()=>{
 const clone=JSON.parse(JSON.stringify(liraglutide));
 clone.id="other";
 clone.name="Same molecule";
 const rows=Compare.rows(liraglutide,clone);
 assert.equal(rows.find(row=>row.key==="target").different,false);
 assert.equal(rows.find(row=>row.key==="mechanism").different,false);
});

test("human t½ comparison displays unknown human PK and never substitutes animal values",()=>{
 const rows=Compare.rows(liraglutide,noHumanPK);
 const row=rows.find(item=>item.key==="humanT12");
 assert.equal(row.right.value,"Человеческий t½ не установлен.");
 assert.equal(JSON.stringify(row).includes("5.3"),false);
 assert.equal(JSON.stringify(row).includes("Rat"),false);
});

test("comparison source links accept only HTTPS sources",()=>{
 const malformed={...liraglutide,pkDetails:{human:{status:"reported",halfLifeText:"13 ч",sourceUrl:"javascript:alert(1)"}}};
 const row=Compare.rows(malformed,semaglutide).find(item=>item.key==="humanT12");
 assert.equal(row.left.source,null);
 assert.equal(row.right.source.url.startsWith("https://"),true);
});

test("selection is capped at two, toggles off, and reports limit reached",()=>{
 let selected=[];
 let result=Compare.toggleSelection(selected,"d23",2);
 selected=result.selected;
 assert.deepEqual(Array.from(selected),["d23"]);
 selected=Compare.toggleSelection(selected,"d20",2).selected;
 assert.deepEqual(Array.from(selected),["d23","d20"]);
 result=Compare.toggleSelection(selected,"d18",2);
 assert.equal(result.changed,false);
 assert.equal(result.limitReached,true);
 assert.deepEqual(Array.from(result.selected),["d23","d20"]);
 result=Compare.toggleSelection(result.selected,"d23",2);
 assert.deepEqual(Array.from(result.selected),["d20"]);
});

test("comparison intentionally excludes dosage, preparation and click conversion fields",()=>{
 const keys=Compare.rows(liraglutide,semaglutide).map(row=>row.key);
 assert.deepEqual(Array.from(keys),["class","status","regulatoryStatus","target","mechanism","route","humanT12","pkEvidence","pkNote"]);
 assert.equal(keys.some(key=>/dose|dosage|reconstitution|click|syringe|unit/i.test(key)),false);
});

test("comparison module is loaded before app and controls are wired",()=>{
 const html=readFileSync(resolve(root,"index.html"),"utf8");
 const app=readFileSync(resolve(root,"js/app.js"),"utf8");
 assert.ok(html.includes('id="catalogCompareBar"'));
 assert.ok(html.includes('id="catalogComparePanel"'));
 assert.ok(html.includes('js/compare.js'));
 assert.ok(html.indexOf("js/compare.js")<html.indexOf("js/app.js"));
 assert.ok(app.includes("CompareUX.rows(left, right)"));
 assert.ok(app.includes("catalog-compare-btn"));
 assert.ok(app.includes("toggleCatalogCompare(p.id)"));
});
