import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const html=readFileSync(resolve(root,"index.html"),"utf8");
const ids=new Set([...html.matchAll(/\\bid\\s*=\\s*(["'])(.*?)\\1/gi)].map(match=>match[2]));

test("all static local HTML href/src targets exist and unsafe URL schemes are absent",()=>{
  const refs=[...html.matchAll(/(?:href|src)\\s*=\\s*(["'])(.*?)\\1/gi)].map(match=>match[2]);
  for(const ref of refs){
    assert.doesNotMatch(ref,/^(?:javascript|data):/i,"unsafe URL: "+ref);
    if(/^https:\\/\\//i.test(ref)||/^(?:mailto|tel):/i.test(ref))continue;
    if(ref.startsWith("#")){
      assert.ok(ids.has(ref.slice(1)),"missing local anchor target: "+ref);
      continue;
    }
    const local=resolve(root,ref.split(/[?#]/)[0].replace(/^\\.\\//,""));
    assert.ok(existsSync(local),"missing local href/src target: "+ref);
  }
});

test("every bottom navigation route points to an existing screen",()=>{
  const routes=[...html.matchAll(/data-screen\\s*=\\s*(["'])(.*?)\\1/gi)].map(match=>match[2]);
  assert.ok(routes.length>0,"navigation routes must exist");
  assert.equal(new Set(routes).size,routes.length,"navigation routes must be unique");
  for(const route of routes)assert.ok(ids.has("screen-"+route),"missing screen for route: "+route);
});

test("the navigation container and screen IDs are present",()=>{
  assert.ok(ids.has("nav"),"missing navigation container");
  assert.ok([...ids].some(id=>id.startsWith("screen-")),"missing screen sections");
});
