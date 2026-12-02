const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const OBSERVATION_KINDS = Object.freeze([
  "date_coincidence", "streak_site", "weekend_skips", "linear_weight_trend"
]);

export const RED_FLAGS = Object.freeze({
  skipped_injections: Object.freeze({ id: "skipped_injections", threshold: 0.2, window: "period", descriptionTemplate: "Пропуск не менее 20% плановых инъекций" }),
  site_streak: Object.freeze({ id: "site_streak", threshold: 3, window: "consecutive_injections", descriptionTemplate: "Три и более последовательных инъекций в одну точку" }),
  weekly_weight_change: Object.freeze({ id: "weekly_weight_change", threshold: 2, window: "7_calendar_days", descriptionTemplate: "Изменение веса более чем на 2 кг за неделю" }),
  low_sleep_streak: Object.freeze({ id: "low_sleep_streak", threshold: 3, window: "consecutive_nights", descriptionTemplate: "Сон менее 5 часов три и более ночей подряд" }),
  high_symptom_severity: Object.freeze({ id: "high_symptom_severity", threshold: 4, window: "any_record", descriptionTemplate: "Выраженность симптома 4/5 или выше" }),
  date_coincidence: Object.freeze({ id: "date_coincidence", threshold: 2, window: "same_calendar_date", descriptionTemplate: "Жалоба и инъекция зафиксированы в один календарный день" }),
  missing_measurements: Object.freeze({ id: "missing_measurements", threshold: 7, window: "consecutive_calendar_days", descriptionTemplate: "Нет записи веса или сна более семи дней подряд" })
});

const validDate = value => typeof value === "string" && DATE_RE.test(value) &&
  !Number.isNaN(Date.parse(value + "T00:00:00.000Z")) &&
  new Date(value + "T00:00:00.000Z").toISOString().slice(0, 10) === value;

function calendarDate(value, tz) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const part = key => parts.find(item => item.type === key)?.value;
    return part("year") + "-" + part("month") + "-" + part("day");
  } catch {
    throw new RangeError("tz must be a valid IANA time zone");
  }
}

function requireOptions(options) {
  if (!options || typeof options !== "object") throw new TypeError("options are required");
  const { from, to, tz, now } = options;
  if (!validDate(from) || !validDate(to) || from > to) throw new RangeError("from/to must be valid inclusive YYYY-MM-DD dates");
  if (typeof tz !== "string" || !tz) throw new TypeError("tz must be an explicit IANA time zone");
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { throw new RangeError("tz must be a valid IANA time zone"); }
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new TypeError("now must be an explicit valid timestamp");
  return { from, to, tz, nowMs, days: Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000) + 1 };
}

function round2(value) { return value == null ? null : Math.round((value + Number.EPSILON) * 100) / 100; }
function average(values) {
  return values.length ? round2(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
}
function pct(n, d) { return d ? round2(n / d) : null; }
function consecutiveRuns(dates) {
  const sorted = [...new Set(dates)].sort();
  const runs = [];
  for (const date of sorted) {
    const last = runs[runs.length - 1];
    const prev = last && last[last.length - 1];
    if (prev && Date.parse(date + "T00:00:00Z") - Date.parse(prev + "T00:00:00Z") === 86400000) last.push(date);
    else runs.push([date]);
  }
  return runs;
}
function normalizeStatus(item, date, nowMs) {
  const raw = typeof item.status === "string" ? item.status.trim().toLowerCase() : "";
  if (["done", "completed", "выполнено"].includes(raw)) return "done";
  if (["skipped", "пропущено"].includes(raw)) return "skipped";
  if (raw && raw !== "pending") return null;
  if (Date.parse(item.datetimeISO) > nowMs) return "upcoming";
  return "overdue";
}

export function computeStage1(payload, options) {
  const { from, to, tz, nowMs, days } = requireOptions(options);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("payload must be an object");
  const injectionsInput = Array.isArray(payload.injections) ? payload.injections : [];
  const diaryInput = Array.isArray(payload.diary) ? payload.diary : [];
  const invalidRecords = { injections: [], diary: [] };
  const diary = [];
  diaryInput.forEach((entry, index) => {
    if (!entry || typeof entry !== "object" || !validDate(entry.date)) {
      invalidRecords.diary.push({ index, reason: "bad_date" });
      return;
    }
    if (entry.date >= from && entry.date <= to) diary.push({ ...entry, _index: index });
  });

  const injectionRows = [];
  injectionsInput.forEach((entry, index) => {
    if (!entry || typeof entry !== "object" || typeof entry.datetimeISO !== "string" ||
        !Number.isFinite(Date.parse(entry.datetimeISO))) {
      invalidRecords.injections.push({ index, reason: "bad_datetime" });
      return;
    }
    const date = calendarDate(entry.datetimeISO, tz);
    if (!date || date < from || date > to) return;
    const rawStatus = typeof entry.status === "string" ? entry.status.trim().toLowerCase() : "";
    const statusKnown = !rawStatus || ["pending", "done", "completed", "выполнено", "skipped", "пропущено"].includes(rawStatus);
    if (!statusKnown) {
      invalidRecords.injections.push({ index, reason: "bad_status" });
      return;
    }
    const status = normalizeStatus(entry, date, nowMs);
    if (status === "done" && Date.parse(entry.datetimeISO) > nowMs) {
      invalidRecords.injections.push({ index, reason: "done_in_future" });
    }
    injectionRows.push({ ...entry, _index: index, _date: date, _status: status });
  });

  const weightEntries = diary.filter(item => Number.isFinite(Number(item.weight)) && item.weight !== "" && item.weight != null)
    .map(item => ({ date: item.date, value: Number(item.weight) })).sort((a,b) => a.date.localeCompare(b.date));
  const sleepEntries = diary.filter(item => Number.isFinite(Number(item.sleep)) && item.sleep !== "" && item.sleep != null)
    .map(item => ({ date: item.date, value: Number(item.sleep) }));
  const completeDates = new Set(diary.filter(item =>
    Number.isFinite(Number(item.weight)) && item.weight !== "" && item.weight != null &&
    Number.isFinite(Number(item.sleep)) && item.sleep !== "" && item.sleep != null
  ).map(item => item.date));
  const weightDates = new Set(weightEntries.map(item => item.date));
  const sleepDates = new Set(sleepEntries.map(item => item.date));
  const activityDates = new Set(diary.map(item => item.date));
  const hasAny = diaryInput.length > 0 || injectionsInput.length > 0;
  const dataQuality = {
    measurementCompleteness: hasAny ? pct(completeDates.size, days) : null,
    weightOnlyRate: hasAny ? pct([...weightDates].filter(date => !sleepDates.has(date)).length, days) : null,
    sleepOnlyRate: hasAny ? pct([...sleepDates].filter(date => !weightDates.has(date)).length, days) : null,
    diaryActivity: hasAny ? pct(activityDates.size, days) : null,
    invalidRecords
  };

  let weight = null;
  if (weightEntries.length) {
    const first = weightEntries[0], last = weightEntries[weightEntries.length - 1];
    const delta = last.value - first.value;
    const elapsedDays = (Date.parse(last.date + "T00:00:00Z") - Date.parse(first.date + "T00:00:00Z")) / 86400000;
    weight = {
      start: first.value, end: last.value, delta,
      min: Math.min(...weightEntries.map(item => item.value)),
      max: Math.max(...weightEntries.map(item => item.value)),
      trendPerWeek: elapsedDays > 0 ? round2(delta / (elapsedDays / 7)) : null
    };
  }
  const qualities = diary.filter(item => Number.isFinite(Number(item.mood)) && item.mood !== "" && item.mood != null)
    .map(item => Number(item.mood));
  const sleep = sleepEntries.length ? {
    avgHours: average(sleepEntries.map(item => item.value)),
    avgQuality: average(qualities),
    nightsUnder6: sleepEntries.filter(item => item.value < 6).length
  } : null;

  const dueRows = injectionRows.filter(item => item._status !== "upcoming");
  const done = dueRows.filter(item => item._status === "done").length;
  const skipped = dueRows.filter(item => item._status === "skipped").length;
  const overdue = dueRows.filter(item => item._status === "overdue").length;
  const upcoming = injectionRows.filter(item => item._status === "upcoming").length;
  const injections = injectionRows.length ? {
    planned: dueRows.length, done, skipped, overdue, upcoming,
    adherence: dueRows.length ? done / dueRows.length : null
  } : null;

  const symptomEntries = diary.filter(item => typeof item.symptom === "string" && item.symptom.trim());
  const severityEntries = diary.filter(item => item.symptomSeverity !== "" && item.symptomSeverity != null && Number.isFinite(Number(item.symptomSeverity)));
  const bySymptom = new Map();
  for (const item of symptomEntries) {
    const name = item.symptom.trim();
    const current = bySymptom.get(name) || { name, count: 0, severity: [] };
    current.count += 1;
    if (Number.isFinite(Number(item.symptomSeverity)) && item.symptomSeverity !== "" && item.symptomSeverity != null) current.severity.push(Number(item.symptomSeverity));
    bySymptom.set(name, current);
  }
  const severityValues = severityEntries.map(item => Number(item.symptomSeverity));
  const symptoms = symptomEntries.length || severityValues.length ? {
    top: [...bySymptom.values()].map(item => ({ name: item.name, count: item.count, avgSeverity: average(item.severity) }))
      .sort((a,b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 3),
    countSeverity4Plus: severityValues.filter(value => value >= 4).length
  } : null;

  const redFlags = [];
  const observations = [];
  const skippedRate = dueRows.length ? skipped / dueRows.length : 0;
  if (dueRows.length && skippedRate >= RED_FLAGS.skipped_injections.threshold) redFlags.push({
    id: RED_FLAGS.skipped_injections.id,
    evidence: { dates: dueRows.filter(item => item._status === "skipped").map(item => item._date), count: skipped, threshold: RED_FLAGS.skipped_injections.threshold }
  });
  const orderedInjections = [...injectionRows].sort((a,b) => a._date.localeCompare(b._date) || a._index - b._index);
  const siteSequences = new Map();
  for (const item of orderedInjections) {
    const site = typeof item.site === "string" ? item.site.trim() : "";
    if (!site) {
      siteSequences.clear();
      continue;
    }
    const sequence = siteSequences.get(site) || [];
    sequence.push(item);
    siteSequences.set(site, sequence);
    if (sequence.length === RED_FLAGS.site_streak.threshold) redFlags.push({
      id: RED_FLAGS.site_streak.id,
      evidence: { dates: sequence.map(row => row._date), ids: sequence.map(row => row.id ?? null), site, count: sequence.length, threshold: RED_FLAGS.site_streak.threshold }
    });
  }
  let strongestWeightWindow = null;
  for (let i = 0; i < weightEntries.length; i += 1) {
    for (let j = i + 1; j < weightEntries.length; j += 1) {
      const elapsedDays = (Date.parse(weightEntries[j].date + "T00:00:00Z") - Date.parse(weightEntries[i].date + "T00:00:00Z")) / 86400000;
      if (elapsedDays > 7) break;
      const delta = weightEntries[j].value - weightEntries[i].value;
      const magnitude = Math.abs(delta);
      if (magnitude > RED_FLAGS.weekly_weight_change.threshold &&
          (!strongestWeightWindow || magnitude > strongestWeightWindow.magnitude ||
           (magnitude === strongestWeightWindow.magnitude && weightEntries[i].date < strongestWeightWindow.startDate))) {
        strongestWeightWindow = {
          startDate: weightEntries[i].date,
          dates: [weightEntries[i].date, weightEntries[j].date],
          values: [weightEntries[i].value, weightEntries[j].value],
          delta: round2(delta), elapsedDays, magnitude
        };
      }
    }
  }
  if (strongestWeightWindow) {
    const { magnitude, startDate, ...evidence } = strongestWeightWindow;
    redFlags.push({ id: RED_FLAGS.weekly_weight_change.id, evidence: {
      ...evidence, threshold: RED_FLAGS.weekly_weight_change.threshold
    } });
  }
  const lowSleepDates = sleepEntries.filter(item => item.value < 5).map(item => item.date);
  const lowRuns = consecutiveRuns(lowSleepDates).filter(run => run.length >= RED_FLAGS.low_sleep_streak.threshold);
  for (const run of lowRuns) redFlags.push({ id: RED_FLAGS.low_sleep_streak.id, evidence: { dates: run, count: run.length, threshold: RED_FLAGS.low_sleep_streak.threshold } });
  if (severityValues.some(value => value >= RED_FLAGS.high_symptom_severity.threshold)) {
    const entries = severityEntries.filter(item => Number(item.symptomSeverity) >= RED_FLAGS.high_symptom_severity.threshold);
    redFlags.push({ id: RED_FLAGS.high_symptom_severity.id, evidence: { dates: entries.map(item => item.date), count: entries.length, threshold: RED_FLAGS.high_symptom_severity.threshold } });
  }
  const symptomDates = new Set(symptomEntries.map(item => item.date));
  const injectionDates = new Set(injectionRows.map(item => item._date));
  const sharedDates = [...symptomDates].filter(date => injectionDates.has(date)).sort();
  if (diary.length) {
    for (const [metric, presentDates] of [["weight", weightDates], ["sleep", sleepDates]]) {
      const missingDates = [];
      for (let offset = 0; offset < days; offset += 1) {
        const date = new Date(Date.parse(from + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
        if (!presentDates.has(date)) missingDates.push(date);
      }
      for (const run of consecutiveRuns(missingDates).filter(run => run.length > RED_FLAGS.missing_measurements.threshold)) {
        redFlags.push({ id: RED_FLAGS.missing_measurements.id, evidence: { metric, dates: run, count: run.length, threshold: RED_FLAGS.missing_measurements.threshold } });
      }
    }
  }

  if (sharedDates.length >= 5) observations.push({ id: "date_coincidence", kind: "date_coincidence", dates: sharedDates, n: sharedDates.length, minN: 5 });
  const siteRuns = [];
  let siteRun = [];
  for (const item of orderedInjections) {
    const site = typeof item.site === "string" ? item.site.trim() : "";
    if (!site) { siteRun = []; continue; }
    if (siteRun.length && siteRun[siteRun.length-1].site === site) siteRun.push({ site, date: item._date, id: item.id ?? null });
    else siteRun = [{ site, date: item._date, id: item.id ?? null }];
    if (siteRun.length === 3) siteRuns.push([...siteRun]);
  }
  if (siteRuns.length) observations.push({ id: "site_streak", kind: "streak_site", dates: siteRuns.flat().map(item=>item.date), ids: siteRuns.flat().map(item=>item.id), n: siteRuns.reduce((m,run)=>Math.max(m,run.length),0), minN: 3 });
  const skippedWeekendDates = dueRows.filter(item => item._status === "skipped" && [0,6].includes(new Date(item._date + "T00:00:00Z").getUTCDay())).map(item=>item._date);
  if (skippedWeekendDates.length) observations.push({ id: "weekend_skips", kind: "weekend_skips", dates: skippedWeekendDates, n: skippedWeekendDates.length, minN: 1 });
  if (weight && weight.trendPerWeek != null) observations.push({ id: "linear_weight_trend", kind: "linear_weight_trend", dates: [weightEntries[0].date, weightEntries[weightEntries.length-1].date], n: weight.trendPerWeek, minN: null });

  return {
    period: { from, to, days },
    dataQuality,
    weight,
    sleep,
    injections,
    symptoms,
    redFlags,
    observations
  };
}
