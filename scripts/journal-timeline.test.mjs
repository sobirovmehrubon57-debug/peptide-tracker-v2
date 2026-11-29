import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../js/journal-timeline.js", import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox);
const timeline = sandbox.window.PT_JOURNAL_TIMELINE;
const now = Date.parse("2026-11-29T12:00:00Z");
const records = [
  { id:"a", peptideId:"x", status:"done", datetimeISO:"2026-11-25T10:00:00Z", dose:1, unit:"мг" },
  { id:"b", peptideId:"x", status:"pending", datetimeISO:"2026-11-30T10:00:00Z", dose:2, unit:"мг" },
  { id:"c", peptideId:"x", status:"skipped", datetimeISO:"2026-10-01T10:00:00Z", dose:3, unit:"мкг" },
  { id:"d", peptideId:"y", status:"done", datetimeISO:"2026-11-28T10:00:00Z", dose:4, unit:"мг" },
  { id:"e", peptideId:"x", status:"done", datetimeISO:"bad", dose:5, unit:"мг" }
];

test("personal timeline selects only the chosen compound and includes completed, pending and skipped records",()=>{
  assert.deepEqual(timeline.selectRecords(records,"x","all",now).map(x=>x.id),["c","a","b"]);
});
test("timeline periods exclude older events while retaining future plans",()=>{
  assert.deepEqual(timeline.selectRecords(records,"x","7d",now).map(x=>x.id),["a","b"]);
});
test("timeline bounds preserve all-history range and include future event time",()=>{
  const selected=timeline.selectRecords(records,"x","all",now);
  const bounds=timeline.getBounds(selected,"all",now);
  assert.equal(bounds.start,Date.parse("2026-10-01T10:00:00Z"));
  assert.equal(bounds.end,Date.parse("2026-11-30T10:00:00Z"));
});
test("timeline cursor selects the nearest saved event",()=>{
  const selected=timeline.selectRecords(records,"x","all",now);
  assert.equal(timeline.nearestRecord(selected,Date.parse("2026-11-26T00:00:00Z")).id,"a");
});
test("timeline summary counts each status without combining doses or units",()=>{
  assert.equal(JSON.stringify(timeline.summarize(timeline.selectRecords(records,"x","all",now))),JSON.stringify({done:1,pending:1,skipped:1}));
});
