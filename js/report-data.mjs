import {
  calendarDateInTimezone,
  computeStage1,
  normalizeInjectionStatus
} from "./report-stage1.mjs";

const KNOWN_EFFECT_TAGS = new Set([
  "Покраснение", "Зуд", "Головная боль", "Сонливость", "Тошнота", "Отёк"
]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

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

function hasValue(value) {
  return value !== undefined && value !== null && value !== "" &&
    String(value).trim() !== "";
}

function numericValue(value) {
  if (!hasValue(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function addCalendarDays(date, count) {
  return new Date(Date.parse(date + "T00:00:00.000Z") + count * DAY_MS)
    .toISOString().slice(0, 10);
}

function localTimeLabel(value, timezone) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Время не указано";
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(date);
}

function buildClinicalTimeline(injections, diary, timezone) {
  const events = [];
  let sequence = 0;

  function pushEvent(event) {
    events.push({
      ...event,
      sequence: sequence++
    });
  }

  injections.forEach((item, index) => {
    const sourceRecordId = item.id == null || item.id === ""
      ? "injection-index-" + index
      : String(item.id);
    const timestampMs = Date.parse(item.datetimeISO);
    const displayTime = localTimeLabel(item.datetimeISO, timezone);
    const statusLabels = {
      done: "Выполнено",
      skipped: "Пропущено",
      overdue: "Просрочено",
      upcoming: "Запланировано"
    };
    const details = [
      item.doseLabel && item.doseLabel !== "—" ? "Сохранённая доза: " + item.doseLabel : null,
      item.route ? "Путь введения по карточке вещества: " + String(item.route) : null,
      item.site ? "Место введения: " + String(item.site) : null,
      "Статус записи: " + (statusLabels[item.status] || String(item.status || "Не указан"))
    ].filter(Boolean).join(" · ");

    pushEvent({
      eventId: sourceRecordId + ":injection",
      eventType: "injection",
      eventLabel: "Инъекция / запись о введении",
      source: "injections",
      sourceRecordId,
      localDate: item.localDate,
      originalTimestamp: item.datetimeISO,
      timestampMs,
      displayTime,
      title: item.name,
      text: details,
      value: item.dose == null ? null : item.dose,
      unit: item.unit || null,
      status: item.status,
      injectionId: sourceRecordId,
      sourceIndex: index
    });

    const effects = Array.isArray(item.effects) && item.status === "done" ? item.effects : [];
    effects.forEach((rawEffect, effectIndex) => {
      if (typeof rawEffect !== "string" || !rawEffect.trim()) return;
      pushEvent({
        eventId: sourceRecordId + ":injection-effect:" + effectIndex,
        eventType: "injection_effect",
        eventLabel: "Побочный эффект в записи инъекции",
        source: "injections[].effects",
        sourceRecordId,
        localDate: item.localDate,
        originalTimestamp: item.datetimeISO,
        timestampMs,
        displayTime,
        title: rawEffect,
        text: rawEffect,
        value: null,
        unit: null,
        injectionId: sourceRecordId,
        sourceIndex: index
      });
    });

    if (typeof item.note === "string" && item.note.trim()) {
      pushEvent({
        eventId: sourceRecordId + ":injection-note",
        eventType: "injection_note",
        eventLabel: "Комментарий к записи инъекции",
        source: "injections[].note",
        sourceRecordId,
        localDate: item.localDate,
        originalTimestamp: item.datetimeISO,
        timestampMs,
        displayTime,
        title: "Комментарий к инъекции",
        text: item.note,
        value: null,
        unit: null,
        injectionId: sourceRecordId,
        sourceIndex: index
      });
    }
  });

  diary.forEach((entry, index) => {
    const sourceRecordId = entry.id == null || entry.id === ""
      ? "diary-index-" + index
      : String(entry.id);
    const common = {
      sourceRecordId,
      localDate: entry.date,
      originalTimestamp: null,
      timestampMs: null,
      displayTime: "Время не указано",
      injectionId: null,
      sourceIndex: index
    };

    const weight = numericValue(entry.weight);
    if (weight !== null) {
      pushEvent({
        ...common,
        eventId: sourceRecordId + ":weight",
        eventType: "weight",
        eventLabel: "Измерение веса",
        source: "diary.weight",
        title: "Вес",
        text: String(entry.weight) + " кг",
        value: entry.weight,
        unit: "кг"
      });
    }

    const sleep = numericValue(entry.sleep);
    if (sleep !== null) {
      pushEvent({
        ...common,
        eventId: sourceRecordId + ":sleep",
        eventType: "sleep",
        eventLabel: "Запись сна",
        source: "diary.sleep",
        title: "Сон",
        text: String(entry.sleep) + " ч",
        value: entry.sleep,
        unit: "ч"
      });
    }

    const mood = numericValue(entry.mood);
    if (mood !== null && Number.isInteger(mood) && mood >= 1 && mood <= 5) {
      pushEvent({
        ...common,
        eventId: sourceRecordId + ":mood",
        eventType: "mood",
        eventLabel: "Оценка настроения",
        source: "diary.mood",
        title: "Настроение",
        text: String(entry.mood) + " из 5",
        value: entry.mood,
        unit: "из 5"
      });
    }

    if (typeof entry.symptom === "string" && entry.symptom.trim()) {
      pushEvent({
        ...common,
        eventId: sourceRecordId + ":diary-symptom",
        eventType: "diary_symptom",
        eventLabel: "Симптом из дневника",
        source: "diary.symptom",
        title: "Исходное описание симптома",
        text: entry.symptom,
        severity: numericValue(entry.symptomSeverity),
        value: entry.symptomSeverity == null ? null : entry.symptomSeverity,
        unit: entry.symptomSeverity == null ? null : "из 5"
      });
    }

    if (typeof entry.note === "string" && entry.note.trim()) {
      pushEvent({
        ...common,
        eventId: sourceRecordId + ":diary-note",
        eventType: "diary_note",
        eventLabel: "Заметка дневника",
        source: "diary.note",
        title: "Заметка пользователя",
        text: entry.note,
        value: null,
        unit: null
      });
    }
  });

  const typeOrder = {
    injection: 0,
    injection_effect: 1,
    injection_note: 2,
    weight: 3,
    sleep: 4,
    mood: 5,
    diary_symptom: 6,
    diary_note: 7
  };

  events.sort((left, right) => {
    const dateOrder = left.localDate.localeCompare(right.localDate);
    if (dateOrder) return dateOrder;
    const leftTimed = Number.isFinite(left.timestampMs);
    const rightTimed = Number.isFinite(right.timestampMs);
    if (leftTimed && rightTimed && left.timestampMs !== right.timestampMs) {
      return left.timestampMs - right.timestampMs;
    }
    if (leftTimed !== rightTimed) return leftTimed ? -1 : 1;
    const sourceOrder = left.sourceIndex - right.sourceIndex;
    if (sourceOrder) return sourceOrder;
    const typeOrderDiff = (typeOrder[left.eventType] || 0) - (typeOrder[right.eventType] || 0);
    return typeOrderDiff || left.sequence - right.sequence;
  });

  return events;
}

function buildActivityByWeek(from, to, injections, diary, timeline, periodDays) {
  const weekCount = Math.ceil(periodDays / 7);
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const startOffset = index * 7;
    const endOffset = Math.min(periodDays - 1, startOffset + 6);
    return {
      from: addCalendarDays(from, startOffset),
      to: addCalendarDays(from, endOffset),
      injectionRecords: 0,
      diaryRecords: 0,
      injectionEffects: 0,
      diarySymptoms: 0,
      adverseEvents: 0,
      totalEvents: 0
    };
  });

  function weekFor(date) {
    const offset = Math.floor((Date.parse(date + "T00:00:00.000Z") -
      Date.parse(from + "T00:00:00.000Z")) / DAY_MS);
    return offset >= 0 && offset < periodDays ? weeks[Math.floor(offset / 7)] : null;
  }

  for (const item of injections) {
    const week = weekFor(item.localDate);
    if (week) week.injectionRecords += 1;
  }
  for (const item of diary) {
    const week = weekFor(item.date);
    if (week) week.diaryRecords += 1;
  }
  for (const event of timeline) {
    const week = weekFor(event.localDate);
    if (!week) continue;
    week.totalEvents += 1;
    if (event.eventType === "injection_effect") {
      week.injectionEffects += 1;
      week.adverseEvents += 1;
    }
    if (event.eventType === "diary_symptom") {
      week.diarySymptoms += 1;
      week.adverseEvents += 1;
    }
  }
  return weeks;
}

function buildDataCompleteness(periodDays, days, injections, diary, weightSeries, sleepSeries,
  moodCount, injectionAdverseEvents, diarySymptoms, diaryNotes) {
  const daysWithEntries = days.length;
  const categories = [
    { key: "injections", label: "Инъекции", count: injections.length, source: "injections[]" },
    { key: "weight", label: "Вес", count: weightSeries.length, source: "diary[].weight" },
    { key: "sleep", label: "Сон", count: sleepSeries.length, source: "diary[].sleep" },
    { key: "mood", label: "Настроение", count: moodCount, source: "diary[].mood" },
    { key: "injectionEffects", label: "Эффекты в записях инъекций", count: injectionAdverseEvents.length, source: "injections[].effects" },
    { key: "diarySymptoms", label: "Симптомы дневника", count: diarySymptoms.length, source: "diary[].symptom" },
    { key: "diaryNotes", label: "Заметки дневника", count: diaryNotes.length, source: "diary[].note" }
  ];
  return {
    periodDays,
    daysWithEntries,
    daysWithoutEntries: Math.max(0, periodDays - daysWithEntries),
    injectionRecords: injections.length,
    diaryRecords: diary.length,
    weightMeasurements: weightSeries.length,
    sleepRecords: sleepSeries.length,
    moodRecords: moodCount,
    injectionEffectRecords: injectionAdverseEvents.length,
    diarySymptomRecords: diarySymptoms.length,
    adverseEventRecords: injectionAdverseEvents.length + diarySymptoms.length,
    diaryNoteRecords: diaryNotes.length,
    categories,
    missingCategories: categories.filter(item => item.count === 0)
  };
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
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    throw new RangeError("tz must be a valid IANA time zone");
  }
  if (!Number.isFinite(nowMs)) throw new TypeError("Время формирования отчёта не определено");

  const peptides = Array.isArray(input.peptides) ? input.peptides : [];
  const injections = Array.isArray(input.injections) ? input.injections : [];
  const diary = Array.isArray(input.diary) ? input.diary : [];
  const peptideNames = new Map(peptides.filter(item => item && typeof item === "object")
    .map(item => [item.id, item.name || "Без названия"]));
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
  for (let index = 0; index < injections.length; index += 1) {
    const item = injections[index];
    if (!item || typeof item !== "object" || typeof item.datetimeISO !== "string") continue;
    if (!Number.isFinite(Date.parse(item.datetimeISO))) continue;
    const localDate = calendarDateInTimezone(item.datetimeISO, tz);
    if (!localDate || localDate < from || localDate > to) continue;
    const status = normalizeInjectionStatus(item, localDate, nowMs);
    if (!status || (status === "done" && Date.parse(item.datetimeISO) > nowMs)) continue;
    const name = peptideNames.get(item.peptideId) || "Удалённая запись";
    const row = {
      ...item,
      localDate,
      status,
      name,
      doseLabel: doseLabel(item),
      sourceIndex: index
    };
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

  reportInjections.sort((left, right) =>
    left.localDate.localeCompare(right.localDate) ||
    Date.parse(left.datetimeISO) - Date.parse(right.datetimeISO) ||
    left.sourceIndex - right.sourceIndex
  );

  const reportDiary = [];
  for (let index = 0; index < diary.length; index += 1) {
    const entry = diary[index];
    if (!entry || typeof entry !== "object" || !validPeriodDate(entry.date) || entry.date < from || entry.date > to) continue;
    const hasContent = ["weight", "sleep", "mood", "symptom", "symptomSeverity", "note"].some(key =>
      hasValue(entry[key])
    );
    if (!hasContent) continue;
    const row = { ...entry, sourceIndex: index };
    reportDiary.push(row);
    const day = addDay(days, entry.date);
    day.diaryEntries.push(row);
    if (typeof entry.symptom === "string" && entry.symptom.trim()) day.notes.push(entry.symptom);
    if (typeof entry.note === "string" && entry.note.trim()) day.notes.push(entry.note);
    const mood = numericValue(entry.mood);
    if (mood !== null && Number.isInteger(mood) && mood >= 1 && mood <= 5) moodCounts[mood - 1] += 1;
  }

  reportDiary.sort((left, right) =>
    left.date.localeCompare(right.date) || left.sourceIndex - right.sourceIndex
  );

  const dayRows = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
    const diaryRows = day.diaryEntries;
    const valuesFor = key => diaryRows
      .map(item => numericValue(item[key]))
      .filter(value => value !== null);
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

  const injectionAdverseEvents = [];
  reportInjections.forEach(item => {
    if (item.status !== "done" || !Array.isArray(item.effects)) return;
    item.effects.forEach((rawText, index) => {
      if (typeof rawText !== "string" || !rawText.trim()) return;
      injectionAdverseEvents.push({
        eventId: String(item.id == null ? "injection-" + item.sourceIndex : item.id) + ":effect:" + index,
        source: "injections[].effects",
        sourceRecordId: item.id == null ? "injection-index-" + item.sourceIndex : String(item.id),
        injectionId: item.id == null ? null : String(item.id),
        localDate: item.localDate,
        originalTimestamp: item.datetimeISO,
        displayTime: localTimeLabel(item.datetimeISO, tz),
        text: rawText
      });
    });
  });

  const diarySymptoms = reportDiary
    .filter(item => typeof item.symptom === "string" && item.symptom.trim())
    .map(item => ({
      eventId: String(item.id == null ? "diary-index-" + item.sourceIndex : item.id) + ":symptom",
      source: "diary.symptom",
      sourceRecordId: item.id == null ? "diary-index-" + item.sourceIndex : String(item.id),
      injectionId: null,
      localDate: item.date,
      originalTimestamp: null,
      displayTime: "Время не указано",
      text: item.symptom,
      severity: numericValue(item.symptomSeverity)
    }));

  const diaryNotes = reportDiary
    .filter(item => typeof item.note === "string" && item.note.trim())
    .map(item => ({
      eventId: String(item.id == null ? "diary-index-" + item.sourceIndex : item.id) + ":note",
      source: "diary.note",
      sourceRecordId: item.id == null ? "diary-index-" + item.sourceIndex : String(item.id),
      localDate: item.date,
      text: item.note
    }));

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
    .filter(item => numericValue(item.weight) !== null)
    .map(item => ({ date: item.date, value: numericValue(item.weight), sourceRecordId: item.id ?? null }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const sleepSeries = reportDiary
    .filter(item => numericValue(item.sleep) !== null)
    .map(item => ({ date: item.date, value: numericValue(item.sleep), sourceRecordId: item.id ?? null }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const moodCount = moodCounts.reduce((sum, count) => sum + count, 0);
  const timeline = buildClinicalTimeline(reportInjections, reportDiary, tz);
  const dataCompleteness = buildDataCompleteness(
    stage1.period.days,
    dayRows,
    reportInjections,
    reportDiary,
    weightSeries,
    sleepSeries,
    moodCount,
    injectionAdverseEvents,
    diarySymptoms,
    diaryNotes
  );
  const activityByWeek = buildActivityByWeek(
    from,
    to,
    reportInjections,
    reportDiary,
    timeline,
    stage1.period.days
  );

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
    timeline,
    dataCompleteness,
    injectionAdverseEvents,
    diarySymptoms,
    diaryNotes,
    activityByWeek,
    adherence: stage1.injections ? stage1.injections.adherence : null,
    weight: stage1.weight,
    sleep: stage1.sleep
  };
}
