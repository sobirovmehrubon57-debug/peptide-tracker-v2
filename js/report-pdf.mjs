import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import ptSansCyrillic from "@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff";
import ptSansCyrillicExt from "@fontsource/pt-sans/files/pt-sans-cyrillic-ext-400-normal.woff";
import ptSansLatin from "@fontsource/pt-sans/files/pt-sans-latin-400-normal.woff";
import ptSansLatinExt from "@fontsource/pt-sans/files/pt-sans-latin-ext-400-normal.woff";
import { prepareDoctorReportData } from "./report-data.mjs";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TEXT = rgb(0.12, 0.15, 0.18);
const MUTED = rgb(0.38, 0.42, 0.46);
const RULE = rgb(0.78, 0.81, 0.84);
const LIGHT = rgb(0.93, 0.94, 0.95);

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

export async function generateDoctorReportPdf(input, options) {
  const report = prepareDoctorReportData(input, options);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Медицинский отчёт — Peptide Tracker");
  pdf.setSubject("Сводка и журнал за выбранный период");
  pdf.setCreator("Peptide Tracker");
  const fonts = await loadFonts(pdf);
  let page;
  let cursorY;

  function addPage() {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    cursorY = PAGE_HEIGHT - MARGIN;
  }

  function ensureSpace(height) {
    if (cursorY - height < MARGIN + 18) addPage();
  }

  function drawParagraph(value, options = {}) {
    const size = options.size || 9;
    const lineHeight = options.lineHeight || size * 1.45;
    const gap = options.gap == null ? 3 : options.gap;
    const color = options.color || TEXT;
    const maxWidth = options.width || CONTENT_WIDTH;
    const lines = wrapText(value, maxWidth, size, fonts);
    for (const line of lines) {
      ensureSpace(lineHeight);
      drawMixed(page, line, MARGIN, cursorY - size, size, fonts, color);
      cursorY -= lineHeight;
    }
    cursorY -= gap;
  }

  function heading(value, size = 12) {
    ensureSpace(26);
    drawMixed(page, value, MARGIN, cursorY - size, size, fonts, TEXT);
    cursorY -= size + 8;
    page.drawLine({
      start: { x: MARGIN, y: cursorY + 3 },
      end: { x: PAGE_WIDTH - MARGIN, y: cursorY + 3 },
      thickness: 0.6,
      color: RULE
    });
    cursorY -= 8;
  }

  function drawTable(headers, rows, widths, size = 8) {
    const lineHeight = size * 1.35;
    const maxLinesPerRow = 40;
    const wrapCells = cells => cells.map((cell, index) =>
      wrapText(cell, widths[index] - 10, size, fonts)
    );
    const rowHeight = wrapped => Math.max(17, ...wrapped.map(lines => lines.length * lineHeight + 8));
    const renderRow = (wrapped, isHeader = false) => {
      const height = rowHeight(wrapped);
      if (isHeader) {
        page.drawRectangle({
          x: MARGIN, y: cursorY - height + 1,
          width: CONTENT_WIDTH, height: height - 1,
          color: LIGHT
        });
      }
      let x = MARGIN;
      for (let index = 0; index < wrapped.length; index += 1) {
        let y = cursorY - 5 - size;
        for (const line of wrapped[index]) {
          drawMixed(page, line, x + 5, y, size, fonts, isHeader ? TEXT : MUTED);
          y -= lineHeight;
        }
        x += widths[index];
      }
      page.drawLine({
        start: { x: MARGIN, y: cursorY - height },
        end: { x: PAGE_WIDTH - MARGIN, y: cursorY - height },
        thickness: 0.45,
        color: RULE
      });
      cursorY -= height;
    };
    const headerCells = headers ? wrapCells(headers) : null;
    const drawHeader = () => {
      if (!headerCells) return;
      const height = rowHeight(headerCells);
      if (cursorY - height < MARGIN + 18) addPage();
      renderRow(headerCells, true);
    };
    if (headerCells) drawHeader();
    for (const row of rows) {
      const wrapped = wrapCells(row.map(value => cleanText(value)));
      const maxLines = Math.max(1, ...wrapped.map(lines => lines.length));
      for (let offset = 0; offset < maxLines; offset += maxLinesPerRow) {
        const chunk = wrapped.map(lines => lines.slice(offset, offset + maxLinesPerRow));
        const height = rowHeight(chunk);
        if (cursorY - height < MARGIN + 18) {
          addPage();
          if (headerCells) renderRow(headerCells, true);
        }
        renderRow(chunk, false);
      }
    }
    cursorY -= 8;
  }

  function drawChart(title, series, unit) {
    if (!series.length) return;
    heading(title, 11);
    if (series.length < 2) {
      drawParagraph("Недостаточно точек для построения графика. Записей: " + series.length + ".", { color: MUTED });
      return;
    }
    const chartHeight = 86;
    ensureSpace(chartHeight + 28);
    const left = MARGIN + 8;
    const right = PAGE_WIDTH - MARGIN - 8;
    const top = cursorY - 5;
    const bottom = top - chartHeight;
    const values = series.map(item => Number(item.value)).filter(Number.isFinite);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const range = maxValue - minValue || Math.max(1, Math.abs(maxValue) * 0.08);
    page.drawLine({ start: { x: left, y: bottom }, end: { x: right, y: bottom }, thickness: 0.7, color: RULE });
    page.drawLine({ start: { x: left, y: bottom }, end: { x: left, y: top }, thickness: 0.7, color: RULE });
    const points = series.map((item, index) => ({
      x: left + (series.length === 1 ? 0 : index / (series.length - 1)) * (right - left),
      y: bottom + 8 + ((Number(item.value) - minValue) / range) * (chartHeight - 24)
    }));
    for (let index = 1; index < points.length; index += 1) {
      page.drawLine({
        start: points[index - 1], end: points[index],
        thickness: 1.4, color: MUTED
      });
    }
    for (const point of points) {
      page.drawCircle({ x: point.x, y: point.y, size: 2.2, color: TEXT });
    }
    drawMixed(page, numberLabel(maxValue) + " " + unit, left, top - 8, 7, fonts, MUTED);
    drawMixed(page, dateLabel(series[0].date), left, bottom - 13, 7, fonts, MUTED);
    const lastLabel = dateLabel(series[series.length - 1].date);
    const labelWidth = measureText(lastLabel, 7, fonts);
    drawMixed(page, lastLabel, right - labelWidth, bottom - 13, 7, fonts, MUTED);
    cursorY = bottom - 25;
  }

  addPage();
  drawMixed(page, "Peptide Tracker — медицинский отчёт", MARGIN, cursorY - 19, 19, fonts, TEXT);
  cursorY -= 28;
  drawParagraph("Период: " + dateLabel(report.period.from) + " — " + dateLabel(report.period.to), { size: 10, gap: 1 });
  drawParagraph("Часовой пояс: " + report.period.timezone + " · Сформирован: " + formatTimestamp(report.period.generatedAt, report.period.timezone), { size: 8, color: MUTED, gap: 8 });

  heading("Сводка");
  const injectionStats = report.stage1.injections || {};
  const planned = Number(injectionStats.planned) || 0;
  const done = Number(injectionStats.done) || 0;
  const missed = (Number(injectionStats.skipped) || 0) + (Number(injectionStats.overdue) || 0);
  drawParagraph("Инъекции: выполнено " + done + " из " + planned + " наступивших записей · пропущено / просрочено " + missed +
    " · будущие записи не включены в знаменатель.", { size: 9 });
  drawParagraph("Приверженность: " + (report.adherence == null ? "—" : numberLabel(report.adherence * 100) + "%"), { size: 9 });
  drawParagraph("Вес: " + (report.weight ? numberLabel(report.weight.start) + " → " + numberLabel(report.weight.end) +
    " кг · изменение " + (report.weight.delta > 0 ? "+" : "") + numberLabel(report.weight.delta) + " кг · " + report.weightSeries.length + " записей" : "нет записей"), { size: 9 });
  drawParagraph("Сон: " + (report.sleep ? numberLabel(report.sleep.avgHours) + " ч в среднем · " + report.sleepSeries.length + " ночей с записью" : "нет записей"), { size: 9 });

  heading("Инъекции по препаратам");
  drawTable(
    ["Препарат", "Доза", "План", "Сделано", "Пропущено"],
    (report.medications.length ? report.medications.map(item => [item.name, item.dose, item.planned, item.done, item.missed]) : [["Нет записей за период", "—", 0, 0, 0]]),
    [190, 85, 55, 75, 110],
    8
  );

  heading("Настроение · распределение записей");
  drawTable(
    ["Оценка", "Количество записей"],
    report.moodDistribution.map(item => [String(item.mood) + " из 5", item.count]),
    [400, 115],
    8
  );

  heading("Побочные эффекты · точные формулировки");
  drawTable(
    ["Формулировка", "Количество"],
    (report.effects.length ? report.effects.map(item => [item.name, item.count]) : [["Нет отмеченных побочных эффектов", 0]]),
    [400, 115],
    8
  );

  drawChart("Вес по дневнику", report.weightSeries, "кг");
  if (report.sleepSeries.length >= 5) drawChart("Сон по дневнику", report.sleepSeries, "ч");

  addPage();
  heading("Журнал по календарным дням");
  drawParagraph("Настроение из дневника и побочные эффекты из записей инъекций объединены по календарной дате в часовом поясе пользователя.", { size: 8, color: MUTED, gap: 8 });
  const statusLabels = { done: "выполнено", skipped: "пропущено", overdue: "просрочено", upcoming: "запланировано" };
  const journalRows = report.days.map(day => {
    const medications = day.injections.map(item =>
      item.name + " · " + item.doseLabel + " (" + (statusLabels[item.status] || item.status) + ")"
    ).join("; ") || "—";
    const weight = day.weightValues.length ? day.weightValues.map(value => numberLabel(value) + " кг").join("; ") : "—";
    const sleep = day.sleepValues.length ? day.sleepValues.map(value => numberLabel(value) + " ч").join("; ") : "—";
    const mood = day.moodValues.length ? day.moodValues.join(", ") + " / 5" : "—";
    const effectText = day.effects.length ? day.effects.join("; ") : "—";
    const noteText = day.notes.length ? "Заметка: " + day.notes.join("; ") : "";
    return [
      dateLabel(day.date),
      medications,
      weight,
      sleep,
      mood,
      [effectText === "—" ? "" : effectText, noteText].filter(Boolean).join("\n") || "—"
    ];
  });
  if (journalRows.length) {
    drawTable(
      ["Дата", "Препарат / доза", "Вес", "Сон", "Настроение", "Побочные эффекты / заметки"],
      journalRows,
      [52, 126, 54, 46, 60, 177],
      7.2
    );
  } else {
    drawParagraph("За выбранный период записей дневника, инъекций и побочных эффектов нет.", { color: MUTED });
  }

  heading("Комментарии врача");
  ensureSpace(88);
  page.drawRectangle({
    x: MARGIN, y: cursorY - 76,
    width: CONTENT_WIDTH, height: 76,
    borderColor: RULE, borderWidth: 0.8
  });
  cursorY -= 88;

  const allPages = pdf.getPages();
  allPages.forEach((item, index) => {
    const footer = "Peptide Tracker · " + (index + 1) + " / " + allPages.length;
    const width = measureText(footer, 7, fonts);
    drawMixed(item, footer, PAGE_WIDTH - MARGIN - width, 18, 7, fonts, MUTED);
  });

  const bytes = await pdf.save();
  return { bytes, report };
}

export { prepareDoctorReportData };
