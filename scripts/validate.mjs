import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),html=readFileSync(resolve(root,"index.html"),"utf8"),errors=[];
for(const [label,re] of [["doctype",/<!doctype\s+html/i],["html",/<html\b/i],["head",/<head\b/i],["body",/<body\b/i],["title",/<title\b[^>]*>[\s\S]*?<\/title>/i],["viewport",/<meta\b[^>]*name=["']viewport["']/i]])if(!re.test(html))errors.push("Missing "+label);
const ids=[...html.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)].map(m=>m[2]),seen=new Set(),dups=new Set();
for(const id of ids){if(seen.has(id))dups.add(id);seen.add(id);}
if(dups.size)errors.push("Duplicate HTML ids: "+[...dups].join(", "));
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]),styles=[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
for(const ref of [...scripts,...styles]){
 if(/^(https?:)?\/\//i.test(ref))continue;
 const path=resolve(root,ref.split("?")[0].replace(/^\.\//,""));
 if(!existsSync(path))errors.push("Missing local asset "+ref);
 else if(/\.js(?:\?|$)/.test(ref)){const r=spawnSync(process.execPath,["--check",path],{encoding:"utf8"});if(r.status!==0)errors.push("Syntax error in "+ref+":\n"+(r.stderr||r.stdout));}
}
if(!scripts.some(x=>x.startsWith("./js/catalog-data.js")))errors.push("Catalog JS module is not loaded");
if(!scripts.some(x=>x.startsWith("./js/device-inventory.js")))errors.push("Device inventory JS module is not loaded");
if(!scripts.some(x=>x.startsWith("./js/catalog-enhancements.js")))errors.push("Catalog enhancement JS module is not loaded");
if(!scripts.some(x=>x.startsWith("./js/runtime-config.js")))errors.push("Runtime API config is not loaded");
if(!scripts.some(x=>x.startsWith("./js/app.js")))errors.push("App JS module is not loaded");
if(!styles.some(x=>x.startsWith("./css/app.css")))errors.push("External stylesheet is not loaded");
if([...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].some(m=>!/\bsrc\s*=/i.test(m[1])&&m[2].trim()))errors.push("Inline scripts remain");
if(errors.length){console.error("Validation failed:\n- "+errors.join("\n- "));process.exit(1);}
console.log("Validation passed: HTML, "+ids.length+" unique IDs, "+scripts.length+" scripts, "+styles.length+" stylesheet(s), local asset existence and JS syntax.");
