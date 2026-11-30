(function attachScheduleBuilder(root) {
  'use strict';

  function parseDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1000) return null;
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return { year, month, day };
  }

  function dateKey(date) {
    return String(date.getFullYear()).padStart(4, '0') + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  }

  function parseTimes(raw) {
    const values = (Array.isArray(raw) ? raw : String(raw == null ? '' : raw).split(/[,;\s]+/))
      .map(value => String(value).trim())
      .filter(Boolean);
    if (!values.length) return { ok: false, error: 'Укажите хотя бы одно время в формате ЧЧ:ММ.' };
    const seen = new Set();
    for (const value of values) {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        return { ok: false, error: 'Время «' + value + '» указано неверно. Используйте ЧЧ:ММ.' };
      }
      if (seen.has(value)) return { ok: false, error: 'Время «' + value + '» указано несколько раз.' };
      seen.add(value);
    }
    return { ok: true, times: values };
  }

  function generate(config, now = Date.now(), maxEntries = 1000) {
    if (!config || typeof config !== 'object') return { ok: false, error: 'Не удалось прочитать параметры расписания.' };
    const pattern = config.pattern || '';
    if (!['daily', 'weekdays', 'interval', 'dates'].includes(pattern)) {
      return { ok: false, error: 'Выберите корректный тип повторения.' };
    }
    const nowTimestamp = Number(now);
    if (!Number.isFinite(nowTimestamp)) return { ok: false, error: 'Не удалось проверить текущее время.' };
    const today = new Date(nowTimestamp);
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const parsedTimes = parseTimes(config.times);
    if (!parsedTimes.ok) return parsedTimes;
    const times = parsedTimes.times;
    const dateValues = [];
    let intervalDays = 1;
    let weekdays = [];

    if (pattern === 'dates') {
      const rawDates = Array.isArray(config.dates) ? config.dates : String(config.dates == null ? '' : config.dates).split(/\r?\n/);
      const values = rawDates.map(value => String(value).trim()).filter(Boolean);
      if (!values.length) return { ok: false, error: 'Введите хотя бы одну конкретную дату.' };
      if (values.length > 365) return { ok: false, error: 'За один раз можно указать не более 365 дат.' };
      const seen = new Set();
      for (let index = 0; index < values.length; index += 1) {
        const value = values[index];
        const parsed = parseDate(value);
        if (!parsed) return { ok: false, error: 'Строка ' + (index + 1) + ': используйте существующую дату ГГГГ-ММ-ДД.' };
        if (seen.has(value)) return { ok: false, error: 'Дата ' + value + ' указана несколько раз.' };
        seen.add(value);
        const midnight = new Date(parsed.year, parsed.month - 1, parsed.day).getTime();
        if (midnight < todayStart) return { ok: false, error: 'Дата ' + value + ' уже прошла. Расписание создаётся только на будущее.' };
        dateValues.push(value);
      }
    } else {
      const start = parseDate(config.startDate);
      if (!start) return { ok: false, error: 'Укажите корректную дату начала.' };
      const startTime = new Date(start.year, start.month - 1, start.day).getTime();
      if (startTime < todayStart) return { ok: false, error: 'Дата начала должна быть сегодня или позже.' };
      const days = Number(config.days);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        return { ok: false, error: 'Период расписания должен быть от 1 до 365 дней.' };
      }
      if (pattern === 'interval') {
        intervalDays = Number(config.intervalDays);
        if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) {
          return { ok: false, error: 'Интервал должен быть от 1 до 365 дней.' };
        }
      }
      if (pattern === 'weekdays') {
        const rawWeekdays = Array.isArray(config.weekdays) ? config.weekdays : [];
        weekdays = rawWeekdays.map(Number);
        if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6) ||
            new Set(weekdays).size !== weekdays.length) {
          return { ok: false, error: 'Выберите хотя бы один день недели.' };
        }
      }
      for (let offset = 0; offset < days; offset += 1) {
        const date = new Date(start.year, start.month - 1, start.day + offset);
        if (pattern === 'interval' && offset % intervalDays !== 0) continue;
        if (pattern === 'weekdays' && !weekdays.includes(date.getDay())) continue;
        dateValues.push(dateKey(date));
      }
    }

    const events = [];
    let skippedPast = 0;
    for (const value of dateValues) {
      const parsed = parseDate(value);
      for (const time of times) {
        const [hour, minute] = time.split(':').map(Number);
        const localDate = new Date(parsed.year, parsed.month - 1, parsed.day, hour, minute, 0, 0);
        const timestamp = localDate.getTime();
        if (!Number.isFinite(timestamp)) return { ok: false, error: 'Не удалось прочитать дату ' + value + '.' };
        if (localDate.getFullYear() !== parsed.year || localDate.getMonth() !== parsed.month - 1 ||
            localDate.getDate() !== parsed.day || localDate.getHours() !== hour || localDate.getMinutes() !== minute) {
          return { ok: false, error: 'Время ' + time + ' не существует в часовом поясе устройства из-за перехода на летнее время. Выберите другое время.' };
        }
        if (timestamp <= nowTimestamp) {
          skippedPast += 1;
          continue;
        }
        events.push({ date: value, time, datetimeLocal: value + 'T' + time, timestamp });
        if (events.length > maxEntries) return { ok: false, error: 'Слишком много событий. Максимум ' + maxEntries + ' за одно расписание.' };
      }
    }
    events.sort((left, right) => left.timestamp - right.timestamp);
    if (!events.length) return { ok: false, error: 'В выбранном периоде не осталось будущих событий. Проверьте даты и время.' };
    return { ok: true, events, skippedPast, pattern, intervalDays, weekdays };
  }

  const api = Object.freeze({ generate, parseDate, parseTimes });
  root.PT_SCHEDULE_BUILDER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
