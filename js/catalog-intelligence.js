(function (root) {
  'use strict';
  function normalize(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9а-я]+/gi, ' ').trim().replace(/\s+/g, ' ');
  }
  function sourceCount(item, evidence) {
    const urls = new Set();
    const add = value => { if (typeof value === 'string' && /^https:\/\//i.test(value)) urls.add(value); };
    (Array.isArray(item && item.sources) ? item.sources : []).forEach(source => add(source && source.url));
    add(item && item.sourceUrl);
    const human = item && item.pkDetails && item.pkDetails.human;
    add(human && human.sourceUrl);
    return Math.max(urls.size, Number(evidence && evidence.sourceCount) || 0);
  }
  function completeness(item, evidence, hasHumanPK) {
    const human = item && item.pkDetails && item.pkDetails.human || {};
    const checks = [
      ['name', 'Название', !!(item && item.name)],
      ['classification', 'Классификация', !!(item && item.catalogType)],
      ['status', 'Статус', !!(item && item.catalogStatus)],
      ['target', 'Мишень', !!(item && item.target)],
      ['mechanism', 'Механизм действия', !!(item && item.mechanism)],
      ['regulatory', 'Регуляторный контекст', !!(item && item.regulatoryStatus)],
      ['pk', 'Запись о PK', !!(human.status || human.halfLifeText || (item && item.pkDetails && item.pkDetails.nonclinical && item.pkDetails.nonclinical.length))],
      ['research', 'Научная сводка', !!(evidence && evidence.available)],
      ['sources', 'Источники', sourceCount(item, evidence) > 0]
    ];
    const completed = checks.filter(check => check[2]).length;
    return {
      score: Math.round(completed / checks.length * 100), completed, total: checks.length,
      missing: checks.filter(check => !check[2]).map(check => check[1]),
      hasHumanPK: !!hasHumanPK, sourceCount: sourceCount(item, evidence)
    };
  }
  function sharedValues(left, right, key) {
    const a = Array.isArray(left && left[key]) ? left[key] : [];
    const b = new Set((Array.isArray(right && right[key]) ? right[key] : []).map(normalize).filter(Boolean));
    return a.map(normalize).filter(value => value && b.has(value));
  }
  function related(item, items) {
    if (!item || !Array.isArray(items)) return [];
    const target = normalize(item.target), mechanism = normalize(item.mechanism), actionClass = normalize(item.actionClass);
    const result = [];
    items.forEach(candidate => {
      if (!candidate || candidate.id === item.id) return;
      const links = [];
      const itemContainsCandidate = Array.isArray(item.componentIds) && item.componentIds.includes(candidate.id);
      const candidateContainsItem = Array.isArray(candidate.componentIds) && candidate.componentIds.includes(item.id);
      const sharesComponent = sharedValues(item, candidate, 'componentIds').length > 0;
      if (itemContainsCandidate) links.push({ type: 'component', label: 'Содержит компонент', weight: 4 });
      else if (candidateContainsItem) links.push({ type: 'component', label: 'Входит в состав', weight: 4 });
      else if (sharesComponent) links.push({ type: 'component', label: 'Общий компонент', weight: 4 });
      if (target && target === normalize(candidate.target)) links.push({ type: 'target', label: 'Общая мишень', weight: 3 });
      if (mechanism && mechanism === normalize(candidate.mechanism)) links.push({ type: 'mechanism', label: 'Общий механизм', weight: 2 });
      if (actionClass && actionClass === normalize(candidate.actionClass)) links.push({ type: 'class', label: 'Общий класс действия', weight: 1 });
      if (!links.length) return;
      links.sort((a, b) => b.weight - a.weight);
      result.push({ id: candidate.id, name: candidate.name || candidate.id, relation: links[0].label,
        relationType: links[0].type, relationTypes: links.map(link => link.type),
        shared: links.map(link => link.label), weight: links[0].weight });
    });
    return result.sort((a, b) => b.weight - a.weight || String(a.name).localeCompare(String(b.name), 'ru'));
  }
  function matches(item, filters, evidence, hasHumanPK) {
    const options = filters || {};
    const profile = completeness(item, evidence, hasHumanPK);
    if (options.evidenceGrade && options.evidenceGrade !== 'all' && (!evidence || evidence.evidenceGrade !== options.evidenceGrade)) return false;
    if (options.humanPk === 'yes' && !hasHumanPK) return false;
    if (options.humanPk === 'no' && hasHumanPK) return false;
    if (options.sources === 'yes' && profile.sourceCount === 0) return false;
    if (options.sources === 'no' && profile.sourceCount > 0) return false;
    if (options.profile === 'complete' && profile.score < 70) return false;
    if (options.profile === 'incomplete' && profile.score >= 70) return false;
    return true;
  }
  root.PT_CATALOG_INTELLIGENCE = Object.freeze({ normalize, sourceCount, completeness, related, matches });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PT_CATALOG_INTELLIGENCE;
})(typeof window !== 'undefined' ? window : globalThis);
