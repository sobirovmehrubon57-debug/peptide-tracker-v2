import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function applyCacheBust(html, version) {
  const safeVersion = String(version || "").trim().replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
  if (!safeVersion) throw new Error("A non-empty, URL-safe asset version is required");
  return String(html).replace(
    /((?:src|href)\\s*=\\s*)(["'])(\\.\\/(?:js|css)\\/[^"'?#]+)(?:\\?[^"']*)?\\2/gi,
    (_match, prefix, quote, asset) => prefix + quote + asset + "?v=" + safeVersion + quote
  );
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const target = process.argv[2] || "_site/index.html";
  const version = (process.argv[3] || process.env.GITHUB_SHA || "").slice(0, 12);
  const html = readFileSync(target, "utf8");
  writeFileSync(target, applyCacheBust(html, version));
  process.stdout.write("Cache-busted local CSS/JS assets in " + target + " with version " + version + "\\n");
}
