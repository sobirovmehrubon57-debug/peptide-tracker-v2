import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const errors = [];

for (const [label, pattern] of [
  ["HTML doctype", /<!doctype\s+html/i],
  ["html element", /<html\b/i],
  ["head element", /<head\b/i],
  ["body element", /<body\b/i],
  ["page title", /<title\b[^>]*>[\s\S]*?<\/title>/i],
  ["mobile viewport", /<meta\b[^>]*name=["']viewport["']/i],
]) {
  if (!pattern.test(html)) errors.push("Missing " + label);
}

const ids = [...html.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)].map((match) => match[2]);
const seenIds = new Set();
const duplicateIds = new Set();
for (const id of ids) {
  if (seenIds.has(id)) duplicateIds.add(id);
  seenIds.add(id);
}
if (duplicateIds.size) {
  errors.push("Duplicate HTML id attributes: " + [...duplicateIds].join(", "));
}

const scriptBlocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
const inlineScripts = scriptBlocks.filter((match) => !/\bsrc\s*=/i.test(match[1]));
if (!scriptBlocks.length) errors.push("No script elements found");

const tempDir = mkdtempSync(join(tmpdir(), "peptide-tracker-check-"));
let checkedScripts = 0;
try {
  for (let i = 0; i < inlineScripts.length; i += 1) {
    const [, attributes, source] = inlineScripts[i];
    const typeMatch = attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i);
    const type = typeMatch?.[2]?.toLowerCase();
    if (type && !["module", "text/javascript", "application/javascript", "text/ecmascript", "application/ecmascript"].includes(type)) {
      continue;
    }

    const isModule = type === "module";
    const file = join(tempDir, "inline-" + i + (isModule ? ".mjs" : ".js"));
    writeFileSync(file, source, "utf8");
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.status !== 0) {
      errors.push("Inline JavaScript block " + (i + 1) + " failed syntax check:\n" + (result.stderr || result.stdout || "Unknown Node.js syntax error"));
    }
    checkedScripts += 1;
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

if (errors.length) {
  console.error("Validation failed:\n- " + errors.join("\n- "));
  process.exit(1);
}

console.log("Validation passed: HTML skeleton, viewport, " + ids.length + " unique id attributes, and " + checkedScripts + " inline JavaScript block(s).");
