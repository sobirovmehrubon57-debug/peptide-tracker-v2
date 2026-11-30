(function attachHistoricalEntry(root) {
  'use strict';

  function validDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    if (year < 1000) return null;
    const stamp = Date.UTC(year, month - 1, day);
    const date = new Date(stamp);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { year, month, day, stamp, weekday: date.getUTCDay() };
  }

  function dateFromStamp(stamp) {
    const date = new Date(stamp);
    return date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(date.getUTCDate()).padStart(2, '0');
  }

  function generateDates(config, maxEntries = 365) {
    const source = config && typeof config === 'object' ? config : {};
    const pattern = String(source.pattern || 'dates');
    const excluded = new Set((Array.isArray(source.excludedDates) ? source.excludedDates : [])
      .map(value => String(value)));
    let dates = [];

    if (pattern === 'dates') {
      const raw = Array.isArray(source.dates) ? source.dates :
        String(source.dates == null ? '' : source.dates).split(/\r?\n/);
      dates = raw.map(value => String(value).trim()).filter(Boolean);
    } else if (pattern === 'interval' || pattern === 'weekdays') {
      const start = validDate(source.startDate), end = validDate(source.endDate);
      if (!start || !end) return { ok: false, error: 'Укажите корректные даты начала и окончания.' };
      if (start.stamp > end.stamp) return { ok: false, error: 'Дата начала не может быть позже даты окончания.' };
      const interval = Number(source.intervalDays);
      if (pattern === 'interval' && (!Number.isInteger(interval) || interval < 1 || interval > 365)) {
        return { ok: false, error: 'Интервал должен быть целым числом от 1 до 365 дней.' };
      }
      const weekdays = Array.isArray(source.weekdays) ? source.weekdays.map(Number) : [];
      if (pattern === 'weekdays' && (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6))) {
        return { ok: false, error: 'Выберите хотя бы один день недели.' };
      }
      const selectedWeekdays = new Set(weekdays);
      for (let stamp = start.stamp; stamp <= end.stamp; stamp += 86400000) {
        const date = dateFromStamp(stamp);
        const info = validDate(date);
        const include = pattern === 'interval'
          ? (stamp - start.stamp) / 86400000 % interval === 0
          : selectedWeekdays.has(info.weekday);
        if (include && !excluded.has(date)) {
          dates.push(date);
          if (dates.length > maxEntries) {
            return { ok: false, error: 'За один раз можно подготовить не более ' + maxEntries + ' дат.' };
          }
        }
      }
    } else {
      return { ok: false, error: 'Выберите способ повторения исторических записей.' };
    }

    const seen = new Set();
    for (const date of dates) {
      if (!validDate(date)) return { ok: false, error: 'Проверьте дату ' + date + ': такой календарной даты не существует.' };
      if (seen.has(date)) return { ok: false, error: 'Дата ' + date + ' указана несколько раз.' };
      seen.add(date);
    }
    dates = dates.filter(date => !excluded.has(date)).sort();
    if (!dates.length) return { ok: false, error: 'Не выбрано ни одной даты. Измените период или отметьте дни в календаре.' };
    if (dates.length > maxEntries) return { ok: false, error: 'За один раз можно подготовить не более ' + maxEntries + ' дат.' };
    return { ok: true, dates };
  }

  function parseEntries(rawEntries, now = Date.now(), maxEntries = 365) {
    const source = Array.isArray(rawEntries) ? rawEntries : [];
    if (!source.length) return { ok: false, error: 'Добавьте хотя бы одну дату.' };
    if (source.length > maxEntries) return { ok: false, error: 'За один раз можно добавить не более ' + maxEntries + ' дат.' };
    const timestampNow = Number(now);
    if (!Number.isFinite(timestampNow)) return { ok: false, error: 'Не удалось проверить текущую дату.' };

    const seen = new Set();
    const entries = [];
    for (let index = 0; index < source.length; index += 1) {
      const row = source[index] || {};
      const date = String(row.date || '').trim();
      const time = String(row.time || '').trim();
      const info = validDate(date);
      if (!info) return { ok: false, error: 'Строка ' + (index + 1) + ': укажите корректную дату.' };
      const timeMatch = time.match(/^(\d{2}):(\d{2})$/);
      if (!timeMatch || Number(timeMatch[1]) > 23 || Number(timeMatch[2]) > 59) {
        return { ok: false, error: 'Строка ' + (index + 1) + ': укажите корректное время в формате ЧЧ:ММ.' };
      }
      const dateTimeLocal = date + 'T' + time;
      if (seen.has(dateTimeLocal)) return { ok: false, error: 'Запись за ' + date + ' в ' + time + ' указана несколько раз.' };
      seen.add(dateTimeLocal);

      const timestamp = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)),
        Number(timeMatch[1]), Number(timeMatch[2]), 0, 0).getTime();
      const local = new Date(timestamp);
      if (!Number.isFinite(timestamp) || local.getFullYear() !== info.year || local.getMonth() !== info.month - 1 ||
          local.getDate() !== info.day || local.getHours() !== Number(timeMatch[1]) || local.getMinutes() !== Number(timeMatch[2])) {
        return { ok: false, error: 'Строка ' + (index + 1) + ': выбранное местное время не существует в этот день.' };
      }
      if (timestamp >= timestampNow) return { ok: false, error: 'Дата ' + date + ' в ' + time + ' должна быть в прошлом.' };

      const dose = Number(String(row.dose == null ? '' : row.dose).replace(',', '.'));
      const unit = String(row.unit || '').trim();
      if (!Number.isFinite(dose) || !(dose > 0) || !unit) {
        return { ok: false, error: 'Строка ' + (index + 1) + ': проверьте дозировку и единицу измерения.' };
      }
      entries.push({ date, time, datetimeLocal: dateTimeLocal, timestamp, dose, unit });
    }
    entries.sort((left, right) => left.timestamp - right.timestamp);
    return { ok: true, entries };
  }

  function findDuplicates(entries, existing, peptideId) {
    const keys = new Set((Array.isArray(existing) ? existing : [])
      .filter(record => record && record.peptideId === peptideId)
      .map(record => String(record.datetimeISO || '').slice(0, 16)));
    const seen = new Set();
    for (const entry of Array.isArray(entries) ? entries : []) {
      const key = String(entry.datetimeLocal || '');
      if (keys.has(key) || seen.has(key)) return entry;
      seen.add(key);
    }
    return null;
  }

  function parseDates(raw, selectedDateTime, now = Date.now(), maxEntries = 365) {
    const lines = String(raw == null ? '' : raw)
      .split(/\r?\n/)
      .map(value => value.trim())
      .filter(Boolean);
    if (!lines.length) return { ok: false, error: 'Введите хотя бы одну дату.' };
    if (lines.length > maxEntries) {
      return { ok: false, error: 'За один раз можно добавить не более ' + maxEntries + ' дат.' };
    }

    const timeMatch = String(selectedDateTime || '').match(/^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})/);
    if (!timeMatch || Number(timeMatch[1]) > 23 || Number(timeMatch[2]) > 59) {
      return { ok: false, error: 'Сначала укажите корректное время в поле «Дата и время».' };
    }

    const timestampNow = Number(now);
    if (!Number.isFinite(timestampNow)) return { ok: false, error: 'Не удалось проверить текущую дату.' };

    const seen = new Set();
    const entries = [];
    for (let index = 0; index < lines.length; index += 1) {
      const value = lines[index];
      const lineNumber = index + 1;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return { ok: false, error: 'Строка ' + lineNumber + ': используйте формат ГГГГ-ММ-ДД.' };
      }
      if (seen.has(value)) return { ok: false, error: 'Дата ' + value + ' указана несколько раз.' };
      seen.add(value);

      const info = validDate(value);
      if (!info) return { ok: false, error: 'Строка ' + lineNumber + ': такой календарной даты не существует.' };
      const timestamp = new Date(info.year, info.month - 1, info.day, Number(timeMatch[1]), Number(timeMatch[2]), 0, 0).getTime();
      if (!Number.isFinite(timestamp) || timestamp >= timestampNow) {
        return { ok: false, error: 'Дата ' + value + ' с выбранным временем должна быть в прошлом.' };
      }
      entries.push({ date: value, datetimeLocal: value + 'T' + timeMatch[1] + ':' + timeMatch[2], timestamp });
    }
    return { ok: true, entries };
  }

  const api = Object.freeze({ parseDates, generateDates, parseEntries, findDuplicates });
  root.PT_HISTORICAL_ENTRY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
