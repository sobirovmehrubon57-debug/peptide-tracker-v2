(function (root) {
  'use strict';

  const FAVORITES_KEY = 'pt_catalog_favorites_v1';
  const RECENT_KEY = 'pt_catalog_recent_v1';
  const INJECTION_RECENT_KEY = 'pt_injection_picker_recent_v1';
  const FONT_KEY = 'pt_accessible_font_v1';

  const transliteration = Object.freeze({
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z',
    'и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r',
    'с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh',
    'щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'
  });

  function normalize(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[а-я]/g, ch => transliteration[ch] || ch)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function editDistance(a, b) {
    if (a === b) return 0;
    if (!a) return b.length;
    if (!b) return a.length;
    if (Math.abs(a.length - b.length) > 2) return 3;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    let curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
        if (curr[j] < rowMin) rowMin = curr[j];
      }
      if (rowMin > 2) return 3;
      const swap = prev; prev = curr; curr = swap;
    }
    return prev[b.length];
  }

  function tokenMatches(token, words) {
    for (const word of words) {
      if (!word) continue;
      if (word === token) return true;
      // Do not let one- or two-character words in metadata match the start of a long query.
      // Prefix/substring matching is useful for real partial terms, but only from 4 characters.
      if (token.length >= 4 && word.length >= 4 &&
          (word.includes(token) || token.startsWith(word) || word.startsWith(token))) return true;
      if (token.length < 5 || word.length < 5) continue;
      const threshold = token.length >= 7 && word.length >= 7 ? 2 : 1;
      if (editDistance(token, word) <= threshold) return true;
    }
    return false;
  }

  function searchScore(item, query) {
    const q = normalize(query);
    if (!q) return 1;
    const tokens = q.split(' ').filter(Boolean);
    const catalog = root.PT_CATALOG || {};
    const focusLabels = (Array.isArray(item && item.focusAreas) ? item.focusAreas : [])
      .map(area => {
        const labels = catalog.FOCUS_AREA_LABELS || catalog.FOCUS_LABELS;
        return labels && labels[area] ? labels[area] : area;
      });
    const typeLabel = item && item.catalogType
      ? (catalog.CATALOG_TYPE_LABELS && catalog.CATALOG_TYPE_LABELS[item.catalogType]) ||
        (typeof catalog.catalogTypeLabel === 'function' ? catalog.catalogTypeLabel(item.catalogType) : '')
      : '';
    const searchable = [
      item && item.name,
      item && item.aliases,
      item && item.synonyms,
      item && item.searchTerms,
      item && item.commonNames,
      item && item.abbreviations,
      item && item.target,
      item && item.mechanism,
      item && item.regulatoryStatus,
      item && item.catalogType,
      typeLabel,
      item && item.catalogStatus,
      item && item.brandNames,
      item && item.focusAreas,
      focusLabels,
      item && item.actionClass,
      item && item.componentIds,
      item && item.compositionNote,
      item && item.catalogNote,
      item && item.chemicalName,
      item && item.molecularFormula,
      item && item.molecularWeight,
      item && item.casNumber,
      item && item.inchikey,
      item && item.smiles,
      item && item.canonicalSmiles,
      item && item.developmentCode,
      item && item.subclass,
      item && item.subclasses,
      item && item.family,
      item && item.moleculeFamily,
      item && item.relatedNames,
      item && item.mechanismClass
    ].flat().filter(Boolean).join(' ');
    const normalized = normalize(searchable);
    const words = normalized.split(' ');
    // Also match compact forms when punctuation or spaces were omitted:
    // BPC157 ↔ BPC-157, GHKCU ↔ GHK-Cu, MOTSc ↔ MOTS-c.
    const compactQuery = q.replace(/\s+/g, '');
    const compactText = normalized.replace(/\s+/g, '');
    const compactMatch = compactQuery.length >= 4 && compactText.includes(compactQuery);
    const actionClassLabelExact = normalize(item && item.actionClassLabel) === q;
    if (!tokens.every(token => tokenMatches(token, words)) && !compactMatch && !actionClassLabelExact) return 0;

    const name = normalize(item && item.name);
    const aliases = normalize(item && item.aliases);
    let score = 10;
    if (name === q) score += 120;
    else if (name.startsWith(q)) score += 60;
    if (aliases.split(' ').some(alias => alias === q)) score += 35;
    if (compactMatch) score += 30;
    if (tokens.some(token => name.split(' ').some(word => word.startsWith(token)))) score += 20;
    return score;
  }

  function safeStorage(storage) {
    if (storage) return storage;
    try { return root.localStorage || null; } catch (error) { return null; }
  }

  function readIds(storage, key, limit) {
    storage = safeStorage(storage);
    try {
      const raw = storage && storage.getItem(key);
      const data = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(data)) return [];
      const unique = [...new Set(data.filter(x => typeof x === 'string' && x.length > 0))];
      return Number.isFinite(limit) ? unique.slice(0, limit) : unique;
    } catch (error) {
      return [];
    }
  }

  function writeIds(storage, key, ids) {
    storage = safeStorage(storage);
    try {
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(ids));
      return true;
    } catch (error) {
      return false;
    }
  }

  function getFavorites(storage) {
    return readIds(safeStorage(storage), FAVORITES_KEY);
  }

  function toggleFavorite(id, storage) {
    const target = safeStorage(storage);
    const ids = readIds(target, FAVORITES_KEY);
    const exists = ids.includes(id);
    const next = exists ? ids.filter(x => x !== id) : [id].concat(ids);
    return { ok: writeIds(target, FAVORITES_KEY, next), favorite: !exists, ids: next };
  }

  function getRecent(storage, limit = 5) {
    return readIds(safeStorage(storage), RECENT_KEY, limit);
  }

  function addRecent(id, storage, limit = 5) {
    const target = safeStorage(storage);
    const next = [id].concat(readIds(target, RECENT_KEY).filter(x => x !== id)).slice(0, limit);
    return writeIds(target, RECENT_KEY, next);
  }

  // Injection-picker recents are separate from recently opened catalogue cards.
  function getInjectionRecent(storage, limit = 5) {
    return readIds(safeStorage(storage), INJECTION_RECENT_KEY, limit);
  }

  function addInjectionRecent(id, storage, limit = 5) {
    const target = safeStorage(storage);
    const next = [id].concat(readIds(target, INJECTION_RECENT_KEY).filter(x => x !== id)).slice(0, limit);
    return writeIds(target, INJECTION_RECENT_KEY, next);
  }

  function resolveCompound(items, raw) {
    let value = String(raw == null ? '' : raw).trim();
    if (!value) return null;
    const match = value.match(/^compound(?:[=:_-])(.+)$/i);
    if (match) value = match[1];
    try { value = decodeURIComponent(value); } catch (error) {}
    const key = normalize(value);
    const slug = key.replace(/\s+/g, '-');
    const exact = (items || []).find(item => {
      const names = [item.id, item.name, ...(item.aliases || []), ...(item.brandNames || [])];
      return names.some(name => normalize(name) === key || normalize(name).replace(/\s+/g, '-') === slug);
    });
    if (exact) return exact.id;
    // URL fragments also accept a unique id prefix, e.g. ?compound=d30.
    const byId = (items || []).find(item => item.id === value);
    return byId ? byId.id : null;
  }

  function setLargeText(enabled, storage) {
    try {
      const target = safeStorage(storage);
      if (!target) return false;
      target.setItem(FONT_KEY, enabled ? '1' : '0');
      return true;
    } catch (error) {
      return false;
    }
  }

  function getLargeText(storage) {
    try {
      const target = safeStorage(storage);
      return !!target && target.getItem(FONT_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  root.PT_CATALOG_UX = Object.freeze({
    normalize,
    editDistance,
    searchScore,
    getFavorites,
    toggleFavorite,
    getRecent,
    addRecent,
    getInjectionRecent,
    addInjectionRecent,
    resolveCompound,
    setLargeText,
    getLargeText
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.PT_CATALOG_UX;
  }
})(typeof window !== 'undefined' ? window : globalThis);
