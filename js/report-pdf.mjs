import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import ptSansCyrillic from "@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff";
import ptSansCyrillicExt from "@fontsource/pt-sans/files/pt-sans-cyrillic-ext-400-normal.woff";
import ptSansLatin from "@fontsource/pt-sans/files/pt-sans-latin-400-normal.woff";
import ptSansLatinExt from "@fontsource/pt-sans/files/pt-sans-latin-ext-400-normal.woff";
import { prepareDoctorReportData } from "./report-data.mjs";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 45;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_LIMIT = 43;
const NAVY = rgb(0.09, 0.21, 0.33);
const BLUE = rgb(0.21, 0.36, 0.48);
const TEXT = rgb(0.145, 0.212, 0.282);
const MUTED = rgb(0.408, 0.475, 0.541);
const RULE = rgb(0.863, 0.89, 0.918);
const LIGHT = rgb(0.949, 0.961, 0.973);
const ACCENT = rgb(0.914, 0.937, 0.957);
const WHITE = rgb(1, 1, 1);

async function loadFonts(pdf) {
  pdf.registerFontkit(fontkit);
  const assets = [
    ["cyrillic", ptSansCyrillic],
    ["cyrillicExt", ptSansCyrillicExt],
    ["latin", ptSansLatin],
    ["latinExt", ptSansLatinExt]
  ];
  const entries = [];
  for (const [name, url] of assets) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Не удалось загрузить встроенный шрифт PT Sans");
    const bytes = new Uint8Array(await response.arrayBuffer());
    entries.push({
      name,
      parser: fontkit.create(bytes),
      font: await pdf.embedFont(bytes, { subset: true })
    });
  }
  return entries;
}

function cleanText(value) {
  return String(value == null ? "" : value)
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/[\t\r]+/g, " ");
}

function fontIndexForChar(char, fonts) {
  const codePoint = char.codePointAt(0);
  for (let index = 0; index < fonts.length; index += 1) {
    try {
      const glyph = fonts[index].parser.glyphForCodePoint(codePoint);
      if (glyph && glyph.id !== 0) return index;
    } catch { /* try the next subset */ }
  }
  return -1;
}

function textRuns(value, fonts) {
  const result = [];
  for (const char of Array.from(cleanText(value))) {
    const index = fontIndexForChar(char, fonts);
    const safeChar = index < 0 ? "?" : char;
    const fontIndex = index < 0 ? 2 : index;
    const last = result[result.length - 1];
    if (last && last.fontIndex === fontIndex) last.text += safeChar;
    else result.push({ fontIndex, text: safeChar });
  }
  return result;
}

function measureText(value, size, fonts) {
  return textRuns(value, fonts).reduce((sum, run) =>
    sum + fonts[run.fontIndex].font.widthOfTextAtSize(run.text, size), 0);
}

function drawMixed(page, value, x, y, size, fonts, color = TEXT) {
  let cursor = x;
  for (const run of textRuns(value, fonts)) {
    const font = fonts[run.fontIndex].font;
    page.drawText(run.text, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(run.text, size);
  }
  return cursor - x;
}

function splitLongWord(word, maxWidth, size, fonts) {
  const pieces = [];
  let current = "";
  for (const char of Array.from(word)) {
    const candidate = current + char;
    if (current && measureText(candidate, size, fonts) > maxWidth) {
      pieces.push(current);
      current = char;
    } else current = candidate;
  }
  if (current) pieces.push(current);
  return pieces;
}

function wrapText(value, maxWidth, size, fonts) {
  const paragraphs = cleanText(value).split("\n");
  const lines = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (measureText(candidate, size, fonts) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (measureText(word, size, fonts) <= maxWidth) {
        line = word;
      } else {
        const parts = splitLongWord(word, maxWidth, size, fonts);
        lines.push(...parts.slice(0, -1));
        line = parts[parts.length - 1] || "";
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [""];
}

function dateLabel(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").reverse().join(".") : "—";
}

function formatTimestamp(value, timezone) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium", timeStyle: "short", timeZone: timezone
  }).format(date);
}

function numberLabel(value, digits = 1) {
  return Number.isFinite(Number(value))
    ? Number(value).toLocaleString("ru-RU", { maximumFractionDigits: digits })
    : "—";
}

function valueOrNoData(value, suffix = "") {
  return value == null || !Number.isFinite(Number(value))
    ? "Нет данных"
    : numberLabel(value) + suffix;
}

function moodLabel(value) {
  const mood = Number(value);
  return Number.isInteger(mood) && mood >= 1 && mood <= 5 ? mood + " / 5" : "—";
}

function siteLabel(value) {
  const labels = {
    left_abdomen: "Живот · слева",
    right_abdomen: "Живот · справа",
    left_thigh: "Бедро · слева",
    right_thigh: "Бедро · справа",
    left_arm: "Рука · слева",
    right_arm: "Рука · справа"
  };
  return labels[value] || (value ? String(value) : "—");
}

export async function generateDoctorReportPdf(input, options) {
  const report = prepareDoctorReportData(input, options);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Peptide Tracker — Doctor Report 2.1 Clinical Data & Timeline");
  pdf.setSubject("Клиническая хронология и журнал пользовательских наблюдений за выбранный период");
  pdf.setCreator("Peptide Tracker");
  const fonts = await loadFonts(pdf);
  let page;
  let cursorY;

  function addPage() {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    cursorY = PAGE_HEIGHT - MARGIN;
    return page;
  }

  function ensureSpace(height) {
    if (cursorY - height < FOOTER_LIMIT) addPage();
  }

  function drawParagraph(value, opts = {}) {
    const size = opts.size || 9;
    const lineHeight = opts.lineHeight || size * 1.42;
    const gap = opts.gap == null ? 3 : opts.gap;
    const color = opts.color || TEXT;
    const x = opts.x == null ? MARGIN : opts.x;
    const maxWidth = opts.width || (PAGE_WIDTH - MARGIN - x);
    const lines = wrapText(value, maxWidth, size, fonts);
    for (const line of lines) {
      ensureSpace(lineHeight);
      drawMixed(page, line, x, cursorY - size, size, fonts, color);
      cursorY -= lineHeight;
    }
    cursorY -= gap;
  }

  function drawSectionHeading(value, opts = {}) {
    const size = opts.size || 13.5;
    ensureSpace(30);
    drawMixed(page, value, MARGIN, cursorY - size, size, fonts, NAVY);
    cursorY -= size + 8;
    page.drawLine({
      start: { x: MARGIN, y: cursorY + 1 },
      end: { x: PAGE_WIDTH - MARGIN, y: cursorY + 1 },
      thickness: 0.75,
      color: RULE
    });
    cursorY -= 10;
  }

  function drawKpiGrid(items) {
    const gapX = 9;
    const gapY = 8;
    const columns = 3;
    const boxWidth = (CONTENT_WIDTH - gapX * (columns - 1)) / columns;
    const boxHeight = 55;
    ensureSpace(boxHeight * 2 + gapY + 8);
    for (let index = 0; index < items.length; index += 1) {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const x = MARGIN + column * (boxWidth + gapX);
      const top = cursorY - row * (boxHeight + gapY);
      const y = top - boxHeight;
      page.drawRectangle({
        x, y, width: boxWidth, height: boxHeight,
        color: LIGHT
      });
      drawMixed(page, items[index].label.toUpperCase(), x + 10, top - 15, 6.7, fonts, MUTED);
      const value = cleanText(items[index].value);
      const valueSize = value.length > 18 ? 12 : value.length > 12 ? 14 : 17;
      drawMixed(page, value, x + 10, y + 13, valueSize, fonts, NAVY);
    }
    cursorY -= boxHeight * 2 + gapY + 13;
  }

  function drawTable(headers, rows, widths, size = 8, repeatColumns = 0) {
    const lineHeight = size * 1.34;
    const minRowHeight = Math.max(19, lineHeight + 8);
    const usableHeight = PAGE_HEIGHT - MARGIN - FOOTER_LIMIT - 36;
    const maxLinesPerFragment = Math.max(2, Math.floor((usableHeight - 14) / lineHeight));
    const wrapCells = cells => cells.map((cell, index) =>
      wrapText(cell, widths[index] - 10, size, fonts)
    );
    const rowHeight = wrapped => Math.max(minRowHeight, ...wrapped.map(lines => lines.length * lineHeight + 8));
    const headerCells = wrapCells(headers);

    function renderFragment(wrapped, isHeader, continued) {
      const height = rowHeight(wrapped);
      const top = cursorY;
      if (isHeader) {
        page.drawRectangle({
          x: MARGIN, y: top - height,
          width: CONTENT_WIDTH, height,
          color: NAVY
        });
      } else if (renderFragment.rowIndex % 2 === 1) {
        page.drawRectangle({
          x: MARGIN, y: top - height,
          width: CONTENT_WIDTH, height,
          color: LIGHT
        });
      }
      let x = MARGIN;
      for (let index = 0; index < wrapped.length; index += 1) {
        let y = top - 5 - size;
        for (const line of wrapped[index]) {
          drawMixed(page, line, x + 5, y, size, fonts, isHeader ? WHITE : TEXT);
          y -= lineHeight;
        }
        x += widths[index];
      }
      if (continued) {
        drawMixed(page, "Продолжение записи", MARGIN + 5, top - height + 2, 6, fonts, MUTED);
      }
      page.drawLine({
        start: { x: MARGIN, y: top - height },
        end: { x: PAGE_WIDTH - MARGIN, y: top - height },
        thickness: 0.45,
        color: RULE
      });
      cursorY -= height;
    }

    function repeatHeader() {
      const height = rowHeight(headerCells);
      if (cursorY - height - minRowHeight < FOOTER_LIMIT) addPage();
      renderFragment(headerCells, true, false);
    }

    repeatHeader();
    rows.forEach((row, rowIndex) => {
      renderFragment.rowIndex = rowIndex;
      const wrapped = wrapCells(row.map(value => cleanText(value)));
      const maxLines = Math.max(1, ...wrapped.map(lines => lines.length));
      const totalHeight = rowHeight(wrapped);
      if (totalHeight <= usableHeight && cursorY - totalHeight < FOOTER_LIMIT) {
        addPage();
        repeatHeader();
      }
      let offset = 0;
      while (offset < maxLines) {
        const availableLines = Math.max(1, Math.floor((cursorY - FOOTER_LIMIT - 8) / lineHeight));
        const chunkSize = Math.min(maxLines - offset, Math.max(1, Math.min(maxLinesPerFragment, availableLines)));
        if (chunkSize < 1) {
          addPage();
          repeatHeader();
          continue;
        }
        if (cursorY - Math.max(minRowHeight, chunkSize * lineHeight + 8) < FOOTER_LIMIT) {
          addPage();
          repeatHeader();
        }
        const fragment = wrapped.map((lines, index) => {
          if (offset > 0 && index < repeatColumns) return lines.slice(0, Math.min(lines.length, chunkSize));
          return lines.slice(offset, offset + chunkSize);
        });
        renderFragment(fragment, false, offset > 0);
        offset += chunkSize;
        if (offset < maxLines) {
          addPage();
          repeatHeader();
        }
      }
    });
    cursorY -= 10;
  }

  function drawMetricPointsChart(title, series, unit) {
    ensureSpace(series.length >= 2 ? 170 : 58);
    drawSectionHeading(title);
    if (!series.length) {
      drawParagraph("За выбранный период нет сохранённых измерений.", { color: MUTED, size: 9, gap: 7 });
      return;
    }
    if (series.length === 1) {
      drawParagraph("Одно сохранённое измерение: " + numberLabel(series[0].value) + " " + unit +
        " · " + dateLabel(series[0].date) + ". Дополнительных точек для сравнения нет.", {
        color: MUTED, size: 9, gap: 7
      });
      return;
    }

    const chartHeight = 104;
    const left = MARGIN + 22;
    const right = PAGE_WIDTH - MARGIN - 22;
    const top = cursorY - 6;
    const bottom = top - chartHeight;
    const values = series.map(item => Number(item.value)).filter(Number.isFinite);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const spread = maxValue - minValue;
    const padding = spread === 0 ? Math.max(0.5, Math.abs(maxValue) * 0.015) : spread * 0.18;
    const low = minValue - padding;
    const high = maxValue + padding;
    const firstDay = Date.parse(series[0].date + "T00:00:00.000Z");
    const lastDay = Date.parse(series[series.length - 1].date + "T00:00:00.000Z");
    const span = lastDay - firstDay;
    const duplicateCounts = new Map();
    const duplicateOffsets = new Map();
    series.forEach(item => duplicateCounts.set(item.date, (duplicateCounts.get(item.date) || 0) + 1));
    page.drawLine({
      start: { x: left, y: bottom }, end: { x: right, y: bottom },
      thickness: 0.6, color: RULE
    });

    const points = series.map(item => {
      const occurrence = duplicateOffsets.get(item.date) || 0;
      duplicateOffsets.set(item.date, occurrence + 1);
      const duplicates = duplicateCounts.get(item.date) || 1;
      const baseX = span > 0
        ? left + ((Date.parse(item.date + "T00:00:00.000Z") - firstDay) / span) * (right - left)
        : (left + right) / 2;
      const jitter = duplicates > 1 ? (occurrence - (duplicates - 1) / 2) * 3.2 : 0;
      return {
        x: Math.max(left, Math.min(right, baseX + jitter)),
        y: bottom + 12 + ((Number(item.value) - low) / (high - low)) * (chartHeight - 28),
        value: Number(item.value),
        date: item.date
      };
    });

    for (const point of points) {
      page.drawCircle({ x: point.x, y: point.y, size: 3, color: NAVY });
      page.drawCircle({ x: point.x, y: point.y, size: 1.15, color: WHITE });
    }

    const labels = points.length <= 5
      ? points
      : [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]];
    for (const point of labels) {
      const label = numberLabel(point.value) + " " + unit;
      const labelWidth = measureText(label, 7, fonts);
      const x = Math.max(left, Math.min(right - labelWidth, point.x - labelWidth / 2));
      drawMixed(page, label, x, point.y + 7, 7, fonts, BLUE);
    }

    drawMixed(page, dateLabel(series[0].date), left, bottom - 13, 7, fonts, MUTED);
    const lastLabel = dateLabel(series[series.length - 1].date);
    drawMixed(page, lastLabel, right - measureText(lastLabel, 7, fonts), bottom - 13, 7, fonts, MUTED);
    cursorY = bottom - 25;
    const first = series[0];
    const last = series[series.length - 1];
    drawParagraph(
      "Первое: " + numberLabel(first.value) + " " + unit + " (" + dateLabel(first.date) +
      ") · Последнее: " + numberLabel(last.value) + " " + unit + " (" + dateLabel(last.date) +
      ") · Измерений: " + series.length,
      { size: 7.5, color: TEXT, gap: 3 }
    );
    drawParagraph("Каждая точка соответствует отдельному сохранённому значению. Отсутствующие измерения не интерполируются; точки не соединяются.", {
      size: 7.2, color: MUTED, gap: 5
    });
  }

  function drawWeightChart(series) {
    drawMetricPointsChart("Динамика веса", series, "кг");
  }

  function drawSleepChart(series) {
    drawMetricPointsChart("Продолжительность сна", series, "ч");
  }

  function drawMoodDistribution(items) {
    ensureSpace(items.length ? 95 : 45);
    drawSectionHeading("Распределение настроения · шкала 1–5", { size: 11.5 });
    const total = items.reduce((sum, item) => sum + item.count, 0);
    if (!total) {
      drawParagraph("Нет сохранённых оценок настроения за выбранный период.", { color: MUTED, size: 8.5 });
      return;
    }
    const labelWidth = 58;
    const barWidth = CONTENT_WIDTH - labelWidth - 72;
    const maxCount = Math.max(1, ...items.map(item => item.count));
    for (const item of items) {
      ensureSpace(20);
      drawMixed(page, item.mood + " / 5", MARGIN, cursorY - 9, 8, fonts, TEXT);
      const width = barWidth * item.count / maxCount;
      page.drawRectangle({
        x: MARGIN + labelWidth,
        y: cursorY - 12,
        width: Math.max(item.count ? 1 : 0, width),
        height: 8,
        color: NAVY
      });
      drawMixed(page, String(item.count), MARGIN + labelWidth + barWidth + 8, cursorY - 9, 8, fonts, MUTED);
      cursorY -= 19;
    }
    drawParagraph("Количество оценок: " + total + ". Представлено распределение сохранённых значений, не медицинская интерпретация.", {
      size: 7.2, color: MUTED, gap: 5
    });
  }

  function drawActivityChart(items) {
    ensureSpace(items.length ? 85 : 45);
    drawSectionHeading("Количество записей по периодам", { size: 11.5 });
    if (!items.length) {
      drawParagraph("Нет записей для группировки по периодам.", { color: MUTED, size: 8.5 });
      return;
    }
    const maxCount = Math.max(1, ...items.map(item => item.totalEvents));
    const labelWidth = 92;
    const barWidth = CONTENT_WIDTH - labelWidth - 88;
    for (const item of items) {
      ensureSpace(24);
      const period = dateLabel(item.from) + "–" + dateLabel(item.to);
      drawMixed(page, period, MARGIN, cursorY - 9, 7.2, fonts, TEXT);
      const width = barWidth * item.totalEvents / maxCount;
      if (width > 0) {
        page.drawRectangle({
          x: MARGIN + labelWidth,
          y: cursorY - 12,
          width,
          height: 8,
          color: BLUE
        });
      }
      const summary = String(item.totalEvents) + " · И " + item.injectionRecords +
        " · Д " + item.diaryRecords + " · НЯ " + item.adverseEvents;
      drawMixed(page, summary, MARGIN + labelWidth + barWidth + 7, cursorY - 9, 6.7, fonts, MUTED);
      cursorY -= 22;
    }
    drawParagraph("И — записи инъекций; Д — записи дневника; НЯ — количество эффектов в выполненных инъекциях и симптомов дневника за период. Исходные формулировки остаются раздельными в разделе Adverse Events. Периоды отсчитываются от начала отчёта; это счётчик записей, а не оценка регулярности или причинной связи.", {
      size: 7.1, color: MUTED, gap: 5
    });
  }

  function drawNoteGroup(title, entries) {
    ensureSpace(75);
    drawSectionHeading(title, { size: 11.5 });
    if (!entries.length) {
      drawParagraph("Нет сохранённых записей.", { size: 8.5, color: MUTED, gap: 5 });
      return;
    }
    const rows = entries.map(entry => [
      entry.date,
      entry.id || "—",
      entry.text
    ]);
    drawTable(["Дата", "ID записи", "Исходный текст"], rows, [88, 92, 325], 7.5, 2);
  }

  function drawFooter() {
    const allPages = pdf.getPages();
    allPages.forEach((item, index) => {
      item.drawLine({
        start: { x: MARGIN, y: 34 },
        end: { x: PAGE_WIDTH - MARGIN, y: 34 },
        thickness: 0.55,
        color: RULE
      });
      drawMixed(item, "PEPTIDE TRACKER", MARGIN, 21, 6.5, fonts, NAVY);
      const disclaimer = "Сформировано на основании данных, сохранённых пользователем. Документ не является медицинским заключением.";
      drawMixed(item, disclaimer, MARGIN + 105, 21, 5.7, fonts, MUTED);
      const pageLabel = "Страница " + (index + 1) + " из " + allPages.length;
      drawMixed(item, pageLabel, PAGE_WIDTH - MARGIN - measureText(pageLabel, 6.5, fonts), 21, 6.5, fonts, NAVY);
    });
  }

  // 01 — Clinical Summary.
  addPage();
  drawMixed(page, "PEPTIDE TRACKER", MARGIN, cursorY - 8, 8, fonts, NAVY);
  const reportLabel = "CLINICAL REPORT 2.1";
  drawMixed(page, reportLabel, PAGE_WIDTH - MARGIN - measureText(reportLabel, 7, fonts), cursorY - 8, 7, fonts, BLUE);
  cursorY -= 23;
  drawMixed(page, "Отчёт о наблюдениях", MARGIN, cursorY - 23, 24, fonts, NAVY);
  const generated = formatTimestamp(report.period.generatedAt, report.period.timezone);
  const generatedWidth = measureText(generated, 7.5, fonts);
  drawMixed(page, generated, PAGE_WIDTH - MARGIN - generatedWidth, cursorY - 17, 7.5, fonts, MUTED);
  cursorY -= 34;
  drawParagraph("Период наблюдения: " + dateLabel(report.period.from) + " — " + dateLabel(report.period.to), {
    size: 9, color: TEXT, gap: 2
  });
  drawParagraph("Часовой пояс: " + report.period.timezone, { size: 8, color: MUTED, gap: 10 });

  drawSectionHeading("01. Clinical Summary");
  const injectionStats = report.stage1.injections;
  const hasInjectionData = Array.isArray(report.injections) && report.injections.length > 0;
  const done = injectionStats ? injectionStats.done : null;
  const missed = injectionStats ? (Number(injectionStats.skipped || 0) + Number(injectionStats.overdue || 0)) : null;
  const adherence = report.adherence == null ? null : report.adherence * 100;
  const weightDelta = report.weight ? report.weight.delta : null;
  const avgSleep = report.sleep ? report.sleep.avgHours : null;
  const adverseCount = report.dataCompleteness.adverseEventRecords;
  drawKpiGrid([
    { label: "Выполнено инъекций", value: hasInjectionData ? String(done == null ? 0 : done) : "Нет данных" },
    { label: "Пропущено / просрочено", value: hasInjectionData ? String(missed == null ? 0 : missed) : "Нет данных" },
    { label: "Приверженность плану", value: valueOrNoData(adherence, "%") },
    { label: "Изменение веса", value: weightDelta == null ? "Нет данных" : (weightDelta > 0 ? "+" : "") + numberLabel(weightDelta) + " кг" },
    { label: "Средняя продолжительность сна", value: valueOrNoData(avgSleep, " ч") },
    { label: "Записанные adverse events", value: adverseCount ? String(adverseCount) : "Нет записей" }
  ]);

  const moodTotal = report.moodDistribution.reduce((sum, item) => sum + item.count, 0);
  const moodSummary = moodTotal
    ? report.moodDistribution.filter(item => item.count).map(item => item.mood + "/5: " + item.count).join(" · ")
    : "Нет записей";
  drawParagraph("Записей инъекций: " + report.injections.length +
    " · Записей дневника: " + report.diary.length +
    " · Событий временной шкалы: " + report.timeline.length, { size: 8.2, gap: 2 });
  drawParagraph("Распределение настроения (шкала 1–5): " + moodSummary, { size: 8.2, gap: 2 });
  drawParagraph("Показатели и события отражают сохранённые записи за выбранный период; документ не подтверждает полноту регистрации всех произошедших событий.", {
    size: 7.2, color: MUTED, gap: 3
  });

  // 02 — Data Completeness. Keep the section with its first table rows.
  ensureSpace(300);
  drawSectionHeading("02. Data Completeness");
  const completeness = report.dataCompleteness;
  const invalidCount = report.stage1.dataQuality.invalidRecords.injections.length +
    report.stage1.dataQuality.invalidRecords.diary.length;
  const completenessRows = [
    ["Дней в выбранном периоде", String(completeness.periodDays)],
    ["Дней с одной или несколькими записями", String(completeness.daysWithEntries)],
    ["Дней без записей", String(completeness.daysWithoutEntries)],
    ["Записей инъекций", String(completeness.injectionRecords)],
    ["Записей дневника", String(completeness.diaryRecords)],
    ["Измерений веса", String(completeness.weightMeasurements)],
    ["Записей сна", String(completeness.sleepRecords)],
    ["Оценок настроения", String(completeness.moodRecords)],
    ["Эффектов в записях инъекций", String(completeness.injectionEffectRecords)],
    ["Симптомов дневника", String(completeness.diarySymptomRecords)],
    ["Заметок дневника", String(completeness.diaryNoteRecords)],
    ["Некорректных записей, исключённых проверкой", String(invalidCount)]
  ];
  drawTable(["Показатель полноты", "Количество"], completenessRows, [330, 175], 7.8);
  if (completeness.missingCategories.length) {
    drawParagraph("Категории без записей за выбранный период:", { size: 8, color: BLUE, gap: 2 });
    drawParagraph(completeness.missingCategories.map(item => "• " + item.label + " (" + item.source + ")").join("\n"), {
      size: 7.5, color: TEXT, gap: 3
    });
  } else {
    drawParagraph("В каждой перечисленной категории есть хотя бы одна запись.", { size: 7.5, color: MUTED, gap: 3 });
  }
  drawParagraph("Отсутствие записи не означает, что событие или измерение не происходили. Непредставленные значения не трактуются как нормальные показатели.", {
    size: 7.5, color: MUTED, gap: 7
  });

  // 03 — Clinical Timeline.
  ensureSpace(120);
  drawSectionHeading("03. Clinical Timeline");
  drawParagraph("Хронология объединяет самостоятельные события из исходных записей. Для дневника время не сохраняется и поэтому не указывается. ID и источник приведены для поиска исходной записи.", {
    size: 7.4, color: MUTED, gap: 5
  });
  const timelineRows = report.timeline.map(item => [
    dateLabel(item.localDate) + "\n" + (item.displayTime || "Время не указано"),
    item.sourceRecordId || "—",
    item.eventLabel,
    item.title + (item.text && item.text !== item.title ? "\n" + item.text : "") +
      (item.severity == null ? "" : "\nВыраженность в записи: " + item.severity + " / 5")
  ]);
  if (timelineRows.length) {
    drawTable(
      ["Дата / время", "ID записи", "Тип события", "Сохранённые сведения"],
      timelineRows,
      [82, 72, 105, 246],
      7.1,
      3
    );
  } else {
    drawParagraph("За выбранный период нет подходящих записей для хронологии.", { color: MUTED });
  }

  // 04 — Injection History.
  ensureSpace(110);
  drawSectionHeading("04. Injection History");
  drawParagraph("Доза показана в том виде, в котором она сохранена в записи. Поле route берётся из карточки вещества и не подтверждает отдельно фактически использованный способ введения.", {
    size: 7.4, color: MUTED, gap: 5
  });
  const statusLabels = { done: "Выполнено", skipped: "Пропущено", overdue: "Просрочено", upcoming: "Запланировано" };
  const injectionRows = report.injections.map(item => [
    formatTimestamp(item.datetimeISO, report.period.timezone),
    item.name,
    item.doseLabel === "—" ? "Не указано" : item.doseLabel,
    item.route ? "По карточке: " + String(item.route) : "Не указано",
    item.site ? siteLabel(item.site) : "Не указано",
    statusLabels[item.status] || String(item.status || "Не указан")
  ]);
  if (injectionRows.length) {
    drawTable(
      ["Дата и время", "Вещество", "Сохранённая доза", "Путь (карточка)", "Место", "Статус"],
      injectionRows,
      [91, 94, 78, 91, 72, 79],
      7.0,
      5
    );
  } else {
    drawParagraph("Нет записей инъекций за выбранный период.", { color: MUTED });
  }

  const injectionNotes = report.injections
    .filter(item => typeof item.note === "string" && item.note.trim())
    .map(item => ({
      date: formatTimestamp(item.datetimeISO, report.period.timezone),
      id: item.id == null ? "injection-index-" + item.sourceIndex : String(item.id),
      text: item.note
    }));
  drawNoteGroup("Комментарии к записям инъекций", injectionNotes);

  // 05 — Body Metrics and 06 — Sleep & Wellbeing.
  ensureSpace(150);
  drawSectionHeading("05. Body Metrics");
  drawWeightChart(report.weightSeries);
  drawSectionHeading("06. Sleep & Wellbeing");
  drawSleepChart(report.sleepSeries);
  drawMoodDistribution(report.moodDistribution);
  drawActivityChart(report.activityByWeek);

  // 07 — Adverse Events.
  ensureSpace(75);
  drawSectionHeading("07. Adverse Events");
  drawParagraph("Источники показаны раздельно. Совпадение по дате не связывает симптом дневника с конкретной инъекцией и не устанавливает причинную связь.", {
    size: 7.4, color: MUTED, gap: 5
  });
  ensureSpace(95);
  drawSectionHeading("Эффекты, сохранённые в выполненных инъекциях", { size: 10.5 });
  const injectionEffectRows = report.injectionAdverseEvents.map(item => [
    dateLabel(item.localDate) + "\n" + (item.displayTime || "Время не указано"),
    item.sourceRecordId,
    item.text
  ]);
  if (injectionEffectRows.length) {
    drawTable(["Дата / время", "ID инъекции", "Исходное описание"], injectionEffectRows, [100, 100, 305], 7.4, 2);
  } else {
    drawParagraph("Нет записанных эффектов в выполненных инъекциях.", { size: 8, color: MUTED });
  }

  ensureSpace(95);
  drawSectionHeading("Симптомы, сохранённые в дневнике", { size: 10.5 });
  const diarySymptomRows = report.diarySymptoms.map(item => [
    dateLabel(item.localDate),
    item.sourceRecordId,
    item.text,
    item.severity == null ? "Не указано" : String(item.severity) + " / 5"
  ]);
  if (diarySymptomRows.length) {
    drawTable(["Дата", "ID дневника", "Исходное описание", "Выраженность"], diarySymptomRows, [72, 92, 260, 81], 7.4, 2);
  } else {
    drawParagraph("Нет записанных симптомов дневника.", { size: 8, color: MUTED });
  }

  // 08 — Diary & Notes.
  ensureSpace(90);
  drawSectionHeading("08. Diary & Notes");
  const diaryRows = report.diary.map(item => [
    dateLabel(item.date),
    item.id == null ? "diary-index-" + item.sourceIndex : String(item.id),
    item.weight == null || item.weight === "" ? "—" : numberLabel(item.weight) + " кг",
    item.sleep == null || item.sleep === "" ? "—" : numberLabel(item.sleep) + " ч",
    moodLabel(item.mood),
    item.symptom || "—",
    item.symptomSeverity == null || item.symptomSeverity === "" ? "—" : String(item.symptomSeverity) + " / 5"
  ]);
  if (diaryRows.length) {
    drawTable(
      ["Дата", "ID записи", "Вес", "Сон", "Настроение", "Симптом (оригинал)", "Оценка"],
      diaryRows,
      [54, 80, 48, 48, 66, 155, 54],
      6.9,
      5
    );
  } else {
    drawParagraph("Нет дневниковых записей за выбранный период.", { color: MUTED });
  }
  const diaryNotes = report.diaryNotes.map(item => ({
    date: dateLabel(item.localDate),
    id: item.sourceRecordId,
    text: item.text
  }));
  drawNoteGroup("Дополнительные заметки дневника", diaryNotes);

  // The physician's writing area is always the final page.
  addPage();
  drawSectionHeading("Комментарии врача", { size: 15 });
  drawParagraph("Дата консультации: ______________________________________________", { size: 9, gap: 18 });
  drawMixed(page, "Дополнительные замечания", MARGIN, cursorY - 10, 9, fonts, BLUE);
  cursorY -= 24;
  const writingTop = cursorY;
  const writingBottom = FOOTER_LIMIT + 10;
  page.drawRectangle({
    x: MARGIN, y: writingBottom,
    width: CONTENT_WIDTH, height: writingTop - writingBottom,
    borderColor: RULE, borderWidth: 0.7
  });
  for (let y = writingTop - 25; y > writingBottom + 8; y -= 25) {
    page.drawLine({
      start: { x: MARGIN + 10, y },
      end: { x: PAGE_WIDTH - MARGIN - 10, y },
      thickness: 0.35,
      color: ACCENT
    });
  }

  drawFooter();
  const bytes = await pdf.save();
  return { bytes, report };
}

export { prepareDoctorReportData };
