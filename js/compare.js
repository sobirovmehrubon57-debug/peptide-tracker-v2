(function (root) {
  'use strict';

  const TYPE_LABELS = Object.freeze({
    peptide: 'Пептид / белок',
    small_molecule: 'Малая молекула',
    hormone: 'Гормон / другое'
  });
  const STATUS_LABELS = Object.freeze({
    approved: 'Одобрено для отдельных показаний',
    clinical: 'Клиническое исследование',
    preclinical: 'Доклинические данные',
    research: 'Исследовательское / ограниченные данные'
  });
  const EVIDENCE_LABELS = Object.freeze({
    label: 'Официальная инструкция',
    human_study: 'Опубликованное исследование у людей',
    preclinical: 'Только доклинические источники',
    unverified: 'Человеческие PK не подтверждены',
    not_used: 'Человеческая PK не используется'
  });

  function clean(value, fallback) {
    return value == null || value === '' ? (fallback || '—') : String(value);
  }

  function typeLabel(item) {
    return TYPE_LABELS[item && item.catalogType] || clean(item && item.catalogType, 'Не указан');
  }

  function statusLabel(item) {
    return STATUS_LABELS[item && item.catalogStatus] || clean(item && item.catalogStatus, 'Не проверен');
  }

  function evidenceLabel(item) {
    const human = item && item.pkDetails && item.pkDetails.human;
    if (human && human.confidenceLabel) return human.confidenceLabel;
    return EVIDENCE_LABELS[item && item.pkEvidence] || 'Не проверено';
  }

  function normalized(value) {
    return clean(value).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function field(key, label, getValue, getSource) {
    return { key, label, getValue, getSource: getSource || (() => null) };
  }

  function rows(left, right) {
    if (!left || !right) return [];
    const source = item => {
      const human = item.pkDetails && item.pkDetails.human || {};
      const url = human.sourceUrl || item.sourceUrl || '';
      if (!/^https:\/\//.test(url)) return null;
      return { url, label: human.sourceLabel || item.sourceLabel || 'Источник PK' };
    };
    const definitions = [
      field('class', 'Класс', typeLabel),
      field('status', 'Статус разработки', statusLabel),
      field('regulatoryStatus', 'Регуляторный / исследовательский статус', item => clean(item.regulatoryStatus)),
      field('target', 'Мишень', item => clean(item.target, 'Не указана')),
      field('mechanism', 'Механизм действия', item => clean(item.mechanism, 'Не подтверждён / не указан')),
      field('route', 'Изученная форма / путь', item => {
        const human = item.pkDetails && item.pkDetails.human || {};
        return clean(human.route || item.route, 'Не указан');
      }),
      field('humanT12', 'Человеческий t½', item => {
        const human = item.pkDetails && item.pkDetails.human || {};
        return clean(human.halfLifeText, 'Не установлен');
      }, source),
      field('pkEvidence', 'Основание PK-данных', evidenceLabel, source),
      field('pkNote', 'Ограничения интерпретации', item => {
        const details = item.pkDetails || {}, human = details.human || {};
        return clean(human.note || details.evidenceNote, 'Дополнительные ограничения не указаны');
      })
    ];

    return definitions.map(definition => {
      const leftValue = definition.getValue(left), rightValue = definition.getValue(right);
      return {
        key: definition.key,
        label: definition.label,
        left: { value: leftValue, source: definition.getSource(left) },
        right: { value: rightValue, source: definition.getSource(right) },
        different: normalized(leftValue) !== normalized(rightValue)
      };
    });
  }

  function toggleSelection(selected, id, maxItems) {
    const limit = Number.isInteger(maxItems) && maxItems > 0 ? maxItems : 2;
    const current = Array.isArray(selected) ? [...new Set(selected.filter(x => typeof x === 'string' && x))] : [];
    if (typeof id !== 'string' || !id) return { selected: current, changed: false, limitReached: false };
    if (current.includes(id)) {
      return { selected: current.filter(item => item !== id), changed: true, limitReached: false };
    }
    if (current.length >= limit) return { selected: current, changed: false, limitReached: true };
    return { selected: [...current, id], changed: true, limitReached: false };
  }

  root.PT_COMPARE = Object.freeze({ rows, toggleSelection, typeLabel, statusLabel, evidenceLabel });
})(window);
