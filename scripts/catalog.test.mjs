import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext, Script } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const source=readFileSync(resolve(root,"js/catalog-data.js"),"utf8");
const schema=JSON.parse(readFileSync(resolve(root,"schemas/catalog-record.schema.json"),"utf8"));
const ctx=createContext({window:{}});
runInContext(source+"\nglobalThis.snapshot={peptides:window.PT_CATALOG.DEFAULT_PEPTIDES,compounds:window.PT_CATALOG.DEFAULT_COMPOUNDS,eligible:window.PT_CATALOG.hasValidatedHumanPK,merge:window.PT_CATALOG.mergeCatalogDefaults};",ctx);
const all=[...ctx.snapshot.peptides,...ctx.snapshot.compounds],get=id=>all.find(p=>p.id===id);

test("built-in IDs are unique",()=>{const ids=all.map(p=>p.id);assert.equal(new Set(ids).size,ids.length);});
test("every built-in has an explicit human PK status",()=>{for(const p of all)assert.ok(p.pkDetails&&p.pkDetails.human&&p.pkDetails.human.status,p.name);});
test("unsupported human values remain null",()=>{for(const id of ["d1","d2","d3","d7","d8","d9","d11","d12","d17","d21","d32","d33","d35","d36","d38","d39","d40","d41","d42","d43","d44","d45","d50","d52","d53"])assert.equal(get(id).halfLifeHours,null,get(id).name);});
test("graph eligibility requires a sourced human scalar or range",()=>{for(const p of all)if(p.pkDetails.human.graphEligible===true){assert.ok(["label","human_study"].includes(p.pkEvidence),p.name);assert.ok(Number(p.halfLifeHours)>0 || (Array.isArray(p.halfLifeRangeHours)&&p.halfLifeRangeHours.length===2),p.name);assert.match(p.pkDetails.human.sourceUrl||p.sourceUrl||"",/^https:\/\//,p.name);}});
test("BPC-157 animal data are separate from human PK",()=>{const p=get("d1");assert.equal(p.pkEvidence,"preclinical");assert.equal(p.halfLifeHours,null);assert.deepEqual([...p.pkDetails.nonclinical].map(x=>x.halfLifeMinutes),[5.3,15.2]);assert.equal(ctx.snapshot.eligible(p),false);});
test("SS-31 has FDA-backed human PK",()=>{const p=get("d48");assert.ok(p);assert.equal(p.halfLifeHours,2.8);assert.equal(p.pkDetails.human.graphEligible,true);assert.match(p.aliases.join(" "),/SS-31/);});
test("CJC-1295 DAC is separate from no-DAC",()=>{assert.equal(get("d3").halfLifeHours,null);assert.equal(get("d49").halfLifeHours,null);assert.deepEqual([...get("d49").halfLifeRangeHours],[139.2,194.4]);assert.notEqual(get("d3").id,get("d49").id);});
test("kisspeptin clinical IV data are not treated as SC or self-tracking advice",()=>{const p=get("d51");assert.ok(p);assert.equal(p.trackable,false);assert.equal(p.pkDetails.human.graphEligible,undefined);});
test("legacy hormone and expanded FGFR compounds remain visible in the full catalogue",()=>{for(const id of ["d21","d67","d68","d70"]){assert.ok(get(id),id);assert.equal(get(id).catalogVisible,true,id);}});
test("no built-in has preset doses or preparation/cycle instructions",()=>{for(const p of all){assert.equal(p.doseDefault,false,p.name);for(const k of ["typicalDose","frequency","cycle","stackWith","reconstitution","storage"])assert.equal(Object.hasOwn(p,k),false,p.name+" "+k);}});
test("raw catalogue source and schema contain no preset dosing or preparation fields", () => {
  for (const key of ["typicalDose", "frequency", "cycle", "stackWith", "reconstitution", "storage"]) {
    assert.doesNotMatch(source, new RegExp("\\b" + key + "\\s*:"));
    assert.equal(Object.hasOwn(schema.properties || {}, key), false, key + " must not be a catalogue schema property");
  }
});

test("catalog, device, catalog UX and app scripts parse together in browser load order",()=>{
  const deviceSource=readFileSync(resolve(root,"js/device-inventory.js"),"utf8");
  const uxSource=readFileSync(resolve(root,"js/catalog-enhancements.js"),"utf8");
  const appSource=readFileSync(resolve(root,"js/app.js"),"utf8");
  assert.doesNotThrow(()=>new Script(source + String.fromCharCode(10) + deviceSource + String.fromCharCode(10) + uxSource + String.fromCharCode(10) + appSource),
    "Separate classic script tags share a global lexical scope; declarations must not collide");
});


test("older saved local catalog merges the new featured compounds instead of hiding them",()=>{
  const migrated=ctx.snapshot.merge([]);
  const find=id=>migrated.find(p=>p.id===id);
  for(const id of ["d48","d49","d50","d51","d52","d53","d54","d55","d56"]){
    assert.ok(find(id),"new compound "+id+" should be in migrated catalog");
    assert.equal(find(id).catalogVisible,true,id+" should be visible");
  }
  for(const id of ["d6","d9","d16","d41","d42","d43","d44","d45"]){
    assert.ok(find(id),"restored popular entry "+id);
    assert.equal(find(id).catalogVisible,true,id+" should be visible");
  }
  assert.equal(find("d21").catalogVisible,true,"the hormone record remains visible and filterable");
});

test("featured records are explicitly pinned near the top of the catalog",()=>{
  const migrated=ctx.snapshot.merge([]);
  const ids=migrated.filter(p=>p.catalogVisible!==false&&p.catalogFeatured).map(p=>p.id);
  for(const id of ["d6","d9","d16","d41","d42","d43","d44","d45","d48","d49","d54","d55","d56","d57","d58","d59","d60","d61","d62","d63","d64","d65","d66"]) assert.ok(ids.includes(id),id+" should be featured");
});

test("new popular entries keep molecule-specific and route-specific PK evidence",()=>{
  const cagri=get("d54"),survo=get("d55"),maz=get("d56"),tb4=get("d53");
  assert.equal(cagri.halfLifeHours,null);
  assert.deepEqual([...cagri.halfLifeRangeHours],[159,195]);
  assert.equal(cagri.pkEvidence,"human_study");
  assert.equal(survo.halfLifeHours,null);
  assert.deepEqual([...survo.halfLifeRangeHours],[118,130]);
  assert.match(survo.pkDetails.human.halfLifeText,/118–126/);
  assert.equal(maz.halfLifeHours,null,"wide human range must not be collapsed to a single value");
  assert.deepEqual([...maz.halfLifeRangeHours],[150.9,403.5]);
  assert.match(maz.pkDetails.human.halfLifeText,/150\.9–403\.5 ч/);
  assert.equal(tb4.halfLifeHours,null,"dose-dependent range is displayed but not collapsed into a single graph value");
  assert.match(tb4.pkDetails.human.halfLifeText,/0.5–2.08 ч/);
  assert.equal(tb4.pkDetails.human.graphEligible,true);
});

test("legacy popular compounds are visible and unsupported human values stay unknown",()=>{
  for(const id of ["d6","d9","d16","d41","d42","d43","d44","d45"]){
    const p=get(id);assert.ok(p);assert.equal(p.catalogVisible,true);
  }
  assert.equal(get("d41").halfLifeHours,null);
  assert.equal(get("d42").halfLifeHours,null);
  assert.equal(get("d16").halfLifeHours,null);
  assert.equal(get("d16").pkEvidence,"preclinical");
});

test("pen calculator is integrated with prescription input, label confirmation and non-splitting warnings",()=>{
  const app=readFileSync(resolve(root,"js/app.js"),"utf8");
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  const device=readFileSync(resolve(root,"js/device-inventory.js"),"utf8");
  assert.ok(html.includes('id="calc-target-dose-mg"'));
  assert.ok(html.includes('id="calc-step-units"'));
  assert.ok(html.includes('id="calc-label-confirm"'));
  assert.ok(html.includes('id="calc-dose-output"'));
  assert.ok(app.includes("DEVICE_INVENTORY.calculatePenDose"));
  assert.ok(app.includes("function haptic(type)"));
  assert.ok(device.includes("function calculatePenDose"));
  assert.ok(device.includes("stepAligned"));
  assert.ok(device.includes("exceedsMax"));
  assert.ok(!device.includes("Math.ceil(doseUnits / maxSingleUnits)"));
  assert.ok(html.includes('id="v-pen-capacity"'));
  assert.ok(html.includes('id="v-pen-max"'));
});

test("new human and preclinical half-life entries keep route and species boundaries",()=>{
  const ghrp6=get("d6"),glucagon=get("d29"),kin=get("d34"),aod=get("d41"),lav=get("d36"),ara=get("d52");
  assert.equal(ghrp6.halfLifeHours,2.5);
  assert.equal(ghrp6.pkDetails.human.graphEligible,undefined,"GHRP-6 value is from IV bolus, not the SC catalogue route");
  assert.match(ghrp6.pkDetails.human.halfLifeText,/2.5 ± 1.1 ч/);
  assert.ok(Math.abs(glucagon.halfLifeHours - 13/60) < 1e-12);
  assert.match(glucagon.pkDetails.human.halfLifeText,/8–18 мин/);
  assert.equal(kin.halfLifeHours,4);
  assert.equal(kin.pkDetails.human.graphEligible,true);
  assert.equal(aod.halfLifeHours,null);
  assert.match(aod.pkDetails.nonclinical[0].halfLifeText,/3 мин/);
  assert.equal(lav.halfLifeHours,null);
  assert.deepEqual([...lav.pkDetails.nonclinical].map(x=>x.halfLifeText),["1.2 ч","0.9 ч"]);
  assert.equal(ara.halfLifeHours,null,"unverified historical estimate is not promoted to confirmed PK");
});

test("animal and in-vitro PK values never become human half-life values",()=>{
  for(const id of ["d1","d16","d36","d41","d50"]){
    const p=get(id);
    assert.equal(p.halfLifeHours,null,p.name);
    assert.equal(ctx.snapshot.eligible(p),false,p.name);
  }
  assert.ok(get("d50").pkDetails.nonclinical.some(x=>/analog/i.test(x.species)), "animal analogue is explicitly identified");
});

test("all built-in catalogue entries carry a human t½ status or explicit unknown",()=>{for(const p of all)assert.ok(p.pkDetails.human.halfLifeText,p.name);});
test("general catalogue remains complete while the personal chart lists only journal compounds",()=>{
 const app=readFileSync(resolve(root,"js/app.js"),"utf8");
 assert.ok(app.includes("actionClass === 'all' || p.actionClass === actionClass"));
 assert.ok(app.includes("const usedIds = [...new Set(latestFirst.map(record => record.peptideId).filter(Boolean))]"));
 assert.ok(app.includes("Сначала добавьте запись в свой журнал"));
 assert.ok(app.includes("function renderHalfLifeReference()"));
});
test("every catalogue entry has a human half-life label or an explicit unknown statement",()=>{
  for(const p of all){
    assert.ok(p.pkDetails.human.halfLifeText && p.pkDetails.human.halfLifeText.length>0,p.name);
  }
});

test("device inventory module is loaded and calculator UI has persistence / copy / form controls",()=>{
  const html=readFileSync(resolve(root,"index.html"),"utf8");
  const app=readFileSync(resolve(root,"js/app.js"),"utf8");
  const device=readFileSync(resolve(root,"js/device-inventory.js"),"utf8");
  assert.ok(html.includes('js/device-inventory.js'));
  assert.ok(html.includes('id="stock-calc-form"'));
  for(const id of ["calc-total-units","calc-max-single","calc-save-pen","calc-copy","calc-reset"]) assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(app.includes("DEVICE_INVENTORY.savePen"));
  assert.ok(app.includes("form.addEventListener('submit', event => {"));
  assert.ok(app.includes("renderPenDoseCalculator();"));
  assert.ok(app.includes("DEVICE_INVENTORY.calculatePenDose"));
  assert.ok(device.includes("function validatePen"));
  assert.ok(device.includes("function calculatePenDose"));
});

test("every catalogue record has a mechanism action class",()=>{for(const p of all){assert.ok(p.actionClass,p.name);assert.ok(p.actionClassLabel,p.name);}});
test("new clinical peptide therapeutics are added to the catalogue",()=>{for(const id of ["d57","d58","d59","d60","d61","d62","d63","d64","d65","d66","d67","d68","d70"])assert.ok(get(id),id);assert.equal(get("d69"),undefined);assert.equal(all.length,101);});
test("range t½ is not coerced into a scalar residual-dose model",()=>{const p=get("d57");assert.equal(p.halfLifeHours,null);assert.deepEqual([...p.halfLifeRangeHours],[1.7,1.9]);assert.equal(ctx.snapshot.eligible(p),true);});
test("legacy approved peptide medicines expose label-backed human PK fields",()=>{
  const exenatide=get("d22"),liraglutide=get("d23"),dulaglutide=get("d24"),lixisenatide=get("d25"),pramlintide=get("d26"),teriparatide=get("d27");
  for(const p of [exenatide,liraglutide,dulaglutide,lixisenatide,pramlintide,teriparatide]){
    assert.ok(p.pkDetails.human.halfLifeText,p.name);
    assert.ok(p.pkDetails.human.sourceUrl,p.name);
    assert.equal(p.pkDetails.human.graphEligible,true,p.name);
  }
  assert.equal(exenatide.halfLifeHours,2.4);
  assert.match(exenatide.pkDetails.human.halfLifeText,/2.4 ч/);
  assert.equal(liraglutide.halfLifeHours,13);
  assert.equal(liraglutide.pkDetails.human.proteinBinding,">98%");
  assert.equal(dulaglutide.halfLifeHours,120);
  assert.match(dulaglutide.pkDetails.human.tmax,/24–72/);
  assert.equal(lixisenatide.halfLifeHours,3);
  assert.equal(lixisenatide.pkDetails.human.volumeDistribution,"Vz/F ~100 л");
  assert.equal(pramlintide.halfLifeHours,0.8);
  assert.match(pramlintide.pkDetails.human.halfLifeText,/48 мин/);
  assert.equal(teriparatide.halfLifeHours,1);
  assert.equal(teriparatide.pkDetails.human.bioavailability,"~95%");
});

test("FGFR inhibitor cards expose their molecule-specific PK and disclose infigratinib source discrepancy",()=>{
  const erdafitinib=get("d30"),infigratinib=get("d31"),pemigatinib=get("d46"),futibatinib=get("d47");
  for(const p of [erdafitinib,infigratinib,pemigatinib,futibatinib]){
    assert.ok(p.pkDetails.human.halfLifeText,p.name);
    assert.ok(p.pkDetails.human.sourceUrl,p.name);
  }
  assert.equal(erdafitinib.halfLifeHours,59);
  assert.match(erdafitinib.pkDetails.human.tmax,/2.5/);
  assert.equal(infigratinib.halfLifeHours,33.5);
  assert.match(infigratinib.pkDetails.human.note,/11.6 h/);
  assert.equal(pemigatinib.halfLifeHours,15.4);
  assert.equal(futibatinib.halfLifeHours,2.9);
  assert.match(futibatinib.pkDetails.human.excretion,/91%/);
});

test("device calculator focuses the first input only when opened by the user",()=>{
  const app=readFileSync(resolve(root,"js/app.js"),"utf8");
  assert.ok(app.includes("stockDetails.addEventListener('toggle'"));
  assert.ok(app.includes("if (!stockDetails.open) return;"));
  assert.ok(app.includes("firstField.focus({ preventScroll: true })"));
  assert.ok(app.includes("}, 120);"));
});

test("Retatrutide is retained, classified and has explicit Tmax range",()=>{const p=get("d19");assert.ok(p);assert.equal(p.catalogVisible,true);assert.equal(p.halfLifeHours,null);assert.deepEqual([...p.halfLifeRangeHours],[134,165]);assert.deepEqual([...p.pkDetails.human.tmaxRangeHours],[12,72]);assert.equal(p.actionClass,"incretin_metabolic");});
test("legacy data merge restores canonical built-ins and preserves personal records",()=>{const old=ctx.snapshot.merge([{id:"d19",isCustom:true,name:"old saved copy"},{id:"u-test",isCustom:true,name:"Personal item"}]);const p=old.find(x=>x.id==="d19");assert.equal(p.name,"Retatrutide");assert.equal(p.isCustom,false);assert.equal(p.actionClass,"incretin_metabolic");assert.ok(old.some(x=>x.id==="u-test"));});

test("current clinical small-molecule FGFR additions retain unique records and evidence labels",()=>{
  for(const id of ["d67","d68","d70"]){const p=get(id);assert.ok(p,p&&p.name);assert.equal(p.catalogType,"small_molecule");assert.equal(p.actionClass,"fgfr_inhibitors");assert.equal(p.pkDetails.human.status,"not_established");}
  assert.equal(get("d69"),undefined,"ABSK061 is already represented by canonical Lavengratinib d36");
  assert.ok(get("d36").aliases.includes("ABSK-061"));
});

 
test("approved peptide PK entries point to current official label sources without changing reported values",()=>{
  const dulaglutide=get("d24"),lixisenatide=get("d25"),pramlintide=get("d26");
  assert.equal(dulaglutide.pkDetails.human.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/125469s065lbl.pdf");
  assert.equal(dulaglutide.pkDetails.human.parameterEvidence.halfLife.year,2026);
  assert.equal(dulaglutide.pkDetails.human.parameterEvidence.tmax.year,2026);
  assert.equal(dulaglutide.pkDetails.human.parameterEvidence.apparentClearance.year,2026);
  assert.equal(dulaglutide.halfLifeHours,120);
  assert.match(dulaglutide.pkDetails.human.tmax,/24–72/);
  assert.equal(dulaglutide.pkDetails.human.volumeDistribution,"Apparent population mean central volume 3.09 л; peripheral volume 5.98 л (not Vz/F)");
  assert.equal(lixisenatide.pkDetails.human.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf");
  assert.equal(lixisenatide.halfLifeHours,3);
  assert.equal(lixisenatide.pkDetails.human.volumeDistribution,"Vz/F ~100 л");
  assert.equal(pramlintide.pkDetails.human.sourceUrl,"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=4aea30ff-eb0d-45c1-b114-3127966328ff");
  assert.match(pramlintide.pkDetails.human.halfLifeText,/48 мин/);
  assert.match(pramlintide.pkDetails.human.halfLifeText,/48–55 мин/);
  assert.equal(pramlintide.halfLifeHours,0.8);
});

 
test("Hexarelin dog/rat PK and human GH-response PD never become a human peptide half-life",()=>{
  const p=get("d16");
  assert.equal(p.halfLifeHours,null);
  assert.equal(p.pkEvidence,"preclinical");
  assert.equal(p.pkDetails.human.status,"not_established");
  assert.equal(p.pkDetails.human.graphEligible,undefined);
  assert.match(p.pkDetails.human.halfLifeText,/не установлен/);
  assert.match(p.pkDetails.human.note,/спад плазменного гормона роста/);
  assert.equal(p.pkDetails.nonclinical.length,2);
  assert.match(p.pkDetails.nonclinical[0].species,/Dog/);
  assert.match(p.pkDetails.nonclinical[0].halfLifeText,/120 мин/);
  assert.equal(p.pkDetails.nonclinical[0].sourceUrl,"https://pubmed.ncbi.nlm.nih.gov/8545255/");
  assert.match(p.pkDetails.nonclinical[1].species,/Rat/);
  assert.match(p.pkDetails.nonclinical[1].halfLifeText,/75.9 ± 9.3 мин/);
  assert.equal(p.pkDetails.nonclinical[1].sourceUrl,"https://pubmed.ncbi.nlm.nih.gov/10611139/");
});


test("bremelanotide and abaloparatide cite current official labels with label-supported PK fields",()=>{
  const bremelanotide=get("d10");
  assert.equal(bremelanotide.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf");
  assert.equal(bremelanotide.pkDetails.human.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf");
  assert.equal(bremelanotide.pkDetails.human.sourceLabel,"FDA VYLEESI label, revised 2026-10, section 12.3");
  assert.equal(bremelanotide.halfLifeHours,2.7);
  assert.match(bremelanotide.pkDetails.human.tmax,/1 ч/);
  assert.match(bremelanotide.pkDetails.human.bioavailability,/100%/);
  assert.match(bremelanotide.pkDetails.human.note,/менее чем пропорционально дозе/);

  const abaloparatide=get("d62");
  assert.equal(abaloparatide.sourceUrl,"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=712143d9-e21e-4013-bb3b-3426a21060a8");
  assert.equal(abaloparatide.pkDetails.human.sourceUrl,"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=712143d9-e21e-4013-bb3b-3426a21060a8");
  assert.equal(abaloparatide.pkDetails.human.sourceLabel,"DailyMed TYMLOS label, updated 2026-08-11, section 12.3");
  assert.equal(abaloparatide.halfLifeHours,1);
  assert.match(abaloparatide.pkDetails.human.tmax,/0.51 ч/);
  assert.match(abaloparatide.pkDetails.human.bioavailability,/36%/);
  assert.match(abaloparatide.pkDetails.human.volumeDistribution,/50 л/);
  assert.match(abaloparatide.pkDetails.human.proteinBinding,/70%/);
  assert.match(abaloparatide.pkDetails.human.note,/нет CL\/F/);
});

test("AAS, M-Tren, Halotestin, growth hormone and IGF-1 are visible for completed personal logging only",()=>{
  const aasIds=["d102","d103","d73","d74","d75","d76","d77","d78","d79","d80","d81","d82","d83","d84","d85","d86","d87","d88","d89","d90","d91","d92","d93","d94","d95","d96","d97","d98","d101"];
  for(const id of aasIds){
    const item=get(id);assert.ok(item,id);assert.equal(item.catalogType,"steroid",item.name);
    assert.equal(item.actionClass,"androgen",item.name);assert.equal(item.catalogVisible,true,item.name);
    assert.equal(item.trackable,true,item.name);assert.equal(item.scheduleEligible,false,item.name);
    assert.equal(item.doseDefault,false,item.name);assert.equal(item.halfLifeHours,null,item.name);
    assert.equal(item.pkDetails.human.graphEligible,false,item.name);
  }
  assert.ok(get("d89").aliases.includes("Halotestin"));
  assert.ok(get("d89").aliases.includes("Халотест"));
  assert.ok(get("d92").aliases.includes("M-Tren"));
  assert.ok(get("d92").aliases.includes("Methyltrienolone"));
  for(const id of ["d99","d100"]){
    const item=get(id);assert.ok(item,id);assert.equal(item.catalogType,"hormone");
    assert.equal(item.trackable,true);assert.equal(item.scheduleEligible,false);
    assert.equal(item.pkEvidence,"not_used");assert.equal(item.halfLifeHours,null);
    assert.equal(item.pkDetails.human.graphEligible,false);
  }
  assert.match(get("d99").aliases.join(" "),/HGH/);
  assert.match(get("d99").aliases.join(" "),/Гормон роста/);
  assert.notEqual(get("d21").scheduleEligible,false,"existing testosterone enanthate keeps its prior scheduling behavior");
  assert.equal(get("d21").catalogType,"steroid");
  const migrated=ctx.snapshot.merge([]);
  for(const id of [...aasIds,"d99","d100"]){
    const item=migrated.find(value=>value.id===id);assert.ok(item,id);
    assert.equal(item.scheduleEligible,false,id);
  }
  assert.equal(schema.properties.scheduleEligible.type,"boolean");
});
test("AAS and GH journal-only guard is enforced in the administration form",()=>{
  const app=readFileSync(resolve(root,"js/app.js"),"utf8");
  assert.match(app,/item\.scheduleEligible !== false/);
  assert.match(app,/button\.hidden=journalOnly&&!done/);
  assert.match(app,/ts>Date\.now\(\)/);
  assert.match(app,/injStatus!=='done'/);
  assert.match(app,/Будущие записи отключены/);
  assert.ok(app.includes("Доступна фиксация только фактически завершённых приёмов/введений"));
});
