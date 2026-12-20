(function (root) {
  'use strict';
  function normalize(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е')
      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-z0-9а-я]+/gi, ' ').trim().replace(/\\s+/g, ' ');
  }
  const TARGET_ALIASES = Object.freeze({
    'glp 1 receptor': 'glp 1r',
    'glp 1r': 'glp 1r',
    'gip receptor': 'gipr',
    'gip r': 'gipr',
    'glucagon receptor': 'gcgr',
    'igf 1 receptor': 'igf1r',
    'igf 1r': 'igf1r'
  });
  function targetParts(value) {
    const source = String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е')
      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').trim();
    if (!source) return [];
    const expanded = source.replace(/\\bfgfr\\s*1\\s*[-–—]\\s*4\\b/gi, 'FGFR1, FGFR2, FGFR3, FGFR4')
      .replace(/\\s*\\((?:glp\\s*[- ]?1r|gcgr|gipr|igf\\s*[- ]?1r)\\)/gi, '');
    return expanded.split(/\\s*(?:,|;|\\/|\\band\\b|\\bи\\b)\\s*/i)
      .map(part => normalize(part.replace(/[()]/g, ' ')))
      .filter(Boolean);
  }
  function canonicalTargets(value) {
    const raw = targetParts(value);
    const canonical = raw.map(part => TARGET_ALIASES[part] || part);
    return { raw: Array.from(new Set(raw)).sort(), values: Array.from(new Set(canonical)).sort() };
  }
  function targetMatch(left, right) {
    const a = canonicalTargets(left), b = canonicalTargets(right);
    if (!a.values.length || !b.values.length) return null;
    const same = a.values.length === b.values.length && a.values.every((value, index) => value === b.values[index]);
    if (same) {
      const rawSame = a.raw.length === b.raw.length && a.raw.every((value, index) => value === b.raw[index]);
      return rawSame ? 0 : 1;
    }
    const aBases = new Set(a.values.map(value => value.replace(/\\s+селективный$/, '').replace(/\\s+selective$/, '')));
    const bBases = new Set(b.values.map(value => value.replace(/\\s+селективный$/, '').replace(/\\s+selective$/, '')));
    return Array.from(aBases).some(value => bBases.has(value)) ? 2 : null;
  }
  function sourceCount(item, evidence) {
    const urls = new Set();
    const add = value => { if (typeof value === 'string' && /^https:\\/\\//i.test(value)) urls.add(value); };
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
    const mechanism = normalize(item.mechanism), actionClass = normalize(item.actionClass);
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
      const matchQuality = targetMatch(item.target, candidate.target);
      if (matchQuality !== null) links.push({ type: 'target', label: 'Общая мишень', weight: 3, matchQuality });
      if (mechanism && mechanism === normalize(candidate.mechanism)) links.push({ type: 'mechanism', label: 'Общий механизм', weight: 2 });
      if (actionClass && actionClass === normalize(candidate.actionClass)) links.push({ type: 'class', label: 'Общий класс действия', weight: 1 });
      if (!links.length) return;
      links.sort((a, b) => b.weight - a.weight ||
        (a.type === 'target' ? a.matchQuality : 99) - (b.type === 'target' ? b.matchQuality : 99));
      const primary = links[0];
      result.push({ id: candidate.id, name: candidate.name || candidate.id, relation: primary.label,
        relationType: primary.type, relationTypes: links.map(link => link.type),
        shared: links.map(link => link.label), weight: primary.weight,
        matchQuality: primary.type === 'target' ? primary.matchQuality : null });
    });
    return result.sort((a, b) => b.weight - a.weight ||
      (a.weight === 3 ? (a.matchQuality ?? 99) - (b.matchQuality ?? 99) : 0) ||
      String(a.name).localeCompare(String(b.name), 'ru'));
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
  root.PT_CATALOG_INTELLIGENCE = Object.freeze({ normalize, sourceCount, completeness, related, matches, targetMatch });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PT_CATALOG_INTELLIGENCE;
})(typeof window !== 'undefined' ? window : globalThis);
