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
