import { readFileSync, appendFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_PATH = resolve(ROOT, "js/catalog-data.js");
const EDUCATION_PATH = resolve(ROOT, "js/catalog-education.js");
const REPOSITORY_URL = "https://github.com/sobirovmehrubon57-debug/peptide-tracker-v2";
const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_CONCURRENCY = 5;

function isHttpsUrl(value) {
  if (typeof value !== "string" || !/^https:\/\//i.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !!parsed.hostname;
  } catch {
    return false;
  }
}

/**
 * Collects URLs only from URL-named fields so ordinary prose and compound
 * labels are never interpreted as links. Duplicate URLs are checked once.
 */
function sourceRecords(catalog, education) {
  const catalogueRecords = [
    ...(Array.isArray(catalog && catalog.DEFAULT_PEPTIDES) ? catalog.DEFAULT_PEPTIDES : []),
    ...(Array.isArray(catalog && catalog.DEFAULT_COMPOUNDS) ? catalog.DEFAULT_COMPOUNDS : [])
  ];
  const educationRecords = education && education.entries && typeof education.entries === "object"
    ? Object.entries(education.entries).map(([id, entry]) => Object.assign({ id, name: id }, entry))
    : [];
  return catalogueRecords.concat(educationRecords);
}

export function collectSources(catalog, education) {
  const sources = new Map();
  const records = sourceRecords(catalog, education);

  function visit(value, recordName, path) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, recordName, path + "[" + index + "]"));
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      const fieldPath = path ? path + "." + key : key;
      const isFieldSourceValue = path.endsWith("fieldSources");
      if (typeof child === "string" && (/(?:url|uri)$/i.test(key) || isFieldSourceValue) && isHttpsUrl(child)) {
        const url = new URL(child).toString();
        if (!sources.has(url)) sources.set(url, { url, records: new Set(), fields: new Set() });
        const source = sources.get(url);
        if (recordName) source.records.add(recordName);
        source.fields.add(fieldPath);
      } else if (child && typeof child === "object") {
        visit(child, recordName, fieldPath);
      }
    }
  }

  records.forEach((record, index) => {
    if (!record || typeof record !== "object") return;
    const recordName = (typeof record.name === "string" && record.name.trim()) || record.id || "record-" + index;
    visit(record, recordName, "");
  });

  return [...sources.values()]
    .map(source => ({
      url: source.url,
      records: [...source.records].sort(),
      fields: [...source.fields].sort()
    }))
    .sort((a, b) => a.url.localeCompare(b.url));
}

export function collectSkippedSources(catalog, education) {
  const skipped = [];
  const records = sourceRecords(catalog, education);
  records.forEach((record, index) => {
    const recordName = (typeof record.name === "string" && record.name.trim()) || record.id || "record-" + index;
    let hasHttpsSource = false;
    function visit(value, path) {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) {
        value.forEach((entry, itemIndex) => visit(entry, path + "[" + itemIndex + "]"));
        return;
      }
      for (const [key, child] of Object.entries(value)) {
        const fieldPath = path ? path + "." + key : key;
        const isSourceField = /(?:url|uri)$/i.test(key) || path.endsWith("fieldSources");
        if (typeof child === "string" && isSourceField && child.trim()) {
          if (isHttpsUrl(child)) hasHttpsSource = true;
          else skipped.push({
            record: recordName,
            field: fieldPath,
            value: child,
            reason: "URL field is not a valid HTTPS URL"
          });
        } else if (child && typeof child === "object") {
          visit(child, fieldPath);
        }
      }
    }
    visit(record, "");
    if (!hasHttpsSource) {
      skipped.push({
        record: recordName,
        field: "source",
        value: "",
        reason: "No HTTPS source URL is attached to this record"
      });
    }
  });
  const seen = new Set();
  return skipped.filter(item => {
    const key = [item.record, item.field, item.value, item.reason].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function classifyStatus(status, error) {
  if (error) return "temporary";
  if (Number.isInteger(status) && status >= 200 && status < 400) return "healthy";
  if (status === 404 || status === 410) return "broken";
  if ([401, 403, 405, 429, 501].includes(status)) return "blocked";
  return "temporary";
}

async function request(url, method, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Request timed out after " + timeoutMs + " ms")), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method,
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "User-Agent": "PeptideTrackerSourceAudit/1.0 (" + REPOSITORY_URL + ")",
        "Accept": "text/html,application/json,application/pdf,*/*",
        ...(method === "GET" ? { "Range": "bytes=0-0" } : {})
      }
    });
    const finalUrl = response.url || url;
    const result = {
      status: response.status,
      finalUrl,
      redirected: Boolean(response.redirected || finalUrl !== url),
      method
    };
    if (response.body && typeof response.body.cancel === "function") {
      try { await response.body.cancel(); } catch { /* Response may already be consumed or closed. */ }
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * HEAD is preferred. Some publication/CDN hosts reject HEAD, so those responses
 * are retried with a tiny ranged GET. A source is only called broken on a final
 * 404/410 response; blocked and transient states are reported separately.
 */
export async function probeUrl(url, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS;

  if (typeof fetchImpl !== "function") {
    return { url, classification: "temporary", status: null, method: null, detail: "fetch is unavailable" };
  }
  if (!isHttpsUrl(url)) {
    return { url, classification: "blocked", status: null, method: null, detail: "Only HTTPS sources are allowed" };
  }

  let head;
  try {
    head = await request(url, "HEAD", fetchImpl, timeoutMs);
  } catch (error) {
    return {
      url,
      classification: "temporary",
      status: null,
      method: "HEAD",
      detail: String(error && error.message || error)
    };
  }

  if (classifyStatus(head.status) === "healthy") {
    return { url, ...head, classification: "healthy", detail: "HEAD responded successfully" };
  }

  if (![401, 403, 404, 405, 410, 429, 501].includes(head.status)) {
    return {
      url, ...head, classification: classifyStatus(head.status),
      detail: "HEAD returned HTTP " + head.status
    };
  }

  try {
    const get = await request(url, "GET", fetchImpl, timeoutMs);
    const classification = classifyStatus(get.status);
    return {
      url, ...get, classification,
      detail: "Ranged GET returned HTTP " + get.status + (head.status ? " after HEAD " + head.status : "")
    };
  } catch (error) {
    return {
      url, status: head.status, finalUrl: head.finalUrl, method: "GET",
      classification: "temporary",
      detail: "Ranged GET failed: " + String(error && error.message || error)
    };
  }
}

export async function auditSources(sources, options = {}) {
  const concurrency = Number.isInteger(options.concurrency) && options.concurrency > 0
    ? Math.min(options.concurrency, 12) : DEFAULT_CONCURRENCY;
  const results = new Array(sources.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex++;
      if (index >= sources.length) return;
      const source = sources[index];
      const result = await probeUrl(source.url, options);
      results[index] = {
        ...source,
        ...result
      };
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, sources.length) }, () => worker()));
  return results;
}

function readCatalogue() {
  const browserContext = { window: {} };
  runInNewContext(readFileSync(CATALOG_PATH, "utf8"), browserContext, { timeout: 5000 });
  runInNewContext(readFileSync(EDUCATION_PATH, "utf8"), browserContext, { timeout: 5000 });
  if (!browserContext.window.PT_CATALOG) {
    throw new Error("js/catalog-data.js did not expose window.PT_CATALOG");
  }
  if (!browserContext.window.PT_CATALOG_EDUCATION) {
    throw new Error("js/catalog-education.js did not expose window.PT_CATALOG_EDUCATION");
  }
  return {
    catalog: browserContext.window.PT_CATALOG,
    education: browserContext.window.PT_CATALOG_EDUCATION
  };
}

function markdownTable(results) {
  const rows = [
    "| Result | HTTP | Method | URL | Catalogue records |",
    "|---|---:|---|---|---|"
  ];
  for (const result of results) {
    const status = result.status == null ? "—" : String(result.status);
    const records = result.records && result.records.length ? result.records.join(", ") : "—";
    rows.push("| " + result.classification + " | " + status + " | " + (result.method || "—") +
      " | [" + result.url.replace(/\|/g, "%7C") + "](" + result.url.replace(/\)/g, "%29") + ")" +
      " | " + records.replace(/\|/g, "\\|") + " |");
  }
  return rows.join("\n");
}

export function summarizeAudit(results, skipped = []) {
  const counts = results.reduce((summary, result) => {
    summary[result.classification] = (summary[result.classification] || 0) + 1;
    return summary;
  }, {});
  const redirected = results.filter(result => result.redirected).length;
  return {
    checked: results.length,
    valid: results.filter(result => result.classification === "healthy" && !result.redirected).length,
    redirected,
    broken: counts.broken || 0,
    blocked: counts.blocked || 0,
    temporary: counts.temporary || 0,
    mismatched: 0,
    requires_review: results.length,
    skipped: skipped.length
  };
}

function markdownTable(results, skipped) {
  const rows = [
    "| Result | HTTP | Redirect | URL | Final URL | Catalogue records | Fields | Reason |",
    "|---|---:|---|---|---|---|---|---|"
  ];
  for (const result of results) {
    const status = result.status == null ? "—" : String(result.status);
    const records = result.records && result.records.length ? result.records.join(", ") : "—";
    const finalUrl = result.finalUrl && result.finalUrl !== result.url ? result.finalUrl : "—";
    const safe = value => String(value || "—").replace(/\\|/g, "%7C").replace(/\\)/g, "%29");
    rows.push("| " + result.classification + " | " + status + " | " + (result.redirected ? "yes" : "no") +
      " | [" + safe(result.url) + "](" + safe(result.url) + ")" +
      " | " + safe(finalUrl) + " | " + safe(records) + " | " + safe((result.fields || []).join(", ")) +
      " | " + safe(result.detail) + " |");
  }
  if (skipped.length) {
    rows.push("", "## Skipped records / source fields", "", "| Record | Field | Value | Reason |", "|---|---|---|---|");
    for (const item of skipped) {
      rows.push("| " + safe(item.record) + " | " + safe(item.field) + " | " + safe(item.value) + " | " + safe(item.reason) + " |");
    }
  }
  return rows.join("\n");
}

export async function runAudit() {
  const { catalog, education } = readCatalogue();
  const sources = collectSources(catalog, education);
  const skipped = collectSkippedSources(catalog, education);
  const results = await auditSources(sources);
  const counts = summarizeAudit(results, skipped);
  const broken = results.filter(result => result.classification === "broken");
  const date = new Date().toISOString();
  const summary = [
    "# Weekly catalogue and education source-link audit",
    "",
    "- Checked at: " + date,
    "- Checked: " + counts.checked + " unique HTTPS URLs",
    "- Valid without redirect: " + counts.valid,
    "- Redirected: " + counts.redirected,
    "- Broken (confirmed 404/410): " + counts.broken,
    "- Blocked / rate-limited: " + counts.blocked,
    "- Temporary / server errors: " + counts.temporary,
    "- Mismatched: " + counts.mismatched + " detected (content matching is not automated)",
    "- Requires scientific review: " + counts.requires_review + " (molecule, formulation, route, population and claim must be checked manually)",
    "- Skipped: " + counts.skipped + " (see reasons below)",
    "",
    "> Reachability is not scientific validation. Every checked source still requires a human match review; this script does not infer that a reachable page supports the linked compound or PK parameter. Confirmed 404/410 links are reported but do not fail this scheduled report, because provider outages and moved documents require triage rather than a flaky CI gate. No catalogue values are edited.",
    "",
    markdownTable(results, skipped),
    ""
  ].join("\n");

  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (broken.length) {
    console.warn("Confirmed broken links reported for manual source review:");
    broken.forEach(result => console.warn(result.url + " (" + result.status + ")"));
  }
  return { sources, results, counts, broken, skipped };
}

const invokedAsScript = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedAsScript) {
  runAudit().catch(error => {
    console.error("Source audit failed:", error);
    process.exitCode = 1;
  });
}
