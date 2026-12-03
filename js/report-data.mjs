import {
  calendarDateInTimezone,
  computeStage1,
  normalizeInjectionStatus
} from "./report-stage1.mjs";

const KNOWN_EFFECT_TAGS = new Set([
  "Покраснение", "Зуд", "Головная боль", "Сонливость", "Тошнота", "Отёк"
]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validPeriodDate(value) {
  return typeof value === "string" && DATE_RE.test(value) &&
    !Number.isNaN(Date.parse(value + "T00:00:00.000Z")) &&
    new Date(value + "T00:00:00.000Z").toISOString().slice(0, 10) === value;
}

function addDay(days, date) {
  if (!days.has(date)) {
    days.set(date, {
      date,
      injections: [],
      diaryEntries: [],
      effects: [],
      notes: []
    });
  }
  return days.get(date);
}

function doseLabel(item) {
  const value = item && item.dose != null && item.dose !== "" ? String(item.dose) : "";
  const unit = item && item.unit ? String(item.unit) : "";
  return [value, unit].filter(Boolean).join(" ") || "—";
}

export function prepareDoctorReportData(input, options) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("report data must be an object");
  }
  if (!options || typeof options !== "object") throw new TypeError("report options are required");
  const { from, to, tz } = options;
  const nowMs = typeof options.now === "number" ? options.now : Date.parse(options.now);
  if (!validPeriodDate(from) || !validPeriodDate(to) || from > to) {
    throw new RangeError("Выберите корректный период: дата начала и дата окончания");
  }
  if (typeof tz !== "string" || !tz) throw new TypeError("Часовой пояс пользователя не определён");
  if (!Number.isFinite(nowMs)) throw new TypeError("Время формирования отчёта не определено");

  const peptides = Array.isArray(input.peptides) ? input.peptides : [];
  const injections = Array.isArray(input.injections) ? input.injections : [];
  const diary = Array.isArray(input.diary) ? input.diary : [];
  const peptideNames = new Map(peptides.map(item => [item.id, item.name || "Без названия"]));
  const stage1Injections = injections.filter(item => !(
    item && typeof item === "object" &&
    normalizeInjectionStatus(item, "", nowMs) === "done" &&
    Number.isFinite(Date.parse(item.datetimeISO)) &&
    Date.parse(item.datetimeISO) > nowMs
  ));
  const stage1 = computeStage1({ injections: stage1Injections, diary }, { from, to, tz, now: nowMs });
  const days = new Map();
  const medicationMap = new Map();
  const effectMap = new Map();
  const moodCounts = [0, 0, 0, 0, 0];

  const reportInjections = [];
  for (const item of injections) {
    if (!item || typeof item !== "object" || typeof item.datetimeISO !== "string") continue;
    const localDate = calendarDateInTimezone(item.datetimeISO, tz);
    if (!localDate || localDate < from || localDate > to) continue;
    const status = normalizeInjectionStatus(item, localDate, nowMs);
    if (!status || (status === "done" && Date.parse(item.datetimeISO) > nowMs)) continue;
    const name = peptideNames.get(item.peptideId) || "Удалённая запись";
    const row = { ...item, localDate, status, name, doseLabel: doseLabel(item) };
    reportInjections.push(row);
    const day = addDay(days, localDate);
    day.injections.push(row);
    if (typeof item.note === "string" && item.note.trim()) day.notes.push(item.note);

    if (status !== "upcoming") {
      const medicationKey = [item.peptideId || name, item.dose == null ? "" : item.dose, item.unit || ""].join("|");
      if (!medicationMap.has(medicationKey)) {
        medicationMap.set(medicationKey, {
          name,
          dose: row.doseLabel,
          planned: 0,
          done: 0,
          missed: 0
        });
      }
      const medication = medicationMap.get(medicationKey);
      medication.planned += 1;
      if (status === "done") medication.done += 1;
      if (status === "skipped" || status === "overdue") medication.missed += 1;
    }

    const effects = status === "done" && Array.isArray(item.effects) ? item.effects : [];
    for (const rawEffect of effects) {
      if (typeof rawEffect !== "string" || !rawEffect.trim()) continue;
      day.effects.push(rawEffect);
      effectMap.set(rawEffect, (effectMap.get(rawEffect) || 0) + 1);
    }
  }

  const reportDiary = [];
  for (const entry of diary) {
    if (!entry || typeof entry !== "object" || !validPeriodDate(entry.date) || entry.date < from || entry.date > to) continue;
    const hasContent = ["weight", "sleep", "mood", "symptom", "symptomSeverity", "note"].some(key =>
      entry[key] !== "" && entry[key] != null && String(entry[key]).trim() !== ""
    );
    if (!hasContent) continue;
    const row = { ...entry };
    reportDiary.push(row);
    const day = addDay(days, entry.date);
    day.diaryEntries.push(row);
    if (typeof entry.symptom === "string" && entry.symptom.trim()) day.notes.push(entry.symptom);
    if (typeof entry.note === "string" && entry.note.trim()) day.notes.push(entry.note);
    const mood = Number(entry.mood);
    if (Number.isInteger(mood) && mood >= 1 && mood <= 5 && entry.mood !== "") moodCounts[mood - 1] += 1;
  }

  const dayRows = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
    const diaryRows = day.diaryEntries;
    const valuesFor = key => diaryRows
      .filter(item => item[key] !== "" && item[key] != null && Number.isFinite(Number(item[key])))
      .map(item => Number(item[key]));
    const weights = valuesFor("weight");
    const sleeps = valuesFor("sleep");
    const moods = valuesFor("mood").filter(value => Number.isInteger(value) && value >= 1 && value <= 5);
    return {
      ...day,
      weight: weights.length ? weights[0] : null,
      sleep: sleeps.length ? sleeps[0] : null,
      mood: moods.length ? moods[moods.length - 1] : null,
      weightValues: weights,
      sleepValues: sleeps,
      moodValues: moods
    };
  });

  const customEffects = [...effectMap.entries()]
    .filter(([name]) => !KNOWN_EFFECT_TAGS.has(name))
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const effects = [...effectMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"));
  const medications = [...medicationMap.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "ru") || a.dose.localeCompare(b.dose, "ru"));
  const weightSeries = reportDiary
    .filter(item => item.weight !== "" && item.weight != null && Number.isFinite(Number(item.weight)))
    .map(item => ({ date: item.date, value: Number(item.weight) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const sleepSeries = reportDiary
    .filter(item => item.sleep !== "" && item.sleep != null && Number.isFinite(Number(item.sleep)))
    .map(item => ({ date: item.date, value: Number(item.sleep) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    period: { from, to, timezone: tz, generatedAt: new Date(nowMs).toISOString() },
    stage1,
    medications,
    effects,
    customEffects,
    moodDistribution: moodCounts.map((count, index) => ({ mood: index + 1, count })),
    weightSeries,
    sleepSeries,
    days: dayRows,
    injections: reportInjections,
    diary: reportDiary,
    adherence: stage1.injections ? stage1.injections.adherence : null,
    weight: stage1.weight,
    sleep: stage1.sleep
  };
}
