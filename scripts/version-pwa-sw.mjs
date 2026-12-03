import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const target = resolve(process.argv[2] || "_site/sw.js");
const rawVersion = String(process.argv[3] || process.env.GITHUB_SHA || "").trim();
const version = rawVersion.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 12);
if (!version) throw new Error("A non-empty deployment version is required");
const source = readFileSync(target, "utf8");
const updated = source.replace(
  /const CACHE_NAME = 'ptr-cache-v[^']+';/,
  "const CACHE_NAME = 'ptr-cache-v" + version + "';"
);
if (updated === source && !source.includes("const CACHE_NAME = 'ptr-cache-v" + version + "';")) {
  throw new Error("Could not find the PWA cache name declaration");
}
writeFileSync(target, updated);
console.log("Versioned service-worker cache: ptr-cache-v" + version);
