import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Intelligence = require('../js/catalog-intelligence.js');

test('normalizes multilingual names and punctuation', () => {
  assert.equal(Intelligence.normalize('GHK-Cu'), 'ghk cu');
  assert.equal(Intelligence.normalize('Семаглути́д'), 'семаглутид');
});
test('completeness measures documentation coverage, not evidence strength', () => {
  const item = { id:'a', name:'Compound A', catalogType:'peptide', catalogStatus:'research',
    target:'Target X', mechanism:'Mechanism X', regulatoryStatus:'Not approved',
    pkDetails:{human:{status:'not_established',halfLifeText:'Not established'},nonclinical:[]},
    sources:[{url:'https://example.org/paper'}] };
  const profile = Intelligence.completeness(item,{available:true,sourceCount:1},false);
  assert.equal(profile.score,100);
  assert.equal(profile.completed,profile.total);
  assert.equal(profile.hasHumanPK,false);
  assert.equal(profile.sourceCount,1);
});
test('empty record has zero completeness and reports missing sections', () => {
  const profile = Intelligence.completeness({}, {available:false,sourceCount:0}, false);
  assert.equal(profile.score,0);
  assert.equal(profile.missing.length,profile.total);
});
test('related compounds require shared metadata and do not infer analogues from names', () => {
  const source={id:'a',name:'Alpha',target:'Receptor X',actionClass:'class-1',componentIds:['fragment-7']};
  const items=[source,{id:'b',name:'Beta',target:' receptor x ',actionClass:'class-2'},
    {id:'c',name:'Alpha-2',target:'Receptor Y',actionClass:'class-1'},
    {id:'d',name:'Fragment',componentIds:['fragment-7']},{id:'e',name:'Unrelated'}];
  const relations=Intelligence.related(source,items);
  assert.deepEqual(relations.map(item=>item.id),['d','b','c']);
  assert.equal(relations[0].relationType,'component');
  assert.equal(relations[1].relationType,'target');
  assert.equal(relations[2].relationType,'class');
});
test('shared mechanism is distinguished from shared action class', () => {
  const source={id:'a',name:'A',mechanism:'Mechanism Z'};
  const relations=Intelligence.related(source,[source,{id:'b',name:'B',mechanism:'mechanism z'},{id:'c',name:'C',actionClass:'class z'}]);
  assert.equal(relations.length,1);
  assert.equal(relations[0].id,'b');
  assert.equal(relations[0].relationType,'mechanism');
});
test('advanced filters combine evidence grade, human PK, sources and profile coverage', () => {
  const item={id:'a',name:'A',catalogType:'peptide',catalogStatus:'research',target:'Target',mechanism:'Mechanism',
    regulatoryStatus:'Status',pkDetails:{human:{status:'reported',halfLifeText:'2 h'},nonclinical:[]},
    sources:[{url:'https://example.org/paper'}]};
  const evidence={available:true,sourceCount:1,evidenceGrade:'moderate'};
  assert.equal(Intelligence.matches(item,{evidenceGrade:'moderate',humanPk:'yes',sources:'yes',profile:'complete'},evidence,true),true);
  assert.equal(Intelligence.matches(item,{evidenceGrade:'high'},evidence,true),false);
  assert.equal(Intelligence.matches(item,{humanPk:'no'},evidence,true),false);
  assert.equal(Intelligence.matches(item,{sources:'no'},evidence,true),false);
  assert.equal(Intelligence.matches(item,{profile:'incomplete'},evidence,true),false);
});
test('relationship and completeness analysis do not mutate source records', () => {
  const item=Object.freeze({id:'a',name:'A',target:'T'});
  const other=Object.freeze({id:'b',name:'B',target:'T'});
  assert.equal(Intelligence.related(item,[item,other]).length,1);
  assert.equal(item.target,'T');
  assert.equal(other.target,'T');
});

test('P3 canonicalizes only explicit target aliases and the FGFR1-4 family range', () => {
  assert.equal(Intelligence.targetMatch('GLP-1R', 'GLP-1R'), 0);
  assert.equal(Intelligence.targetMatch('GLP-1R', 'GLP-1 receptor'), 1);
  assert.equal(Intelligence.targetMatch('GLP-1 receptor (GLP-1R)', 'GLP-1R'), 1);
  assert.equal(Intelligence.targetMatch('FGFR1-4', 'FGFR1, FGFR2, FGFR3, FGFR4'), 0);
  assert.equal(Intelligence.targetMatch('FGFR1-4', 'FGFR1, FGFR2, FGFR3'), 2);
  assert.equal(Intelligence.targetMatch('GLP-1R', 'GLP-2R'), null);
});
test('P3 compares multi-target sets as a whole and preserves partial overlap', () => {
  assert.equal(Intelligence.targetMatch('GLP-1R and glucagon receptor (GCGR)', 'GLP-1R and glucagon receptor (GCGR)'), 0);
  assert.equal(Intelligence.targetMatch('GLP-1R and glucagon receptor (GCGR)', 'GLP-1R'), 2);
  assert.equal(Intelligence.targetMatch('GIP receptor and GLP-1 receptor', 'GLP-1R'), 2);
  assert.equal(Intelligence.targetMatch('GIPR, GLP-1R, GCGR', 'GLP-1R, GCGR, GIPR'), 0);
});
test('P3 distinguishes FGFR selective subtypes and does not split arbitrary hyphens', () => {
  assert.equal(Intelligence.targetMatch('FGFR3 (селективный)', 'FGFR3 (селективный)'), 0);
  assert.equal(Intelligence.targetMatch('FGFR3 (селективный)', 'FGFR3'), 2);
  assert.equal(Intelligence.targetMatch('FGFR4 (селективный)', 'FGFR3 (селективный)'), null);
  assert.equal(Intelligence.targetMatch('IL-2R', 'IL-3R'), null);
});
test('P3 ranks exact target matches ahead of aliases and partial overlaps', () => {
  const source = { id:'liraglutide', name:'Liraglutide', target:'GLP-1R' };
  const items = [source,
    { id:'d20', name:'Semaglutide', target:'GLP-1R' },
    { id:'d24', name:'Dulaglutide', target:'GLP-1R' },
    { id:'d25', name:'Lixisenatide', target:'GLP-1R' },
    { id:'d22', name:'Exenatide', target:'GLP-1 receptor (GLP-1R)' },
    { id:'d71', name:'Semaglutide oral', target:'GLP-1 receptor' },
    { id:'d18', name:'Tirzepatide', target:'GIP receptor and GLP-1 receptor' },
    { id:'d55', name:'Survodutide', target:'GLP-1R and glucagon receptor (GCGR)' }
  ];
  const ranked = Intelligence.related(source, items);
  assert.deepEqual(ranked.slice(0, 3).map(item => item.id), ['d24', 'd25', 'd20'].sort((a,b) => {
    const names = {d24:'Dulaglutide',d25:'Lixisenatide',d20:'Semaglutide'};
    return names[a].localeCompare(names[b], 'ru');
  }));
  assert.equal(ranked.find(item => item.id === 'd20').matchQuality, 0);
  assert.equal(ranked.find(item => item.id === 'd22').matchQuality, 1);
  assert.equal(ranked.find(item => item.id === 'd55').matchQuality, 2);
  assert.ok(ranked.findIndex(item => item.id === 'd20') < ranked.findIndex(item => item.id === 'd22'));
});
test('P3 prevents the KIN-3248 and Pemigatinib exact-target top-six regressions', () => {
  const erdafitinib = {id:'erdafitinib',name:'Erdafitinib',target:'FGFR1, FGFR2, FGFR3, FGFR4'};
  const kin = {id:'kin',name:'KIN-3248',target:'FGFR1, FGFR2, FGFR3, FGFR4'};
  const erdafitinibRelations = Intelligence.related(erdafitinib, [erdafitinib,
    {id:'a',name:'A-Partial',target:'FGFR3'},
    {id:'b',name:'B-Partial',target:'FGFR3'},
    {id:'c',name:'C-Partial',target:'FGFR3'},
    {id:'d',name:'D-Partial',target:'FGFR3'},
    {id:'e',name:'E-Partial',target:'FGFR3'},
    kin
  ]);
  assert.equal(erdafitinibRelations[0].id, 'kin');
  assert.equal(erdafitinibRelations[0].matchQuality, 0);

  const infigratinib = {id:'infigratinib',name:'Infigratinib',target:'FGFR1, FGFR2, FGFR3'};
  const pemigatinib = {id:'pemigatinib',name:'Pemigatinib',target:'FGFR1, FGFR2, FGFR3'};
  const pemigatinibRelations = Intelligence.related(infigratinib, [infigratinib,
    {id:'a',name:'A-Partial',target:'FGFR3'},
    {id:'b',name:'B-Partial',target:'FGFR3'},
    {id:'c',name:'C-Partial',target:'FGFR3'},
    {id:'d',name:'D-Partial',target:'FGFR3'},
    {id:'e',name:'E-Partial',target:'FGFR3'},
    pemigatinib
  ]);
  assert.equal(pemigatinibRelations[0].id, 'pemigatinib');
  assert.equal(pemigatinibRelations[0].matchQuality, 0);
});
test('P3 excludes GHRP/GHRH fuzzy-label inference from molecular relationships', () => {
  const ghrp = {id:'ghrp',name:'GHRP',actionClassLabel:'GHRP / GHSR'};
  const ghrh = {id:'ghrh',name:'GHRH analogue',actionClassLabel:'GHRH / GHRHR'};
  assert.deepEqual(Intelligence.related(ghrp, [ghrp, ghrh]), []);
});
