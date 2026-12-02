(function (root) {
  'use strict';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
    });
  }

  function formatDate(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function summarize(data, nowValue) {
    var now = Number.isFinite(nowValue) ? nowValue : Date.now();
    var peptides = Array.isArray(data.peptides) ? data.peptides : [];
    var injections = Array.isArray(data.injections) ? data.injections : [];
    var diary = Array.isArray(data.diary) ? data.diary : [];
    var names = new Map(peptides.map(function (item) { return [item.id, item.name || 'Без названия']; }));
    var periodStart = new Date(now);
    periodStart.setDate(periodStart.getDate() - 29);
    periodStart.setHours(0, 0, 0, 0);
    var recent = injections.filter(function (item) {
      var time = new Date(item.datetimeISO).getTime();
      return Number.isFinite(time) && time >= periodStart.getTime() && time <= now;
    });
    var done = 0, missed = 0, pending = 0;
    var byCompound = new Map(), effects = new Map(), sites = new Map();
    injections.forEach(function (item) {
      var time = new Date(item.datetimeISO).getTime();
      if (item.status === 'done') done++;
      else if (item.status === 'skipped' || (item.status === 'pending' && Number.isFinite(time) && time < now)) missed++;
      else if (item.status === 'pending') pending++;
      if (item.status !== 'done') return;
      var name = names.get(item.peptideId) || 'Удалённая запись';
      byCompound.set(name, (byCompound.get(name) || 0) + 1);
      (Array.isArray(item.effects) ? item.effects : []).forEach(function (effect) {
        effects.set(effect, (effects.get(effect) || 0) + 1);
      });
      if (item.site) sites.set(item.site, (sites.get(item.site) || 0) + 1);
    });
    var recentDone = recent.filter(function (item) { return item.status === 'done'; }).length;
    var recentMissed = recent.filter(function (item) {
      var time = new Date(item.datetimeISO).getTime();
      return item.status === 'skipped' || (item.status === 'pending' && Number.isFinite(time) && time < now);
    }).length;
    var diarySorted = diary.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var weights = diarySorted.filter(function (item) { return Number(item.weight) > 0; });
    var sleep = diarySorted.filter(function (item) { return Number(item.sleep) > 0; });
    var average = function (items, key) {
      if (!items.length) return null;
      return items.reduce(function (sum, item) { return sum + Number(item[key]); }, 0) / items.length;
    };
    return {
      generatedAt: new Date(now).toISOString(),
      total: injections.length,
      done: done,
      missed: missed,
      pending: pending,
      recentDone: recentDone,
      recentMissed: recentMissed,
      adherence: recentDone + recentMissed ? Math.round(recentDone / (recentDone + recentMissed) * 100) : null,
      byCompound: Array.from(byCompound.entries()).sort(function (a, b) { return b[1] - a[1]; }),
      effects: Array.from(effects.entries()).sort(function (a, b) { return b[1] - a[1]; }),
      sites: Array.from(sites.entries()).sort(function (a, b) { return b[1] - a[1]; }),
      diary: diarySorted,
      injections: injections.slice().sort(function (a, b) { return new Date(b.datetimeISO) - new Date(a.datetimeISO); }),
      averageWeight: average(weights, 'weight'),
      averageSleep: average(sleep, 'sleep'),
      weightCount: weights.length,
      sleepCount: sleep.length,
      names: names
    };
  }

  function buildReportHtml(data, nowValue, weightChart) {
    var stats = summarize(data, nowValue);
    var statusLabel = function (item) {
      if (item.status === 'done') return 'Выполнено';
      if (item.status === 'skipped') return 'Пропущено';
      var time = new Date(item.datetimeISO).getTime();
      return Number.isFinite(time) && time < (Number.isFinite(nowValue) ? nowValue : Date.now()) ? 'Просрочено' : 'Запланировано';
    };
    var table = function (rows, empty, render) {
      return rows.length ? '<table><tbody>' + rows.map(render).join('') + '</tbody></table>' : '<p class="empty">' + empty + '</p>';
    };
    var injectionRows = stats.injections.map(function (item) {
      return '<tr><td>' + escapeHtml(formatDate(item.datetimeISO)) + '</td><td>' + escapeHtml(stats.names.get(item.peptideId) || 'Удалённая запись') +
        '</td><td>' + escapeHtml([item.dose, item.unit].filter(Boolean).join(' ')) + '</td><td>' + escapeHtml(item.site || '—') +
        '</td><td>' + escapeHtml(statusLabel(item)) + '</td><td>' + escapeHtml((item.effects || []).join(', ') || '—') +
        '</td><td>' + escapeHtml(item.note || '—') + '</td></tr>';
    });
    var diaryRows = stats.diary.slice().reverse().map(function (item) {
      var mood = ['', '😖', '😕', '😐', '🙂', '😄'][Number(item.mood)] || '—';
      return '<tr><td>' + escapeHtml(item.date || '—') + '</td><td>' + escapeHtml(item.weight ? item.weight + ' кг' : '—') +
        '</td><td>' + escapeHtml(item.sleep ? item.sleep + ' ч' : '—') + '</td><td>' + escapeHtml(mood) +
        '</td><td>' + escapeHtml(item.symptom || '—') + (item.symptomSeverity != null ? ' · ' + escapeHtml(item.symptomSeverity) + '/5' : '') + '</td></tr>';
    });
    var listRows = function (items) {
      return items.map(function (entry) { return '<tr><td>' + escapeHtml(entry[0]) + '</td><td>' + entry[1] + '</td></tr>'; });
    };
    var weightImage = weightChart ? '<img class="weight-chart" src="' + weightChart + '" alt="График веса из дневника">' : '';
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Отчёт Peptide Tracker</title><style>' +
      'body{font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#17202a;margin:24px}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ccd3da;padding-bottom:5px}' +
      '.meta,.muted,.empty{color:#5d6874}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}.metric{border:1px solid #ccd3da;border-radius:8px;padding:10px}.metric b{display:block;font-size:19px;margin-top:3px}table{width:100%;border-collapse:collapse;font-size:10px}td{padding:6px;border-bottom:1px solid #e0e5e9;vertical-align:top}tr{break-inside:avoid}.weight-chart{max-width:100%;height:auto;margin:8px 0}.note{font-size:10px;color:#59636e;margin-top:18px}@page{size:auto;margin:14mm}' +
      '</style></head><body><h1>Peptide Tracker — персональный отчёт</h1><div class="meta">Сформирован: ' + escapeHtml(formatDate(stats.generatedAt)) +
      ' · Сводка за последние 30 дней; журнал и дневник — за весь сохранённый период</div>' +
      '<div class="cards"><div class="metric">Всего записей<b>' + stats.total + '</b></div><div class="metric">Выполнено<b>' + stats.done + '</b></div><div class="metric">Пропущено / просрочено<b>' + stats.missed + '</b></div>' +
      '<div class="metric">Запланировано<b>' + stats.pending + '</b></div><div class="metric">Выполнение за 30 дней<b>' + (stats.adherence == null ? '—' : stats.adherence + '%') + '</b></div>' +
      '<div class="metric">Выполнено за 30 дней<b>' + stats.recentDone + ' / ' + (stats.recentDone + stats.recentMissed) + '</b></div></div>' +
      '<h2>Выполненные инъекции по соединениям</h2>' + table(listRows(stats.byCompound), 'Нет выполненных инъекций.', function (row) { return row; }) +
      '<h2>Отмеченные побочные эффекты</h2>' + table(listRows(stats.effects), 'Побочные эффекты не отмечены.', function (row) { return row; }) +
      '<h2>Места инъекций</h2>' + table(listRows(stats.sites), 'Места инъекций не указаны.', function (row) { return row; }) +
      '<h2>Дневник самочувствия</h2><p>Средний вес: ' + (stats.averageWeight == null ? '—' : stats.averageWeight.toFixed(1) + ' кг') +
      ' (' + stats.weightCount + ' записей) · Средний сон: ' + (stats.averageSleep == null ? '—' : stats.averageSleep.toFixed(1) + ' ч') + ' (' + stats.sleepCount + ' записей)</p>' +
      weightImage + table(diaryRows, 'Записей дневника пока нет.', function (row) { return row; }) +
      '<h2>Журнал инъекций — все записи</h2>' + (injectionRows.length ? '<table><thead><tr><td>Дата и время</td><td>Соединение</td><td>Доза (как записана)</td><td>Место</td><td>Статус</td><td>Побочные эффекты</td><td>Заметка</td></tr></thead><tbody>' + injectionRows.join('') + '</tbody></table>' : '<p class="empty">Записей инъекций пока нет.</p>') +
      '<p class="note">Отчёт сформирован из данных, сохранённых в приложении на момент экспорта. Статистика описывает записи журнала и дневника; она не является медицинской оценкой, рекомендацией или подтверждением причинно-следственной связи.</p></body></html>';
  }

  root.PTReport = { summarize: summarize, buildReportHtml: buildReportHtml };

  if (!root.document) return;
  var button = root.document.getElementById('btnPrintReport');
  if (!button) return;

  var telegramWebApp = root.Telegram && root.Telegram.WebApp;
  var isTelegram = !!(telegramWebApp && telegramWebApp.platform && telegramWebApp.platform !== 'unknown');

  if (isTelegram) {
    button.textContent = 'PDF-отчёт (скоро)';
    button.onclick = function () {
      var message = 'Отправка PDF-отчёта временно недоступна. Функция находится в разработке.';
      if (typeof telegramWebApp.showAlert === 'function') {
        telegramWebApp.showAlert(message);
      } else if (typeof toast === 'function') {
        toast(message);
      }
    };
    return;
  }

  button.onclick = function () {
    try {
      if (typeof renderStats === 'function') renderStats();
      var chart = root.document.getElementById('weightCanvas');
      var chartData = null;
      try { if (chart && chart.width && chart.height) chartData = chart.toDataURL('image/png'); } catch (ignore) { chartData = null; }
      var html = buildReportHtml({
        peptides: typeof peptides !== 'undefined' ? peptides : [],
        injections: typeof injections !== 'undefined' ? injections : [],
        diary: typeof diary !== 'undefined' ? diary : []
      }, Date.now(), chartData);
      var printWindow = root.open('', '_blank');
      if (printWindow && printWindow.document) {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        root.setTimeout(function () {
          try { printWindow.focus(); printWindow.print(); } catch (ignore) { /* print UI may be blocked by the host */ }
        }, 350);
        return;
      }
      var frame = root.document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = 'position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0;';
      root.document.body.appendChild(frame);
      var frameDoc = frame.contentDocument;
      frameDoc.open();
      frameDoc.write(html);
      frameDoc.close();
      frame.onload = function () {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        root.setTimeout(function () { frame.remove(); }, 1000);
      };
    } catch (error) {
      if (typeof toast === 'function') toast('Не удалось сформировать отчёт: ' + (error && error.message ? error.message : 'ошибка'));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
