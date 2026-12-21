(function (global) {
  'use strict';

  const structures = global.PEPTIDE_STRUCTURES;
  if (!structures) throw new Error('PEPTIDE_STRUCTURES must load before Catalog2D');

  const PUBCHEM_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/';
  const STRUCTURE_NOTE = 'Источник: PubChem. Не отражает конформацию молекулы в растворе, состав конкретного продукта или биологическую активность.';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function isPeptide(item) {
    return Boolean(item && typeof item.id === 'string' && Object.prototype.hasOwnProperty.call(structures, item.id));
  }

  function getStructure(item) {
    if (!isPeptide(item)) return null;
    const record = structures[item.id];
    return { cid: record.cid, verified: record.verified };
  }

  function imageUrl(cid) {
    if (!Number.isSafeInteger(cid) || cid <= 0) throw new TypeError('A positive PubChem CID is required');
    return PUBCHEM_BASE + cid + '/PNG?record_type=2d';
  }

  function handleImageError(image) {
    if (!image || !image.parentNode) return;
    const fallback = document.createElement('p');
    fallback.className = 'catalog-2d-empty';
    fallback.textContent = 'Структура временно недоступна';
    image.replaceWith(fallback);
  }

  function render(item) {
    if (!isPeptide(item)) return '';
    const record = structures[item.id];
    const title = '<h3 class="catalog-2d-title">2D-структура</h3>';
    if (record.verified === true && Number.isSafeInteger(record.cid) && record.cid > 0) {
      const name = escapeHtml(record.name);
      return '<section class="catalog-2d" data-structure-id="' + escapeHtml(item.id) + '">' +
        title +
        '<img src="' + imageUrl(record.cid) + '" loading="lazy" referrerpolicy="no-referrer" alt="2D-структура: ' + name + '" onerror="Catalog2D.handleImageError(this)">' +
        '<p class="catalog-2d-note">' + escapeHtml(STRUCTURE_NOTE) + '</p>' +
        '</section>';
    }
    return '<section class="catalog-2d catalog-2d-fallback" data-structure-id="' + escapeHtml(item.id) + '">' +
      title + '<p class="catalog-2d-empty">Структура не указана</p>' +
      '</section>';
  }

  global.Catalog2D = Object.freeze({ isPeptide, getStructure, imageUrl, render, handleImageError });
})(window);
