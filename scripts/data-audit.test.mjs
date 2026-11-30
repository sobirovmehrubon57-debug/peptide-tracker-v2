import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import {
  collectSources,
  collectSkippedSources,
  classifyStatus,
  probeUrl,
  auditSources,
  summarizeAudit
} from "./audit-sources.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");

test("source collector deduplicates HTTPS URLs and preserves record/field provenance",()=>{
  const catalog={
    DEFAULT_PEPTIDES:[{
      id:"p1",name:"Compound One",sourceUrl:"https://example.org/paper",
      pkDetails:{human:{sourceUrl:"https://example.org/paper",fieldSources:{halfLife:"https://example.org/label"}},nonclinical:[]},
      sources:[{url:"https://example.org/second"}]
    }],
    DEFAULT_COMPOUNDS:[{
      id:"p2",name:"Compound Two",sourceUrl:"http://example.org/insecure",
      sources:[{url:"javascript:alert(1)"},{url:"https://example.org/second"}]
    }]
  };
  const sources=collectSources(catalog);
  assert.deepEqual(sources.map(source=>source.url),[
    "https://example.org/label","https://example.org/paper","https://example.org/second"
  ]);
  const paper=sources.find(source=>source.url==="https://example.org/paper");
  assert.deepEqual(paper.records,["Compound One"]);
  assert.ok(paper.fields.includes("sourceUrl"));
  assert.ok(paper.fields.includes("pkDetails.human.sourceUrl"));
});

test("collector sees the real built-in catalogue and returns only valid HTTPS URLs",()=>{
  const source=readFileSync(resolve(root,"js/catalog-data.js"),"utf8");
  const ctx={window:{}};
  runInNewContext(source,ctx,{timeout:5000});
  const urls=collectSources(ctx.window.PT_CATALOG);
  assert.ok(urls.length>=20,"expected a useful collection of primary/official evidence links");
  assert.equal(new Set(urls.map(item=>item.url)).size,urls.length);
  for(const item of urls) assert.match(item.url,/^https:\/\//);
});

test("HTTP status classification distinguishes good, broken, blocked and transient states",()=>{
  for(const status of [200,206,301,302,399]) assert.equal(classifyStatus(status),"healthy",String(status));
  for(const status of [404,410]) assert.equal(classifyStatus(status),"broken",String(status));
  for(const status of [401,403,405,429,501]) assert.equal(classifyStatus(status),"blocked",String(status));
  for(const status of [0,500,502,503,504]) assert.equal(classifyStatus(status),"temporary",String(status));
  assert.equal(classifyStatus(null,new Error("timeout")),"temporary");
});

test("HEAD success avoids a second request",async()=>{
  const calls=[];
  const fetchImpl=async(url,options)=>{
    calls.push(options.method);
    return {status:200,url,body:{cancel:async()=>{}}};
  };
  const result=await probeUrl("https://example.org/source",{fetchImpl});
  assert.equal(result.classification,"healthy");
  assert.equal(result.method,"HEAD");
  assert.deepEqual(calls,["HEAD"]);
});

test("HEAD rejected by host falls back to ranged GET",async()=>{
  const calls=[];
  const fetchImpl=async(url,options)=>{
    calls.push(options.method);
    const status=options.method==="HEAD"?403:200;
    return {status,url,body:{cancel:async()=>{}}};
  };
  const result=await probeUrl("https://example.org/source",{fetchImpl});
  assert.equal(result.classification,"healthy");
  assert.equal(result.status,200);
  assert.equal(result.method,"GET");
  assert.deepEqual(calls,["HEAD","GET"]);
});

test("source is broken only when the GET confirmation returns 404/410",async()=>{
  const fetchImpl=async(url,options)=>({
    status:options.method==="HEAD"?404:404,
    url,body:{cancel:async()=>{}}
  });
  const result=await probeUrl("https://example.org/missing",{fetchImpl});
  assert.equal(result.classification,"broken");
  assert.equal(result.status,404);
});

test("HEAD 404 followed by successful GET is not a broken source",async()=>{
  const fetchImpl=async(url,options)=>({
    status:options.method==="HEAD"?404:206,
    url,body:{cancel:async()=>{}}
  });
  const result=await probeUrl("https://example.org/limited-head",{fetchImpl});
  assert.equal(result.classification,"healthy");
  assert.equal(result.status,206);
});

test("non-HTTPS source cannot be probed",async()=>{
  let called=false;
  const result=await probeUrl("http://example.org",{fetchImpl:async()=>{called=true;}});
  assert.equal(called,false);
  assert.equal(result.classification,"blocked");
});

test("batch audit preserves source metadata while probing with bounded workers",async()=>{
  const sources=Array.from({length:7},(_,i)=>({url:"https://example.org/"+i,records:["P"+i],fields:["sourceUrl"]}));
  let active=0,maxActive=0;
  const fetchImpl=async(url,options)=>{
    active++;maxActive=Math.max(maxActive,active);
    await Promise.resolve();
    active--;
    return {status:200,url,body:{cancel:async()=>{}}};
  };
  const results=await auditSources(sources,{fetchImpl,concurrency:2});
  assert.equal(results.length,7);
  assert.ok(maxActive<=2);
  assert.ok(results.every(item=>item.classification==="healthy"));
  assert.equal(results[3].records[0],"P3");
});


test("collector includes education references and keeps scientific matching separate",()=>{
  const catalog={DEFAULT_PEPTIDES:[],DEFAULT_COMPOUNDS:[]};
  const education={entries:{
    p1:{sources:[{label:"FDA",url:"https://example.org/fda"}]},
    p2:{sources:[{label:"Search",url:"http://example.org/search"}]}
  }};
  const sources=collectSources(catalog,education);
  assert.deepEqual(sources.map(item=>item.url),["https://example.org/fda"]);
  const skipped=collectSkippedSources(catalog,education);
  assert.ok(skipped.some(item=>item.record==="p2"&&item.reason==="URL field is not a valid HTTPS URL"));
});

test("collector marks records without HTTPS sources for manual review",()=>{
  const skipped=collectSkippedSources({
    DEFAULT_PEPTIDES:[{id:"no-source",name:"No source"}],
    DEFAULT_COMPOUNDS:[]
  },{entries:{}});
  assert.deepEqual(skipped,[{
    record:"No source",field:"source",value:"",
    reason:"No HTTPS source URL is attached to this record"
  }]);
});

test("redirects are counted separately from direct valid links",async()=>{
  const result=await probeUrl("https://example.org/old",{fetchImpl:async(url)=>({
    status:200,url:"https://example.org/current",redirected:true,body:{cancel:async()=>{}}
  })});
  assert.equal(result.classification,"healthy");
  assert.equal(result.redirected,true);
  assert.deepEqual(summarizeAudit([result]),{
    checked:1,valid:0,redirected:1,broken:0,blocked:0,temporary:0,
    mismatched:0,requires_review:1,skipped:0
  });
});

test("audit summary separates reachability from scientific match review",()=>{
  const counts=summarizeAudit([
    {classification:"healthy",redirected:false},
    {classification:"broken",redirected:false},
    {classification:"blocked",redirected:false}
  ],[{record:"Missing",reason:"No HTTPS source URL"}]);
  assert.equal(counts.checked,3);
  assert.equal(counts.valid,1);
  assert.equal(counts.broken,1);
  assert.equal(counts.blocked,1);
  assert.equal(counts.mismatched,0);
  assert.equal(counts.requires_review,3);
  assert.equal(counts.skipped,1);
});

 
test("FDA abuse-detection redirect is blocked/unverified, not a confirmed broken source",async()=>{
  const finalUrl="https://www.accessdata.fda.gov/apology_objects/abuse-detection-apology.html";
  const fetchImpl=async(_url,options)=>({
    status:404,
    url:finalUrl,
    redirected:true,
    body:{cancel:async()=>{}}
  });
  const result=await probeUrl("https://www.accessdata.fda.gov/drugsatfda_docs/label/example.pdf",{fetchImpl});
  assert.equal(result.classification,"blocked");
  assert.equal(result.status,404);
  assert.equal(result.redirected,true);
  assert.match(result.detail,/abuse-detection interstitial/);
  assert.match(result.detail,/not a confirmed 404/);
});
