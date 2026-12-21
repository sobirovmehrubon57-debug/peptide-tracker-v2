(function (global) {
  'use strict';
  const structures = global.PEPTIDE_STRUCTURES;
  if (!structures) throw new Error('PEPTIDE_STRUCTURES must load before Catalog2D');
  const PUBCHEM_CID_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/';
  const PUBCHEM_SID_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/substance/sid/';
  const STRUCTURE_NOTE = 'Источник: PubChem. Не отражает конформацию молекулы в растворе, состав конкретного продукта или биологическую активность.';
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function isPeptide(item) {
    return Boolean(item && typeof item.id === 'string' && Object.prototype.hasOwnProperty.call(structures,item.id));
  }
  function getStructure(item) {
    if (!isPeptide(item)) return null;
    const r=structures[item.id];
    return {cid:r.cid,sid:r.sid,wikipediaFile:r.wikipediaFile,fallbackUrl:r.fallbackUrl,source:r.source,verified:r.verified,note:r.note};
  }
  function imageUrl(item) {
    if (!item || typeof item!=='object') throw new TypeError('A structure record is required');
    if (item.source==='pubchem-cid' && Number.isSafeInteger(item.cid) && item.cid>0) return PUBCHEM_CID_BASE+item.cid+'/PNG';
    if (item.source==='pubchem-sid' && Number.isSafeInteger(item.sid) && item.sid>0) return PUBCHEM_SID_BASE+item.sid+'/PNG';
    if (item.source==='wikimedia' && typeof item.wikipediaFile==='string' && item.wikipediaFile.startsWith('https://upload.wikimedia.org/')) return item.wikipediaFile;
    throw new TypeError('A verified supported structure source is required');
  }
  function handleImageError(image) {
    if (!image || !image.parentNode) return;
    const backup=image.getAttribute('data-fallback-src');
    if (backup && image.getAttribute('data-fallback-attempted')!=='true') {
      image.setAttribute('data-fallback-attempted','true');
      image.src=backup;
      return;
    }
    const p=document.createElement('p');
    p.className='catalog-2d-empty';
    p.textContent='Структура временно недоступна';
    image.replaceWith(p);
  }
  function render(item) {
    if (!isPeptide(item)) return '';
    const r=structures[item.id], title='<h3 class="catalog-2d-title">2D-структура</h3>';
    const fallback=r.note || 'Структура не указана';
    const valid=(r.source==='pubchem-cid' && Number.isSafeInteger(r.cid) && r.cid>0) ||
      (r.source==='pubchem-sid' && Number.isSafeInteger(r.sid) && r.sid>0) ||
      (r.source==='wikimedia' && typeof r.wikipediaFile==='string' && r.wikipediaFile.startsWith('https://upload.wikimedia.org/'));
    if (r.verified===true && valid) {
      const url=escapeHtml(imageUrl(r)), name=escapeHtml(r.name);
      const backup=r.fallbackUrl && r.fallbackUrl.startsWith('https://upload.wikimedia.org/') ? ' data-fallback-src="'+escapeHtml(r.fallbackUrl)+'"' : '';
      const note=r.note ? '<p class="catalog-2d-note">'+escapeHtml(r.note)+'</p>' : '<p class="catalog-2d-note">'+STRUCTURE_NOTE+'</p>';
      return '<section class="catalog-2d" data-structure-id="'+escapeHtml(item.id)+'">'+title+
        '<img src="'+url+'"'+backup+' loading="lazy" referrerpolicy="no-referrer" alt="2D-структура: '+name+'" onerror="Catalog2D.handleImageError(this)">'+note+'</section>';
    }
    return '<section class="catalog-2d catalog-2d-fallback" data-structure-id="'+escapeHtml(item.id)+'">'+title+
      '<p class="catalog-2d-empty">'+escapeHtml(fallback)+'</p></section>';
  }
  global.Catalog2D=Object.freeze({isPeptide,getStructure,imageUrl,render,handleImageError});
})(window);
