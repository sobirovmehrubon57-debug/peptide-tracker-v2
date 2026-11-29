(function attachHistoricalEntry(root) {
  'use strict';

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
      if (seen.has(value)) {
        return { ok: false, error: 'Дата ' + value + ' указана несколько раз.' };
      }
      seen.add(value);

      const [year, month, day] = value.split('-').map(Number);
      if (year < 1000) return { ok: false, error: 'Строка ' + lineNumber + ': укажите полную дату.' };
      const date = new Date(year, month - 1, day, Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return { ok: false, error: 'Строка ' + lineNumber + ': такой календарной даты не существует.' };
      }
      const timestamp = date.getTime();
      if (!Number.isFinite(timestamp) || timestamp >= timestampNow) {
        return { ok: false, error: 'Дата ' + value + ' с выбранным временем должна быть в прошлом.' };
      }
      entries.push({
        date: value,
        datetimeLocal: value + 'T' + timeMatch[1] + ':' + timeMatch[2],
        timestamp
      });
    }
    return { ok: true, entries };
  }

  const api = Object.freeze({ parseDates });
  root.PT_HISTORICAL_ENTRY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
