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
  var confirmButton = root.document.getElementById('btnReportConfirm');
  var pendingReport = null;
  var reportModulePromise = null;
  var reportError = root.document.getElementById('reportError');
  var previewSummary = root.document.getElementById('reportPreviewSummary');
  var previewOther = root.document.getElementById('reportPreviewOther');
  var previewStatus = root.document.getElementById('reportPreviewStatus');
  var reportModal = root.document.getElementById('mReportPreview');
  var REPORT_SEND_URL = (function () {
    try {
      var configured = root.PT_RUNTIME_CONFIG && root.PT_RUNTIME_CONFIG.apiOrigin;
      var url = new URL(typeof configured === 'string' ? configured : '');
      if (url.protocol !== 'https:' || url.origin !== url.href.replace(/\/$/, '')) return '';
      return url.origin + '/api/v1/report/send';
    } catch (error) {
      return '';
    }
  })();

  function setText(element, value) {
    if (element) element.textContent = String(value == null ? '' : value);
  }

  function showMessage(message) {
    if (isTelegram && typeof telegramWebApp.showAlert === 'function') {
      telegramWebApp.showAlert(message);
    } else if (typeof toast === 'function') {
      toast(message);
    }
  }

  function setReportError(message) {
    setText(reportError, message);
    if (reportError && reportError.classList) reportError.classList.toggle('show', !!message);
    if (message) showMessage(message);
  }

  function getReportInput() {
    return {
      peptides: typeof peptides !== 'undefined' && Array.isArray(peptides) ? peptides : [],
      injections: typeof injections !== 'undefined' && Array.isArray(injections) ? injections : [],
      diary: typeof diary !== 'undefined' && Array.isArray(diary) ? diary : []
    };
  }

  function getReportModule() {
    if (!reportModulePromise) reportModulePromise = root.PTReportPdfPromise || import('./report-pdf.bundle.mjs?v=20261203-real-pdf-v1');
    return reportModulePromise;
  }

  function openReportPreview() {
    if (typeof openModal === 'function') openModal('mReportPreview', button);
    else if (reportModal) {
      reportModal.classList.add('open');
      reportModal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeReportPreview() {
    if (typeof closeModal === 'function') closeModal(reportModal);
    else if (reportModal) {
      reportModal.classList.remove('open');
      reportModal.setAttribute('aria-hidden', 'true');
    }
  }

  function renderPreview(report) {
    var from = report.period.from.split('-').reverse().join('.');
    var to = report.period.to.split('-').reverse().join('.');
    setText(previewSummary,
      'Период: ' + from + ' — ' + to + '\nЧасовой пояс: ' + report.period.timezone +
      '\nДней с записями: ' + report.days.length +
      '\nИнъекций: ' + report.injections.length +
      '\nЗаписей дневника: ' + report.diary.length +
      '\nФормулировок побочных эффектов: ' + report.effects.length
    );
    if (previewOther) {
      var rows = Array.isArray(report.customEffects) ? report.customEffects : [];
      previewOther.innerHTML = '<b>Свободные записи «Другое»</b>' +
        (rows.length
          ? '<ul>' + rows.map(function (item) {
              return '<li>' + escapeHtml(item.name) + ' — ' + Number(item.count || 0) + '</li>';
            }).join('') + '</ul>'
          : '<p class="muted small">Свободных записей «Другое» нет.</p>');
    }
    setText(previewStatus, 'Проверьте формулировки выше. PDF будет отправлен только после подтверждения.');
    if (confirmButton) {
      confirmButton.textContent = isTelegram ? 'Отправить PDF как есть' : 'Скачать PDF';
      confirmButton.disabled = false;
    }
  }

  button.textContent = 'Сформировать PDF-отчёт';
  button.onclick = async function () {
    setReportError('');
    var fromInput = root.document.getElementById('reportFrom');
    var toInput = root.document.getElementById('reportTo');
    var from = fromInput ? fromInput.value : '';
    var to = toInput ? toInput.value : '';
    if (!from || !to) {
      setReportError('Выберите дату начала и дату окончания отчёта.');
      return;
    }
    if (from > to) {
      setReportError('Дата начала не может быть позже даты окончания.');
      return;
    }
    if (isTelegram && (!telegramWebApp.initData || typeof telegramWebApp.initData !== 'string')) {
      setReportError('Сессия Telegram недействительна. Перезапустите приложение через бота.');
      return;
    }
    try {
      button.disabled = true;
      button.textContent = 'Проверяем записи…';
      var module = await getReportModule();
      var timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      var input = getReportInput();
      var options = { from: from, to: to, tz: timezone, now: Date.now() };
      var report = module.prepareDoctorReportData(input, options);
      pendingReport = { module: module, input: input, options: options };
      renderPreview(report);
      openReportPreview();
    } catch (error) {
      setReportError('Не удалось подготовить отчёт: ' + (error && error.message ? error.message : 'ошибка данных'));
    } finally {
      button.disabled = false;
      button.textContent = 'Сформировать PDF-отчёт';
    }
  };

  if (confirmButton) confirmButton.onclick = async function () {
    if (!pendingReport) return;
    confirmButton.disabled = true;
    setText(previewStatus, 'Формируем PDF…');
    try {
      if (isTelegram && !REPORT_SEND_URL) throw new Error('Серверная отправка PDF не настроена для этой сборки. Отчёт не отправлен.');
      var generated = await pendingReport.module.generateDoctorReportPdf(pendingReport.input, pendingReport.options);
      if (!generated || !generated.bytes || !generated.bytes.length) throw new Error('PDF-файл пустой');
      if (isTelegram) {
        setText(previewStatus, 'Отправляем PDF в Telegram…');
        var response = await root.fetch(REPORT_SEND_URL, {
          method: 'POST',
          headers: {
            Authorization: 'tma ' + telegramWebApp.initData,
            'Content-Type': 'application/pdf'
          },
          body: generated.bytes,
          cache: 'no-store',
          credentials: 'omit'
        });
        var result = {};
        try { result = await response.json(); } catch (ignore) { result = {}; }
        if (!response.ok || result.ok !== true) {
          throw new Error(result.error === 'telegram_send_failed'
            ? 'Telegram не смог отправить документ. Попробуйте ещё раз.'
            : 'Не удалось отправить PDF. Проверьте соединение и повторите попытку.');
        }
        pendingReport = null;
        closeReportPreview();
        showMessage('PDF-отчёт отправлен в чат с ботом.');
      } else {
        var blob = new Blob([generated.bytes], { type: 'application/pdf' });
        var objectUrl = root.URL.createObjectURL(blob);
        var anchor = root.document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = 'peptide-tracker-report-' + pendingReport.options.from + '-' + pendingReport.options.to + '.pdf';
        anchor.style.display = 'none';
        root.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        if (typeof root.setTimeout === 'function') root.setTimeout(function () { root.URL.revokeObjectURL(objectUrl); }, 1000);
        else root.URL.revokeObjectURL(objectUrl);
        pendingReport = null;
        closeReportPreview();
        showMessage('PDF-отчёт сформирован и скачан.');
      }
    } catch (error) {
      setText(previewStatus, error && error.message ? error.message : 'Не удалось сформировать PDF.');
      confirmButton.disabled = false;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
