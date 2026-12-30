
'use strict';

// Catalogue data is isolated in its own closure to prevent browser global lexical collisions.
const { DEFAULT_PEPTIDES, DEFAULT_COMPOUNDS, LEGACY_CATALOG_META, PK_VERIFIED_ON, ACTION_CLASSES, FOCUS_AREA_LABELS, catalogTypeLabel, mergeCatalogDefaults, hasValidatedHumanPK } = window.PT_CATALOG;
const CatalogEducation = window.PT_CATALOG_EDUCATION;
if (!CatalogEducation) throw new Error('Catalogue education module did not load');
const Catalog2D = window.Catalog2D;
if (!Catalog2D) throw new Error('Catalogue 2D module did not load');
const PKModel = window.PT_PK_MODEL;
if (!PKModel) throw new Error('PK model module did not load');
const HistoricalEntry = window.PT_HISTORICAL_ENTRY;
if (!HistoricalEntry) throw new Error('Historical entry module did not load');
const ScheduleBuilder = window.PT_SCHEDULE_BUILDER;
if (!ScheduleBuilder) throw new Error('Schedule builder module did not load');
const DEVICE_INVENTORY = window.PT_DEVICE_INVENTORY;
if (!DEVICE_INVENTORY) throw new Error('Device inventory module did not load');
const CatalogUX = window.PT_CATALOG_UX;
if (!CatalogUX) throw new Error('Catalog enhancement module did not load');
const CompareUX = window.PT_COMPARE;
if (!CompareUX) throw new Error('Comparison module did not load');
const CatalogIntelligence = window.PT_CATALOG_INTELLIGENCE;
if (!CatalogIntelligence) throw new Error('Catalogue intelligence module did not load');
const BackupValidation = window.PT_BACKUP_VALIDATION;
if (!BackupValidation) throw new Error('Backup validation module did not load');
const DiaryJournal = window.PT_DIARY_JOURNAL;
if (!DiaryJournal) throw new Error('Diary journal module did not load');
const RemoteErasure = window.PT_REMOTE_ERASURE;
if (!RemoteErasure) throw new Error('Remote erasure helper did not load');

const SyncDiagnostics = window.PT_SYNC_DIAGNOSTICS;
if (!SyncDiagnostics) throw new Error('Sync diagnostics module did not load');

const LocalStateStorage = window.PT_LOCAL_STATE_STORAGE;
if (!LocalStateStorage) throw new Error('Local state storage module did not load');

/* ================= Поиск и метаданные каталога ================= */
function normalizeCatalogText(value){ return CatalogUX.normalize(value); }
function catalogSearchScore(item, query){ return CatalogUX.searchScore(item, query); }
function applyCatalogMetadata(item){
  const meta = LEGACY_CATALOG_META[item.id] || {};
  Object.keys(meta).forEach(k => { if (item[k] == null) item[k] = Array.isArray(meta[k]) ? meta[k].slice() : meta[k]; });
  if (!item.catalogType) item.catalogType = 'peptide';
  if (!item.catalogStatus) item.catalogStatus = 'research';
  if (!item.route) item.route = 'other';
  if (!Array.isArray(item.aliases)) item.aliases = [];
  if (!item.pkEvidence) item.pkEvidence = 'unverified';
  if (item.catalogVisible == null) item.catalogVisible = true;
  if (!item.pkDetails) item.pkDetails = {human:{status:'not_established',halfLifeText:'Нет проверенных человеческих PK-значений.'},nonclinical:[]};
  item.doseDefault = false;
  return item;
}
function pickerFormKind(item){
  if (!item) return 'other';
  const route=String(item.route||'').toLowerCase().trim().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
  if (!route) return 'other';

  // Route metadata may contain explanatory PK prose (for example, "human studies
  // included IV exposure"). Only explicit route labels should change the form UI.
  const routeLabel=route.split(/[;|]/,1)[0].trim();
  if (['oral','by mouth','per os','po'].includes(routeLabel)) return 'oral';

  const parts=routeLabel.split(/\s*(?:\/|,|\bor\b)\s*/).filter(Boolean);
  const injectableRoutes=new Set([
    'subcutaneous','subcutaneous injection','sc',
    'intramuscular','intramuscular injection','im',
    'intravenous','intravenous injection','iv',
    'intradermal','intradermal injection','id',
    'injection','injectable'
  ]);
  if (parts.length && parts.every(part=>injectableRoutes.has(part.replace(/\s*\((?:sc|im|iv|id)\)$/,'').trim())))
    return 'injectable';
  return 'other';
}
function pickerFormLabel(item){
  const kind=pickerFormKind(item);
  return kind==='oral'?'Приём внутрь':kind==='injectable'?'Инъекция':'Другой путь';
}
function canScheduleCompound(item){
  // Tracking eligibility is independent from scientific or regulatory status.
  return !!item;
}
function catalogDevelopmentLabel(item){
  const status=String(item&&item.catalogStatus||'').toLowerCase();
  const labels={
    approved:'одобрен для отдельных показаний',
    clinical:'клиническая стадия разработки',
    preclinical:'доклиническая стадия',
    research:'исследовательский статус',
    jurisdiction_dependent:'регистрация зависит от страны, формы и показания',
    regulatory_review:'регуляторное рассмотрение; маркетинговое одобрение ещё не подтверждено',
    topical:'косметический ингредиент / наружное применение',
    complex:'смесь / комплекс'
  };
  return labels[status]||'статус разработки не указан';
}
function configureAdministrationForm(item){
  const kind=pickerFormKind(item), oral=kind==='oral', injectable=kind==='injectable';
  $('#injTitle').textContent = editingId ? 'Редактировать запись' :
    (oral ? 'Добавить приём препарата' : injectable ? 'Добавить инъекцию' : 'Добавить запись');
  $('#f-date-label').textContent = oral ? 'Дата и время приёма' : injectable ? 'Дата и время введения' : 'Дата и время события';
  $('#f-site-fields').style.display = injectable ? 'block' : 'none';
  $('#f-stock-fields').style.display = injectable ? 'block' : 'none';
  $('#f-oral-fields').hidden = !oral;
  $('#f-dose-stepper').classList.toggle('dose-stepper-active',injectable);
  $('#f-dose-stepper').querySelectorAll('[data-dose-step]').forEach(button=>{button.hidden=!injectable;});
  $('#f-syringe-fields').hidden = !injectable;
  $('#f-dose-label').textContent = oral ? 'Доза по упаковке / назначению' : 'Доза';
  $('#btnCourse').textContent = '📅 Создать расписание';
  $('#btnCourse').style.display = !editingId && !!item ? 'flex' : 'none';
  refreshOralDosageUI();
}
function refreshOralDosageUI(){
  const item=byId(peptides,$('#f-pep').value);
  const oral=pickerFormKind(item)==='oral';
  const form=$('#f-oral-form').value;
  const solid=oral&&(form==='tablet'||form==='capsule');
  $('#f-oral-fields').hidden=!oral;
  $('#f-oral-solid-fields').hidden=!solid;
  $('#f-oral-liquid-note').hidden=!(oral&&form==='liquid');
  const mlOption=$('#f-unit').querySelector('option[value="мл"]');
  if(mlOption)mlOption.hidden=!oral;
  if(!oral&&$('#f-unit').value==='мл'){setUnit('мг');$('#f-dose').value='';}
  $('#f-standard-dose').hidden=solid;
  const count=Number($('#f-oral-count').value), strength=Number($('#f-oral-strength').value);
  const preview=$('#f-oral-dose-preview');
  if(solid&&count>0&&strength>0&&Number.isFinite(count*strength)){
    const unit=$('#f-oral-strength-unit').value;
    preview.textContent='Итого по введённым значениям: '+formatDoseNumber(count*strength)+' '+unit+
      ' ('+formatDoseNumber(count)+' '+(form==='tablet'?'табл.':'капс.')+' × '+formatDoseNumber(strength)+' '+unit+').';
  } else if(solid){
    preview.textContent='Укажите количество и содержание в одной таблетке или капсуле.';
  }
}
function formatDoseNumber(value){
  return Number(value).toLocaleString('ru-RU',{maximumFractionDigits:6});
}
function readDoseDetails(){
  const item=byId(peptides,$('#f-pep').value);
  const oral=pickerFormKind(item)==='oral';
  if(oral){
    const dosageForm=$('#f-oral-form').value;
    if(!dosageForm)return {error:'Укажите форму препарата по упаковке.'};
    if(dosageForm==='tablet'||dosageForm==='capsule'){
      const quantity=Number(String($('#f-oral-count').value).replace(',','.'));
      const strength=Number(String($('#f-oral-strength').value).replace(',','.'));
      const strengthUnit=$('#f-oral-strength-unit').value;
      if(!(quantity>0)||!(strength>0)||!Number.isFinite(quantity*strength))
        return {error:'Укажите количество таблеток/капсул и содержание действующего вещества в одной штуке.'};
      return {dose:quantity*strength,unit:strengthUnit,dosageForm,quantity,strength,strengthUnit};
    }
    const dose=Number($('#f-dose').value);
    if(!(dose>0)||!Number.isFinite(dose))return {error:'Укажите принятую дозу по упаковке или назначению.'};
    return {dose,unit:$('#f-unit').value,dosageForm,quantity:null,strength:null,strengthUnit:null};
  }
  const dose=Number($('#f-dose').value);
  if(!(dose>0)||!Number.isFinite(dose))return {error:'Доза должна быть больше нуля.'};
  return {dose,unit:$('#f-unit').value,dosageForm:null,quantity:null,strength:null,strengthUnit:null};
}
function syringeTypeLabel(type){
  const labels={
    'u100-03ml':'U-100 · 0,3 мл',
    'u100-05ml':'U-100 · 0,5 мл',
    'u100-1ml':'U-100 · 1,0 мл',
    'u40-1ml':'U-40 · 1,0 мл'
  };
  return labels[type]||'';
}
function recordedDoseLabel(record){
  if(record&&['tablet','capsule'].includes(record.dosageForm)&&Number(record.quantity)>0&&Number(record.strength)>0){
    return formatDoseNumber(record.quantity)+' '+(record.dosageForm==='tablet'?'табл.':'капс.')+
      ' × '+formatDoseNumber(record.strength)+' '+esc(record.strengthUnit||record.unit)+
      ' · итого '+formatDoseNumber(record.dose)+' '+esc(record.unit);
  }
  return formatDoseNumber(Number(record.dose)||0)+' '+esc(record.unit||'');
}
/* ================= Расчёт остаточного эквивалента =================
   Это не концентрация плазмы. Сумма доз в эквиваленте мг, умноженная на
   экспоненциальное снижение по проверенному терминальному t1/2.
   Записи pending/skipped и неподдерживаемые единицы не включаются. */
function doseToMg(dose, unit){
  const n = Number(dose);
  if (!(n > 0) || !Number.isFinite(n)) return null;
  const u = normalizeCatalogText(unit);
  if (u === 'мг' || u === 'mg') return n;
  if (u === 'мкг' || u === 'mkg' || u === 'µg' || u === 'ug' || u === 'mcg') return n / 1000;
  if (u === 'г' || u === 'g') return n * 1000;
  return null;
}
function hasScalarHumanPK(item){
 if(!hasValidatedHumanPK(item)||!Number.isFinite(Number(item.halfLifeHours))||Number(item.halfLifeHours)<=0)return false;
 const human=item.pkDetails&&item.pkDetails.human||{};
 if(Array.isArray(item.halfLifeRangeHours)&&item.halfLifeRangeHours.length===2)return false;
 const reportedRange=PKModel.parseTmaxText(human.halfLifeText);
 return !(reportedRange&&reportedRange[0]<reportedRange[1]);
}
function calculateResidualMg(item, records, timestamp){
  if (!hasScalarHumanPK(item)) return { value: null, ignoredUnits: 0, eligible: false };
  const halfLife = Number(item.halfLifeHours);
  const lag = Number(item.absorptionLagHours) > 0 ? Number(item.absorptionLagHours) : 0;
  let value = 0, ignoredUnits = 0;
  (Array.isArray(records) ? records : []).forEach(record => {
    if (!record || record.peptideId !== item.id || record.status !== 'done') return;
    const t0 = new Date(record.datetimeISO).getTime();
    if (!Number.isFinite(t0) || t0 > timestamp) return;
    const mass = doseToMg(record.dose, record.unit);
    if (mass == null) { ignoredUnits++; return; }
    const elapsedHours = (timestamp - t0) / HOUR - lag;
    if (elapsedHours < 0) return;
    value += mass * Math.pow(0.5, elapsedHours / halfLife);
  });
  return { value, ignoredUnits, eligible: true };
}

/* ================= Telegram ================= */
const telegramWebApp = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const isTG = !!(telegramWebApp && telegramWebApp.initData);
const TG = telegramWebApp;
document.documentElement.classList.toggle('standalone-browser', !isTG);
function syncAppViewport(){
 const root = document.documentElement;
 const layoutHeight = Math.max(1, Number(window.innerHeight) || 1);
 const visibleHeight = window.visualViewport && Number(window.visualViewport.height);
 const active = document.activeElement;
 const isEditable = !!(active && (
   active.tagName === 'TEXTAREA' ||
   (active.tagName === 'INPUT' && !['button','submit','reset','checkbox','radio','range','color','file','image'].includes(String(active.type || '').toLowerCase())) ||
   active.isContentEditable === true
 ));
 // Only let the visual viewport resize the app shell when a software keyboard
 // is likely open. Browser chrome collapsing/expanding must not resize the shell
 // while the user scrolls the content.
 const keyboardOpen = isEditable && visibleHeight > 0 && visibleHeight < layoutHeight - 120;
 root.classList.toggle('keyboard-open', keyboardOpen);
 if (isTG) {
   const stableHeight = Number(TG.viewportStableHeight) || Number(TG.viewportHeight) || layoutHeight;
   const currentHeight = Number(TG.viewportHeight) || stableHeight;
   const height = keyboardOpen ? Math.min(currentHeight, visibleHeight) : stableHeight;
   root.style.setProperty('--app-height', Math.max(1, Math.round(height)) + 'px');
   return;
 }
 if (keyboardOpen) {
   root.style.setProperty('--app-height', Math.max(1, Math.round(visibleHeight)) + 'px');
 } else {
   // Standalone/browser mode uses CSS 100dvh so dynamic browser chrome and
   // safe-area changes are handled by the browser without JS-driven reflow.
   root.style.removeProperty('--app-height');
 }
}
if (isTG) {
 TG.ready();TG.expand();
}
syncAppViewport();
if (TG && TG.onEvent) TG.onEvent('viewportChanged', syncAppViewport);
if (window.visualViewport) window.visualViewport.addEventListener('resize', syncAppViewport);
window.addEventListener('orientationchange', syncAppViewport);
window.addEventListener('focusin', () => window.requestAnimationFrame(syncAppViewport));

// Применяем полную палитру Telegram и синхронизируем нативные элементы.
function applyTheme(){
  const t = (TG && TG.themeParams) || {};
  const root = document.documentElement;
  const s = root.style;
  const scheme = TG && (TG.colorScheme === 'light' || TG.colorScheme === 'dark')
    ? TG.colorScheme
    : 'dark';
  root.classList.toggle('theme-light', scheme === 'light');
  root.classList.toggle('theme-dark', scheme !== 'light');
  s.colorScheme = scheme;
  s.setProperty('--bg', t.bg_color || '#0f1115');
  s.setProperty('--panel', t.secondary_bg_color || '#171a20');
  s.setProperty('--panel2', t.section_bg_color || t.bg_color || '#1e222a');
  s.setProperty('--text', t.text_color || '#e9ecf1');
  s.setProperty('--muted', t.hint_color || '#8b93a1');
  s.setProperty('--accent', t.link_color || t.button_color || '#4da3ff');
  s.setProperty('--tg-button', t.button_color || t.link_color || '#4da3ff');
  s.setProperty('--tg-button-text', t.button_text_color || '#ffffff');
  s.setProperty('--tg-secondary-text', t.subtitle_text_color || t.hint_color || '#8b93a1');
  s.setProperty('--tg-section-bg', t.section_bg_color || t.secondary_bg_color || '#171a20');
  s.setProperty('--tg-destructive-text', t.destructive_text_color || '#e45b5b');

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta && t.bg_color) themeMeta.setAttribute('content', t.bg_color);
  if (TG && typeof TG.setHeaderColor === 'function') {
    try { TG.setHeaderColor('bg_color'); } catch (error) { /* Older Telegram clients may not support this value. */ }
  }
  if (TG && typeof TG.setBackgroundColor === 'function') {
    try { TG.setBackgroundColor('bg_color'); } catch (error) { /* Optional Telegram WebApp capability. */ }
  }
}
applyTheme();
if (TG && TG.onEvent) TG.onEvent('themeChanged', applyTheme);

// Бейдж покажем после загрузки настроек (renderBadge)

// Приветствие по имени из initDataUnsafe
const userName = TG && TG.initDataUnsafe && TG.initDataUnsafe.user ? TG.initDataUnsafe.user.first_name : null;
if (userName) document.getElementById('greeting').textContent = 'Привет, ' + userName + '!';

/* ================= Хранилище ================= */
const LS = { p:'pt_peptides', i:'pt_injections', s:'pt_settings', v:'pt_vials', c:'pt_courses', t:'pt_templates', d:'pt_diary' };
function load(key, def){
  return LocalStateStorage.load(localStorage, key, def);
}
let peptides, injections, settings, vials = [], courses = [], templates = [], diary = []; // заполняются в разделе «Запуск» после DEFAULT_PEPTIDES
function persistLocalState(){
  return LocalStateStorage.saveSnapshot(localStorage, {
    // Standard catalogue records are rebuilt from the shipped catalogue at startup.
    // Persist only custom records to avoid duplicating the full catalogue in storage.
    peptides: peptides.filter(peptide => peptide && peptide.isCustom),
    injections, settings, vials, courses, templates, diary
  });
}
function saveAll(){
  if (!persistLocalState()) {
    toast('Не удалось сохранить изменения на устройстве. Облачная отправка отменена; освободите место в хранилище и повторите действие.');
    renderSyncDiagnostics();
    throw new Error('local_storage_write_failed');
  }
  cloudSync();
  return true;
}

/* ================= Просрочка и баннер ================= */
// Время прошло (для красного чипа) / просрочено более чем на 1 час (для баннера)
function isCoursePaused(injection){
  if (!injection || !injection.courseId) return false;
  const course = byId(courses, injection.courseId);
  return !!(course && course.paused);
}
function isPast(i){ return !isCoursePaused(i) && i.status === 'pending' && Date.now() >= new Date(i.datetimeISO).getTime(); }
function isOverdue(i){ return !isCoursePaused(i) && i.status === 'pending' && Date.now() - new Date(i.datetimeISO).getTime() > HOUR; }
function renderBanner(){
  const n = injections.filter(isOverdue).length, b = $('#overdueBanner');
  b.classList.toggle('show', n > 0);
  if (n) b.textContent = '🚨 У вас есть просроченные инъекции (' + n + ')! Нажмите, чтобы отметить';
}
// Бейдж в шапке: только если открыто вне Telegram
function renderBadge(){
  const badge = $('#badge');
  badge.classList.toggle('show', !isTG);
  if (!isTG) {
    const webAuthEnabled = window.PT_RUNTIME_CONFIG && window.PT_RUNTIME_CONFIG.webAuthEnabled === true;
    badge.textContent = window.PT_WEB_SESSION
      ? 'Веб-версия · облачная синхронизация подключена'
      : webAuthEnabled ? 'Открыто вне Telegram — подключите данные через бота' : 'Открыто вне Telegram — данные пока локальные';
  }
  const webSessionCard = document.getElementById('webSessionCard');
  if (webSessionCard) webSessionCard.hidden = isTG || !window.PT_WEB_SESSION;
}

/* ================= Утилиты ================= */
const $ = s => document.querySelector(s);
const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MIN = 60000, HOUR = 3600000;
function byId(arr, id){ return arr.find(x => x.id === id); }
function pepName(id){ const p = byId(peptides, id); return p ? p.name : '(удалён)'; }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function fmtTime(ts){ const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function fmtDT(ts){ const d = new Date(ts); const M = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  return d.getDate() + ' ' + M[d.getMonth()] + ', ' + fmtTime(ts); }
function dayKey(ts){ const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); }
function fmtDay(ts){
  const d = new Date(ts), now = new Date();
  const days = ['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
  const sameYear = d.getFullYear() === now.getFullYear();
  return (sameYear ? '' : d.getFullYear() + ', ') + d.getDate() + ' ' + ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'][d.getMonth()] + ', ' + days[d.getDay()];
}
function localDTInput(ts){ const d = new Date(ts);
  return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function toast(msg, undo){
  const t = $('#toast'); t.textContent = msg; t.style.opacity = 1; t.style.pointerEvents = 'none'; clearTimeout(t._h);
  if (undo){
    const b = document.createElement('button'); b.textContent = 'Отменить'; b.style.cssText = 'color:var(--accent); font-weight:600; margin-left:12px';
    b.onclick = () => { t.style.opacity = 0; t.style.pointerEvents = 'none'; undo(); };
    t.appendChild(b); t.style.pointerEvents = 'auto';
  }
  t._h = setTimeout(() => { t.style.opacity = 0; t.style.pointerEvents = 'none'; }, undo ? 5000 : 2500);
}
function haptic(type){ try { if (TG && TG.HapticFeedback) TG.HapticFeedback.impactOccurred(type || 'light'); } catch(e){} }

// Подтверждение: в Telegram — showPopup, вне — обычный confirm
function askConfirm(title, text, onYes, onNo){
  if (TG && TG.showPopup){
    TG.showPopup({ title, message: text, buttons:[{type:'destructive', text:'Да', id:'y'}, {type:'cancel', id:'n'}] }, r => { if (r === 'y') onYes(); else if (onNo) onNo(); });
  } else if (confirm(text)) onYes(); else if (onNo) onNo();
}

/* ================= Навигация ================= */
let adminAccessGranted = false;
const appMain = document.querySelector('main');
const mobileAppShellQuery = window.matchMedia('(max-width: 759px)');
function scrollAppContentToTop(){
  if (mobileAppShellQuery.matches && appMain) {
    appMain.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } else {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }
}
const screens = ['today','history','peptides','chart','vials','admin'];
let screenNavigationHistory = ['today'];
let currentScreen = 'today';
function syncTelegramBackButton(){
  if (!isTG || !TG.BackButton) return;
  TG.BackButton.offClick(handleTelegramBack);
  if (document.querySelector('.modal.open') || screenNavigationHistory.length > 1) {
    TG.BackButton.onClick(handleTelegramBack);
    TG.BackButton.show();
  } else {
    TG.BackButton.hide();
  }
}
function handleTelegramBack(){
  const openModalElement = document.querySelector('.modal.open');
  if (openModalElement) {
    closeTopModal();
    return;
  }
  if (screenNavigationHistory.length > 1) {
    const previous = screenNavigationHistory.pop();
    show(previous, { skipHistory: true });
    return;
  }
  syncTelegramBackButton();
}
function show(name, options){
  options = options || {};
  // The admin screen stays inaccessible until the Worker confirms this Telegram session.
  if (name === 'admin' && !adminAccessGranted) {
    $('#screen-admin').classList.remove('active');
    $('#screen-admin').hidden = true;
    return;
  }
  if (name === 'admin') $('#screen-admin').hidden = false;
  if (name !== currentScreen) {
    if (!options.skipHistory) {
      screenNavigationHistory.push(currentScreen);
      if (screenNavigationHistory.length > 20) screenNavigationHistory.shift();
    }
    currentScreen = name;
  }
  if (name !== 'chart' && chartDrawFrame){ cancelAnimationFrame(chartDrawFrame); chartDrawFrame = 0; }
  screens.forEach(s => $('#screen-' + s).classList.toggle('active', s === name));
  $('#screen-settings').classList.remove('active'); $('#screen-stats').classList.remove('active');
  const activeNavScreen = name === 'chart' ? 'history' : name;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.screen === activeNavScreen));
  document.querySelectorAll('#myInjectionTabs button, #myInjectionTabsChart button').forEach(b => b.classList.toggle('on', b.dataset.myView === name));
  if (name === 'chart') drawChart();
  if (name === 'today'){ renderToday(); renderBanner(); }
  if (name === 'history') renderHistory();
  if (name === 'vials') renderVials();
  const analyticsEvent = ANALYTICS_SCREEN_EVENTS[name];
  if (analyticsEvent) trackAnalyticsEvent(analyticsEvent);
  scrollAppContentToTop();
  syncTelegramBackButton();
}
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { overdueOnly = false; haptic('light'); show(b.dataset.screen); });
document.querySelectorAll('#myInjectionTabs button, #myInjectionTabsChart button').forEach(b => b.onclick = () => show(b.dataset.myView));

/* ================= Модалки ================= */
let lastModalTrigger = null;
let lastModalTriggerLabel = '';
let modalTriggerCandidate = null;
let modalPageScrollLock = null;
let modalTouchLastY = null;

function lockPageScrollForModal(){
  if (modalPageScrollLock) return;
  const body = document.body;
  const root = document.documentElement;
  const main = document.querySelector('main');
  modalPageScrollLock = {
    scrollX: window.scrollX || window.pageXOffset || 0,
    scrollY: window.scrollY || window.pageYOffset || 0,
    mainScrollTop: main ? main.scrollTop : 0,
    mainOverflow: main ? main.style.overflow : '',
    bodyOverflow: body.style.overflow,
    rootOverflow: root.style.overflow,
    bodyOverscroll: body.style.overscrollBehavior,
    rootOverscroll: root.style.overscrollBehavior
  };
  // Lock both the document and the app content scroller. The modal sheet remains
  // its own scroll surface and closing it restores the exact content position.
  root.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
  root.style.overscrollBehavior = 'none';
  body.style.overscrollBehavior = 'none';
  if (main) main.style.overflow = 'hidden';
}

function unlockPageScrollAfterModal(){
  if (!modalPageScrollLock) return;
  const lock = modalPageScrollLock;
  modalPageScrollLock = null;
  document.body.style.overflow = lock.bodyOverflow;
  document.documentElement.style.overflow = lock.rootOverflow;
  document.body.style.overscrollBehavior = lock.bodyOverscroll;
  document.documentElement.style.overscrollBehavior = lock.rootOverscroll;
  const main = document.querySelector('main');
  if (main) {
    main.style.overflow = lock.mainOverflow;
    main.scrollTop = lock.mainScrollTop;
  }
  // The desktop layout continues to use document scrolling; mobile scroll is
  // restored on <main> and must never move the outer page.
  if (!mobileAppShellQuery.matches) window.scrollTo(lock.scrollX, lock.scrollY);
}

// iOS WebKit can chain a touch gesture from a modal to the document even when
// overscroll-behavior is set. Allow scrolling inside any scrollable modal ancestor,
// but cancel the gesture when it would escape the modal or its scroll containers.
document.addEventListener('touchstart', event => {
  if (!document.querySelector('.modal.open') || !event.touches || !event.touches.length) {
    modalTouchLastY = null;
    return;
  }
  modalTouchLastY = event.touches[0].clientY;
}, { passive: true, capture: true });

document.addEventListener('touchmove', event => {
  const modal = document.querySelector('.modal.open');
  if (!modal || !event.touches || !event.touches.length) {
    modalTouchLastY = null;
    return;
  }
  const touchY = event.touches[0].clientY;
  const deltaY = modalTouchLastY === null ? 0 : touchY - modalTouchLastY;
  modalTouchLastY = touchY;
  if (Math.abs(deltaY) < 0.5) return;

  const target = event.target;
  const sheet = target && typeof target.closest === 'function' ? target.closest('.sheet') : null;
  if (!sheet || !modal.contains(sheet)) {
    if (event.cancelable) event.preventDefault();
    return;
  }

  let node = target;
  while (node && node !== sheet.parentElement) {
    if (node.nodeType === 1) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
        const maxScroll = node.scrollHeight - node.clientHeight;
        const canScroll = deltaY > 0 ? node.scrollTop > 1 : node.scrollTop < maxScroll - 1;
        if (canScroll) return;
      }
    }
    if (node === sheet) break;
    node = node.parentElement;
  }
  if (event.cancelable) event.preventDefault();
}, { passive: false, capture: true });

document.addEventListener('touchend', () => { modalTouchLastY = null; }, { passive: true });
document.addEventListener('click', event => {
  const target = event.target && typeof event.target.closest === 'function'
    ? event.target.closest('button, a, [role="button"]')
    : null;
  modalTriggerCandidate = target;
  window.setTimeout(() => {
    if (modalTriggerCandidate === target) modalTriggerCandidate = null;
  }, 0);
}, true);
function openModal(id, trigger){
  const modal = $('#'+id);
  if (!modal) return;
  lastModalTrigger = trigger || modalTriggerCandidate || document.activeElement;
  lastModalTriggerLabel = lastModalTrigger && lastModalTrigger.getAttribute ? (lastModalTrigger.getAttribute('aria-label') || '') : '';
  modalTriggerCandidate = null;
  if (!document.querySelector('.modal.open')) lockPageScrollForModal();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden','false');
  const sheet = modal.querySelector('.sheet');
  if (sheet) sheet.setAttribute('tabindex','-1');
  const first = modal.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
  (first || sheet || modal).focus();
  if (isTG && TG.BackButton) syncTelegramBackButton();
}
function closeModal(el){
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden','true');
  if (!document.querySelector('.modal.open')) unlockPageScrollAfterModal();
  if (el.id === 'mInj' && isTG && TG.MainButton) TG.MainButton.hide();
  if (isTG && TG.MainButton) TG.MainButton.offClick(saveInjection);
  if (isTG && TG.BackButton) syncTelegramBackButton();
  const triggerToRestore = lastModalTrigger;
  const triggerLabelToRestore = lastModalTriggerLabel;
  lastModalTrigger = null;
  lastModalTriggerLabel = '';
  const restoreFocus = () => {
    let target = triggerToRestore && triggerToRestore.isConnected && !triggerToRestore.disabled
      ? triggerToRestore : null;
    if (!target && triggerLabelToRestore){
      target = Array.from(document.querySelectorAll('button[aria-label]'))
        .find(button => button.getAttribute('aria-label') === triggerLabelToRestore && !button.disabled) || null;
    }
    if (target) target.focus({preventScroll:true});
  };
  // Restore immediately, after the next paint, and after the modal transition.
  // Some mobile/desktop WebViews can leave focus inside a just-hidden modal for a frame.
  restoreFocus();
  window.requestAnimationFrame(() => window.requestAnimationFrame(restoreFocus));
  window.setTimeout(restoreFocus, 250);
}
function closeTopModal(){ const open = document.querySelector('.modal.open'); if (open) closeModal(open); }
document.addEventListener('keydown', event => {
  const modal = document.querySelector('.modal.open');
  if (!modal) return;
  if (event.key === 'Escape'){
    event.preventDefault();
    closeModal(modal);
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
    .filter(element => element.getClientRects().length > 0);
  if (!focusable.length){ event.preventDefault(); modal.querySelector('.sheet')?.focus(); return; }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))){
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && document.activeElement === last){
    event.preventDefault(); first.focus();
  }
});
document.querySelectorAll('[data-close]').forEach(el => el.onclick = () => { const m = el.closest('.modal'); if (m) closeModal(m); });

/* ================= Инъекции ================= */
const modalInj = $('#mInj');
let editingId = null, injStatus = 'pending';
let scheduleEditingId = null, scheduleDraft = null;

// Full-catalog picker: all visible catalogue entries are available for personal recordkeeping.
let injectionPickerQuickFilter='all';
let lastInjectionPickerState=null;
function rememberInjectionPickerState(){
  lastInjectionPickerState={
    query:$('#f-search').value,
    form:$('#f-picker-form').value,
    type:$('#f-picker-type').value,
    focus:$('#f-picker-focus').value,
    quick:injectionPickerQuickFilter,
    scrollTop:$('#f-pep-results').scrollTop
  };
}
function pickerSelectionHaptic(){
  try{
    const feedback=window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.HapticFeedback;
    if(feedback&&typeof feedback.selectionChanged==='function')feedback.selectionChanged();
  }catch(error){}
}
function syncInjectionPickerQuickActions(){
  document.querySelectorAll('#f-picker-quick-actions [data-filter]').forEach(button=>{
    const active=button.dataset.filter===injectionPickerQuickFilter;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
}
const PICKER_TYPE_SHORT_LABELS = Object.freeze({
  peptide:'Пептиды',steroid:'ААС',small_molecule:'Малые молекулы',
  hormone:'Гормоны',blend:'Смеси',other:'Другое'
});
function syncInjectionPickerClassChips(){
  const selected=$('#f-picker-type').value;
  document.querySelectorAll('#f-picker-type-chips [data-value]').forEach(button=>{
    const active=button.dataset.value===selected;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
}
function updateInjectionPickerFilterSummary(){
  const form=$('#f-picker-form'),focus=$('#f-picker-focus');
  const active=[];
  if(form.value!=='all')active.push(form.options[form.selectedIndex].text);
  if(focus.value!=='all')active.push(FOCUS_AREA_LABELS[focus.value]||focus.options[focus.selectedIndex].text);
  const summary=$('#f-picker-filter-summary');
  if(summary)summary.textContent=active.length?active.join(' · '):'Форма и область применения';
  const details=$('#f-picker-advanced-filters');
  if(details)details.classList.toggle('has-active-filters',active.length>0);
}
function initInjectionPickerFilters(){
  const type=$('#f-picker-type'),focus=$('#f-picker-focus'),chips=$('#f-picker-type-chips');
  const addChip=(value,label)=>{
    const button=document.createElement('button');
    button.type='button';button.className='inj-picker-class-chip';button.dataset.value=value;
    button.setAttribute('aria-pressed',String(value==='all'));button.textContent=label;
    button.addEventListener('click',()=>{
      type.value=value;
      type.dispatchEvent(new Event('change',{bubbles:true}));
    });
    chips.appendChild(button);
  };
  addChip('all','Все');
  Object.entries(window.PT_CATALOG.CATALOG_TYPE_LABELS||{}).forEach(([value,label])=>{
    const option=document.createElement('option');option.value=value;option.textContent=label;type.appendChild(option);
    addChip(value,PICKER_TYPE_SHORT_LABELS[value]||label);
  });
  Object.entries(FOCUS_AREA_LABELS||{}).forEach(([value,label])=>{
    const option=document.createElement('option');option.value=value;option.textContent=label;focus.appendChild(option);
  });
  syncInjectionPickerClassChips();
  updateInjectionPickerFilterSummary();
}
initInjectionPickerFilters();
function renderSelectedPeptideStatus(matchCount, filter){
  const status=$('#f-pep-status');
  if(!status)return;
  const selected=byId(peptides,$('#f-pep').value);
  if(selected)status.textContent='Выбрано: '+selected.name+
    '. Личный учёт и планирование доступны. Статус каталога: '+catalogDevelopmentLabel(selected)+
    '. Приложение не подбирает дозу или схему курса.';
  else if(filter&&matchCount===0)status.textContent='Совпадений не найдено. Проверьте написание или измените фильтры.';
  else if(filter)status.textContent='Найдено: '+matchCount+'. Выберите строку ниже.';
  else status.textContent='Показано '+matchCount+' соединений каталога. Используйте поиск и фильтры, чтобы быстрее найти нужное.';
}
function refreshInjectionPeptideSearch(){
  const selectedId=$('#f-pep').value;
  const current=editingId?byId(injections,editingId):null;
  renderPepOptions($('#f-search').value,current&&current.peptideId,selectedId);
  if(!byId(peptides,$('#f-pep').value))updateSelectedPeptide();
}
function pickerResultMeta(item){
  const type=(window.PT_CATALOG.CATALOG_TYPE_LABELS||{})[item.catalogType]||item.catalogType||'Класс не указан';
  return [type,pickerFormLabel(item)].join(' · ');
}
function pickerContextMeta(item){
  const areas=(item.focusAreas||[]).map(key=>FOCUS_AREA_LABELS[key]).filter(Boolean).slice(0,2);
  return (areas.length?areas.join(' · '):'Область не указана')+' · '+catalogDevelopmentLabel(item);
}
function appendPickerHighlightedName(target,name,query){
  const text=String(name||''),tokens=String(query||'').trim().split(/\s+/).filter(token=>token.length>=2);
  if(!tokens.length){target.textContent=text;return;}
  const lower=text.toLocaleLowerCase();
  const ranges=[];
  tokens.forEach(token=>{
    const needle=token.toLocaleLowerCase();
    let from=0,index;
    while((index=lower.indexOf(needle,from))!==-1){
      ranges.push([index,index+needle.length]);from=index+needle.length;
    }
  });
  ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
  const merged=[];
  ranges.forEach(range=>{
    const last=merged[merged.length-1];
    if(last&&range[0]<=last[1])last[1]=Math.max(last[1],range[1]);
    else merged.push(range.slice());
  });
  let cursor=0;
  merged.forEach(([from,to])=>{
    if(from>cursor)target.appendChild(document.createTextNode(text.slice(cursor,from)));
    const mark=document.createElement('mark');mark.className='pep-search-match';
    mark.textContent=text.slice(from,to);target.appendChild(mark);cursor=to;
  });
  if(cursor<text.length)target.appendChild(document.createTextNode(text.slice(cursor)));
  if(!target.childNodes.length)target.textContent=text;
}
function renderPepOptions(filter, includeId, selectedId){
  const sel=$('#f-pep'),results=$('#f-pep-results');
  const query=String(filter||'').trim();
  const wanted=arguments.length>=3?String(selectedId||''):String(sel.value||'');
  const form=$('#f-picker-form').value,type=$('#f-picker-type').value,focus=$('#f-picker-focus').value;
  const favorites=CatalogUX.getFavorites(catalogStorage());
  const recent=CatalogUX.getInjectionRecent(catalogStorage(),5);
  const matches=peptides.map((p,index)=>({p,index,score:catalogSearchScore(p,query)}))
    .filter(entry=>(entry.p.catalogVisible!==false||entry.p.id===includeId)&&entry.score>0)
    .filter(entry=>form==='all'||pickerFormKind(entry.p)===form)
    .filter(entry=>type==='all'||entry.p.catalogType===type)
    .filter(entry=>focus==='all'||(Array.isArray(entry.p.focusAreas)&&entry.p.focusAreas.includes(focus)))
    .filter(entry=>injectionPickerQuickFilter==='all'||entry.p.id===wanted||entry.p.id===includeId||
      (injectionPickerQuickFilter==='favorites'&&favorites.includes(entry.p.id))||
      (injectionPickerQuickFilter==='recent'&&recent.includes(entry.p.id)))
    .sort((a,b)=>Number(favorites.includes(b.p.id))-Number(favorites.includes(a.p.id))||
      Number(recent.includes(b.p.id))-Number(recent.includes(a.p.id))||
      b.score-a.score||a.index-b.index);
  syncInjectionPickerClassChips();
  syncInjectionPickerQuickActions();
  updateInjectionPickerFilterSummary();
  const count=$('#f-picker-count');
  if(count)count.textContent='Найдено: '+matches.length;
  sel.innerHTML='';results.innerHTML='';
  matches.forEach(({p},index)=>{
    const option=document.createElement('option');option.value=p.id;option.textContent=p.name;sel.appendChild(option);
    const itemRow=document.createElement('div');itemRow.className='pep-search-result-item';
    const row=document.createElement('label');row.className='pep-search-result';
    const radio=document.createElement('input');radio.type='radio';radio.name='f-pep-choice';
    radio.id='f-pep-choice-'+index;radio.value=p.id;radio.checked=p.id===wanted;
    const copy=document.createElement('span');copy.className='pep-search-result-copy';
    const name=document.createElement('strong');name.className='pep-search-result-name';appendPickerHighlightedName(name,p.name,query);
    const meta=document.createElement('small');meta.className='pep-search-result-meta';meta.textContent=pickerResultMeta(p);
    const context=document.createElement('small');context.className='pep-search-result-context';context.textContent=pickerContextMeta(p);
    copy.appendChild(name);copy.appendChild(meta);copy.appendChild(context);
    row.htmlFor=radio.id;row.appendChild(radio);row.appendChild(copy);
    const favorite= favorites.includes(p.id);
    const favoriteButton=document.createElement('button');favoriteButton.type='button';
    favoriteButton.className='pep-search-result-favorite';
    favoriteButton.textContent=favorite?'★':'☆';
    favoriteButton.setAttribute('aria-pressed',String(favorite));
    favoriteButton.setAttribute('aria-label',(favorite?'Убрать из избранного: ':'Добавить в избранное: ')+p.name);
    favoriteButton.title=favorite?'Убрать из избранного':'Добавить в избранное';
    favoriteButton.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      const changed=CatalogUX.toggleFavorite(p.id,catalogStorage());
      if(!changed.ok)toast('Не удалось сохранить избранное на этом устройстве');
      refreshInjectionPeptideSearch();
    });
    itemRow.appendChild(row);itemRow.appendChild(favoriteButton);results.appendChild(itemRow);
  });
  if(!matches.length){
    const empty=document.createElement('option');empty.value='';empty.textContent='Совпадений не найдено';empty.disabled=true;sel.appendChild(empty);sel.selectedIndex=0;
    const message=document.createElement('div');message.className='pep-search-empty';
    message.textContent=injectionPickerQuickFilter==='favorites'&&!favorites.length
      ?'Избранное пока пусто. Добавьте вещество с помощью звезды рядом с названием.'
      :injectionPickerQuickFilter==='recent'&&!recent.length
        ?'Здесь появятся вещества после выбора в форме инъекции.'
        :query?'Совпадений не найдено. Проверьте написание или измените фильтры.':'Нет соединений по выбранным фильтрам.';
    results.appendChild(message);
  } else if(wanted&&matches.some(entry=>entry.p.id===wanted)){sel.value=wanted;} else {sel.value='';}
  renderSelectedPeptideStatus(matches.length,query);
}
const pickerQuickActions=$('#f-picker-quick-actions');
if(pickerQuickActions)pickerQuickActions.addEventListener('click',event=>{
  const button=event.target.closest('button[data-filter]');
  if(!button)return;
  injectionPickerQuickFilter=button.dataset.filter||'all';
  pickerSelectionHaptic();refreshInjectionPeptideSearch();rememberInjectionPickerState();
});
const peptideResults=$('#f-pep-results');
if(peptideResults)peptideResults.addEventListener('change',event=>{
  const radio=event.target;
  if(!radio||radio.type!=='radio'||radio.name!=='f-pep-choice'||!radio.checked)return;
  if(!byId(peptides,radio.value))return;
  CatalogUX.addInjectionRecent(radio.value,catalogStorage(),5);
  pickerSelectionHaptic();
  $('#f-pep').value=radio.value;
  $('#f-pep').dispatchEvent(new Event('change',{bubbles:true}));
});
const pickerSearchInput=$('#f-search');
const pickerSearchClear=$('#f-picker-search-clear');
function syncPickerSearchClear(){if(pickerSearchClear)pickerSearchClear.hidden=!pickerSearchInput.value;}
pickerSearchInput.addEventListener('input',()=>{
  $('#f-pep-results').scrollTop=0;syncPickerSearchClear();refreshInjectionPeptideSearch();rememberInjectionPickerState();
});
pickerSearchInput.addEventListener('search',()=>{
  $('#f-pep-results').scrollTop=0;syncPickerSearchClear();refreshInjectionPeptideSearch();rememberInjectionPickerState();
});
if(pickerSearchClear)pickerSearchClear.addEventListener('click',()=>{
  pickerSearchInput.value='';syncPickerSearchClear();refreshInjectionPeptideSearch();rememberInjectionPickerState();pickerSearchInput.focus();
});
$('#f-pep-results').addEventListener('scroll',rememberInjectionPickerState,{passive:true});
['#f-picker-form','#f-picker-type','#f-picker-focus'].forEach(selector=>{
  $(selector).addEventListener('change',()=>{refreshInjectionPeptideSearch();rememberInjectionPickerState();});
});
let prevUnit = null,lastPickerSelection='',previousSyringeType='';
function setUnit(u){ $('#f-unit').value = u; prevUnit = u; }
function renderInjectionPickerPreview(item){
  const panel=$('#f-pep-preview');
  if(!panel)return;
  panel.replaceChildren();
  if(!item){panel.hidden=true;return;}
  const heading=document.createElement('div');heading.className='inj-picker-preview-heading';
  const name=document.createElement('strong');name.textContent=item.name;
  const badge=document.createElement('span');badge.className='inj-picker-preview-badge';badge.textContent='Выбрано';
  heading.append(name,badge);
  const meta=document.createElement('p');meta.className='muted small';
  const type=(window.PT_CATALOG.CATALOG_TYPE_LABELS||{})[item.catalogType]||item.catalogType||'Класс не указан';
  meta.textContent=type+' · '+pickerFormLabel(item);
  const status=document.createElement('p');status.className='inj-picker-preview-status';
  status.textContent='Статус: '+catalogDevelopmentLabel(item);
  const areas=(item.focusAreas||[]).map(key=>FOCUS_AREA_LABELS[key]).filter(Boolean);
  if(areas.length){const area=document.createElement('p');area.className='inj-picker-preview-area';area.textContent='Область: '+areas.join(' · ');panel.append(heading,meta,area,status);}
  else panel.append(heading,meta,status);
  const note=document.createElement('p');note.className='muted small inj-picker-preview-note';
  note.textContent='Справочная информация. Выбор вещества не означает рекомендацию к применению.';
  const details=document.createElement('button');details.type='button';details.className='inj-picker-preview-details';
  details.textContent='Подробнее в каталоге';details.addEventListener('click',()=>openPepCard(item.id,details));
  panel.append(note,details);panel.hidden=false;
}
function updateSelectedPeptide(applyDefaults){
  const p=byId(peptides,$('#f-pep').value);
  const changed=!!p&&p.id!==lastPickerSelection;
  if(applyDefaults!==false&&changed){
    $('#f-dose').value=p.doseDefault&&Number(p.typicalDose)>0?p.typicalDose:'';
    setUnit(p.unit||'мг');
    $('#f-syringe-type').value='';
    previousSyringeType='';
    $('#f-oral-form').value='';$('#f-oral-count').value='';$('#f-oral-strength').value='';
    $('#f-oral-strength-unit').value='мг';
    injStatus=canScheduleCompound(p)?'pending':'done';
    document.querySelectorAll('#f-status button').forEach(button=>button.classList.toggle('on',button.dataset.v===injStatus));
  } else if(!p&&applyDefaults!==false){
    $('#f-dose').value='';setUnit('мг');
    $('#f-oral-form').value='';$('#f-oral-count').value='';$('#f-oral-strength').value='';
  }
  lastPickerSelection=p?p.id:'';
  configureAdministrationForm(p);
  renderInjectionPickerPreview(p);
  const visibleCount=Array.from($('#f-pep').options).filter(option=>option.value&&!option.disabled).length;
  renderSelectedPeptideStatus(visibleCount,$('#f-search').value);
  return p;
}
$('#f-pep').onchange=()=>updateSelectedPeptide();
$('#f-oral-form').addEventListener('change',refreshOralDosageUI);
['#f-oral-count','#f-oral-strength','#f-oral-strength-unit'].forEach(selector=>{
  $(selector).addEventListener('input',refreshOralDosageUI);
  $(selector).addEventListener('change',refreshOralDosageUI);
});

// Пересчёт дозы при смене единиц: мкг↔мг ×1000, при участии МЕ — очистить поле
$('#f-unit').addEventListener('change', () => {
  const sel = $('#f-unit'), cur = sel.value, old = prevUnit;
  prevUnit = cur;
  if (!old || old === cur) return;
  if (['МЕ','мл'].includes(old) || ['МЕ','мл'].includes(cur)){ $('#f-dose').value = ''; return; }
  const v = Number($('#f-dose').value);
  if (!isFinite(v) || !(v > 0)) return;
  if (old === 'мкг' && cur === 'мг') $('#f-dose').value = String(v / 1000);
  else if (old === 'мг' && cur === 'мкг') $('#f-dose').value = String(v * 1000);
});
function doseStepForUnit(unit){
  if(unit==='мкг'||unit==='МЕ')return 1;
  if(unit==='мл')return 0.01;
  return 0.1;
}
function adjustDoseInput(input,unit,direction){
  const raw=String(input.value||'').trim();
  const current=raw===''?0:Number(raw);
  if(!Number.isFinite(current))return;
  const next=Math.max(0,Number((current+direction*doseStepForUnit(unit)).toFixed(8)));
  input.value=String(next);
  haptic('light');
}
$('#f-dose-stepper').addEventListener('click',event=>{
  const button=event.target.closest('button[data-dose-step]');
  if(!button)return;
  adjustDoseInput($('#f-dose'),$('#f-unit').value,Number(button.dataset.doseStep));
});
$('#f-syringe-type').addEventListener('change',()=>{
  const select=$('#f-syringe-type'),next=select.value;
  if(next==='u40-1ml'&&previousSyringeType!=='u40-1ml'){
    askConfirm('Проверьте маркировку U-40','Шкала U-40 отличается от U-100. Выбор сохраняется только как сведения о шприце и не пересчитывает записанную дозу.',()=>{
      previousSyringeType=next;
    },()=>{
      select.value=previousSyringeType;
    });
    return;
  }
  previousSyringeType=next;
});

// Сегмент выбора статуса
$('#f-status').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  injStatus = b.dataset.v;
  document.querySelectorAll('#f-status button').forEach(x => x.classList.toggle('on', x === b));
};


const HISTORY_DRAFT_KEY = 'pt_historical_entry_draft';
let historyMode = 'dates', historySelectedDates = [], historyExcludedDates = [], historyPreviewEntries = [];
let historyPreviousStatus = 'pending', historyTemplateWeekdayDefaults = {};
// Keep per-date manual overrides outside the rendered rows so a top-dose
// refresh cannot overwrite them during a preview re-render.
let historyManualDoseOverrides = new Map();
let historyCalendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let historyBulkActive = false;

function historyDateString(year, month, day) {
  return String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}
function historyDateLabel(value) {
  const parts = String(value || '').split('-').map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return String(value || '');
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('ru-RU', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
}
function historyReadConfig() {
  return {
    pattern: historyMode,
    dates: historySelectedDates.slice(),
    excludedDates: historyExcludedDates.slice(),
    startDate: $('#f-history-start').value,
    endDate: $('#f-history-end').value,
    intervalDays: $('#f-history-interval').value === '' ? '' : Number($('#f-history-interval').value),
    weekdays: Array.from(document.querySelectorAll('#f-history-weekdays input:checked')).map(input => Number(input.value))
  };
}
function historySetMode(mode) {
  historyMode = ['dates', 'interval', 'weekdays'].includes(mode) ? mode : 'dates';
  document.querySelectorAll('#f-history-modes [data-history-mode]').forEach(button => {
    const active = button.dataset.historyMode === historyMode;
    button.classList.toggle('on', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  $('#f-history-calendar-fields').hidden = historyMode !== 'dates';
  $('#f-history-range-fields').hidden = historyMode === 'dates';
  $('#f-history-interval-field').hidden = historyMode !== 'interval';
  $('#f-history-weekday-field').hidden = historyMode !== 'weekdays';
}
function historyDefaultDose() {
  const value = String($('#f-dose').value || '').trim().replace(',', '.');
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : '';
}
function historyPopulatePreview(dates) {
  const previous = new Map(historyPreviewEntries.map(entry => [String(entry.sourceDate || entry.date), entry]));
  const time = $('#f-history-time').value || fmtTime(Date.now());
  const dose = historyDefaultDose();
  const unit = $('#f-unit').value || 'мг';
  historyPreviewEntries = dates.map(date => {
    const old = previous.get(date);
    const parts = date.split('-').map(Number);
    const weekday = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
    const weekdayDefault = historyTemplateWeekdayDefaults[weekday] || null;
    return old ? Object.assign({}, old, { date, sourceDate: date }) : {
      date, sourceDate: date,
      time: weekdayDefault && weekdayDefault.time || time,
      dose: weekdayDefault && weekdayDefault.dose != null ? weekdayDefault.dose : dose,
      unit: weekdayDefault && weekdayDefault.unit || unit,
      doseSource: weekdayDefault ? 'weekday-template' : 'top',
      doseEdited: false,
      doseTopValue: weekdayDefault ? null : dose
    };
  }).sort((left, right) => (left.date + 'T' + left.time).localeCompare(right.date + 'T' + right.time));
  renderHistoryPreview();
  saveHistoryDraft();
}
function renderHistoryCalendar() {
  const panel = $('#f-history-calendar');
  if (!panel) return;
  const year = historyCalendarCursor.getFullYear(), month = historyCalendarCursor.getMonth();
  $('#f-history-month-label').textContent = new Date(year, month, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, month + 1, 0).getDate();
  const today = dayKey(Date.now());
  const selected = new Set(historySelectedDates);
  const html = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day =>
    '<div class="history-calendar-weekday">' + day + '</div>');
  for (let blank = 0; blank < firstOffset; blank += 1) html.push('<div class="history-calendar-empty" aria-hidden="true"></div>');
  for (let day = 1; day <= dayCount; day += 1) {
    const date = historyDateString(year, month + 1, day);
    const chosen = selected.has(date);
    html.push('<button type="button" class="history-calendar-day" data-history-date="' + date +
      '" aria-pressed="' + (chosen ? 'true' : 'false') + '"' + (date > today ? ' disabled' : '') +
      ' aria-label="' + esc(historyDateLabel(date)) + (chosen ? ', выбрано' : '') + '">' + day + '</button>');
  }
  panel.innerHTML = html.join('');
}
function renderHistoryPreview() {
  const panel = $('#f-history-preview');
  if (!panel) return;
  const count = historyPreviewEntries.length;
  $('#f-history-count').textContent = count ? 'Выбрано: ' + count + (historyExcludedDates.length ? ' · исключено: ' + historyExcludedDates.length : '') : 'Пока ничего не выбрано';
  const restoreExcluded = $('#f-history-reset-exclusions');
  if (restoreExcluded) restoreExcluded.hidden = historyMode === 'dates' || !historyExcludedDates.length;
  if (!count) {
    panel.innerHTML = '<div class="muted small">Выберите дни в календаре или сформируйте даты по правилу повторения.</div>';
  } else {
    panel.innerHTML = historyPreviewEntries.map((entry, index) =>
      '<div class="history-preview-row" data-history-row="' + index + '" data-history-date-row="' + esc(entry.date) + '">' +
        '<div class="history-preview-row-head"><b>' + esc(historyDateLabel(entry.date)) + '</b>' +
        '<button type="button" class="btn btn-danger" data-history-remove="' + index + '" aria-label="Убрать ' + esc(historyDateLabel(entry.date)) + '">Убрать</button></div>' +
        '<div class="history-preview-row-fields">' +
          '<label>Время<input type="time" data-history-field="time" value="' + esc(entry.time || '') + '"></label>' +
          '<label>Дозировка<input type="number" min="0" step="any" inputmode="decimal" data-history-field="dose" value="' + esc(entry.dose == null ? '' : entry.dose) + '"></label>' +
          '<label>Единица<select data-history-field="unit">' +
            ['мкг', 'мг', 'МЕ', 'мл'].map(unit => '<option value="' + unit + '"' + (entry.unit === unit ? ' selected' : '') + '>' + unit + '</option>').join('') +
          '</select></label>' +
        '</div>' +
      '</div>'
    ).join('');
  }
  // Bind manual-dose markers directly to the rendered controls. This makes the
  // override reliable even when a WebView delays or alters delegated change events.
  panel.querySelectorAll('[data-history-field="dose"], [data-history-field="unit"]').forEach(field => {
    const markManualOverride = () => {
      const row = field.closest('[data-history-row]');
      const entry = row && historyPreviewEntries[Number(row.dataset.historyRow)];
      if (!entry) return;
      entry[field.dataset.historyField] = field.value;
      entry.doseEdited = true;
      entry.doseSource = 'manual';
      historyManualDoseOverrides.set(String(entry.sourceDate || entry.date), { dose: entry.dose, unit: entry.unit });
      saveHistoryDraft();
    };
    field.addEventListener('input', markManualOverride);
    field.addEventListener('change', markManualOverride);
  });
  const saveButton = $('#f-save');
  if (saveButton && historyBulkActive) {
    saveButton.textContent = count ? 'Сохранить записи (' + count + ')' : 'Сохранить историю';
    saveButton.disabled = !count;
  }
}
function historyGeneratePreview() {
  const config = historyReadConfig();
  const generated = HistoricalEntry.generateDates(config, 365);
  const error = $('#f-err');
  if (!generated.ok) {
    error.textContent = generated.error;
    error.classList.add('show');
    return false;
  }
  const time = $('#f-history-time').value;
  if (!time) {
    error.textContent = 'Укажите время для прошлых записей.';
    error.classList.add('show');
    return false;
  }
  error.textContent = '';
  error.classList.remove('show');
  historyPopulatePreview(generated.dates);
  renderHistoryCalendar();
  return true;
}
function historyDraftData() {
  return {
    version: 1,
    peptideId: $('#f-pep').value,
    dose: $('#f-dose').value,
    unit: $('#f-unit').value,
    dateTime: $('#f-dt').value,
    site: $('#f-site').value,
    note: $('#f-note').value,
    time: $('#f-history-time').value,
    mode: historyMode,
    selectedDates: historySelectedDates.slice(),
    excludedDates: historyExcludedDates.slice(),
    startDate: $('#f-history-start').value,
    endDate: $('#f-history-end').value,
    intervalDays: $('#f-history-interval').value,
    weekdays: Array.from(document.querySelectorAll('#f-history-weekdays input')).filter(input => input.checked).map(input => Number(input.value)),
    weekdayDefaults: historyTemplateWeekdayDefaults,
    entries: historyPreviewEntries.map(entry => ({
      date: entry.date, sourceDate: entry.sourceDate || entry.date, time: entry.time,
      dose: entry.dose, unit: entry.unit,
      doseSource: entry.doseSource || 'top', doseEdited: Boolean(entry.doseEdited),
      doseTopValue: entry.doseTopValue == null ? null : entry.doseTopValue
    })),
    updatedAt: new Date().toISOString()
  };
}
function saveHistoryDraft() {
  if (!historyBulkActive) return;
  try { localStorage.setItem(HISTORY_DRAFT_KEY, JSON.stringify(historyDraftData())); } catch (error) {}
}
function readHistoryDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_DRAFT_KEY) || 'null');
    return value && value.version === 1 && Array.isArray(value.entries) ? value : null;
  } catch (error) { return null; }
}
function clearHistoryDraft() {
  try { localStorage.removeItem(HISTORY_DRAFT_KEY); } catch (error) {}
  $('#f-history-draft-notice').hidden = true;
  $('#f-history-toggle').hidden = false;
}
function updateHistoryDraftNotice() {
  const hasDraft = !!readHistoryDraft();
  $('#f-history-draft-notice').hidden = !hasDraft || !!editingId;
  $('#f-history-toggle').hidden = hasDraft || !!editingId;
}
function historySetBulkActive(active) {
  const nextActive = !!active;
  if (nextActive && !historyBulkActive) historyPreviousStatus = injStatus || 'pending';
  if (!nextActive && historyBulkActive) injStatus = historyPreviousStatus || 'pending';
  historyBulkActive = nextActive;
  $('#f-bulk-fields').hidden = !historyBulkActive;
  $('#f-single-datetime-fields').hidden = historyBulkActive;
  $('#f-stock-fields').hidden = historyBulkActive;
  $('#btnCourse').hidden = historyBulkActive;
  const hasDraft = !!readHistoryDraft();
  $('#f-history-toggle').hidden = !!editingId || (hasDraft && !historyBulkActive);
  $('#f-history-draft-notice').hidden = !hasDraft || historyBulkActive || !!editingId;
  $('#f-history-toggle').setAttribute('aria-expanded', historyBulkActive ? 'true' : 'false');
  $('#f-history-toggle').textContent = historyBulkActive ? 'Скрыть ввод прошлых записей' : '＋ Внести прошлые записи за несколько дат';
  document.querySelectorAll('#f-status button').forEach(button => {
    button.disabled = historyBulkActive;
    button.classList.toggle('on', button.dataset.v === injStatus);
  });
  if (historyBulkActive) {
    injStatus = 'done';
    document.querySelectorAll('#f-status button').forEach(button => {
      button.classList.toggle('on', button.dataset.v === 'done');
    });
    renderHistoryPreview();
  } else {
    $('#f-save').disabled = false;
    $('#f-save').textContent = 'Сохранить';
  }
}
function renderHistoryTemplateOptions() {
  const select = $('#f-history-template');
  if (!select) return;
  const saved = templates.filter(template => template && template.historyConfig);
  select.innerHTML = '<option value="">Не использовать</option>' + saved.map(template =>
    '<option value="' + esc(template.id) + '">' + esc(template.name) + '</option>'
  ).join('');
}
function applyHistoryTemplate(templateId) {
  const template = templates.find(item => item && item.id === templateId && item.historyConfig);
  if (!template) {
    toast('Исторический шаблон не найден.');
    return;
  }
  const config = template.historyConfig;
  historyTemplateWeekdayDefaults = config.weekdayDefaults && typeof config.weekdayDefaults === 'object'
    ? Object.assign({}, config.weekdayDefaults) : {};
  historyPreviewEntries = Array.isArray(config.entries) ? config.entries.map(entry => Object.assign({}, entry, {
    sourceDate: entry.sourceDate || entry.date
  })) : [];
  if (config.time) $('#f-history-time').value = config.time;
  if (template.historyItem && byId(peptides, template.historyItem.peptideId)) {
    $('#f-pep').value = template.historyItem.peptideId;
    updateSelectedPeptide(false);
    if (template.historyItem.dose != null) $('#f-dose').value = template.historyItem.dose;
    if (template.historyItem.unit) setUnit(template.historyItem.unit);
  }
  historySetMode(config.pattern || 'dates');
  historySelectedDates = Array.isArray(config.dates) ? config.dates.slice() : [];
  historyExcludedDates = Array.isArray(config.excludedDates) ? config.excludedDates.slice() : [];
  $('#f-history-start').value = config.startDate || '';
  $('#f-history-end').value = config.endDate || '';
  $('#f-history-interval').value = config.intervalDays || 7;
  document.querySelectorAll('#f-history-weekdays input').forEach(input => {
    input.checked = (config.weekdays || []).map(Number).includes(Number(input.value));
  });
  historyCalendarCursor = historySelectedDates.length
    ? new Date(Number(historySelectedDates[0].slice(0, 4)), Number(historySelectedDates[0].slice(5, 7)) - 1, 1)
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  historySetBulkActive(true);
  if (historyMode === 'dates') historyPopulatePreview(historySelectedDates);
  else historyGeneratePreview();
  renderHistoryCalendar();
  $('#f-history-template').value = templateId;
  saveHistoryDraft();
}
function saveHistoryTemplate() {
  const name = $('#f-history-template-name').value.trim();
  if (!name) {
    toast('Введите название шаблона.');
    $('#f-history-template-name').focus();
    return;
  }
  const config = historyReadConfig();
  if (historyMode === 'dates' && !historySelectedDates.length) {
    toast('Сначала выберите даты в календаре.');
    return;
  }
  if (historyMode !== 'dates') {
    const generated = HistoricalEntry.generateDates(config, 365);
    if (!generated.ok) { toast(generated.error); return; }
  }
  const dose = historyDefaultDose();
  const weekdayDefaults = {};
  if (historyMode === 'weekdays') {
    const grouped = new Map();
    historyPreviewEntries.forEach(entry => {
      const parts = String(entry.date).split('-').map(Number);
      const weekday = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
      const value = { time: entry.time, dose: entry.dose, unit: entry.unit };
      const signature = JSON.stringify(value);
      if (!grouped.has(weekday)) grouped.set(weekday, { value, signature });
      else if (grouped.get(weekday) && grouped.get(weekday).signature !== signature) grouped.set(weekday, null);
    });
    grouped.forEach((entry, weekday) => { if (entry) weekdayDefaults[weekday] = entry.value; });
  }
  const template = {
    id: uid(), name, items: [],
    historyConfig: {
      pattern: historyMode, dates: historySelectedDates.slice(),
      excludedDates: historyExcludedDates.slice(), startDate: config.startDate,
      endDate: config.endDate, intervalDays: config.intervalDays, weekdays: config.weekdays,
      time: $('#f-history-time').value,
      weekdayDefaults,
      entries: historyPreviewEntries.map(entry => ({
        date: entry.date, sourceDate: entry.sourceDate || entry.date,
        time: entry.time, dose: entry.dose, unit: entry.unit
      }))
    },
    historyItem: { peptideId: $('#f-pep').value, dose, unit: $('#f-unit').value }
  };
  templates.push(template);
  saveAll();
  $('#f-history-template-name').value = '';
  renderHistoryTemplateOptions();
  $('#f-history-template').value = template.id;
  toast('Шаблон сохранён');
}
function restoreHistoryDraft() {
  const draft = readHistoryDraft();
  if (!draft) return;
  if (draft.peptideId && byId(peptides, draft.peptideId)) {
    $('#f-pep').value = draft.peptideId;
    updateSelectedPeptide(false);
  }
  if (draft.dose != null) $('#f-dose').value = draft.dose;
  if (draft.unit) setUnit(draft.unit);
  if (draft.dateTime) $('#f-dt').value = draft.dateTime;
  if (draft.site) $('#f-site').value = draft.site;
  if (draft.note != null) $('#f-note').value = draft.note;
  $('#f-history-time').value = draft.time || '09:00';
  historySetMode(draft.mode || 'dates');
  historySelectedDates = Array.isArray(draft.selectedDates) ? draft.selectedDates.slice() : [];
  historyExcludedDates = Array.isArray(draft.excludedDates) ? draft.excludedDates.slice() : [];
  $('#f-history-start').value = draft.startDate || '';
  $('#f-history-end').value = draft.endDate || '';
  $('#f-history-interval').value = draft.intervalDays || 7;
  document.querySelectorAll('#f-history-weekdays input').forEach(input => {
    input.checked = (draft.weekdays || []).map(Number).includes(Number(input.value));
  });
  historyTemplateWeekdayDefaults = draft.weekdayDefaults && typeof draft.weekdayDefaults === 'object'
    ? Object.assign({}, draft.weekdayDefaults) : {};
  historyPreviewEntries = draft.entries.map(entry => Object.assign({}, entry, { sourceDate: entry.sourceDate || entry.date }));
  historyManualDoseOverrides = new Map(historyPreviewEntries
    .filter(entry => entry.doseEdited || entry.doseSource === 'manual')
    .map(entry => [String(entry.sourceDate || entry.date), { dose: entry.dose, unit: entry.unit }]));
  historyCalendarCursor = historySelectedDates.length
    ? new Date(Number(historySelectedDates[0].slice(0, 4)), Number(historySelectedDates[0].slice(5, 7)) - 1, 1)
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  $('#f-history-draft-notice').hidden = true;
  historySetBulkActive(true);
  renderHistoryCalendar();
  renderHistoryTemplateOptions();
  renderHistoryPreview();
  saveHistoryDraft();
}
function bindHistoryEntryBuilder() {
  $('#f-history-toggle').addEventListener('click', () => {
    if (readHistoryDraft()) return;
    historySetBulkActive(!historyBulkActive);
    if (historyBulkActive) {
      historySetMode(historyMode);
      renderHistoryCalendar();
      renderHistoryTemplateOptions();
    }
  });
  $('#f-history-modes').addEventListener('click', event => {
    const button = event.target.closest('[data-history-mode]');
    if (!button) return;
    historySetMode(button.dataset.historyMode);
    renderHistoryCalendar();
    saveHistoryDraft();
  });
  $('#f-history-calendar').addEventListener('click', event => {
    const button = event.target.closest('[data-history-date]');
    if (!button || button.disabled) return;
    const date = button.dataset.historyDate;
    historySelectedDates = historySelectedDates.includes(date)
      ? historySelectedDates.filter(value => value !== date)
      : historySelectedDates.concat(date).sort();
    historyPopulatePreview(historySelectedDates);
    renderHistoryCalendar();
  });
  $('#f-history-month-prev').addEventListener('click', () => {
    historyCalendarCursor = new Date(historyCalendarCursor.getFullYear(), historyCalendarCursor.getMonth() - 1, 1);
    renderHistoryCalendar();
  });
  $('#f-history-month-next').addEventListener('click', () => {
    historyCalendarCursor = new Date(historyCalendarCursor.getFullYear(), historyCalendarCursor.getMonth() + 1, 1);
    renderHistoryCalendar();
  });
  $('#f-history-generate').addEventListener('click', historyGeneratePreview);
  $('#f-history-reset-exclusions').addEventListener('click', () => {
    historyExcludedDates = [];
    historyGeneratePreview();
    saveHistoryDraft();
  });
  function syncHistoryTopDose() {
    if (!historyBulkActive || !historyPreviewEntries.length) return;
    const dose = historyDefaultDose();
    const unit = $('#f-unit').value || 'мг';
    let changed = false;
    historyPreviewEntries.forEach((entry, index) => {
      if (entry.doseSource === 'weekday-template') return;
      const manualOverride = historyManualDoseOverrides.get(String(entry.sourceDate || entry.date));
      if (manualOverride) {
        entry.dose = manualOverride.dose;
        entry.unit = manualOverride.unit;
        entry.doseEdited = true;
        entry.doseSource = 'manual';
        return;
      }
      // Read the live preview controls before syncing. This is a final safeguard
      // for WebViews where an input event may not reach the row's listener.
      const row = $('#f-history-preview').querySelector('[data-history-row="' + index + '"]');
      const doseField = row && row.querySelector('[data-history-field="dose"]');
      const unitField = row && row.querySelector('[data-history-field="unit"]');
      if (doseField && String(doseField.value) !== String(entry.dose == null ? '' : entry.dose)) {
        entry.dose = doseField.value;
        entry.doseEdited = true;
        entry.doseSource = 'manual';
      }
      if (unitField && String(unitField.value) !== String(entry.unit == null ? '' : entry.unit)) {
        entry.unit = unitField.value;
        entry.doseEdited = true;
        entry.doseSource = 'manual';
      }
      const previousTopDose = entry.doseTopValue == null ? entry.dose : entry.doseTopValue;
      if (entry.doseEdited || entry.doseSource === 'manual' || String(entry.dose == null ? '' : entry.dose) !== String(previousTopDose == null ? '' : previousTopDose)) {
        entry.doseEdited = true;
        entry.doseSource = 'manual';
        return;
      }
      entry.dose = dose;
      entry.unit = unit;
      entry.doseSource = 'top';
      entry.doseTopValue = dose;
      changed = true;
    });
    if (changed) {
      renderHistoryPreview();
      saveHistoryDraft();
    }
  }
  $('#f-dose').addEventListener('input', syncHistoryTopDose);
  $('#f-dose').addEventListener('change', syncHistoryTopDose);
  $('#f-unit').addEventListener('change', syncHistoryTopDose);
  $('#f-history-preview').addEventListener('input', event => {
    const field = event.target.closest('[data-history-field]');
    const row = event.target.closest('[data-history-row]');
    if (!field || !row) return;
    const entry = historyPreviewEntries[Number(row.dataset.historyRow)];
    if (!entry) return;
    entry[field.dataset.historyField] = field.value;
    if (field.dataset.historyField === 'dose' || field.dataset.historyField === 'unit') {
      entry.doseEdited = true;
      entry.doseSource = 'manual';
    }
    saveHistoryDraft();
  });
  $('#f-history-preview').addEventListener('change', event => {
    const field = event.target.closest('[data-history-field]');
    if (!field || !['dose', 'unit'].includes(field.dataset.historyField)) return;
    const row = event.target.closest('[data-history-row]');
    const entry = row && historyPreviewEntries[Number(row.dataset.historyRow)];
    if (entry) {
      entry[field.dataset.historyField] = field.value;
      entry.doseEdited = true;
      entry.doseSource = 'manual';
      saveHistoryDraft();
    }
  });
  $('#f-history-preview').addEventListener('click', event => {
    const button = event.target.closest('[data-history-remove]');
    if (!button) return;
    const index = Number(button.dataset.historyRemove);
    const removed = historyPreviewEntries[index];
    if (!removed) return;
    historyPreviewEntries.splice(index, 1);
    if (historyMode === 'dates') historySelectedDates = historySelectedDates.filter(date => date !== removed.date);
    else if (!historyExcludedDates.includes(removed.sourceDate || removed.date)) historyExcludedDates.push(removed.sourceDate || removed.date);
    renderHistoryPreview();
    renderHistoryCalendar();
    saveHistoryDraft();
  });
  ['#f-history-time', '#f-history-start', '#f-history-end', '#f-history-interval'].forEach(selector => {
    $(selector).addEventListener('input', saveHistoryDraft);
    $(selector).addEventListener('change', saveHistoryDraft);
  });
  $('#f-history-weekdays').addEventListener('change', saveHistoryDraft);
  $('#f-history-template-apply').addEventListener('click', () => applyHistoryTemplate($('#f-history-template').value));
  $('#f-history-template-save').addEventListener('click', saveHistoryTemplate);
  $('#f-history-resume-draft').addEventListener('click', restoreHistoryDraft);
  $('#f-history-discard-draft').addEventListener('click', () => {
    clearHistoryDraft();
    toast('Черновик удалён');
  });
}
bindHistoryEntryBuilder();

// Открыть форму: без id — новая инъекция, с id — редактирование
function openInjection(id){
  editingId = id || null;
  const inj = editingId ? byId(injections, editingId) : null;
  lastPickerSelection='';
  historyBulkActive = false;
  historyMode = 'dates';
  historySelectedDates = [];
  historyExcludedDates = [];
  historyPreviewEntries = [];
  historyManualDoseOverrides = new Map();
  historyTemplateWeekdayDefaults = {};
  historyCalendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  $('#f-bulk-fields').hidden = true;
  $('#f-single-datetime-fields').hidden = false;
  $('#f-stock-fields').hidden = false;
  $('#btnCourse').hidden = false;
  $('#f-history-toggle').hidden = !!editingId;
  $('#f-history-toggle').setAttribute('aria-expanded', 'false');
  $('#f-history-toggle').textContent = '＋ Внести прошлые записи за несколько дат';
  $('#f-history-draft-notice').hidden = true;
  renderHistoryTemplateOptions();
  const savedPickerState=lastInjectionPickerState;
  $('#f-search').value=savedPickerState?savedPickerState.query:'';
  syncPickerSearchClear();
  $('#f-picker-form').value=savedPickerState?savedPickerState.form:'all';
  $('#f-picker-type').value=savedPickerState?savedPickerState.type:'all';
  $('#f-picker-focus').value=savedPickerState?savedPickerState.focus:'all';
  injectionPickerQuickFilter=savedPickerState?savedPickerState.quick:'all';
  syncInjectionPickerQuickActions();
  renderPepOptions($('#f-search').value, inj && inj.peptideId, inj ? inj.peptideId : '');
  $('#f-pep-results').scrollTop=savedPickerState?savedPickerState.scrollTop:0;
  if (inj){
    $('#f-pep').value = inj.peptideId;
    $('#f-dose').value = inj.dose; setUnit(inj.unit);
    $('#f-syringe-type').value = inj.syringeType || '';
    $('#f-oral-form').value=inj.dosageForm||'';
    $('#f-oral-count').value=inj.quantity==null?'':inj.quantity;
    $('#f-oral-strength').value=inj.strength==null?'':inj.strength;
    $('#f-oral-strength-unit').value=inj.strengthUnit||'мг';
    $('#f-dt').value = inj.datetimeISO.slice(0, 16);
    $('#f-site').value = inj.site || 'Живот';
    $('#f-note').value = inj.note || '';
    injStatus = inj.status || 'pending';
  } else {
    $('#f-pep').value = '';
    $('#f-dose').value = '';
    $('#f-syringe-type').value = '';
    $('#f-oral-form').value='';$('#f-oral-count').value='';$('#f-oral-strength').value='';
    $('#f-oral-strength-unit').value='мг';
    setUnit('мг');
    $('#f-dt').value = localDTInput(Date.now());
    $('#f-site').value = 'Живот'; $('#f-note').value = '';
    injStatus = 'pending';
  }
  previousSyringeType = $('#f-syringe-type').value;
  const selectedItem = updateSelectedPeptide(false);
  if (!editingId && pickerFormKind(selectedItem)==='injectable'){ const sg = suggestSite(); $('#f-site').value = sg.site; $('#f-sitehint').textContent = sg.text; }
  else $('#f-sitehint').textContent = '';
  fillVialSelect(inj && (inj.stockId || inj.vialId));
  fillConsumables(inj && inj.consumables);
  const fx = (inj && inj.effects) || [];
  const known = [].map.call(document.querySelectorAll('#f-fx .tag'), b => b.dataset.t);
  document.querySelectorAll('#f-fx .tag').forEach(b => b.classList.toggle('on', fx.includes(b.dataset.t)));
  $('#f-fx-other').value = fx.filter(x => !known.includes(x)).join(', ');
  document.querySelectorAll('#f-status button').forEach(x => {
    x.disabled=false;
    x.classList.toggle('on', x.dataset.v === injStatus);
  });
  $('#f-err').classList.remove('show');
  $('#f-history-time').value = fmtTime(Date.now());
  historySetMode('dates');
  renderHistoryCalendar();
  renderHistoryPreview();
  updateHistoryDraftNotice();
  openModal('mInj');
  // Кнопка «Сохранить» на MainButton в Telegram; в обычном браузере — кнопка в форме
  if (isTG && TG.MainButton){
    $('#f-save').hidden = true;
    $('#f-save').style.display = 'none';
    TG.MainButton.setText('Сохранить'); TG.MainButton.show(); TG.MainButton.onClick(saveInjection);
  } else {
    $('#f-save').hidden = false;
    $('#f-save').style.display = 'flex';
  }
}
$('#f-save').onclick = saveInjection;
updateHistoryDraftNotice();

// Теги побочек + свободный текст
$('#f-fx').onclick = e => { const b = e.target.closest('.tag'); if (b) b.classList.toggle('on'); };
function collectEffects(){
  const tags = [].map.call(document.querySelectorAll('#f-fx .tag.on'), b => b.dataset.t);
  const other = $('#f-fx-other').value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  return tags.concat(other);
}
const fxLine = i => (i.effects && i.effects.length) ? '<div class="fx">⚠ ' + esc(i.effects.join(', ')) + '</div>' : '';
const consumablesLine = i => {
  const rows = (Array.isArray(i.consumables) ? i.consumables : []).map(c => { const v = byId(vials, c.stockId); return v && v.kind === 'supply' ? esc(v.name) + ' × ' + esc(c.quantity) + ' ' + esc(v.unit) : ''; }).filter(Boolean);
  return rows.length ? '<div class="muted small">Расходники: ' + rows.join(', ') + '</div>' : '';
};


/* ================= Мастер расписания ================= */
function legacyScheduleFromRecords(){
  return {pattern:'',startDate:'',days:'',intervalDays:'',weekdays:[],dates:[],times:[]};
}
function openScheduleEditor(courseId){
  let config,course=null;
  if(courseId){
    course=courses.find(item=>String(item.id)===String(courseId));
    const mine=injections.filter(record=>String(record.courseId)===String(courseId));
    if(!course||!mine.length){toast('Не удалось найти записи расписания.');return;}
    const first=mine.slice().sort((a,b)=>new Date(a.datetimeISO)-new Date(b.datetimeISO))[0];
    const item=byId(peptides,first.peptideId);
    if(!canScheduleCompound(item)){toast('Для этой карточки создание расписания отключено.');return;}
    scheduleDraft={
      peptideId:first.peptideId,dose:first.dose,unit:first.unit,dosageForm:first.dosageForm,
      quantity:first.quantity,strength:first.strength,strengthUnit:first.strengthUnit,
      route:first.route||'other',site:first.site||'',note:first.note||'',
      stockId:stockIdOf(first)||'',vialId:first.vialId||stockIdOf(first)||''
    };
    config=course.schedule&&typeof course.schedule==='object'
      ? Object.assign({},course.schedule)
      : legacyScheduleFromRecords();
    if(config.pattern==='dates'){
      config.dates=(Array.isArray(config.dates)?config.dates:String(config.dates||'').split(/\r?\n/));
    }
    scheduleEditingId=courseId;
  } else {
    const pepId=$('#f-pep').value,item=byId(peptides,pepId),details=readDoseDetails();
    if(!item||!canScheduleCompound(item)){toast('Сначала выберите соединение, для которого разрешено расписание.');return;}
    if(details.error){toast(details.error);return;}
    const injectable=pickerFormKind(item)==='injectable';
    scheduleDraft={
      peptideId:pepId,dose:details.dose,unit:details.unit,dosageForm:details.dosageForm,
      quantity:details.quantity,strength:details.strength,strengthUnit:details.strengthUnit,
      route:item.route||'other',site:injectable?$('#f-site').value:'',note:$('#f-note').value.trim(),
      stockId:injectable?($('#f-vial').value||''):'',vialId:injectable?($('#f-vial').value||''):''
    };
    config={pattern:'',startDate:'',days:'',intervalDays:'',weekdays:[],dates:[],times:[]};
    scheduleEditingId=null;
    closeModal(modalInj);
  }
  $('#scheduleEditorTitle').textContent=scheduleEditingId?'Изменить расписание':'Мастер расписания';
  $('#scheduleEditorCompound').textContent=pepName(scheduleDraft.peptideId)+' · '+recordedDoseLabel(scheduleDraft);
  $('#c-repeat').value=config.pattern||'';
  $('#c-start').value=config.startDate||'';
  $('#c-days').value=config.days==null?'':config.days;
  $('#c-interval').value=config.intervalDays==null?'':config.intervalDays;
  $('#c-dates').value=(Array.isArray(config.dates)?config.dates:String(config.dates||'').split(/\r?\n/)).join('\n');
  $('#c-times').value=Array.isArray(config.times)?config.times.join(', '):String(config.times||'');
  const currentTimeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'локальный часовой пояс';
  let timeZoneNote='Время рассчитывается по часовому поясу устройства: '+currentTimeZone+'. Время, которого не существует при переходе на летнее время, будет отклонено; при повторяющемся часу осенью используется первое вхождение.';
  if(courseId&&!course.schedule)timeZoneNote+=' У старого расписания не сохранены правила повтора — заполните их заново; существующие события не будут изменены до подтверждения.';
  else if(config.timeZone&&config.timeZone!==currentTimeZone)timeZoneNote+=' Ранее расписание было создано в часовом поясе '+config.timeZone+'; проверьте дату и время перед сохранением.';
  $('#c-timezone-note').textContent=timeZoneNote;
  const weekdays=Array.isArray(config.weekdays)?config.weekdays.map(Number):[];
  document.querySelectorAll('#c-weekday-fields input').forEach(input=>{input.checked=weekdays.includes(Number(input.value));});
  $('#c-gen').textContent=scheduleEditingId?'Сохранить изменения':'Создать расписание';
  $('#c-err').textContent='';$('#c-err').classList.remove('show');
  renderSchedulePatternFields();
  openModal('mSchedule');
  renderSchedulePreview();
}
function renderSchedulePatternFields(){
  const pattern=$('#c-repeat').value;
  $('#c-period-fields').hidden=pattern==='dates';
  $('#c-weekday-fields').hidden=pattern!=='weekdays';
  $('#c-interval-fields').hidden=pattern!=='interval';
  $('#c-date-fields').hidden=pattern!=='dates';
}
function readScheduleConfig(){
  return {
    pattern:$('#c-repeat').value,startDate:$('#c-start').value,days:$('#c-days').value===''?'':Number($('#c-days').value),
    intervalDays:$('#c-interval').value===''?'':Number($('#c-interval').value),
    weekdays:Array.from(document.querySelectorAll('#c-weekday-fields input:checked')).map(input=>Number(input.value)),
    dates:$('#c-dates').value,times:$('#c-times').value,
    timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'local'
  };
}
function renderSchedulePreview(){
  const result=ScheduleBuilder.generate(readScheduleConfig(),Date.now(),1000);
  const error=$('#c-err'),preview=$('#c-preview'),button=$('#c-gen');
  if(!result.ok){
    error.textContent=result.error;error.classList.add('show');preview.textContent='';button.disabled=true;return;
  }
  error.textContent='';error.classList.remove('show');button.disabled=false;
  const first=result.events[0];
  preview.textContent='Будет создано '+result.events.length+' событий. Ближайшее: '+first.date+' в '+first.time+
    (result.skippedPast?' · прошедших времён пропущено: '+result.skippedPast:'')+'.';
}
function normalizedScheduleConfig(config){
  return {
    pattern:config.pattern,startDate:config.startDate,days:config.days,intervalDays:config.intervalDays,
    weekdays:config.weekdays.slice(),dates:String(config.dates||'').split(/\r?\n/).map(value=>value.trim()).filter(Boolean),
    times:String(config.times||'').split(/[,;\s]+/).filter(Boolean),timeZone:config.timeZone||'local'
  };
}
function scheduleRepeatLabel(config){
  if(config.pattern==='weekdays')return 'по дням недели';
  if(config.pattern==='interval')return 'каждые '+config.intervalDays+' дн.';
  if(config.pattern==='dates')return 'по датам';
  return 'ежедневно';
}
function makeScheduleRecord(draft,event,courseId){
  const item=byId(peptides,draft.peptideId),injectable=pickerFormKind(item)==='injectable';
  return {
    id:uid(),peptideId:draft.peptideId,dose:draft.dose,unit:draft.unit,
    dosageForm:draft.dosageForm,quantity:draft.quantity,strength:draft.strength,strengthUnit:draft.strengthUnit,
    datetimeISO:event.datetimeLocal+':00',site:injectable?(draft.site||''):'',
    route:draft.route||'other',note:draft.note||'',status:'pending',effects:[],
    courseId,stockId:injectable?(draft.stockId||''):'',vialId:injectable?(draft.vialId||draft.stockId||''):'',
    consumables:[]
  };
}
function saveSchedule(){
  const config=readScheduleConfig(),generated=ScheduleBuilder.generate(config,Date.now(),1000);
  if(!generated.ok){$('#c-err').textContent=generated.error;$('#c-err').classList.add('show');return;}
  if(!scheduleDraft){toast('Не удалось прочитать данные соединения.');return;}
  const storedConfig=normalizedScheduleConfig(config);
  const course=scheduleEditingId?byId(courses,scheduleEditingId):null;
  if(scheduleEditingId&&!course){toast('Расписание больше не найдено.');return;}
  const now=Date.now();
  const replaceable=scheduleEditingId?injections.filter(record=>record.courseId===scheduleEditingId&&record.status==='pending'&&new Date(record.datetimeISO).getTime()>now):[];
  const preserved=scheduleEditingId?injections.filter(record=>!replaceable.includes(record)):injections.slice();
  const existingKeys=new Set(preserved.filter(record=>record.peptideId===scheduleDraft.peptideId)
    .map(record=>String(record.datetimeISO||'').slice(0,16)));
  const newEvents=generated.events.filter(event=>!existingKeys.has(event.datetimeLocal));
  if(!newEvents.length){$('#c-err').textContent='Все выбранные даты уже есть в журнале. Изменения не сохранены.';$('#c-err').classList.add('show');return;}
  const courseId=scheduleEditingId||uid();
  const made=newEvents.map(event=>makeScheduleRecord(scheduleDraft,event,courseId));
  const name=pepName(scheduleDraft.peptideId)+' · '+scheduleRepeatLabel(storedConfig)+' · '+made.length+' событий';
  const commit=()=>{
    injections=preserved.concat(made);
    if(course){course.schedule=storedConfig;course.name=name;}
    else courses.push({id:courseId,name,paused:false,schedule:storedConfig});
    haptic('medium');saveAll();closeModal($('#mSchedule'));renderAll();
    toast((course?'Расписание обновлено: ':'Создано событий: ')+made.length+(generated.skippedPast?' · прошедшие времена пропущены: '+generated.skippedPast:''));
    scheduleDraft=null;scheduleEditingId=null;
  };
  if(course&&replaceable.length){
    askConfirm('Обновить расписание?','Будут заменены '+replaceable.length+' будущих ожидающих событий. Выполненные, пропущенные и прошедшие записи сохранятся.',commit);
  } else commit();
}
$('#btnCourse').onclick=()=>openScheduleEditor(null);
$('#c-gen').onclick=saveSchedule;
$('#c-repeat').addEventListener('change',()=>{renderSchedulePatternFields();renderSchedulePreview();});
['#c-start','#c-days','#c-interval','#c-dates','#c-times'].forEach(selector=>{
  $(selector).addEventListener('input',renderSchedulePreview);
});
document.querySelectorAll('#c-weekday-fields input').forEach(input=>input.addEventListener('change',renderSchedulePreview));


// Валидация и сохранение инъекции
function saveInjection(){
  const pepId = $('#f-pep').value;
  const item=byId(peptides,pepId),doseDetails=readDoseDetails(),dose=doseDetails.dose;
  const dtVal = $('#f-dt').value;
  const ts = dtVal ? new Date(dtVal).getTime() : NaN;
  let err = '';
  if (historyBulkActive) {
    if (editingId) err = 'Восстановление истории доступно только для новых записей.';
    else if (!item) err = 'Выберите соединение.';
    else if (!historyPreviewEntries.length) err = 'Выберите или сформируйте хотя бы одну дату.';
    const parsed = err ? null : HistoricalEntry.parseEntries(historyPreviewEntries, Date.now(), 365);
    if (!err && parsed && !parsed.ok) err = parsed.error;
    const duplicate = !err && parsed ? HistoricalEntry.findDuplicates(parsed.entries, injections, pepId) : null;
    if (duplicate) err = 'Запись за ' + duplicate.date + ' в ' + duplicate.time + ' уже есть в журнале. Уберите её или проверьте существующую запись.';
    if (err) { const e = $('#f-err'); e.textContent = err; e.classList.add('show'); return; }
    const kind = pickerFormKind(item), injectable = kind === 'injectable';
    const made = parsed.entries.map(entry => ({
      id: uid(), peptideId: pepId, dose: entry.dose, unit: entry.unit,
      dosageForm: doseDetails.dosageForm, quantity: doseDetails.quantity,
      strength: doseDetails.strength, strengthUnit: doseDetails.strengthUnit,
      datetimeISO: entry.datetimeLocal + ':00',
      site: injectable ? $('#f-site').value : '', route: item.route || 'other',
      note: $('#f-note').value.trim(), status: 'done', effects: collectEffects(),
      stockId: '', vialId: '', consumables: []
    }));
    injections = injections.concat(made);
    clearHistoryDraft();
    historyBulkActive = false;
    $('#f-bulk-fields').hidden = true;
    $('#f-single-datetime-fields').hidden = false;
    $('#f-save').textContent = 'Сохранить';
    $('#f-save').disabled = false;
    haptic('medium'); saveAll(); closeModal(modalInj); renderAll();
    toast('Добавлено записей: ' + made.length + ' · остатки запасов и будущие расписания не изменены');
    return;
  }
  if (!item) err = 'Выберите соединение.';
  else if (doseDetails.error) err = doseDetails.error;
  else if (isNaN(ts)) err = 'Укажите дату и время.';
  if (err){ const e = $('#f-err'); e.textContent = err; e.classList.add('show'); return; }
  const old = editingId ? byId(injections, editingId) : null;
  const kind=pickerFormKind(item),injectable=kind==='injectable';
  const rec = {
    id: editingId || uid(),
    peptideId: pepId,
    dose: dose,
    unit: doseDetails.unit,
    syringeType: injectable ? ($('#f-syringe-type').value || '') : '',
    dosageForm:doseDetails.dosageForm,quantity:doseDetails.quantity,strength:doseDetails.strength,strengthUnit:doseDetails.strengthUnit,
    datetimeISO: dtVal.length === 16 ? dtVal + ':00' : dtVal,
    datetimeEpochMs: ts,
    site: injectable ? $('#f-site').value : '',
    route: item.route || 'other',
    note: $('#f-note').value.trim(),
    status: injStatus,
    effects: collectEffects(),
    stockId: injectable ? ($('#f-vial').value || '') : '',
    vialId: injectable ? ($('#f-vial').value || '') : '', // backward compatibility
    consumables: injectable ? collectConsumables() : []
  };
  const stockErr = inventoryGuard(rec, old);
  if (stockErr){ const e = $('#f-err'); e.textContent = stockErr; e.classList.add('show'); return; }
  const warns = doseWarnings(pepId, dose, rec.unit, ts, rec.stockId);
  if (warns.length && !forceSave){
    askConfirm('Проверьте данные', warns.join('\n') + '\n\nСохранить всё равно?', () => { forceSave = true; saveInjection(); forceSave = false; });
    return;
  }
  haptic('medium');
  if (old){ syncVial(old, old.status, 'pending'); Object.assign(old, rec); }
  else injections.push(rec);
  syncVial(rec, 'pending', rec.status);
  saveAll();
  closeModal(modalInj);
  renderAll();
  toast(kind==='oral'?'Приём сохранён':injectable?'Инъекция сохранена':'Запись сохранена');
}

/* ================= Экран «Сегодня» ================= */
const STATUS_LABEL = { pending:'Ожидает', done:'Сделано', skipped:'Пропущено' };
function renderToday(){
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const todayKey = dayKey(now.getTime());
  const tomorrowKey = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime());
  $('#todayTitle').textContent = fmtDay(now.getTime());

  const activeInjections = injections.filter(item => {
    const course = item.courseId ? byId(courses, item.courseId) : null;
    return !(item.status === 'pending' && course && course.paused);
  });
  const list = activeInjections
    .filter(item => { const ts = new Date(item.datetimeISO).getTime(); return ts >= dayStart && ts < dayEnd; })
    .sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO));
  const futureItems = activeInjections
    .filter(item => item.status === 'pending' && new Date(item.datetimeISO).getTime() >= dayEnd)
    .sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO));
  const planItems = list.concat(futureItems).sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO));
  const doneCount = list.filter(item => item.status === 'done').length;
  const pendingCount = list.filter(item => item.status === 'pending').length;
  const skippedCount = list.filter(item => item.status === 'skipped').length;
  const overdueCount = list.filter(item => item.status === 'pending' && isPast(item)).length;
  const nextItem = planItems.find(item => item.status === 'pending' && new Date(item.datetimeISO).getTime() >= now.getTime());
  const overview = $('#todayOverview');
  if (overview) {
    const total = list.length;
    const progress = total ? Math.round(doneCount / total * 100) : 0;
    overview.innerHTML =
      '<div class="today-metric-card today-metric-main">' +
        '<div class="today-metric-label">План на сегодня</div><div class="today-metric-value">' + total + '</div>' +
        '<div class="today-metric-caption">' + (total ? doneCount + ' выполнено' + (pendingCount ? ' · ' + pendingCount + ' ожидает' : '') : 'Пока нет запланированных записей') + '</div>' +
        '<div class="today-progress" role="progressbar" aria-label="Выполнение плана на сегодня" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress + '"><span style="width:' + progress + '%"></span></div>' +
      '</div>' +
      '<div class="today-metric-card"><div class="today-metric-label">Выполнено</div><div class="today-metric-value">' + doneCount + '<span class="today-metric-total">' + (total ? ' / ' + total : '') + '</span></div>' +
      '<div class="today-metric-caption">' + (overdueCount ? overdueCount + ' просрочено' : skippedCount ? skippedCount + ' пропущено' : total ? 'По вашим отметкам' : 'Появится после добавления плана') + '</div></div>';
  }

  const nextSubtitle = $('#todaySubtitle');
  if (nextSubtitle) nextSubtitle.textContent = nextItem
    ? 'Ближайшее · ' + pepName(nextItem.peptideId) + ' · ' + (dayKey(new Date(nextItem.datetimeISO).getTime()) === todayKey ? fmtTime(new Date(nextItem.datetimeISO).getTime()) : fmtDay(new Date(nextItem.datetimeISO).getTime()) + ' · ' + fmtTime(new Date(nextItem.datetimeISO).getTime()))
    : list.length ? 'План на сегодня обновлён' : futureItems.length ? 'Ближайшее событие запланировано на будущую дату' : 'Добавьте запись или отметьте самочувствие';

  const latestDiary = diary.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  const diaryPreview = $('#todayDiaryPreview');
  if (diaryPreview) {
    if (!latestDiary) {
      diaryPreview.innerHTML = '<div class="card today-empty-diary"><div class="muted small">Записей пока нет. Можно сохранить только вес, сон или заметку — необязательно заполнять всё.</div></div>';
    } else {
      const details = [
        Number(latestDiary.weight) > 0 ? '⚖ ' + esc(latestDiary.weight) + ' кг' : '',
        Number(latestDiary.sleep) > 0 ? 'Сон ' + esc(latestDiary.sleep) + ' ч' : '',
        latestDiary.symptom ? esc(latestDiary.symptom) : ''
      ].filter(Boolean);
      diaryPreview.innerHTML = '<div class="card today-diary-card"><div class="today-diary-date">' + esc(fmtDay(new Date(latestDiary.date + 'T00:00:00').getTime())) + '</div>' +
        '<div class="today-diary-details">' + (details.length ? details.join(' · ') : 'Запись без дополнительных показателей') + '</div></div>';
    }
  }

  const nextPanel = $('#todayNextEvent');
  if (nextPanel) {
    const dateLabel = timestamp => {
      const key = dayKey(timestamp);
      if (key === todayKey) return 'Сегодня';
      if (key === tomorrowKey) return 'Завтра';
      return fmtDay(timestamp);
    };
    const statusLabel = item => {
      const overdue = item.status === 'pending' && new Date(item.datetimeISO).getTime() < now.getTime();
      return item.status === 'done' ? 'Выполнено' : item.status === 'skipped' ? 'Пропущено' : overdue ? 'Просрочено' : 'Ожидает';
    };
    const statusClass = item => {
      const label = statusLabel(item);
      return label === 'Выполнено' ? 'done' : label === 'Просрочено' ? 'overdue' : label === 'Пропущено' ? 'skipped' : 'pending';
    };
    const renderPlanRow = item => {
      const ts = new Date(item.datetimeISO).getTime();
      const actions = item.status === 'pending'
        ? '<span class="today-plan-actions"><button type="button" class="btn" data-plan-status="done" data-plan-id="' + esc(item.id) + '">Сделано</button><button type="button" class="btn" data-plan-status="skipped" data-plan-id="' + esc(item.id) + '">Пропустить</button></span>'
        : '';
      return '<li class="today-plan-row is-' + statusClass(item) + '">' +
        '<span class="today-plan-row-time">' + fmtTime(ts) + '</span>' +
        '<span class="today-plan-row-copy"><b>' + esc(pepName(item.peptideId)) + '</b><small>' + esc(recordedDoseLabel(item)) + '</small></span>' +
        '<span class="today-plan-row-state">' + statusLabel(item) + '</span>' + actions + '</li>';
    };
    const overduePending = list.find(item => item.status === 'pending' && new Date(item.datetimeISO).getTime() < now.getTime()) || null;
    let primary = nextItem || overduePending || list.slice().reverse().find(item => item.status === 'done' || item.status === 'skipped') || null;
    if (primary) {
      const ts = new Date(primary.datetimeISO).getTime();
      const isFutureDate = ts >= dayEnd;
      const isOverdue = primary.status === 'pending' && ts < now.getTime();
      const remainingMinutes = Math.max(0, Math.ceil((ts - now.getTime()) / MIN));
      const remainingLabel = remainingMinutes >= 60
        ? Math.floor(remainingMinutes / 60) + ' ч' + (remainingMinutes % 60 ? ' ' + (remainingMinutes % 60) + ' мин' : '')
        : remainingMinutes + ' мин';
      const badgeLabel = statusLabel(primary);
      const badgeClass = statusClass(primary);
      const primaryActions = primary.status === 'pending'
        ? '<div class="today-plan-primary-actions"><button type="button" class="btn btn-primary" data-plan-status="done" data-plan-id="' + esc(primary.id) + '">Отметить выполненным</button><button type="button" class="btn" data-plan-status="skipped" data-plan-id="' + esc(primary.id) + '">Пропустить</button></div>'
        : '';
      const countdown = primary.status !== 'pending' ? '' : isOverdue
        ? '<span class="today-next-countdown">Нужно отметить</span>'
        : '<span class="today-next-countdown">' + (isFutureDate ? 'Запланировано' : 'через ' + remainingLabel) + '</span>';
      const primaryLabel = isFutureDate ? dateLabel(ts) + ' · ' + fmtTime(ts) : 'Сегодня · ' + fmtTime(ts);
      const others = planItems.filter(item => item.id !== primary.id);
      const grouped = new Map();
      others.forEach(item => {
        const key = dayKey(new Date(item.datetimeISO).getTime());
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(item);
      });
      const groupsHtml = Array.from(grouped.entries()).map(([key, items]) => {
        const groupTs = new Date(items[0].datetimeISO).getTime();
        const label = key === todayKey ? 'Сегодня' : key === tomorrowKey ? 'Завтра' : fmtDay(groupTs);
        return '<li class="today-plan-date-group"><b>' + esc(label) + '</b><ol>' + items.map(renderPlanRow).join('') + '</ol></li>';
      }).join('');
      nextPanel.innerHTML = '<section class="today-next-card today-plan-card">' +
        '<div class="today-next-top"><span class="today-eyebrow">План</span>' + countdown + '</div>' +
        '<div class="today-plan-primary-date">' + esc(primaryLabel) + '</div>' +
        '<div class="today-next-name">' + esc(pepName(primary.peptideId)) + '</div>' +
        '<div class="today-next-meta">' + esc(recordedDoseLabel(primary)) + '</div>' +
        '<span class="today-plan-status is-' + badgeClass + '">' + badgeLabel + '</span>' +
        (overdueCount ? '<div class="today-inline-warning">' + overdueCount + ' просрочено — проверьте отметки в плане</div>' : '') +
        primaryActions +
        (groupsHtml ? '<details class="today-plan-details"><summary>Показать весь план <span>' + others.length + '</span></summary><ul class="today-plan-groups">' + groupsHtml + '</ul></details>' : '') +
        '</section>';
    } else {
      const allMarked = list.length > 0 && list.every(item => item.status === 'done' || item.status === 'skipped');
      nextPanel.innerHTML = '<section class="today-next-card today-plan-card' + (allMarked ? ' today-next-card-complete' : '') + '">' +
        '<div class="today-next-top"><span class="today-eyebrow">План</span>' +
        (futureItems.length ? '<span class="today-next-countdown">' + futureItems.length + ' впереди</span>' : '') + '</div>' +
        '<div class="today-next-name">' + (allMarked ? 'На сегодня всё отмечено' : 'Пока нет ближайших событий') + '</div>' +
        '<div class="today-next-meta">' + (allMarked ? doneCount + ' выполнено · ' + skippedCount + ' пропущено' : futureItems.length ? 'Следующие события появятся в полном плане' : 'Запланированные события появятся здесь') + '</div>' +
        (planItems.length ? '<details class="today-plan-details"><summary>Показать весь план <span>' + planItems.length + '</span></summary><ul class="today-plan-groups"><li class="today-plan-date-group"><b>Сегодня</b><ol>' + list.map(renderPlanRow).join('') + '</ol></li></ul></details>' : '') +
        '</section>';
    }
    nextPanel.querySelectorAll('[data-plan-status]').forEach(button => {
      button.onclick = () => setStatus(button.dataset.planId, button.dataset.planStatus);
    });
  }

  const wellbeing = $('#todayWellbeing');
  if (wellbeing) {
    const sortedDiary = diary.slice().filter(entry => entry && entry.date).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const lastWeight = sortedDiary.find(entry => Number(entry.weight) > 0);
    const previousWeight = lastWeight ? sortedDiary.find(entry => entry !== lastWeight && String(entry.date) < String(lastWeight.date) && Number(entry.weight) > 0) : null;
    const lastSleep = sortedDiary.find(entry => Number(entry.sleep) > 0);
    const weightDelta = lastWeight && previousWeight ? Number(lastWeight.weight) - Number(previousWeight.weight) : null;
    const weightTrend = weightDelta == null ? '' : ' · ' + (weightDelta > 0 ? '+' : '') + (Math.round(weightDelta * 10) / 10) + ' кг к прошлой записи';
    const stateParts = [];
    if (lastWeight) stateParts.push('<div class="today-state-metric"><span>Вес</span><strong>' + esc(lastWeight.weight) + ' кг</strong><small>' + esc(fmtDay(new Date(lastWeight.date + 'T00:00:00').getTime())) + esc(weightTrend) + '</small></div>');
    if (lastSleep) stateParts.push('<div class="today-state-metric"><span>Сон</span><strong>' + esc(lastSleep.sleep) + ' ч</strong><small>' + esc(fmtDay(new Date(lastSleep.date + 'T00:00:00').getTime())) + '</small></div>');
    wellbeing.innerHTML = stateParts.length
      ? '<div class="card today-state-card"><div class="today-section-heading"><h3>Моё состояние</h3><span class="muted small">по последним записям</span></div><div class="today-state-grid">' + stateParts.join('') + '</div></div>'
      : '<div class="card today-state-empty"><span class="muted small">Здесь появятся последние вес и сон, если вы решите их записывать</span></div>';
  }
}
// Смена статуса инъекции
function setStatus(id, status, silent){
  const inj = byId(injections, id); if (!inj) return;
  const prev = inj.status;
  const proposed = Object.assign({}, inj, { status });
  const stockErr = inventoryGuard(proposed, inj);
  if (stockErr){ toast(stockErr); return; }
  syncVial(inj, prev, status); inj.status = status;
  if (status !== 'pending') inj.remindedAt = undefined;
  saveAll(); haptic('light'); renderToday(); renderHistory(); renderBanner(); renderVials(); renderCourses();
  if ($('#screen-chart').classList.contains('active')) drawChart();
  if (!silent) toast(STATUS_LABEL[status], () => setStatus(id, prev, true));
}

/* ================= Экран «История» ================= */
function fillHistFilter(){
  const sel = $('#histFilter'), cur = sel.value;
  sel.innerHTML = '<option value="">Все пептиды</option>';
  peptides.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  if ([].some.call(sel.options, o => o.value === cur)) sel.value = cur;
}
let histRange = 'all', overdueOnly = false;
// Попадает ли момент ts в выбранный период истории
function inRange(ts){
  if (histRange === 'all') return true;
  const n = new Date(); let a, b;
  if (histRange === 'today'){ a = new Date(n.getFullYear(), n.getMonth(), n.getDate()); b = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); }
  else if (histRange === 'week'){ const off = (n.getDay() + 6) % 7; a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - off); b = new Date(n.getFullYear(), n.getMonth(), n.getDate() - off + 7); }
  else { a = new Date(n.getFullYear(), n.getMonth(), 1); b = new Date(n.getFullYear(), n.getMonth() + 1, 1); }
  return ts >= a.getTime() && ts < b.getTime();
}
function setHistRange(r){
  histRange = r;
  document.querySelectorAll('#histRange button').forEach(x => x.classList.toggle('on', x.dataset.r === r));
}
document.querySelectorAll('#histRange button').forEach(b => b.onclick = () => { setHistRange(b.dataset.r); renderHistory(); });
$('#btnOverdueReset').onclick = () => { overdueOnly = false; renderHistory(); };

function renderHistory(){
  fillHistFilter();
  const f = $('#histFilter').value;
  const summary = $('#myInjectionSummary');
  if (summary) {
    const doneCount = injections.filter(i => i.status === 'done').length;
    const pendingCount = injections.filter(i => i.status === 'pending').length;
    const skippedCount = injections.filter(i => i.status === 'skipped').length;
    summary.textContent = injections.length
      ? 'Всего записей: ' + injections.length + ' · Сделано: ' + doneCount + ' · Ожидает: ' + pendingCount + ' · Пропущено: ' + skippedCount
      : 'Пока нет записей. Добавьте первую запись на вкладке «Сегодня».';
  }
  $('#btnOverdueReset').style.display = overdueOnly ? 'flex' : 'none';
  $('#btnOverdueAll').style.display = overdueOnly ? 'flex' : 'none';
  const list = injections
    .filter(i => !f || i.peptideId === f)
    .filter(i => inRange(new Date(i.datetimeISO).getTime()))
    .filter(i => !overdueOnly || isOverdue(i))
    .sort((a, b) => new Date(b.datetimeISO) - new Date(a.datetimeISO));
  const el = $('#histList'); el.innerHTML = '';
  if (!list.length){ el.innerHTML = '<div class="card muted" style="text-align:center">' + (overdueOnly ? 'Просроченных инъекций нет' : 'Нет записей за выбранный период') + '</div>'; return; }
  let lastKey = null;
  list.forEach(i => {
    const ts = new Date(i.datetimeISO).getTime(), key = dayKey(ts);
    if (key !== lastKey){
      lastKey = key;
      const head = document.createElement('div');
      head.innerHTML = '<div class="muted small" style="margin:14px 2px 6px">' + esc(fmtDay(ts)) + '</div>';
      el.appendChild(head);
    }
    const past = isPast(i);
    const cls = i.status === 'done' ? 'chip done' : i.status === 'skipped' ? 'chip skipped' : (past ? 'chip bad' : 'chip');
    const label = past ? 'Просрочено' : STATUS_LABEL[i.status];
    const editableInjection = pickerFormKind(byId(peptides,i.peptideId)) === 'injectable';
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>' + esc(pepName(i.peptideId)) + '</b> ' +
      '<span class="' + cls + '">' + label + '</span>' +
      '<div class="muted small">' + fmtTime(ts) + ' · ' + recordedDoseLabel(i) + (i.syringeType ? ' · ' + esc(syringeTypeLabel(i.syringeType)) : '') + (i.site ? ' · ' + esc(i.site) : '') + (i.note ? ' · ' + esc(i.note) : '') + '</div>' + fxLine(i) + consumablesLine(i) + '</div></div>' +
      (i.status === 'pending' ? '<div class="btn-row"><button class="btn" data-act="done">Сделано</button><button class="btn" data-act="skipped">Пропустить</button></div>' : '') +
      (editableInjection ? '<div class="btn-row"><button class="btn" data-act="edit-date" aria-label="Изменить дату">Дата</button><button class="btn" data-act="edit-dose" aria-label="Изменить дозу">Доза</button></div>' : '') +
      '<div class="btn-row"><button class="btn" data-act="edit">Изменить</button><button class="btn btn-danger" data-act="del">Удалить</button></div>';
    ['done', 'skipped'].forEach(a => { const b = div.querySelector('[data-act="' + a + '"]'); if (b) b.onclick = () => setStatus(i.id, a); });
    div.querySelector('[data-act="edit"]').onclick = () => openInjection(i.id);
    const editDateButton=div.querySelector('[data-act="edit-date"]');
    if(editDateButton)editDateButton.onclick=()=>openQuickEditRecord(i.id,'date');
    const editDoseButton=div.querySelector('[data-act="edit-dose"]');
    if(editDoseButton)editDoseButton.onclick=()=>openQuickEditRecord(i.id,'dose');
    div.querySelector('[data-act="del"]').onclick = () => askConfirm('Удалить запись?', 'Запись будет удалена безвозвратно.', () => {
      syncVial(i, i.status, 'pending');
      injections = injections.filter(x => x.id !== i.id); saveAll(); renderAll(); toast('Удалено');
    });
    el.appendChild(div);
  });
}
let quickEditRecordId=null,quickEditMode=null,quickEditOriginal=null;
function openQuickEditRecord(id,mode){
  const record=byId(injections,id);
  if(!record){toast('Запись больше не найдена');return}
  if(mode!=='date'&&mode!=='dose')return;
  quickEditRecordId=id;
  quickEditMode=mode;
  $('#quickEditError').hidden=true;
  $('#quickEditError').classList.remove('show');
  $('#quickEditError').textContent='';
  $('#quickEditDateFields').hidden=mode!=='date';
  $('#quickEditDoseFields').hidden=mode!=='dose';
  $('#quickEditCurrent').textContent=mode==='date'
    ? 'Сейчас: '+fmtDay(new Date(record.datetimeISO).getTime())+' · '+fmtTime(new Date(record.datetimeISO).getTime())
    : 'Сейчас: '+formatDoseNumber(Number(record.dose)||0)+' '+(record.unit||'');
  if(mode==='date'){
    $('#quickEditTitle').textContent='Изменить дату инъекции';
    $('#quickEditDate').value=String(record.datetimeISO||'').slice(0,16);
    $('#quickEditNote').textContent=record.courseId
      ? 'Запись связана с курсом. Изменится только выбранное событие, остальные события расписания останутся прежними.'
      : 'Выберите новую дату и время для этой записи.';
    quickEditOriginal={
      datetimeISO:String(record.datetimeISO||''),
      peptideId:record.peptideId,
      courseId:record.courseId||''
    };
    $('#quickEditSave').textContent='Проверить дату';
  }else{
    const unit=record.unit||'мг';
    $('#quickEditTitle').textContent='Изменить дозу';
    $('#quickEditDoseLabel').textContent='Новая доза · '+unit;
    $('#quickEditDose').value=String(record.dose??'');
    $('#quickEditNote').textContent='Единица измерения сохранится прежней: '+unit+'. Полный пересчёт единиц здесь не выполняется.';
    quickEditOriginal={
      dose:Number(record.dose),
      unit,
      status:record.status||'pending',
      stockId:stockIdOf(record),
      consumables:JSON.stringify(record.consumables||[]),
      datetimeISO:String(record.datetimeISO||''),
      peptideId:record.peptideId
    };
    $('#quickEditSave').textContent='Проверить дозу';
  }
  openModal('mQuickEdit');
}
function quickEditShowError(message){
  $('#quickEditError').textContent=message;
  $('#quickEditError').hidden=false;
  $('#quickEditError').classList.add('show');
}
function saveQuickEditRecord(){
  const record=byId(injections,quickEditRecordId);
  if(!record){quickEditShowError('Запись больше не найдена. Закройте окно и обновите историю.');return}
  const mode=quickEditMode,original=quickEditOriginal;
  let nextDateISO=null,nextTimestamp=null,nextDose=null;
  if(mode==='date'){
    const raw=$('#quickEditDate').value;
    nextTimestamp=raw?new Date(raw).getTime():NaN;
    if(!Number.isFinite(nextTimestamp)){quickEditShowError('Укажите корректные дату и время.');return}
    const duplicate=injections.find(other=>other.id!==record.id&&other.peptideId===record.peptideId&&other.status!=='skipped'&&Math.abs(new Date(other.datetimeISO).getTime()-nextTimestamp)<2*HOUR);
    if(duplicate){quickEditShowError('Похожая запись уже есть: '+fmtDT(new Date(duplicate.datetimeISO).getTime())+'. Проверьте дату и время.');return}
    nextDateISO=raw.length===16?raw+':00':raw;
    if(nextDateISO===String(record.datetimeISO||'')){closeModal($('#mQuickEdit'));toast('Дата не изменилась');return}
  }else if(mode==='dose'){
    const raw=String($('#quickEditDose').value||'').trim();
    nextDose=raw===''?NaN:Number(raw);
    if(!(Number.isFinite(nextDose)&&nextDose>0)){quickEditShowError('Доза должна быть числом больше нуля.');return}
    if(nextDose===Number(record.dose)){closeModal($('#mQuickEdit'));toast('Доза не изменилась');return}
    const stockErr=inventoryGuard({...record,dose:nextDose,unit:record.unit||'мг'},record);
    if(stockErr){quickEditShowError(stockErr);return}
  }else return;
  $('#quickEditError').hidden=true;
  $('#quickEditError').classList.remove('show');
  const previous=mode==='date'
    ? fmtDay(new Date(record.datetimeISO).getTime())+' · '+fmtTime(new Date(record.datetimeISO).getTime())
    : formatDoseNumber(Number(record.dose)||0)+' '+(record.unit||'');
  const next=mode==='date'
    ? fmtDay(nextTimestamp)+' · '+fmtTime(nextTimestamp)
    : formatDoseNumber(nextDose)+' '+(record.unit||'');
  const courseNote=mode==='date'&&record.courseId
    ? '\nБудет изменено только это событие курса.'
    : '';
  askConfirm(
    'Подтвердите изменения',
    (mode==='date'?'Дата и время':'Дозировка')+':\nБыло: '+previous+'\nСтанет: '+next+courseNote,
    ()=>{
      const latest=byId(injections,quickEditRecordId);
      if(!latest){closeModal($('#mQuickEdit'));toast('Запись больше не найдена');return}
      if(mode==='date'&&(
        String(latest.datetimeISO||'')!==original.datetimeISO||
        latest.peptideId!==original.peptideId||
        String(latest.courseId||'')!==original.courseId
      )){
        closeModal($('#mQuickEdit'));toast('Запись изменилась на другом устройстве. Откройте её заново.');return;
      }
      if(mode==='dose'&&(
        Number(latest.dose)!==original.dose||
        String(latest.unit||'мг')!==original.unit||
        String(latest.status||'pending')!==original.status||
        stockIdOf(latest)!==original.stockId||
        JSON.stringify(latest.consumables||[])!==original.consumables||
        String(latest.datetimeISO||'')!==original.datetimeISO||
        latest.peptideId!==original.peptideId
      )){
        closeModal($('#mQuickEdit'));toast('Запись или данные запасов изменились на другом устройстве. Откройте её заново.');return;
      }
      if(mode==='date'){
        const duplicate=injections.find(other=>other.id!==latest.id&&other.peptideId===latest.peptideId&&other.status!=='skipped'&&Math.abs(new Date(other.datetimeISO).getTime()-nextTimestamp)<2*HOUR);
        if(duplicate){quickEditShowError('Похожая запись уже есть: '+fmtDT(new Date(duplicate.datetimeISO).getTime())+'. Проверьте дату и время.');return}
      }
      if(mode==='date'){
        latest.datetimeISO=nextDateISO;
        latest.datetimeEpochMs=nextTimestamp;
      }else{
        const status=latest.status||'pending';
        const finalStockErr=inventoryGuard({...latest,dose:nextDose,unit:latest.unit||'мг'},latest);
        if(finalStockErr){quickEditShowError(finalStockErr);return}
        syncVial(latest,status,'pending');
        latest.dose=nextDose;
        syncVial(latest,'pending',status);
      }
      saveAll();
      closeModal($('#mQuickEdit'));
      quickEditRecordId=null;quickEditMode=null;quickEditOriginal=null;
      renderAll();
      toast(mode==='date'?'Дата записи обновлена':'Доза записи обновлена');
    },
    ()=>{}
  );
}
$('#quickEditDoseStepper').addEventListener('click',event=>{
  const button=event.target.closest('button[data-quick-dose-step]');
  if(!button)return;
  const record=byId(injections,quickEditRecordId);
  if(!record)return;
  adjustDoseInput($('#quickEditDose'),record.unit||'мг',Number(button.dataset.quickDoseStep));
});
$('#quickEditSave').addEventListener('click',saveQuickEditRecord);

$('#histFilter').onchange = renderHistory;

/* ================= Экран «Пептиды» ================= */
let catalogFavoritesOnly = false;
let catalogCompareIds = [], catalogCompareOpen = false;
function catalogStorage(){
  try { return window.localStorage; } catch (error) { return null; }
}
function catalogEvidence(item){ return CatalogEducation.summarize(item.id); }
function renderCatalogIntelligenceOverview(){
  const host=$('#catalogIntelligenceMetrics');
  if(!host)return;
  const visible=peptides.map(applyCatalogMetadata).filter(item=>item.catalogVisible!==false);
  const sourceTotal=visible.reduce((sum,item)=>sum+CatalogIntelligence.sourceCount(item,catalogEvidence(item)),0);
  const humanPkTotal=visible.filter(item=>hasValidatedHumanPK(item)).length;
  const average=visible.length
    ? Math.round(visible.reduce((sum,item)=>sum+CatalogIntelligence.completeness(item,catalogEvidence(item),hasValidatedHumanPK(item)).score,0)/visible.length)
    : 0;
  const metrics=[
    {value:visible.length,label:'Веществ в базе',meta:'Полный справочник'},
    {value:sourceTotal,label:'Ссылок на источники',meta:'Суммарно по карточкам'},
    {value:humanPkTotal,label:'Человеческая PK',meta:'Есть подтверждённые данные'},
    {value:average+'%',label:'Средняя полнота',meta:'Заполнение полей, не сила доказательств'}
  ];
  host.innerHTML=metrics.map(metric=>'<div class="catalog-metric"><strong>'+esc(metric.value)+'</strong><span>'+esc(metric.label)+'</span><small>'+esc(metric.meta)+'</small></div>').join('');
}
function catalogProfileSummaryMarkup(item){
  const profile=CatalogIntelligence.completeness(item,catalogEvidence(item),hasValidatedHumanPK(item));
  return '<div class="catalog-profile-inline"><div><span>Полнота научного профиля</span><b>'+profile.score+'%</b></div><div class="catalog-profile-track" role="progressbar" aria-label="Полнота научного профиля" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+profile.score+'"><span style="width:'+profile.score+'%"></span></div></div>';
}
function catalogProfileDetailMarkup(item){
  const profile=CatalogIntelligence.completeness(item,catalogEvidence(item),hasValidatedHumanPK(item));
  const missing=profile.missing.length
    ? '<p class="catalog-profile-missing">Не заполнено: '+profile.missing.map(esc).join(' · ')+'</p>'
    : '<p class="catalog-profile-missing">Основные структурные поля заполнены.</p>';
  return '<section class="catalog-profile-panel"><div class="catalog-panel-heading"><div><span class="catalog-section-eyebrow">DATA COVERAGE</span><h3>Полнота научного профиля</h3></div><strong>'+profile.score+'%</strong></div><div class="catalog-profile-track" role="progressbar" aria-label="Полнота научного профиля" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+profile.score+'"><span style="width:'+profile.score+'%"></span></div><div class="catalog-profile-meta">'+profile.completed+' из '+profile.total+' разделов заполнено · '+profile.sourceCount+' источников</div>'+missing+'<p class="muted small">Это показатель заполненности карточки, а не оценка эффективности, безопасности или качества доказательств вещества.</p></section>';
}
function catalogRelatedMarkup(item){
  const related=CatalogIntelligence.related(item,peptides);
  if(!related.length){
    return '<section class="catalog-related-panel"><div class="catalog-panel-heading"><div><span class="catalog-section-eyebrow">MOLECULAR NETWORK</span><h3>Связанные молекулы</h3></div></div><p class="muted small">В текущих структурированных данных нет подтверждённых связей для визуализации. Сходство названий не используется для вывода о родстве.</p></section>';
  }
  const positions=[[90,22],[157,61],[135,126],[45,126],[23,61],[90,154]];
  const nodes=related.slice(0,6);
  const links=nodes.map((node,index)=>{
    const x1=90,y1=87,x2=positions[index][0],y2=positions[index][1];
    const dx=x2-x1,dy=y2-y1,length=Math.sqrt(dx*dx+dy*dy)||1;
    const types=Array.isArray(node.relationTypes)&&node.relationTypes.length?node.relationTypes:[node.relationType];
    const SPACING=6;
    const offsets=types.map((_,i)=>(i-(types.length-1)/2)*SPACING);
    return types.map((type,typeIndex)=>{
      const offset=offsets[typeIndex];
      const ox=(-dy/length)*offset,oy=(dx/length)*offset;
      return '<line data-link-to="'+esc(node.id)+'" data-relation-type="'+esc(type)+'" x1="'+(x1+ox)+'" y1="'+(y1+oy)+'" x2="'+(x2+ox)+'" y2="'+(y2+oy)+'" class="catalog-network-edge"></line>';
    }).join('');
  }).join('');
  const circles=nodes.map((node,index)=>'<g class="catalog-network-hit" data-related-id="'+esc(node.id)+'"><circle cx="'+positions[index][0]+'" cy="'+positions[index][1]+'" r="26.2" fill="transparent" class="catalog-network-hit-area"></circle><circle cx="'+positions[index][0]+'" cy="'+positions[index][1]+'" r="13" class="catalog-network-node"></circle><text x="'+positions[index][0]+'" y="'+(positions[index][1]+3)+'" class="catalog-network-index">'+(index+1)+'</text></g>').join('');
  const labels=nodes.map((node,index)=>'<button type="button" class="catalog-related-item" data-related-id="'+esc(node.id)+'"><span class="catalog-related-index">'+(index+1)+'</span><span class="catalog-related-name">'+esc(node.name)+'</span><span class="catalog-related-type">'+esc(node.shared.join(' · '))+'</span><span class="catalog-related-open">↗</span></button>').join('');
  const relationCountWord=count=>{const mod100=count%100,mod10=count%10;if(mod100>=11&&mod100<=14)return 'связей';if(mod10===1)return 'связь';if(mod10>=2&&mod10<=4)return 'связи';return 'связей';};
  const hiddenCount=related.length-nodes.length;
  const moreMarkup=hiddenCount>0?'<p class="muted small catalog-related-more">Ещё '+hiddenCount+' '+relationCountWord(hiddenCount)+' '+(hiddenCount===1?'не показана':'не показаны')+' на графе</p>':'';
  const countLabel=related.length+' '+relationCountWord(related.length)+(hiddenCount>0?' · показано '+nodes.length:'');
  const relationLabels={target:'Общая мишень',mechanism:'Общий механизм',class:'Общий класс',component:'Компонент'};
  const activeTypes=[...new Set(nodes.flatMap(node=>Array.isArray(node.relationTypes)&&node.relationTypes.length?node.relationTypes:[node.relationType]))];
  const legend=activeTypes.map(type=>'<div class="catalog-network-legend-item"><svg class="catalog-network-legend-swatch" data-relation-type="'+esc(type)+'" viewBox="0 0 28 8" aria-hidden="true"><line x1="1" y1="4" x2="27" y2="4"></line></svg><span>'+esc(relationLabels[type]||type)+'</span></div>').join('');
  return '<section class="catalog-related-panel"><div class="catalog-panel-heading"><div><span class="catalog-section-eyebrow">MOLECULAR NETWORK</span><h3>Связанные молекулы</h3></div><span class="catalog-related-count">'+countLabel+'</span></div><div class="catalog-network-layout"><svg class="catalog-network-svg" viewBox="-5 -5 190 186" aria-hidden="true">'+links+'<circle cx="90" cy="87" r="24" class="catalog-network-core"></circle><text x="90" y="91" class="catalog-network-core-label">'+esc((Array.from(String(item&&item.name||'Вещество').trim()).slice(0,7).join(''))+(Array.from(String(item&&item.name||'Вещество').trim()).length>7?'…':''))+'</text>'+circles+'</svg><div class="catalog-related-list">'+labels+moreMarkup+'</div></div><p class="muted small catalog-network-parallel-note">Если у пары несколько связей — линии идут параллельно.</p><div class="catalog-network-legend" role="group" aria-label="Типы связей">'+legend+'</div><p class="muted small">Связи основаны на совпадении явно указанных мишеней, механизмов, классов действия или компонентных идентификаторов. Это не утверждение о взаимозаменяемости.</p></section>';
}
function bindCatalogRelatedButtons(){
  document.querySelectorAll('#pepCardBody [data-related-id]').forEach(node=>{
    const activate=()=>openPepCard(node.dataset.relatedId,node);
    node.onclick=activate;
    if(node.tagName.toLowerCase()!=='button'){
      node.onkeydown=event=>{
        if(event.key==='Enter'||event.key===' '){event.preventDefault();activate();}
      };
    }
  });
}
function renderCatalogRecent(){
  const el = $('#catalogRecent');
  if (!el) return;
  const recent = CatalogUX.getRecent(catalogStorage(), 5)
    .map(id => byId(peptides, id))
    .filter(p => p && p.catalogVisible !== false);
  el.innerHTML = '';
  if (!recent.length) return;
  const title = document.createElement('span');
  title.className = 'catalog-recent-label muted small';
  title.textContent = 'Недавно открывали';
  el.appendChild(title);
  recent.forEach(p => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'recent-chip';
    button.textContent = p.name;
    button.onclick = () => openPepCard(p.id);
    el.appendChild(button);
  });
}
function toggleCatalogFavorite(id){
  const result = CatalogUX.toggleFavorite(id, catalogStorage());
  if (!result.ok) toast('Не удалось сохранить избранное на этом устройстве');
  renderPeptides();
  renderCatalogRecent();
}
function compareCellMarkup(cell){
  const source = cell && cell.source;
  const link = source && /^https:\/\//.test(source.url)
    ? '<a class="catalog-compare-source" href="' + esc(source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(source.label || 'Источник') + ' ↗</a>'
    : '';
  return '<div>' + esc(cell && cell.value) + '</div>' + link;
}
function renderCatalogComparePanel(){
  const panel = $('#catalogComparePanel');
  if (!panel) return;
  if (!catalogCompareOpen || catalogCompareIds.length !== 2){ panel.hidden = true; return; }
  const left = byId(peptides, catalogCompareIds[0]), right = byId(peptides, catalogCompareIds[1]);
  if (!left || !right){ catalogCompareOpen = false; panel.hidden = true; return; }
  const rows = CompareUX.rows(left, right);
  panel.innerHTML =
    '<div class="row" style="align-items:flex-start;margin-bottom:10px"><div class="grow"><b>Сравнение карточек</b><div class="muted small">Различающиеся параметры отмечены. На узком экране таблицу можно прокручивать по горизонтали.</div></div><button type="button" class="icon-btn" id="btnCompareClose" aria-label="Закрыть сравнение">×</button></div>' +
    '<div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>Параметр</th><th>' + esc(left.name) + '</th><th>' + esc(right.name) + '</th></tr></thead><tbody>' +
    rows.map(row => '<tr><th scope="row">' + esc(row.label) + '</th><td class="' + (row.different ? 'compare-different' : '') + '">' + compareCellMarkup(row.left) + '</td><td class="' + (row.different ? 'compare-different' : '') + '">' + compareCellMarkup(row.right) + '</td></tr>').join('') +
    '</tbody></table></div>' +
    '<p class="muted small" style="margin:10px 0 0">Сравнение справочное. Здесь нет схем дозирования, расчётов приготовления и утверждений о взаимозаменяемости продуктов.</p>';
  panel.hidden = false;
  const close = panel.querySelector('#btnCompareClose');
  if (close) close.onclick = () => { catalogCompareOpen = false; renderCatalogComparePanel(); };
}
function renderCatalogCompare(){
  const bar = $('#catalogCompareBar');
  if (!bar) return;
  catalogCompareIds = catalogCompareIds.filter(id => byId(peptides, id));
  const selected = catalogCompareIds.map(id => byId(peptides, id));
  bar.hidden = selected.length === 0;
  const status = $('#catalogCompareStatus');
  if (status) status.textContent = 'Выбрано ' + selected.length + ' из 2: ' + selected.map(p => p.name).join(' · ');
  const openButton = $('#btnOpenCompare'), clearButton = $('#btnClearCompare');
  if (openButton) openButton.disabled = selected.length !== 2;
  if (clearButton) clearButton.disabled = selected.length === 0;
  if (selected.length !== 2) catalogCompareOpen = false;
  renderCatalogComparePanel();
}
function toggleCatalogCompare(id){
  const result = CompareUX.toggleSelection(catalogCompareIds, id, 2);
  if (!result.changed && result.limitReached){
    toast('Можно выбрать только две карточки. Сначала уберите одну из выбранных.');
    return;
  }
  catalogCompareIds = result.selected;
  catalogCompareOpen = false;
  renderPeptides();
}
$('#btnOpenCompare').onclick = () => {
  if (catalogCompareIds.length !== 2) return;
  catalogCompareOpen = true;
  renderCatalogCompare();
  $('#catalogComparePanel').scrollIntoView({behavior:'smooth', block:'start'});
};
$('#btnClearCompare').onclick = () => { catalogCompareIds = []; catalogCompareOpen = false; renderPeptides(); };
function renderCatalogCategoryShortcuts(){
  const host = $('#catalogCategoryShortcuts');
  if (!host) return;
  const visible = peptides.map(applyCatalogMetadata).filter(p => p.catalogVisible !== false);
  const categories = [
    {value:'all', label:'Все'},
    {value:'peptide', label:'Пептиды'},
    {value:'small_molecule', label:'Малые молекулы'},
    {value:'hormone', label:'Гормоны и другие'},
    {value:'steroid', label:'ААС / стероиды'},
    {value:'blend', label:'Смеси'},
    {value:'other', label:'Другие'}
  ];
  const selected = $('#catalogCategory') ? $('#catalogCategory').value : 'all';
  host.innerHTML = '';
  categories.forEach(category => {
    const count = category.value === 'all'
      ? visible.length
      : visible.filter(item => item.catalogType === category.value).length;
    if (category.value !== 'all' && count === 0) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'catalog-category-chip' + (selected === category.value ? ' active' : '');
    button.dataset.catalogCategory = category.value;
    button.setAttribute('aria-pressed', selected === category.value ? 'true' : 'false');
    button.textContent = category.label + ' · ' + count;
    host.appendChild(button);
  });
}
$('#catalogCategoryShortcuts').onclick = event => {
  const button = event.target.closest('button[data-catalog-category]');
  if (!button) return;
  $('#catalogCategory').value = button.dataset.catalogCategory;
  renderPeptides();
};
function renderPeptides(){
  const el = $('#pepList'); el.innerHTML = '';
  renderCatalogCategoryShortcuts();
  const q = $('#catalogSearch') ? $('#catalogSearch').value.trim() : '';
  const cat = $('#catalogCategory') ? $('#catalogCategory').value : 'all';
  const actionClass = $('#catalogActionClass') ? $('#catalogActionClass').value : 'all';
  const status = $('#catalogStatus') ? $('#catalogStatus').value : 'all';
  const focusArea = $('#catalogFocusArea') ? $('#catalogFocusArea').value : 'all';
  const evidenceGrade = $('#catalogEvidenceGrade') ? $('#catalogEvidenceGrade').value : 'all';
  const humanPkFilter = $('#catalogHumanPk') ? $('#catalogHumanPk').value : 'all';
  const sourcesFilter = $('#catalogSources') ? $('#catalogSources').value : 'all';
  const profileFilter = $('#catalogProfile') ? $('#catalogProfile').value : 'all';
  const favorites = CatalogUX.getFavorites(catalogStorage());
  const recent = CatalogUX.getRecent(catalogStorage(), 5);
  const groupedByAction = actionClass === 'all' && !q && !catalogFavoritesOnly;
  const list = peptides.map(applyCatalogMetadata).filter(p =>
    p.catalogVisible !== false &&
    (cat === 'all' || p.catalogType === cat) &&
    (actionClass === 'all' || p.actionClass === actionClass) &&
    (status === 'all' || p.catalogStatus === status) &&
    (focusArea === 'all' || (Array.isArray(p.focusAreas) && p.focusAreas.includes(focusArea))) &&
    CatalogIntelligence.matches(p,{evidenceGrade,humanPk:humanPkFilter,sources:sourcesFilter,profile:profileFilter},catalogEvidence(p),hasValidatedHumanPK(p)) &&
    (!catalogFavoritesOnly || favorites.includes(p.id)) &&
    catalogSearchScore(p, q) > 0
  ).sort((a,b) =>
    (groupedByAction ? String(a.actionClassLabel||'').localeCompare(String(b.actionClassLabel||''),'ru') : 0) ||
    Number(favorites.includes(b.id))-Number(favorites.includes(a.id)) ||
    Number(!!b.catalogFeatured)-Number(!!a.catalogFeatured) ||
    Number(recent.includes(b.id))-Number(recent.includes(a.id)) ||
    catalogSearchScore(b,q) - catalogSearchScore(a,q) ||
    a.name.localeCompare(b.name, 'ru')
  );
  const visibleTotal = peptides.filter(p=>p.catalogVisible!==false).length;
  renderCatalogIntelligenceOverview();
  $('#catalogCount').textContent = 'Найдено: ' + list.length + ' из ' + visibleTotal +
    ' доступных · поиск по названиям, синонимам, кодам и мишеням';
  const activeFilters = [cat !== 'all', actionClass !== 'all', status !== 'all', focusArea !== 'all', evidenceGrade !== 'all', humanPkFilter !== 'all', sourcesFilter !== 'all', profileFilter !== 'all'].filter(Boolean).length;
  const filterSummary = $('#catalogFilterSummary');
  if (filterSummary) filterSummary.textContent = activeFilters ? 'Активно фильтров: ' + activeFilters : 'Без дополнительных фильтров';
  const favToggle = $('#catalogFavoritesToggle');
  if (favToggle){
    favToggle.classList.toggle('on', catalogFavoritesOnly);
    favToggle.setAttribute('aria-pressed', catalogFavoritesOnly ? 'true' : 'false');
    favToggle.textContent = catalogFavoritesOnly ? '★ Показаны избранные' : '☆ Только избранное';
  }
  renderCatalogRecent();
  renderCatalogCompare();
  if (!list.length){
    el.innerHTML = '<div class="card muted" style="text-align:center">' +
      (catalogFavoritesOnly && !favorites.length ? 'Пока нет избранных карточек. Нажмите ☆ рядом с названием соединения.' :
      'Ничего не найдено. Проверьте написание или нажмите «Сбросить фильтры».') + '</div>';
    return;
  }
  let currentGroup = null;
  list.forEach(p => {
    if (groupedByAction && p.actionClass !== currentGroup){
      currentGroup = p.actionClass;
      const heading = document.createElement('div');
      heading.className = 'catalog-action-heading';
      heading.innerHTML = '<b>' + esc(p.actionClassLabel || 'Другие соединения') + '</b>';
      el.appendChild(heading);
    }
    const kind = catalogTypeLabel(p.catalogType);
    const statusLabel = {
      approved:'Одобрено для отдельных показаний',
      clinical:'Клиническое исследование',
      preclinical:'Доклинические данные',
      research:'Исследовательское / ограниченные данные',
      jurisdiction_dependent:'Регистрация зависит от страны / формы',
      regulatory_review:'Регуляторное рассмотрение',
      topical:'Косметический ингредиент / наружная форма',
      complex:'Смесь / комплекс'
    }[p.catalogStatus] || 'Статус не проверен';
    const human = p.pkDetails && p.pkDetails.human;
    const pkLabel = human && human.halfLifeText ? 'Человеческий t½: ' + human.halfLifeText :
      (p.pkDetails && p.pkDetails.nonclinical && p.pkDetails.nonclinical.length ? 'Только доклиническая PK' : 'Человеческие PK не установлены');
    const focusTags = (p.focusAreas || []).map(key => FOCUS_AREA_LABELS[key]).filter(Boolean).map(label => '<span class="catalog-chip">' + esc(label) + '</span>').join('');
    const importChip = p.recordOrigin === 'user_submitted' ? '<span class="catalog-chip">Из пользовательского списка · не проверено</span>' : '';
    const favorite = favorites.includes(p.id);
    const compareSelected = catalogCompareIds.includes(p.id);
    const div = document.createElement('div');
    div.className = 'card catalog-card';
    div.setAttribute('role','group');
    div.innerHTML = '<div class="row"><div class="grow"><button type="button" class="catalog-open-btn" aria-label="Открыть карточку '+esc(p.name)+'"><b>' + esc(p.name) + '</b></button>' +
      (p.isCustom ? ' <span class="chip">личная запись</span>' : '') +
      (p.catalogFeatured ? ' <span class="catalog-chip featured-chip">Популярное / новое</span>' : '') +
      '<div style="margin-top:4px"><span class="catalog-chip">' + esc(kind) + '</span><span class="catalog-chip">' + esc(statusLabel) + '</span><span class="catalog-chip">' + esc(p.actionClassLabel || 'Класс не указан') + '</span>' + focusTags + importChip + '</div>' +
      '<div class="muted small">' + esc((p.target || 'Мишень не указана')) + ' · ' + esc(pkLabel) + '</div>' + catalogProfileSummaryMarkup(p) + catalogResearchListSummaryMarkup(p) + '</div>' +
      '<div class="catalog-card-actions"><button type="button" class="catalog-fav-btn" aria-label="' + (favorite ? 'Убрать из избранного' : 'Добавить в избранное') + '" aria-pressed="' + (favorite ? 'true' : 'false') + '">' + (favorite ? '★' : '☆') + '</button>' +
      '<button type="button" class="catalog-compare-btn" aria-label="' + (compareSelected ? 'Убрать из сравнения' : 'Добавить в сравнение') + '" aria-pressed="' + (compareSelected ? 'true' : 'false') + '">' + (compareSelected ? '✓' : '⇄') + '</button></div></div>';
    div.querySelector('.catalog-open-btn').onclick = event => openPepCard(p.id, event.currentTarget);
    div.querySelector('.catalog-fav-btn').onclick = () => toggleCatalogFavorite(p.id);
    div.querySelector('.catalog-compare-btn').onclick = () => toggleCatalogCompare(p.id);
    el.appendChild(div);
  });
}
$('#catalogFavoritesToggle').onclick = () => { catalogFavoritesOnly = !catalogFavoritesOnly; renderPeptides(); };
function applyAccessibleTextPreference(){
  const enabled=CatalogUX.getLargeText(catalogStorage());
  document.body.classList.toggle('large-text',enabled);
  const button=$('#btnTextSize');
  if(button){const visibleLabel=enabled?'A−':'A+';button.setAttribute('aria-pressed',enabled?'true':'false');button.textContent=visibleLabel;button.setAttribute('aria-label',enabled?'A− Отключить крупный текст':'A+ Увеличить размер текста');}
}
$('#btnTextSize').onclick=()=>{
  const enabled=!document.body.classList.contains('large-text');
  CatalogUX.setLargeText(enabled,catalogStorage());
  applyAccessibleTextPreference();
};
applyAccessibleTextPreference();
let catalogSearchDebounceTimer = null;
$('#catalogSearch').oninput = () => {
  if (catalogSearchDebounceTimer !== null) clearTimeout(catalogSearchDebounceTimer);
  catalogSearchDebounceTimer = setTimeout(() => {
    catalogSearchDebounceTimer = null;
    renderPeptides();
  }, 175);
};
$('#catalogCategory').onchange = renderPeptides;
$('#catalogActionClass').onchange = renderPeptides;
$('#catalogStatus').onchange = renderPeptides;
$('#catalogFocusArea').onchange = renderPeptides;
['catalogEvidenceGrade','catalogHumanPk','catalogSources','catalogProfile'].forEach(id=>{ const control=$('#'+id); if(control) control.onchange=renderPeptides; });
$('#catalogResetFilters').onclick = () => {
 $('#catalogSearch').value='';
 $('#catalogCategory').value='all';
 $('#catalogActionClass').value='all';
 $('#catalogStatus').value='all';
 $('#catalogFocusArea').value='all';
 ['catalogEvidenceGrade','catalogHumanPk','catalogSources','catalogProfile'].forEach(id=>{ const control=$('#'+id); if(control) control.value='all'; });
 catalogFavoritesOnly=false;
 const filterDetails=$('#catalogFilterDetails');
 if(filterDetails)filterDetails.open=false;
 renderPeptides();
};
function fillCatalogActionClasses(){
 const select=$('#catalogActionClass'); if(!select || select.dataset.ready==='true')return;
 Object.entries(ACTION_CLASSES).forEach(([value,label])=>{
  const option=document.createElement('option'); option.value=value; option.textContent=label; select.appendChild(option);
 });
 select.dataset.ready='true';
}
fillCatalogActionClasses();
// Строка «ключ — значение» для карточки
const kv = (k, v) => '<div class="kv"><span>' + k + '</span><b>' + esc(v || '—') + '</b></div>';
// Pen calculator and stock inventory: device values are read from the exact product label.
let stockCalcSummary = null;
let penDoseSummary = null;
function stockCalcOptionalNum(id){
  const value = $('#' + id).value;
  return String(value == null ? '' : value).trim() === '' ? null : DEVICE_INVENTORY.parseNum(value);
}
function stockCalcPenFields(){
  return {
    totalUnits: stockCalcOptionalNum('calc-total-units'),
    cartridgeMl: stockCalcOptionalNum('calc-total-ml'),
    drugMg: stockCalcOptionalNum('calc-total-mg'),
    maxSingleUnits: stockCalcOptionalNum('calc-max-single')
  };
}
function stockCalcSyringeMl(){
  const type = $('#calc-syringe-type').value;
  $('#calc-custom-wrap').hidden = type !== 'custom';
  return type === 'custom' ? DEVICE_INVENTORY.parseNum($('#calc-custom-ml').value) : DEVICE_INVENTORY.parseNum(type);
}
function renderPenDoseCalculator(){
  const out = $('#calc-dose-output');
  if (!out) return;
  penDoseSummary = null;
  const doseRaw = $('#calc-target-dose-mg').value;
  const stepRaw = $('#calc-step-units').value;
  const confirmed = $('#calc-label-confirm').checked;
  if (String(doseRaw || '').trim() === ''){
    out.innerHTML = '<span class="muted small">Введите дозу из назначения и подтвердите паспортные данные конкретной ручки.</span>';
    return;
  }
  const result = DEVICE_INVENTORY.calculatePenDose(stockCalcPenFields(), doseRaw, stepRaw, confirmed);
  if (!result.ok){
    out.innerHTML = '<span class="err show">' + esc(result.error) + '</span>';
    return;
  }
  penDoseSummary = result;
  const fmt = DEVICE_INVENTORY.format;
  const warningStep = result.stepAligned
    ? '<div class="calc-status-ok">Расчётное значение совпадает с указанным шагом установки.</div>'
    : '<div class="calc-status-warn">Точное значение не соответствует указанному шагу ручки. Не округляйте результат самостоятельно; сверьте параметры с инструкцией и специалистом.</div>';
  const warningMax = result.exceedsMax
    ? '<div class="calc-status-warn">Расчётное значение выше максимума окна этой ручки. Не делите дозу автоматически и не меняйте схему введения — проверьте назначение с врачом или фармацевтом.</div>'
    : '';
  out.innerHTML =
    '<div class="calc-output-grid">' +
      '<div><span class="muted small">Расчётное значение шкалы</span><b class="calc-dose-value">' + fmt(result.doseUnits, 3) + ' ед.</b></div>' +
      '<div><span class="muted small">Соответствующий объём</span><b>' + fmt(result.volumeMl, 3) + ' мл</b></div>' +
      '<div><span class="muted small">Содержание на 1 ед. шкалы</span><b>' + fmt(result.mgPerUnit, 5) + ' мг/ед.</b></div>' +
      '<div><span class="muted small">Введённая назначенная доза</span><b>' + fmt(result.requestedDoseMg, 3) + ' мг</b></div>' +
    '</div>' + warningStep + warningMax +
    '<button type="button" class="btn" id="calc-dose-copy" style="margin-top:10px">Копировать результат</button>';
  $('#calc-dose-copy').addEventListener('click', copyPenDoseSummary);
}
async function copyPenDoseSummary(){
  if (!penDoseSummary) return;
  const r = penDoseSummary, fmt = DEVICE_INVENTORY.format;
  const text = [
    'Расчёт по маркировке конкретной шприц-ручки',
    'Назначенная доза: ' + fmt(r.requestedDoseMg, 3) + ' мг',
    'Расчётное значение шкалы: ' + fmt(r.doseUnits, 3) + ' ед.',
    'Соответствующий объём: ' + fmt(r.volumeMl, 3) + ' мл',
    'Содержание на 1 ед. шкалы: ' + fmt(r.mgPerUnit, 5) + ' мг/ед.',
    'Шаг установки совпадает: ' + (r.stepAligned ? 'да' : 'нет'),
    'Выше максимума окна: ' + (r.exceedsMax ? 'да' : 'нет'),
    'Сверьте результат с маркировкой, инструкцией устройства и назначением.'
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast('Результат скопирован');
    haptic('light');
  } catch (error) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    toast(copied ? 'Результат скопирован' : 'Не удалось скопировать результат');
    haptic('light');
  }
}
function renderStockCalculator(){
  const out = $('#calc-stock-output');
  if (!out) return;
  const pen = stockCalcPenFields();
  const remainingRaw = stockCalcOptionalNum('calc-remaining-ml');
  const syringeMl = stockCalcSyringeMl();
  const empty = ['calc-total-mg','calc-total-ml','calc-total-units','calc-max-single','calc-remaining-ml']
    .every(id => String($('#' + id).value || '').trim() === '');
  stockCalcSummary = null;
  if (empty || remainingRaw == null){
    out.innerHTML = '<span class="muted small">Для учёта запаса укажите фактический остаток жидкости в мл. Расчёт назначенной дозы отображается выше отдельно.</span>';
    return;
  }
  const result = DEVICE_INVENTORY.summarizeInventory(pen, remainingRaw, syringeMl);
  if (!result.ok){
    out.innerHTML = '<span class="err show">' + esc(result.error) + '</span>';
    return;
  }
  stockCalcSummary = result;
  const fmt = DEVICE_INVENTORY.format;
  const scaleRow = result.totalUnits != null
    ? '<div><span class="muted small">Общая шкала по маркировке</span><b>' + fmt(result.totalUnits, 2) + ' ед.</b></div>' +
      '<div><span class="muted small">Максимум окна по инструкции</span><b>' + fmt(result.maxSingleUnits, 2) + ' ед.</b></div>'
    : '';
  const compare = result.totalVolumeFits
    ? 'Полный объём картриджа не превышает номинальную вместимость выбранного цилиндра.'
    : 'Полный объём картриджа больше номинальной вместимости выбранного цилиндра.';
  out.innerHTML =
    '<div class="calc-output-grid">' +
      '<div><span class="muted small">Всего вещества по маркировке</span><b>' + fmt(result.totalDrugMg, 3) + ' мг</b></div>' +
      '<div><span class="muted small">Остаток вещества (оценка запасов)</span><b>' + fmt(result.remainingDrugMg, 3) + ' мг</b></div>' +
      '<div><span class="muted small">Объём картриджа</span><b>' + fmt(result.cartridgeMl, 3) + ' мл</b></div>' +
      '<div><span class="muted small">Остаток жидкости</span><b>' + fmt(result.remainingMl, 3) + ' мл</b></div>' +
      '<div><span class="muted small">Вместимость цилиндра шприца</span><b>' + fmt(result.syringeCapacityMl, 3) + ' мл</b></div>' +
      scaleRow +
    '</div>' +
    '<div class="muted small" style="margin-top:8px">' + compare + '</div>' +
    '<div class="muted small">Этот блок предназначен для учёта объёма запаса. Пересчёт назначенной дозы в шкалу ручки и объём жидкости показан в блоке выше.</div>';
}
function loadStockCalculatorSettings(){
  const saved = DEVICE_INVENTORY.loadPen();
  if (!saved) return;
  $('#calc-total-units').value = saved.totalUnits;
  $('#calc-total-ml').value = saved.cartridgeMl;
  $('#calc-total-mg').value = saved.drugMg;
  $('#calc-max-single').value = saved.maxSingleUnits;
}
function saveStockCalculatorSettings(){
  const pen = stockCalcPenFields();
  const result = DEVICE_INVENTORY.savePen(pen);
  if (!result.ok){ toast(result.error); haptic('light'); return; }
  toast('Паспортные параметры устройства сохранены');
  haptic('light');
  renderStockCalculator();
}
async function copyStockCalculatorSummary(){
  if (!stockCalcSummary){ toast('Сначала введите корректные данные'); haptic('light'); return; }
  const p = stockCalcPenFields(), r = stockCalcSummary, fmt = DEVICE_INVENTORY.format;
  const lines = [
    'Сверка маркировки и остатка запаса',
    'Всего: ' + fmt(r.totalDrugMg, 3) + ' мг / ' + fmt(r.cartridgeMl, 3) + ' мл',
    'Остаток: ' + fmt(r.remainingMl, 3) + ' мл; оценка остатка вещества: ' + fmt(r.remainingDrugMg, 3) + ' мг',
    'Номинальная вместимость цилиндра: ' + fmt(r.syringeCapacityMl, 3) + ' мл',
    p.totalUnits != null ? 'Общая шкала по маркировке: ' + fmt(p.totalUnits, 2) + ' ед.' : '',
    p.maxSingleUnits != null ? 'Максимум окна по инструкции: ' + fmt(p.maxSingleUnits, 2) + ' ед.' : '',
    'Сводка предназначена только для учёта запасов; не является расчётом дозы.'
  ].filter(Boolean).join('\n');
  try {
    await navigator.clipboard.writeText(lines);
    toast('Сводка скопирована');
    haptic('light');
  } catch (error) {
    toast('Буфер обмена недоступен в этом окне');
    haptic('light');
  }
}
function initStockCalculator(){
  const form = $('#stock-calc-form');
  if (!form) return;
  const stockDetails = $('#stockCalculator');
  if (stockDetails) stockDetails.addEventListener('toggle', () => {
    if (!stockDetails.open) return;
    const firstField = $('#calc-total-mg');
    if (firstField) setTimeout(() => {
      try { firstField.focus({ preventScroll: true }); } catch (error) { firstField.focus(); }
    }, 120);
  });
  loadStockCalculatorSettings();
  form.addEventListener('submit', event => {
    event.preventDefault();
    renderStockCalculator();
    renderPenDoseCalculator();
    if (penDoseSummary && TG && TG.HapticFeedback) {
      try { TG.HapticFeedback.notificationOccurred(
        penDoseSummary.exceedsMax || !penDoseSummary.stepAligned ? 'warning' : 'success'
      ); } catch (error) {}
    }
  });
  ['calc-total-units','calc-total-mg','calc-total-ml','calc-max-single'].forEach(id => {
    $('#' + id).addEventListener('input', () => {
      renderStockCalculator();
      renderPenDoseCalculator();
    });
  });
  ['calc-remaining-ml','calc-custom-ml'].forEach(id => {
    $('#' + id).addEventListener('input', renderStockCalculator);
  });
  ['calc-target-dose-mg','calc-step-units'].forEach(id => {
    $('#' + id).addEventListener('input', renderPenDoseCalculator);
  });
  $('#calc-label-confirm').addEventListener('change', renderPenDoseCalculator);
  $('#calc-syringe-type').addEventListener('change', renderStockCalculator);
  $('#calc-save-pen').addEventListener('click', saveStockCalculatorSettings);
  $('#calc-copy').addEventListener('click', copyStockCalculatorSummary);
  $('#calc-reset').addEventListener('click', () => {
    form.reset();
    DEVICE_INVENTORY.clearPen();
    stockCalcSummary = null;
    penDoseSummary = null;
    renderStockCalculator();
    renderPenDoseCalculator();
    toast('Поля калькулятора очищены');
    haptic('light');
  });
  renderStockCalculator();
  renderPenDoseCalculator();
}
initStockCalculator();

// Карточка соединения: научные поля отделены от личных записей.

// Карточка соединения: научные поля отделены от личных записей.

function pkDetailsMarkup(item){
 const details=item.pkDetails||{},human=details.human||{},rows=[];
 const fieldSource=(key)=>{
  const raw=human.fieldSources&&human.fieldSources[key];
  if(typeof raw==='string')return {url:raw,label:'Источник поля'};
  if(raw&&typeof raw==='object'&&raw.url)return raw;
  const url=human.sourceUrl||item.sourceUrl;
  return url?{url,label:human.sourceLabel||item.sourceLabel||'Источник PK'}:null;
 };
 const add=(label,value,key)=>{
  if(value==null||value==='')return;
  const content=kv(label,value);
  const source=key&&fieldSource(key);
  const link=source&&typeof source.url==='string'&&/^https:\/\//.test(source.url)
    ? '<a class="pk-field-source" href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(source.label||'Источник поля')+' — открыть источник для поля '+esc(label)+'">'+esc(source.label||'Источник поля')+' ↗</a>'
    : '';
  rows.push('<div class="pk-field-row">'+content+link+'</div>');
 };
 add('Человеческий терминальный t½',human.halfLifeText||'Не установлен','halfLife');
 add('Изученная форма / путь',human.route,'route');
 add('Популяция / дизайн',human.population,'population');
 add('Tmax',human.tmax,'tmax');
 add('Абсолютная биодоступность',human.bioavailability,'bioavailability');
 add('Объём распределения',human.volumeDistribution,'volumeDistribution');
 add('Связывание с белками',human.proteinBinding,'proteinBinding');
 add('Клиренс',human.clearance,'clearance');
 add('Накопление',human.accumulation,'accumulation');
 add('Метаболизм',human.metabolism,'metabolism');
 add('Выведение',human.excretion,'excretion');
 add('Оценка по родственной молекуле (не собственный t½)',details.referenceEstimate&&details.referenceEstimate.valueText,'referenceEstimate');
 if(details.referenceEstimate&&details.referenceEstimate.relationship)add('Ограничения оценки',details.referenceEstimate.relationship,'referenceEstimate');
 add('Ограничения / примечания',human.note||details.evidenceNote,'note');
 (details.additional||[]).forEach(x=>add(x.label,x.value,x.key));
 const confidence=human.confidenceLabel||(
   item.pkEvidence==='label'?'Инструкция регулятора / производителя':
   item.pkEvidence==='human_study'?'Опубликованное исследование у людей':
   item.pkEvidence==='preclinical'?'Только доклинические источники':
   'Человеческие PK-данные не установлены или не проверены'
 );
 const confidenceRow=kv('Уровень доказательности',confidence);
 const animals=(details.nonclinical||[]).map(x=>{
  const species=x.species||'Доклинические данные';
  const source=x.sourceUrl&&/^https:\/\//.test(x.sourceUrl)
   ? '<a class="pk-field-source" href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="Источник доклинических данных: '+esc(species)+'">'+esc(x.sourceLabel||'Источник доклинических данных')+' ↗</a>'
   : '';
  return '<div class="pk-animal"><b>'+esc(species)+'</b><span>'+
   esc([x.route,x.halfLifeText?'t½ '+x.halfLifeText:''].filter(Boolean).join(' · '))+'</span>'+source+'</div>';
 }).join('');
 const unknown=human.status==='not_established'?'<div class="pk-unknown">Человеческий PK-профиль не установлен. Значения животных, клеточных моделей и длительность эффекта не подменяют человеческий t½.</div>':'';
 return '<section class="pk-panel"><b>Фармакокинетика</b><div class="pk-confidence">'+confidenceRow+'</div><div class="pk-grid">'+rows.join('')+'</div>'+unknown+
 (animals?'<div class="pk-subtitle">Доклинические данные — не для человеческого графика</div>'+animals:'')+
 '<p class="muted small">PK зависит от молекулярной формы, соли, формуляции, пути и популяции исследования. Не переносить параметры между продуктами автоматически.</p></section>';
}



function catalogEducationMarkup(item){
 const info=item&&CatalogEducation.get(item.id);
 if(!info)return '';
 const row=(label,value)=>value?'<div class="catalog-education-row"><b>'+esc(label)+'</b><p>'+esc(value)+'</p></div>':'';
 const grade=CatalogEducation.summarize(item.id);
 const gradeMarkup=grade.available
   ? '<div class="catalog-evidence-grade" data-grade="'+esc(grade.evidenceGrade)+'"><b>'+esc(grade.evidenceGradeLabel)+'</b><p>'+esc(grade.evidenceGradeNote)+'</p></div>'
   : '';
 const effects=(info.effects||[]).map(effect=>{
   const level=CatalogEducation.effectLevelLabels[effect.level]||'Уровень данных не классифицирован';
   const source=effect.sourceUrl&&/^https:\/\//.test(effect.sourceUrl)
     ? '<a class="catalog-education-source" href="'+esc(effect.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(effect.sourceLabel||'Источник эффекта')+' ↗</a>'
     : '';
   return '<article class="catalog-effect-row"><div class="catalog-effect-heading"><b>'+esc(effect.title)+'</b><span class="catalog-effect-level" data-level="'+esc(effect.level)+'">'+esc(level)+'</span></div><p>'+esc(effect.detail)+'</p>'+source+'</article>';
 }).join('');
 const sources=(info.sources||[]).filter(s=>s&&typeof s.url==='string'&&/^https:\/\//.test(s.url)).map(s=>'<a class="catalog-education-source" href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label||'Источник')+' ↗</a>').join('');
 return '<section class="catalog-education-panel"><h3>Клинический контекст, доказательства и безопасность</h3>' +
   gradeMarkup +
   row('Где изучается / применяется',info.useContext) +
   row('Что известно об эффективности',info.evidence) +
   '<div class="catalog-effect-list"><b class="catalog-education-subhead">Описанные и предполагаемые эффекты</b>'+effects+'</div>' +
   row('Безопасность и ограничения',info.safety) +
   row('Что известно о сроках исследований',info.studyContext) +
   (sources?'<div class="catalog-education-sources"><b>Источники и материалы для проверки</b><div>'+sources+'</div></div>':'') +
   '<p class="muted small">Метка рядом с каждым эффектом показывает уровень доказательств. Эффекты из животных и клеточных моделей, а также теоретические гипотезы не означают доказанную эффективность у людей. Длительность исследования не является рекомендованным курсом лечения.</p>' +
   '</section>';
}

function catalogResearchListSummaryMarkup(item){
  const summary=CatalogEducation.summarize(item.id);
  if(!summary.available){
    return '<div class="catalog-research-summary is-empty"><b>Научная сводка не добавлена</b><span>Структурированная сводка пока не внесена</span></div>';
  }
  const categories=summary.categories.map(label=>'<span class="catalog-research-tag">'+esc(label)+'</span>').join('');
  const grade='<div class="catalog-research-grade" data-grade="'+esc(summary.evidenceGrade)+'"><b>'+esc(summary.evidenceGradeLabel)+'</b></div>';
  const sources=summary.sourceCount
    ? summary.sourceCount+' ссылок на источники'
    : 'Ссылки на публикации не внесены';
  return '<div class="catalog-research-summary" aria-label="Сводка исследований">'+
    '<div class="catalog-research-heading"><b>Исследования</b><span>'+esc(sources)+'</span></div>'+
    grade+
    '<div class="catalog-research-tags">'+categories+'</div>'+
    '</div>';
}

function catalogQuickSummaryMarkup(item, status, pk, sourceCount){
  const hasHumanPK=hasValidatedHumanPK(item);
  const education=CatalogEducation.get(item.id);
  const count=Number(sourceCount)||0;
  const sourceLabel=count===1?'1 ссылка на источник':count+' ссылок на источники';
  return '<section class="catalog-quick-summary" aria-label="Краткая сводка">' +
    '<div class="catalog-summary-tile"><span>Статус</span><b>'+esc(status)+'</b></div>' +
    '<div class="catalog-summary-tile"><span>Период полувыведения у людей</span><b>'+esc(hasHumanPK?pk:'Нет подтверждённых данных')+'</b></div>' +
    '<div class="catalog-summary-tile"><span>Научные материалы</span><b>'+esc(education?sourceLabel:'Обзор пока не добавлен')+'</b></div>' +
    '</section>';
}

function openPepCard(id, trigger){
  const p = byId(peptides, id); if (!p) return;
  CatalogUX.addRecent(id,catalogStorage());
  renderCatalogRecent();
  applyCatalogMetadata(p);
  const kind = catalogTypeLabel(p.catalogType);
  const status = {approved:'Одобрено для отдельных показаний',clinical:'Клиническое исследование',preclinical:'Доклинические данные',research:'Исследовательское / статус ограничен'}[p.catalogStatus] || 'Статус не проверен';
  const human = p.pkDetails && p.pkDetails.human;
  const pk = hasValidatedHumanPK(p) ? (human.halfLifeText || (p.halfLifeHours ? p.halfLifeHours + ' ч' : 'Диапазон: '+p.halfLifeRangeHours.join('–')+' ч')) : ((human && human.halfLifeText) || 'Человеческий t½ не установлен');
  const sourceRows = [];
  const sourceMap = new Map();
  const addPKSource = (url,label) => { if (typeof url === 'string' && url.startsWith('https://') && !sourceMap.has(url)) sourceMap.set(url,label || 'Источник'); };
  addPKSource(p.sourceUrl,p.sourceLabel); addPKSource(human && human.sourceUrl,human && human.sourceLabel);
  (p.sources || []).forEach(s => { if (s) addPKSource(s.url,s.label); });
  sourceMap.forEach((label,url) => sourceRows.push('<a class="catalog-source" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>'));
  $('#pepCardBody').innerHTML =
    '<h2>' + esc(p.name) + '</h2>' +
    '<div><span class="chip">' + esc(kind) + '</span><span class="chip">' + esc(status) + '</span>' + (p.isCustom ? '<span class="chip">личная запись</span>' : '') + '</div>' +
    catalogQuickSummaryMarkup(p,status,pk,sourceMap.size) +
    catalogProfileDetailMarkup(p) +
    '<div class="kvbox">' +
    kv('Регуляторный / исследовательский статус', p.regulatoryStatus || 'Не проверен') +
    (p.recordOrigin === 'user_submitted' ? kv('Примечание к импорту', p.catalogNote || 'Данные не проверены') : '') +
    kv('Синонимы и кодовые названия', (p.aliases || []).join(', ') || '—') +
    kv('Класс действия', p.actionClassLabel || 'Не классифицирован') +
    kv('Мишень', p.target || 'Не указана') +
    kv('Механизм действия', p.mechanism || 'Не подтверждён / не указан') +
    kv('Путь / форма', p.route || 'Не указан') +
    kv('Фармакокинетика', pk) +
    kv('Качество PK-данных', p.pkEvidence === 'label' ? 'Официальная инструкция' : p.pkEvidence === 'human_study' ? 'Опубликованные данные у людей' : p.pkEvidence === 'user_entered' ? 'Введено пользователем; требует проверки' : 'Нет проверенного источника') +
    kv('Последняя проверка карточки', p.lastVerified || (p.isCustom ? 'Пользовательская запись' : '29.11.2026')) +
    '</div>' +
    Catalog2D.render(p) +
    (sourceRows.length ? '<div style="margin-top:8px">' + sourceRows.join('') + '</div>' : '') +
    pkDetailsMarkup(p) +
    catalogEducationMarkup(p) +
    catalogRelatedMarkup(p) +
    '<div class="muted small" style="margin-top:10px">Справочная карточка не является назначением. Для препаратов с одобрением важны конкретные показания, лекарственная форма, страна и актуальная официальная инструкция. Для экспериментальных соединений не приводятся дозы, курсы или рекомендации по сочетанию.</div>' +
    (p.notes ? '<label>Личная / справочная заметка</label><div class="muted">' + esc(p.notes) + '</div>' : '') +
    (p.isCustom ? '<label>Личная отметка дозы</label><div class="muted">' + (Number(p.typicalDose) > 0 ? esc(p.typicalDose + ' ' + p.unit) : 'Не задана') + '</div>' : '') +
    (p.trackable !== false ? '<button class="btn btn-primary" id="pep-use" style="margin-top:12px">＋ Добавить запись приёма / введения</button>' : '<div class="muted small" style="margin-top:12px">Доклиническая / архивная запись: добавление в журнал отключено.</div>');
  $('#btnDelPep').style.display = p.isCustom ? 'flex' : 'none';
  bindCatalogRelatedButtons();
  const useBtn = $('#pep-use');
  if (useBtn) useBtn.onclick = () => {
    closeModal($('#mPepCard'));
    openInjection();
    $('#f-pep').value = p.id;
    updateSelectedPeptide();
  };
  $('#btnDelPep').onclick = () => {
    if (injections.some(i => i.peptideId === p.id)){ toast('Сначала удалите связанные инъекции'); return; }
    askConfirm('Удалить пептид?', p.name + ' будет удалён из справочника.', () => {
      peptides = peptides.filter(x => x.id !== p.id); saveAll(); pkAllReportedTimesRendered = false; closeModal($('#mPepCard')); renderAll(); toast('Пептид удалён');
    });
  };
  openModal('mPepCard', trigger);
}

/* ================= Форма нового пептида ================= */
$('#btnAddPeptide').onclick = () => {
  ['p-name','p-hl','p-dose','p-aliases','p-target','p-mechanism','p-regulatory','p-notes','p-freq','p-pros','p-cons','p-stor','p-recon','p-cycle','p-stack'].forEach(id => { const el = $('#' + id); if (el) el.value = ''; });
  $('#p-kind').value = 'peptide'; $('#p-route').value = 'subcutaneous'; $('#p-unit').value = 'мкг';
  $('#p-err').classList.remove('show');
  openModal('mPepForm');
};
$('#p-save').onclick = () => {
  const name = $('#p-name').value.trim();
  const hlRaw = $('#p-hl').value.trim(), doseRaw = $('#p-dose').value.trim();
  const hl = hlRaw ? parseFloat(String(hlRaw).replace(',', '.')) : null;
  const dose = doseRaw ? parseFloat(String(doseRaw).replace(',', '.')) : null;
  const lines = v => String(v || '').split('\n').map(s => s.trim()).filter(Boolean);
  let err = '';
  if (!name) err = 'Укажите название.';
  else if (hlRaw && !(hl > 0)) err = 'Период полувыведения должен быть больше нуля или оставьте поле пустым.';
  else if (doseRaw && !(dose > 0)) err = 'Проверьте личную отметку дозы или оставьте поле пустым.';
  if (err){ const e = $('#p-err'); e.textContent = err; e.classList.add('show'); return; }
  const kind = $('#p-kind').value, route = $('#p-route').value;
  peptides.push({ id: uid(), name, catalogType: kind, catalogStatus: 'research', regulatoryStatus: $('#p-regulatory').value.trim() || 'Пользовательская запись; регуляторный статус не проверен.',
    aliases: $('#p-aliases').value.split(',').map(x => x.trim()).filter(Boolean), target: $('#p-target').value.trim(), mechanism: $('#p-mechanism').value.trim(),
    route, halfLifeHours: hl, pkEvidence: hl ? 'user_entered' : 'unverified', typicalDose: dose, doseDefault: dose != null,
    unit: $('#p-unit').value, frequency: '', pros: lines($('#p-pros').value), cons: lines($('#p-cons').value),
    notes: $('#p-notes').value.trim(), isCustom: true, trackable: true,
    storage: '', reconstitution: '', cycle: '', stackWith: '' });
  saveAll(); closeModal($('#mPepForm')); pkAllReportedTimesRendered = false; renderAll(); toast('Соединение добавлено');
};

/* ================= Настройки ================= */
function renderSettings(){
  $('#setReminders').checked = !!settings.remindersEnabled;
  $('#setMinutes').value = settings.reminderMinutesBefore;
  $('#pinState').textContent = settings.pinHash ? 'Включена' : 'Выключена';
  $('#btnPin').textContent = settings.pinHash ? 'Отключить' : 'Включить';
}
$('#setReminders').onchange = () => { settings.remindersEnabled = $('#setReminders').checked; saveAll(); };
$('#setMinutes').onchange = () => {
  let v = parseInt($('#setMinutes').value, 10);
  if (isNaN(v) || v < 0) v = 0;
  if (v > 120) v = 120;
  $('#setMinutes').value = v; settings.reminderMinutesBefore = v; saveAll();
};

// Очистка данных: нужно ввести слово «УДАЛИТЬ»
const WIPE_WORD = 'УДАЛИТЬ';
const wipeOk = () => $('#wipe-input').value.trim().toUpperCase() === WIPE_WORD;
$('#btnWipe').onclick = () => { $('#wipe-input').value = ''; $('#wipe-ok').disabled = true; openModal('mWipe'); };
$('#wipe-input').oninput = () => { $('#wipe-ok').disabled = !wipeOk(); };
let wipeInProgress = false;
function clearLocalUserData(){
  const previous = { injections, vials, courses, templates, diary, peptides, settings, overdueOnly };
  injections = [];
  vials = [];
  courses = [];
  templates = [];
  diary = [];
  peptides = mergeCatalogDefaults([]);
  settings = { remindersEnabled: true, reminderMinutesBefore: 15 };
  overdueOnly = false;
  if (!persistLocalState()) {
    injections = previous.injections;
    vials = previous.vials;
    courses = previous.courses;
    templates = previous.templates;
    diary = previous.diary;
    peptides = previous.peptides;
    settings = previous.settings;
    overdueOnly = previous.overdueOnly;
    throw new Error('local_storage_write_failed');
  }
  renderAll();
  renderBadge();
}
async function eraseSyncedUserData(){
  if (!TG || !TG.initData || !CS) throw new Error('telegram_sync_unavailable');
  if (!serverSyncReady || serverSyncPaused) throw new Error('server_sync_not_ready');
  if (serverSyncInFlight) throw new Error('server_sync_in_progress');

  clearTimeout(_cloudT);
  clearTimeout(_serverT);
  serverSyncPending = false;
  serverSyncPaused = true;

  // Delete the Telegram copy first. If D1 is unavailable, the local data remain intact.
  await RemoteErasure.removeTelegramCloudData(CS);
  const result = await serverRequest('DELETE');
  if (!result || result.deleted !== true || !Number.isSafeInteger(Number(result.revision))) {
    throw new Error('server_delete_unconfirmed');
  }
  return result;
}
async function applyRemoteUserDeletion(remote){
  clearTimeout(_cloudT);
  clearTimeout(_serverT);
  serverSyncPending = false;
  serverSyncPaused = true;

  // A D1 tombstone tells every updated device not to upload its stale local snapshot.
  const localPinHash = settings && settings.pinHash;
  injections = [];
  vials = [];
  courses = [];
  templates = [];
  diary = [];
  peptides = mergeCatalogDefaults([]);
  settings = Object.assign({ remindersEnabled: true, reminderMinutesBefore: 15 }, { pinHash: localPinHash });
  overdueOnly = false;
  if (!persistLocalState()) throw new Error('local_storage_write_failed');

  let cloudCleanupFailed = !CS;
  if (CS) {
    try { await RemoteErasure.removeTelegramCloudData(CS); }
    catch(error) { cloudCleanupFailed = true; }
  }
  const hash = await hashSyncPayload(buildSyncPayload());
  rememberServerSync(Number(remote.revision) || 0, hash);
  renderAll();
  renderBadge();
  serverSyncPaused = false;
  await enableServerSync();
  toast(cloudCleanupFailed
    ? 'Данные удалены с этого устройства. Не удалось подтвердить очистку облачной копии Telegram.'
    : 'Удалённые данные очищены на этом устройстве и синхронизируемых копиях.');
}
$('#wipe-ok').onclick = async () => {
  if (!wipeOk() || wipeInProgress) return;
  wipeInProgress = true;
  $('#wipe-ok').disabled = true;
  try {
    let remote = null;
    if (isTG) remote = await eraseSyncedUserData();
    clearLocalUserData();
    closeModal($('#mWipe'));
    if (remote) {
      const hash = await hashSyncPayload(buildSyncPayload());
      rememberServerSync(Number(remote.revision), hash);
      serverSyncPaused = false;
      serverSyncReady = true;
      setSyncStatus('synced');
      toast('Личные записи удалены из Telegram и активного облачного хранилища. Архивные копии могут сохраняться по правилам провайдера.');
    } else {
      toast('Локальные данные на этом устройстве очищены.');
    }
  } catch(error) {
    if (error && error.message === 'local_storage_write_failed') {
      toast(isTG
        ? 'Облачные копии удалены, но локальное хранилище не удалось обновить. Записи остались на устройстве.'
        : 'Не удалось очистить локальное хранилище. Записи остались на устройстве.');
    } else if (serverSyncPaused) {
      setSyncStatus('paused', 'Удаление не завершено. Текущие записи сохранены; откройте приложение заново и повторите.');
      toast('Не удалось подтвердить удаление облачных копий. Записи на этом устройстве сохранены; повторите после переподключения.');
    } else if (error && error.message === 'server_sync_not_ready') {
      toast('Сначала дождитесь подтверждения сохранения данных, затем повторите удаление.');
    } else if (error && error.message === 'server_sync_in_progress') {
      toast('Сейчас сохраняются изменения. Дождитесь завершения и повторите удаление.');
    } else {
      toast('Не удалось подключиться к облаку Telegram. Записи на этом устройстве не изменены.');
    }
  } finally {
    wipeInProgress = false;
    $('#wipe-ok').disabled = !wipeOk();
  }
};
$('#btnSettings').onclick = () => {
  screens.forEach(s => $('#screen-' + s).classList.remove('active'));
  $('#screen-stats').classList.remove('active');
  $('#screen-settings').classList.add('active');
  trackAnalyticsEvent('screen_settings');
  document.querySelectorAll('#nav button').forEach(b => b.classList.remove('active'));
  scrollAppContentToTop();
};

/* ================= Бэкап ================= */
async function exportBackup(){
  const data = { app: 'peptide-tracker', version: 5, exportedAt: new Date().toISOString(), peptides, injections, settings: Object.assign({}, settings, { pinHash: undefined }), vials, courses, templates, diary };
  try {
    data.manifest = await BackupValidation.createManifest(data);
  } catch(error) {
    toast('Не удалось подготовить резервную копию. Экспорт не выполнен.');
    return;
  }

  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const filename = 'peptide-tracker-backup-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // iOS WebViews may ignore the download attribute and display JSON as a page.
  // Prefer the native file share sheet so the user can choose "Save to Files".
  if (isAppleMobile && typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function') {
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Резервная копия Peptide Tracker',
          text: 'Выберите «Сохранить в Файлы», чтобы сохранить резервную копию.'
        });
        toast('Файл передан в выбранное приложение.');
        return;
      }
    } catch(error) {
      if (error && error.name === 'AbortError') return;
      // Continue with the standard download fallback if native sharing fails.
    }
  }

  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(isAppleMobile
    ? 'Если файл открылся для просмотра, нажмите «Поделиться» и выберите «Сохранить в Файлы».'
    : 'Резервная копия скачана. Храните файл в безопасном месте.');
}

function validPeptides(v){
  return Array.isArray(v) && v.every(p => p && typeof p === 'object' &&
    typeof p.id === 'string' && p.id !== '' &&
    typeof p.name === 'string' && p.name !== '' &&
    (p.halfLifeHours == null || (typeof p.halfLifeHours === 'number' && isFinite(p.halfLifeHours) && p.halfLifeHours > 0)) &&
    typeof p.unit === 'string' &&
    (p.typicalDose == null || (typeof p.typicalDose === 'number' && isFinite(p.typicalDose) && p.typicalDose > 0)) &&
    (p.typicalDose == null || typeof p.doseDefault === 'boolean' || p.isCustom === false || p.isCustom == null));
}

function validInjections(v){
  return Array.isArray(v) && v.every(r => r && typeof r === 'object' &&
    typeof r.id === 'string' && r.id !== '' &&
    typeof r.peptideId === 'string' &&
    typeof r.dose === 'number' && isFinite(r.dose) && r.dose > 0 &&
    typeof r.unit === 'string' &&
    typeof r.datetimeISO === 'string' && !isNaN(new Date(r.datetimeISO).getTime()) &&
    ['pending', 'done', 'skipped'].includes(r.status) &&
    (r.consumables == null || (Array.isArray(r.consumables) && r.consumables.every((c, i, a) => c && typeof c.stockId === 'string' && c.stockId !== '' && typeof c.quantity === 'number' && isFinite(c.quantity) && c.quantity > 0 && a.findIndex(x => x && x.stockId === c.stockId) === i))));
}


function validVials(v){
  return Array.isArray(v) && v.every(x => {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return false;
    if (x.kind === 'supply') return typeof x.name === 'string' && !!x.name.trim() && typeof x.quantity === 'number' && isFinite(x.quantity) && x.quantity >= 0 && typeof x.unit === 'string' && !!x.unit && (x.lowThreshold == null || (typeof x.lowThreshold === 'number' && isFinite(x.lowThreshold) && x.lowThreshold >= 0)) && (x.expiryISO == null || x.expiryISO === '' || !isNaN(new Date(x.expiryISO).getTime()));
    return typeof x.peptideId === 'string' && typeof x.mg === 'number' && isFinite(x.mg) && x.mg > 0 &&
      (x.remainingMcg == null || (typeof x.remainingMcg === 'number' && isFinite(x.remainingMcg) && x.remainingMcg >= 0 && x.remainingMcg <= x.mg * 1000 + 1e-6)) &&
      (x.pen == null || typeof x.pen === 'boolean') &&
      (x.penCapacityUnits == null || (typeof x.penCapacityUnits === 'number' && isFinite(x.penCapacityUnits) && x.penCapacityUnits > 0)) &&
      (x.maxWindowUnits == null || (typeof x.maxWindowUnits === 'number' && isFinite(x.maxWindowUnits) && x.maxWindowUnits > 0 && (x.penCapacityUnits == null || x.maxWindowUnits <= x.penCapacityUnits))) &&
      (x.shelfDays == null || (typeof x.shelfDays === 'number' && isFinite(x.shelfDays) && x.shelfDays >= 0)) &&
      (x.openedISO == null || x.openedISO === '' || !isNaN(new Date(x.openedISO).getTime())) &&
      (x.expiryISO == null || x.expiryISO === '' || !isNaN(new Date(x.expiryISO).getTime()));
  });
}

function validSettings(v){
  return v && typeof v === 'object' && !Array.isArray(v) &&
    typeof v.remindersEnabled === 'boolean' &&
    typeof v.reminderMinutesBefore === 'number' && isFinite(v.reminderMinutesBefore);
}

// Экспорт в CSV (разделитель «;» и BOM — чтобы Excel корректно открыл кириллицу)
function csvCell(v){
  let t = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // защита от формул в Excel
  return '"' + t.replace(/"/g, '""') + '"';
}
function exportCSV(){
  if (!injections.length){ toast('Нет данных для экспорта'); return; }
  const head = ['Дата', 'Время', 'Пептид', 'Доза', 'Единица', 'Место', 'Источник', 'Модель ручки', 'Расходники', 'Побочки', 'Заметка', 'Статус'];
  const rows = injections.slice().sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO)).map(i => {
    const d = new Date(i.datetimeISO);
    return [pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(), fmtTime(d.getTime()), pepName(i.peptideId),
      i.dose, i.unit, i.site || '', (byId(vials, stockIdOf(i)) ? (byId(vials, stockIdOf(i)).pen ? 'Картридж' : 'Флакон') : ''), (byId(vials, stockIdOf(i)) ? byId(vials, stockIdOf(i)).model || '' : ''), (i.consumables || []).map(c => { const q = byId(vials, c.stockId); return q ? q.name + ' × ' + c.quantity + ' ' + q.unit : ''; }).filter(Boolean).join(', '), (i.effects || []).join(', '), i.note || '', STATUS_LABEL[i.status] || i.status];
  });
  const csv = '\uFEFF' + [head].concat(rows).map(r => r.map(csvCell).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'), n = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = 'peptide-tracker-' + n.getFullYear() + pad(n.getMonth() + 1) + pad(n.getDate()) + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('CSV скачан');
}
$('#btnExportCsv').onclick = exportCSV;
$('#btnBackupToggle').onclick = () => $('#backupSection').classList.toggle('open');
$('#btnBackupExport').onclick = exportBackup;
$('#btnBackupImport').onclick = () => $('#fileBackup').click();
$('#fileBackup').onchange = e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    let data;
    try { data = JSON.parse(String(reader.result)); }
    catch(err){ toast('Ошибка: файл не является корректным JSON'); return; }
    const backupCheck = BackupValidation.validateBackup(data);
    if (!backupCheck.valid ||
        !validPeptides(data && data.peptides) ||
        !validInjections(data && data.injections) ||
        !validSettings(data && data.settings) ||
        !validVials(data && data.vials)) {
      toast('Файл бэкапа не соответствует текущему формату или повреждён. Текущие данные не изменены.');
      return;
    }
    let integrity;
    try { integrity = await BackupValidation.verifyBackupIntegrity(data); }
    catch(error) { integrity = { valid: false, errors: ['backup_integrity_check_failed'] }; }
    if (!integrity.valid) {
      toast('Не удалось подтвердить целостность резервной копии. Текущие данные не изменены; файл не восстановлен.');
      return;
    }
    const backupCounts = 'Проверка файла: препараты ' + data.peptides.length +
      ' · записи ' + data.injections.length +
      ' · запасы ' + data.vials.length +
      ' · заметки дневника ' + data.diary.length +
      (integrity.legacy ? ' · копия старого формата; проверена структура файла.' : ' · целостность файла подтверждена.');
    askConfirm('Восстановить резервную копию?', backupCounts + '\nПока мы только проверили файл — ваши данные не изменены. После подтверждения текущие записи будут заменены содержимым копии. Перед восстановлением скачайте текущую копию, если она ещё нужна. Файл содержит личные записи — храните его в безопасном месте.', () => {
      peptides = data.peptides;
      injections = data.injections;
      settings = Object.assign({}, data.settings, { pinHash: settings.pinHash });
      vials = data.vials.map(normalizeStock);
      courses = data.courses;
      templates = data.templates;
      diary = data.diary;
      saveAll();
      renderAll();
      renderBadge();
      toast('Бэкап восстановлен после проверки');
    });
  };
  reader.onerror = () => toast('Не удалось прочитать файл');
  reader.readAsText(file);
};

/* ================= Облако Telegram и сервер D1 ================= */
const CS = isTG && TG && TG.CloudStorage;
const runtimeApiOrigin = (() => {
  try {
    const configured = window.PT_RUNTIME_CONFIG && window.PT_RUNTIME_CONFIG.apiOrigin;
    const url = new URL(typeof configured === 'string' ? configured : '');
    if (url.protocol !== 'https:' || url.origin !== url.href.replace(/\/$/, '')) return '';
    return url.origin;
  } catch (error) {
    return '';
  }
})();
const API_SYNC_URL = runtimeApiOrigin ? runtimeApiOrigin + '/api/v1/sync' : '';
const API_ANALYTICS_URL = runtimeApiOrigin ? runtimeApiOrigin + '/api/v1/analytics/event' : '';
const API_ADMIN_OVERVIEW_URL = runtimeApiOrigin ? runtimeApiOrigin + '/api/v1/admin/overview' : '';
const ANALYTICS_SCREEN_EVENTS = { today:'screen_today', history:'screen_history', peptides:'screen_catalog', chart:'screen_chart', vials:'screen_inventory' };
let adminOverviewLoading = false;
function trackAnalyticsEvent(eventName){
  if (!API_ANALYTICS_URL || !isTG || !TG.initData || typeof fetch !== 'function') return;
  fetch(API_ANALYTICS_URL, { method:'POST', headers:{ Authorization:'tma ' + TG.initData, 'Content-Type':'application/json' },
    body:JSON.stringify({ event:eventName }), cache:'no-store', credentials:'omit', keepalive:true }).catch(() => {});
}
async function requestAdminOverview(){
  if (!API_ADMIN_OVERVIEW_URL || !isTG || !TG.initData || typeof fetch !== 'function') return null;
  const response = await fetch(API_ADMIN_OVERVIEW_URL, { method:'GET', headers:{ Authorization:'tma ' + TG.initData }, cache:'no-store', credentials:'omit' });
  if (!response.ok) {
    let code = '';
    try { const body = await response.json(); code = typeof body.error === 'string' ? body.error : ''; } catch(error) {}
    const failure = new Error(code || 'admin_request_failed');
    failure.status = response.status;
    failure.code = code;
    throw failure;
  }
  return response.json();
}

function formatAdminBytes(bytes){
  const value=Number(bytes);
  if(!Number.isFinite(value)||value<0)return "—";
  if(value<1024)return value.toLocaleString("ru-RU")+" Б";
  const units=["КБ","МБ","ГБ","ТБ"];
  let size=value/1024,index=0;
  while(size>=1024&&index<units.length-1){size/=1024;index++;}
  return size.toLocaleString("ru-RU",{maximumFractionDigits:2})+" "+units[index];
}
function renderCloudflareResourceUsage(usage){
  const status=document.getElementById("adminCloudflareStatus");
  const list=document.getElementById("adminCloudflareMetrics");
  const updated=document.getElementById("adminCloudflareUpdatedAt");
  const alertSummary=document.getElementById("adminCloudflareAlertSummary");
  if(!status||!list||!updated)return;
  list.textContent="";
  updated.textContent="";
  if(alertSummary)alertSummary.textContent="";
  const state=usage&&usage.status||"not_configured";
  if(state==="not_configured"){
    status.textContent="Интеграция Cloudflare пока не настроена. Ниже показаны справочные лимиты Free; фактическое потребление появится после подключения токена.";
  }else if(state==="unavailable"){
    status.textContent="Cloudflare Analytics API временно недоступен. Остальная админ-панель продолжает работать; лимиты Free показаны ниже.";
  }else if(state==="partial"){
    status.textContent="Часть показателей Cloudflare недоступна. Доступные данные показаны ниже; пороги применяются только к полученным метрикам.";
  }else{
    status.textContent="Получены данные Cloudflare GraphQL Analytics API. Предупреждения и прогнозы рассчитаны по доступным временным точкам; аналитика может запаздывать.";
  }
  const limits=usage.limits||{};
  const workers=usage.workers||{};
  const d1=usage.d1||{};
  const fmt=value=>Math.max(0,Number(value)||0).toLocaleString("ru-RU");
  const pct=(value,limit)=>limit>0?Math.min(100,Math.max(0,value/limit*100)):0;
  const levelLabels={
    normal:"Норма",
    warning:"Внимание · от 70%",
    critical:"Критично · от 90%",
    exceeded:"Лимит достигнут",
    unavailable:"Нет данных"
  };
  const signalLevel=signal=>signal&&levelLabels[signal.status]?signal.status:"unavailable";
  const forecastText=forecast=>{
    if(!forecast||forecast.status==="unavailable")return "Прогноз недоступен: нет временных данных";
    if(forecast.status==="already_reached")return "Дневной лимит уже достигнут по доступным данным";
    if(forecast.status==="insufficient_data")return "Прогноз пока недоступен: недостаточно свежих временных точек";
    const projected=fmt(forecast.projectedAtDayEnd);
    const percent=Number(forecast.projectedPercent);
    const projectedLabel=Number.isFinite(percent)
      ?"≈"+percent.toLocaleString("ru-RU",{maximumFractionDigits:1})+"% лимита к 00:00 UTC"
      :"прогноз к 00:00 UTC недоступен";
    if(forecast.status==="projected_to_reach"&&Number.isFinite(Number(forecast.estimatedLimitAt))){
      const eta=new Date(Number(forecast.estimatedLimitAt)*1000).toLocaleTimeString("ru-RU",{
        timeZone:"UTC",hour:"2-digit",minute:"2-digit"
      });
      return "По текущему темпу лимит может быть достигнут около "+eta+" UTC; "+projectedLabel;
    }
    return "По текущему темпу: "+projected+" ед. за сутки; "+projectedLabel+". Лимит сегодня не прогнозируется";
  };
  const addMetric=(label,value,limit,unit,note,threshold,forecast)=>{
    const card=document.createElement("div");
    card.className="admin-cloudflare-metric";
    const signal=threshold||null;
    const level=signalLevel(signal);
    card.dataset.alertLevel=level;
    const valid=value!==null&&value!==undefined&&Number.isFinite(Number(value));
    const used=valid?Math.max(0,Number(value)):null;
    const hasLimit=Number(limit)>0;
    const percent=used===null||!hasLimit?null:pct(used,Number(limit));
    const display=used===null?"Нет данных":unit==="байт"?formatAdminBytes(used):fmt(used)+" "+unit;
    const limitDisplay=unit==="байт"?formatAdminBytes(limit):fmt(limit)+" "+unit;
    const meter=hasLimit
      ? '<div class="admin-cloudflare-track"><i data-alert-level="'+level+'" style="width:'+(percent===null?0:percent).toFixed(1)+'%"></i></div>'+
        '<div class="admin-cloudflare-meta"><span>'+(percent===null?"Использование не получено":esc(percent.toLocaleString("ru-RU",{maximumFractionDigits:1})+"% лимита"))+'</span><span>из '+esc(limitDisplay)+'</span></div>'
      : "";
    const signalHtml=hasLimit
      ? '<div class="admin-cloudflare-signal" data-alert-level="'+level+'">'+esc(levelLabels[level])+'</div>'
      : "";
    const forecastHtml=forecast
      ? '<div class="admin-cloudflare-forecast">'+esc(forecastText(forecast))+'</div>'
      : "";
    card.innerHTML='<div class="admin-cloudflare-metric-head"><span>'+esc(label)+'</span><b>'+esc(display)+'</b></div>'+
      signalHtml+meter+forecastHtml+
      (note?'<div class="muted small admin-cloudflare-note">'+esc(note)+'</div>':'');
    list.appendChild(card);
  };
  const section=(heading,detail)=>{
    const element=document.createElement("div");
    element.className="admin-cloudflare-section";
    const title=document.createElement("h4");
    title.textContent=heading;
    const info=document.createElement("div");
    info.className="admin-cloudflare-substatus muted small";
    info.textContent=detail;
    element.append(title,info);
    list.appendChild(element);
  };

  const signals=[
    {label:"Workers requests",value:workers.threshold},
    {label:"D1 rows read",value:d1.rowsReadThreshold},
    {label:"D1 rows written",value:d1.rowsWrittenThreshold},
    {label:"D1 account storage",value:d1.accountStorageThreshold},
    {label:"D1 database storage",value:d1.databaseStorageThreshold}
  ].filter(item=>item.value&&item.value.status!=="unavailable");
  const exceeded=signals.filter(item=>item.value.status==="exceeded");
  const critical=signals.filter(item=>item.value.status==="critical");
  const warning=signals.filter(item=>item.value.status==="warning");
  const describe=item=>item.label+" — "+Number(item.value.percent).toLocaleString("ru-RU",{maximumFractionDigits:1})+"%";
  if(alertSummary){
    if(exceeded.length){
      alertSummary.dataset.alertLevel="exceeded";
      alertSummary.textContent="Лимит достигнут: "+exceeded.map(describe).join("; ");
    }else if(critical.length){
      alertSummary.dataset.alertLevel="critical";
      alertSummary.textContent="Критический уровень (90% и выше): "+critical.map(describe).join("; ");
    }else if(warning.length){
      alertSummary.dataset.alertLevel="warning";
      alertSummary.textContent="Предупреждение (70% и выше): "+warning.map(describe).join("; ");
    }else if(signals.length){
      alertSummary.dataset.alertLevel="normal";
      alertSummary.textContent="Все полученные показатели ниже порога предупреждения 70%.";
    }else{
      alertSummary.dataset.alertLevel="unavailable";
      alertSummary.textContent="Пороговые предупреждения появятся после получения фактических показателей.";
    }
  }

  section("Workers · аккаунт целиком",workers.status==="available"?"Данные получены":"Фактические данные Workers недоступны");
  addMetric("Запросы за текущие сутки UTC",
    workers.status==="available"?workers.requests:null,
    limits.workerRequestsPerDay,"запросов","Лимит Free общий для Workers аккаунта",
    workers.threshold,workers.forecast);
  if(workers.status==="available"){
    addMetric("Ошибки за текущие сутки UTC",workers.errors,null,"ошибок","");
    addMetric("Subrequests за текущие сутки UTC",workers.subrequests,null,"запросов","");
    const tracked=workers.trackedWorker||{};
    const trackedLine=document.createElement("div");
    trackedLine.className="admin-cloudflare-note muted small";
    trackedLine.textContent="peptide-tracker-api: "+fmt(tracked.requests)+" запросов · "+fmt(tracked.errors)+" ошибок";
    list.appendChild(trackedLine);
    if(workers.latestSampleAt){
      const sample=document.createElement("div");
      sample.className="admin-cloudflare-note muted small";
      sample.textContent="Последняя точка Workers: "+new Date(workers.latestSampleAt).toLocaleString("ru-RU");
      list.appendChild(sample);
    }
  }

  const analyticsAvailable=d1.analyticsStatus==="available";
  const storageAvailable=d1.storageStatus==="available";
  const analyticsLabel=analyticsAvailable
    ?"Строки D1: данные получены"
    :d1.analyticsStatus==="not_configured"?"Строки D1: не настроено":"Строки D1: данные недоступны";
  const storageLabel=storageAvailable
    ?"Хранилище D1: данные получены"
    :d1.storageStatus==="no_data"?"Хранилище D1: пока нет замеров":"Хранилище D1: данные недоступны";
  const intradayLabel=d1.intradayStatus==="available"
    ?"Временные точки для прогноза получены"
    :"Детальные временные точки для прогноза недоступны";
  section("D1 · аккаунт целиком",analyticsLabel+" · "+storageLabel+" · "+intradayLabel);
  addMetric("Строки прочитаны за текущие сутки UTC",
    analyticsAvailable?d1.rowsRead:null,
    limits.d1RowsReadPerDay,"строк","Лимит Free: 5 млн строк в сутки",
    d1.rowsReadThreshold,d1.rowsReadForecast);
  addMetric("Строки записаны за текущие сутки UTC",
    analyticsAvailable?d1.rowsWritten:null,
    limits.d1RowsWrittenPerDay,"строк","Лимит Free: 100 тыс. строк в сутки",
    d1.rowsWrittenThreshold,d1.rowsWrittenForecast);
  addMetric("Общий размер D1 в аккаунте",
    storageAvailable?d1.accountStorageBytes:null,
    limits.d1AccountStorageBytes,"байт","Лимит Free: 5 ГБ на весь аккаунт",
    d1.accountStorageThreshold,null);
  addMetric("Размер peptide-tracker-db",
    storageAvailable?d1.targetDatabaseStorageBytes:null,
    limits.d1DatabaseStorageBytes,"байт","Лимит Free: 500 МБ на одну базу",
    d1.databaseStorageThreshold,null);

  if(storageAvailable){
    const note=document.createElement("div");
    note.className="muted small admin-cloudflare-note";
    note.textContent="Учтено баз: "+fmt(d1.storageDatabasesObserved)+
      (d1.latestStorageDate?" · последний замер размера: "+d1.latestStorageDate:"");
    list.appendChild(note);
  }
  const precision=document.createElement("div");
  precision.className="muted small admin-cloudflare-note";
  precision.textContent="Пороги: предупреждение ≥70%, критический уровень ≥90%. Прогноз — экстраполяция текущего темпа, а не гарантия; при задержке или нехватке временных точек прогноз скрывается.";
  list.appendChild(precision);

  const period=usage.period||{};
  const time=usage.queriedAt?new Date(Number(usage.queriedAt)*1000).toLocaleString("ru-RU"):"—";
  updated.textContent="Период: "+(period.label||"—")+" · последнее обновление запроса: "+time+
    (d1.latestAnalyticsDate?" · дата дневной аналитики D1: "+d1.latestAnalyticsDate:"")+
    (d1.intradayLatestSampleAt?" · последняя точка D1: "+new Date(d1.intradayLatestSampleAt).toLocaleString("ru-RU"):"")+
    (d1.latestStorageDate?" · последний замер размера D1: "+d1.latestStorageDate:"")+
    " · аналитика Cloudflare может запаздывать";
}
let adminSectionDailyData=[];
let adminSelectedSectionDay='';
const ADMIN_SECTION_LABELS={screen_today:'Сегодня',screen_history:'Мои записи',screen_catalog:'Каталог',screen_chart:'График',screen_inventory:'Запасы',screen_schedule:'Расписание',screen_diary:'Дневник',screen_stats:'Статистика',screen_settings:'Настройки'};
function renderAdminSectionPopularity(source){
  adminSectionDailyData=Array.isArray(source)?source.filter(item=>/^\d{4}-\d{2}-\d{2}$/.test(String(item.day||''))):[];
  const picker=$('#adminSectionDay');
  const today=new Date().toISOString().slice(0,10);
  const earliest=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
  picker.min=earliest;
  picker.max=today;
  const previous=picker.value||adminSelectedSectionDay;
  const selected=previous&&previous>=earliest&&previous<=today?previous:today;
  picker.value=selected;
  adminSelectedSectionDay=selected;
  const items=adminSectionDailyData.filter(item=>item.day===selected);
  if(!items.length){
    $('#adminEvents').innerHTML='<div class="muted small">За выбранный день нет переходов по разделам.</div>';
    return;
  }
  const peak=Math.max(1,...items.map(item=>Number(item.count)||0));
  $('#adminEvents').innerHTML=items.map(item=>{
    const count=Math.max(0,Number(item.count)||0);
    const people=Math.max(0,Number(item.users)||0);
    return '<div class="admin-event"><div class="admin-event-label"><span>'+esc(ADMIN_SECTION_LABELS[item.event_name]||'Другой раздел')+'</span><span class="admin-event-count"><b>'+count.toLocaleString('ru-RU')+'</b><small class="muted">'+people.toLocaleString('ru-RU')+' польз.</small></span></div><div class="admin-event-track"><i style="width:'+Math.round(count/peak*100)+'%"></i></div></div>';
  }).join('');
}
const adminSectionDayPicker=$('#adminSectionDay');
if(adminSectionDayPicker)adminSectionDayPicker.addEventListener('change',()=>{
  adminSelectedSectionDay=adminSectionDayPicker.value;
  renderAdminSectionPopularity(adminSectionDailyData);
});
function renderAdminOverview(data){
  const users=data && data.users ? data.users : {};
  const metrics=[
    ['Всего пользователей',users.total],
    ['Активны за сутки',users.activeDay],
    ['Активны за 7 дней',users.activeWeek],
    ['Активны за 30 дней',users.activeMonth],
    ['Новые за 7 дней',users.newLast7Days],
    ['Новые за 30 дней',users.newLast30Days]
  ];
  $('#adminMetrics').innerHTML=metrics.map(([label,value])=>'<div class="card admin-metric"><div class="muted small">'+esc(label)+'</div><b>'+Math.max(0,Number(value)||0).toLocaleString('ru-RU')+'</b></div>').join('');

  const series=Array.isArray(data.dailySeries)?data.dailySeries:[];
  const peak=Math.max(1,...series.flatMap(point=>[Number(point.activeUsers)||0,Number(point.newUsers)||0]));
  $('#adminTrend').innerHTML=series.map(point=>{
    const active=Math.max(0,Number(point.activeUsers)||0);
    const fresh=Math.max(0,Number(point.newUsers)||0);
    const activeHeight=Math.round(active/peak*100);
    const newHeight=Math.round(fresh/peak*100);
    const day=String(point.day||'');
    const title=day+': активных '+active+', новых '+fresh;
    return '<div class="admin-trend-column" title="'+esc(title)+'" aria-label="'+esc(title)+'"><i class="admin-trend-bar admin-trend-bar-active" style="height:'+activeHeight+'%"></i><i class="admin-trend-bar admin-trend-bar-new" style="height:'+newHeight+'%"></i></div>';
  }).join('')||'<div class="muted small">Данных пока недостаточно</div>';
  const tickIndexes=new Set([0,7,14,21,29]);
  $('#adminTrendLabels').innerHTML=series.map((point,index)=>{
    const day=String(point.day||'');
    return '<span>'+ (tickIndexes.has(index)?esc(day.slice(8,10)+'.'+day.slice(5,7)):'') +'</span>';
  }).join('');

  const retention=data.retention||{};
  const renderRetention=(valueId,metaId,item)=>{
    const eligible=Math.max(0,Number(item&&item.eligible)||0);
    const retained=Math.max(0,Number(item&&item.retained)||0);
    const rate=item&&item.rate!==null&&item.rate!==undefined&&Number.isFinite(Number(item.rate))?Number(item.rate):null;
    $(valueId).textContent=rate===null?'—':rate.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
    $(metaId).textContent=eligible?retained.toLocaleString('ru-RU')+' из '+eligible.toLocaleString('ru-RU')+' пользователей':'Пока нет зрелых когорт для расчёта';
  };
  renderRetention('#adminRetentionDay1','#adminRetentionDay1Meta',retention.day1);
  renderRetention('#adminRetentionDay7','#adminRetentionDay7Meta',retention.day7);

  const returningVisits=data.returningVisits||{};
  const renderReturningVisits=(valueId,metaId,item)=>{
    const returning=Math.max(0,Number(item&&item.returningUsers)||0);
    const active=Math.max(0,Number(item&&item.activeUsers)||0);
    const rate=item&&item.rate!==null&&item.rate!==undefined&&Number.isFinite(Number(item.rate))?Number(item.rate):null;
    $(valueId).textContent=returning.toLocaleString('ru-RU');
    $(metaId).textContent=active
      ? returning.toLocaleString('ru-RU')+' из '+active.toLocaleString('ru-RU')+' активных · '+(rate===null?'—':rate.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%')
      : 'Пока нет активных пользователей за период';
  };
  renderReturningVisits('#adminReturning7','#adminReturning7Meta',returningVisits.last7Days);
  renderReturningVisits('#adminReturning30','#adminReturning30Meta',returningVisits.last30Days);

  renderAdminSectionPopularity(data.sectionDailySeries);

  const system=data.system||{};
  const eventCount=Math.max(0,Number(system.analyticsEvents)||0);
  const latest=Number(system.latestEventAt)*1000;
  const systemRows=[
    ['Worker API',system.worker==='responding'?'Отвечает':'Нет данных'],
    ['База D1',system.database==='connected'?'Подключена':'Нет подключения'],
    ['Событий в базе',eventCount.toLocaleString('ru-RU')],
    ['Последняя активность',Number.isFinite(latest)&&latest>0?new Date(latest).toLocaleString('ru-RU'):'Пока нет данных']
  ];
  $('#adminSystemStatus').innerHTML=systemRows.map(([label,value],index)=>'<div class="admin-system-row"><span class="muted small">'+esc(label)+'</span><b class="'+(index<2?'admin-system-ok':'')+'">'+esc(value)+'</b></div>').join('');

  renderCloudflareResourceUsage(data.cloudflareUsage);
  const updated=Number(data.generatedAt)*1000;
  $('#adminUpdatedAt').textContent=Number.isFinite(updated)&&updated>0?'Обновлено: '+new Date(updated).toLocaleString('ru-RU'):'';
  $('#adminStatus').hidden=true; $('#adminOverview').hidden=false;
}
function revokeAdminAccess(){
  const screen=$('#screen-admin');
  const wasActive=screen.classList.contains('active');
  adminAccessGranted=false;
  $('#btnAdminPanel').hidden=true;
  screen.classList.remove('active');
  screen.hidden=true;
  $('#adminOverview').hidden=true;
  if(wasActive){
    $('#screen-stats').classList.add('active');
    renderStats();
    scrollAppContentToTop();
  }
}
async function loadAdminOverview(){
  if(adminOverviewLoading || !adminAccessGranted)return;
  adminOverviewLoading=true; $('#adminStatus').hidden=false; $('#adminStatus').textContent='Загружаем статистику…'; $('#adminOverview').hidden=true;
  try {
    const data=await requestAdminOverview();
    if(!data)throw new Error('admin_unavailable');
    $('#screen-admin').hidden=false;
    $('#btnAdminPanel').hidden=false;
    renderAdminOverview(data);
  }
  catch(error){
    if(error && (error.status === 401 || error.status === 403)){
      revokeAdminAccess();
      return;
    }
    const message = error && error.status === 503
      ? 'Серверная аналитика пока не настроена. Проверьте конфигурацию Worker.'
      : 'Не удалось загрузить статистику. Проверьте подключение и повторите попытку.';
    $('#adminStatus').textContent=message;
    $('#adminOverview').hidden=true;
  }
  finally { adminOverviewLoading=false; }
}
async function probeAdminAccess(){
  const data=await requestAdminOverview().catch(()=>null);
  if(!data){
    revokeAdminAccess();
    return;
  }
  adminAccessGranted=true;
  $('#screen-admin').hidden=false;
  $('#btnAdminPanel').hidden=false;
  renderAdminOverview(data);
}
const SERVER_REVISION_KEY = 'pt_api_sync_revision';
const SERVER_HASH_KEY = 'pt_api_sync_hash';
const SERVER_LAST_SUCCESS_KEY = 'pt_api_sync_last_success_at';
const CLOUD_LAST_SUCCESS_KEY = 'pt_cloud_sync_last_success_at';
let _cloudT, _serverT;
let syncServerState = 'checking';
let syncCloudState = CS ? 'unknown' : 'unavailable';
let syncServerFailureType = '';
let syncHealthState = 'unknown';
let syncDiagnosticsDirty = false;
let serverSyncQueued = false;
let serverSyncReady = false;
let serverSyncInitializing = false;
let serverSyncRetryRequested = false;
let serverSyncPaused = false;
let serverSyncApplying = false;
let serverSyncInFlight = false;
let serverSyncPending = false;
let serverSyncNoticeShown = false;
let serverSyncRevision = 0;
let serverReminderMetadataNeedsSync = false;

function buildSyncPayload(){
  let reminderMetadataAdded = false;
  const syncedInjections = injections.map(injection => {
    const parsedTimestamp = new Date(injection.datetimeISO).getTime();
    let datetimeEpochMs = Number.isSafeInteger(injection.datetimeEpochMs)
      ? injection.datetimeEpochMs
      : parsedTimestamp;
    if (!Number.isSafeInteger(injection.datetimeEpochMs) && Number.isSafeInteger(datetimeEpochMs)) {
      injection.datetimeEpochMs = datetimeEpochMs;
      reminderMetadataAdded = true;
    }
    return Object.assign({}, injection, {
      datetimeEpochMs,
      peptideName: pepName(injection.peptideId)
    });
  });
  if (reminderMetadataAdded) persistLocalState();
  return {
    v: 4,
    peptides: peptides.filter(p => p.isCustom),
    injections: syncedInjections,
    settings: Object.assign({}, settings, { pinHash: undefined }),
    vials,
    courses,
    templates,
    diary
  };
}
async function hashSyncPayload(payload){
  // Reminder metadata is derived for server delivery; exclude it from conflict detection
  // so older local/server snapshots remain equivalent and users never see a false data conflict.
  const comparable = Object.assign({}, payload, {
    injections: Array.isArray(payload && payload.injections) ? payload.injections.map(injection => {
      const record = Object.assign({}, injection);
      delete record.datetimeEpochMs;
      delete record.peptideName;
      return record;
    }) : payload && payload.injections
  });
  const bytes = new TextEncoder().encode(JSON.stringify(comparable));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function hasStoredAppData(){
  return LocalStateStorage.hasStoredData(localStorage);
}
function readSyncTimestamp(key){
  try { return localStorage.getItem(key); } catch(error) { return null; }
}
function renderSyncDiagnostics(){
  const list = document.getElementById('syncDiagnosticsRows');
  if (!list) return;
  let localAvailable = true, localHasData = false;
  try { localHasData = hasStoredAppData(); } catch(error) { localAvailable = false; }
  const view = SyncDiagnostics.build({
    online: typeof navigator === 'undefined' || navigator.onLine !== false,
    localAvailable,
    localHasData,
    telegramAvailable: Boolean(CS && typeof CS.setItems === 'function'),
    telegramState: syncCloudState,
    cloudLastSuccessAt: readSyncTimestamp(CLOUD_LAST_SUCCESS_KEY),
    serverSyncState: syncServerState,
    pauseReason: syncServerFailureType,
    authRequired: syncServerFailureType === 'auth',
    healthState: syncHealthState,
    serverLastSuccessAt: readSyncTimestamp(SERVER_LAST_SUCCESS_KEY),
    serverRevision: serverSyncRevision,
    queued: serverSyncQueued,
    pending: serverSyncPending,
    inFlight: serverSyncInFlight,
    dirty: syncDiagnosticsDirty
  });
  list.textContent = '';
  view.rows.forEach(row => {
    const item = document.createElement('div');
    item.className = 'sync-diagnostic-row';
    item.dataset.tone = row.tone;
    const heading = document.createElement('div');
    const label = document.createElement('b');
    label.textContent = row.label;
    const status = document.createElement('strong');
    status.textContent = row.status;
    heading.append(label, status);
    const detail = document.createElement('p');
    detail.textContent = row.detail;
    item.append(heading, detail);
    list.appendChild(item);
  });
  const summary = document.getElementById('syncDiagnosticsSummary');
  if (summary) {
    summary.textContent = view.summary;
    summary.dataset.tone = view.summaryTone;
  }
  const retry = document.getElementById('btnSyncRetry');
  if (retry) {
    retry.textContent = view.retryLabel;
    retry.disabled = !view.retryEnabled;
  }
}
function refreshSyncDiagnostics(){
  renderSyncDiagnostics();
  if (!serverSyncReady || typeof crypto === 'undefined' || !crypto.subtle) return;
  hashSyncPayload(buildSyncPayload()).then(hash => {
    const savedHash = readSyncTimestamp(SERVER_HASH_KEY);
    syncDiagnosticsDirty = Boolean(savedHash && savedHash !== hash);
    renderSyncDiagnostics();
  }).catch(() => { renderSyncDiagnostics(); });
}
function setSyncStatus(state, message){
  syncServerState = state;
  const el=document.getElementById('syncStatus');
  if(el){
    const webAuthEnabled = window.PT_RUNTIME_CONFIG && window.PT_RUNTIME_CONFIG.webAuthEnabled === true;
  const labels={checking:'◌ Проверка синхронизации…',syncing:'↻ Синхронизация…',synced:'✓ Данные синхронизированы с сервером',error:'! Нет связи с сервером — данные сохранены на устройстве',paused:'! Синхронизация приостановлена',local:webAuthEnabled ? 'Локальный режим — подключите веб-версию через бота' : 'Локальный режим — откройте приложение через Telegram'};
    el.dataset.state=state; el.textContent=message||labels[state]||labels.checking;
  }
  renderSyncDiagnostics();
}
function rememberServerSync(revision, hash){
  serverSyncRevision = Number(revision) || 0;
  localStorage.setItem(SERVER_REVISION_KEY, String(serverSyncRevision));
  localStorage.setItem(SERVER_HASH_KEY, hash);
  localStorage.setItem(SERVER_LAST_SUCCESS_KEY, new Date().toISOString());
  syncServerFailureType = '';
  syncDiagnosticsDirty = false;
  renderSyncDiagnostics();
}
async function serverRequest(method, body){
  if (!API_SYNC_URL) throw new Error('server_api_not_configured');
  const headers = {};
  const options = { method, headers, cache: 'no-store', credentials: isTG ? 'omit' : 'include' };
  if (isTG && TG && TG.initData) headers.Authorization = 'tma ' + TG.initData;
  if (body) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(API_SYNC_URL, options);
  let result = {};
  try { result = await response.json(); } catch(err) { result = {}; }
  if (!response.ok) {
    const error = new Error(result.error || ('HTTP ' + response.status));
    error.status = response.status;
    error.details = result;
    throw error;
  }
  return result;
}
function validServerPayload(payload){
  return Boolean(
    payload && typeof payload === 'object' && !Array.isArray(payload) &&
    payload.v === 4 &&
    BackupValidation.validateCollections(payload).valid &&
    validPeptides(payload.peptides) &&
    validInjections(payload.injections) &&
    validSettings(payload.settings) &&
    validVials(payload.vials)
  );
}
async function writeServerSnapshot(expectedRevision){
  setSyncStatus("syncing");
  const payload = buildSyncPayload();
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  if (encoded.byteLength > 512 * 1024) {
    const error = new Error('payload_too_large');
    error.status = 413;
    throw error;
  }
  const result = await serverRequest('PUT', { revision: expectedRevision, payload });
  const hash = await hashSyncPayload(payload);
  rememberServerSync(result.revision, hash);
  serverSyncQueued = false;
  setSyncStatus("synced");
  return result;
}
async function applyServerSnapshot(remote){
  if (!remote || !validServerPayload(remote.payload)) throw new Error('server_payload_invalid');
  serverSyncApplying = true;
  try {
    const localPinHash = settings && settings.pinHash;
    peptides = mergeCatalogDefaults(remote.payload.peptides || []);
    peptides.forEach(p => {
      applyCatalogMetadata(p);
      if (p.isCustom && p.doseDefault == null) p.doseDefault = Number(p.typicalDose) > 0;
      if (!p.isCustom) p.doseDefault = false;
      if (!p.lastVerified && !p.isCustom) p.lastVerified = PK_VERIFIED_ON;
    });
    injections = remote.payload.injections;
    settings = Object.assign({}, remote.payload.settings, { pinHash: localPinHash });
    vials = remote.payload.vials.map(normalizeStock);
    courses = remote.payload.courses;
    templates = remote.payload.templates;
    diary = remote.payload.diary;
    saveAll();
    renderAll();
    const hash = await hashSyncPayload(buildSyncPayload());
    rememberServerSync(remote.revision, hash);
  } finally {
    serverSyncApplying = false;
  }
}
function reportServerSyncError(error){
  syncServerFailureType = error && error.status === 409 ? 'conflict'
    : error && error.status === 401 ? 'auth'
    : error && error.status === 413 ? 'limit' : 'network';
  if (error && error.status === 409) {
    serverSyncPaused = true;
    setSyncStatus("paused");
    toast('Синхронизация приостановлена: данные изменились на другом устройстве. Перезапустите приложение, чтобы выбрать актуальную копию.');
    return;
  }
  if (error && error.status === 401) {
    serverSyncPaused = true;
    setSyncStatus("paused");
    toast(isTG ? 'Telegram не подтвердил вход. Закройте и заново откройте Mini App из бота.' : 'Сессия веб-версии завершилась. Подключите её повторно через бота.');
    return;
  }
  setSyncStatus("error");
  renderSyncDiagnostics();
  if (!serverSyncNoticeShown) {
    serverSyncNoticeShown = true;
    const message = error && error.status === 413
      ? 'Данные больше лимита сервера. Локальная копия сохранена; экспортируйте резервную копию.'
      : 'Сервер временно недоступен. Записи пока остаются на устройстве и в локальной копии.';
    toast(message);
  }
}
async function flushServerSync(){
  if (!serverSyncReady || serverSyncPaused || serverSyncApplying) return;
  if (serverSyncInFlight) { serverSyncPending = true; renderSyncDiagnostics(); return; }
  serverSyncQueued = false;
  serverSyncInFlight = true;
  renderSyncDiagnostics();
  try {
    await writeServerSnapshot(serverSyncRevision);
  } catch(error) {
    reportServerSyncError(error);
  } finally {
    serverSyncInFlight = false;
    if (serverSyncPending && !serverSyncPaused) {
      serverSyncPending = false;
      scheduleServerSync();
    }
    renderSyncDiagnostics();
  }
}
function scheduleServerSync(){
  if (!serverSyncReady || serverSyncPaused || serverSyncApplying) return;
  clearTimeout(_serverT);
  serverSyncQueued = true;
  renderSyncDiagnostics();
  _serverT = setTimeout(() => {
    serverSyncQueued = false;
    flushServerSync();
  }, 1000);
}
async function enableServerSync(){
  serverSyncReady = true;
  setSyncStatus("synced");
  const currentHash = await hashSyncPayload(buildSyncPayload());
  const needsReminderMetadataSync = serverReminderMetadataNeedsSync;
  serverReminderMetadataNeedsSync = false;
  if (needsReminderMetadataSync || currentHash !== localStorage.getItem(SERVER_HASH_KEY)) scheduleServerSync();
}
function chooseServerCopy(remote, title){
  askConfirm(
    title || 'Выберите основную копию данных',
    'На этом устройстве и на сервере есть разные записи. «Да» — загрузить серверную копию на это устройство. «Отмена» — сохранить текущие данные устройства на сервер. Перед выбором желательно скачать резервную копию в Настройках → Резервные копии и экспорт.',
    async () => {
      try {
        await applyServerSnapshot(remote);
        await enableServerSync();
        toast('Данные с сервера загружены. Синхронизация включена.');
      } catch(error) { reportServerSyncError(error); }
    },
    async () => {
      try {
        await writeServerSnapshot(Number(remote.revision) || 0);
        await enableServerSync();
        toast('Текущие данные устройства сохранены на сервере.');
      } catch(error) { reportServerSyncError(error); }
    }
  );
}
async function initializeServerSync(){
  if (serverSyncInitializing) {
    serverSyncRetryRequested = true;
    return;
  }
  serverSyncInitializing = true;
  try {
    await initializeServerSyncFlow();
  } finally {
    serverSyncInitializing = false;
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const retry = serverSyncRetryRequested && online && !serverSyncReady &&
      !serverSyncPaused && syncServerFailureType === 'network';
    serverSyncRetryRequested = false;
    if (retry) void initializeServerSync();
  }
}
async function initializeServerSyncFlow(){
  const webSession = !isTG && window.PT_WEB_AUTH_READY ? await window.PT_WEB_AUTH_READY : false;
  if ((!isTG || !TG.initData) && !webSession) { setSyncStatus("local"); return; }
  if (typeof fetch !== 'function' || !crypto || !crypto.subtle) { setSyncStatus("local"); return; }
  setSyncStatus("checking");
  let remote;
  try {
    remote = await serverRequest('GET');
  } catch(error) {
    reportServerSyncError(error);
    return;
  }
  if (!remote || !Number.isSafeInteger(Number(remote.revision)) || Number(remote.revision) < 0) {
    reportServerSyncError(new Error('invalid_server_revision'));
    return;
  }

  const localPayload = buildSyncPayload();
  const localHash = await hashSyncPayload(localPayload);
  const localExists = hasStoredAppData();
  const previousHash = localStorage.getItem(SERVER_HASH_KEY);
  const previousRevisionRaw = localStorage.getItem(SERVER_REVISION_KEY);
  const hasPreviousSync = !!previousHash && previousRevisionRaw !== null;
  const remoteRevision = Number(remote.revision);

  if (remote.payload == null && remote.deleted === true && remoteRevision > 0) {
    try { await applyRemoteUserDeletion(remote); }
    catch(error) { reportServerSyncError(error); }
    return;
  }

  if (remote.payload == null) {
    if (remoteRevision !== 0) {
      reportServerSyncError(new Error('server_revision_without_payload'));
      return;
    }
    try {
      await writeServerSnapshot(0);
      await enableServerSync();
      toast(localExists ? 'Старые записи перенесены в серверную базу.' : 'Серверная синхронизация подключена.');
    } catch(error) { reportServerSyncError(error); }
    return;
  }
  if (!validServerPayload(remote.payload)) {
    reportServerSyncError(new Error('server_payload_invalid'));
    return;
  }

  serverReminderMetadataNeedsSync = !!(remote.payload.settings &&
    remote.payload.settings.remindersEnabled !== false &&
    Array.isArray(remote.payload.injections) &&
    remote.payload.injections.some(injection => injection && injection.status === 'pending' &&
      (!Number.isSafeInteger(injection.datetimeEpochMs) || typeof injection.peptideName !== 'string')));

  const remoteHash = await hashSyncPayload(remote.payload);
  if (hasPreviousSync) {
    const previousRevision = Number(previousRevisionRaw);
    const localChanged = localHash !== previousHash;
    const remoteChanged = remoteRevision !== previousRevision;
    if (localHash === remoteHash) {
      // The server may have committed the last PUT even if its response was lost.
      // Matching snapshots are already in sync; accept the newer revision without a false conflict.
      rememberServerSync(remoteRevision, localHash);
      await enableServerSync();
    } else if (localChanged && remoteChanged) {
      chooseServerCopy(remote, 'Обнаружены изменения на двух устройствах');
    } else if (localChanged) {
      try {
        await writeServerSnapshot(remoteRevision);
        await enableServerSync();
        toast('Изменения устройства отправлены на сервер.');
      } catch(error) { reportServerSyncError(error); }
    } else if (remoteChanged) {
      try {
        await applyServerSnapshot(remote);
        await enableServerSync();
        toast('Получены последние данные с сервера.');
      } catch(error) { reportServerSyncError(error); }
    } else {
      rememberServerSync(remoteRevision, localHash);
      await enableServerSync();
    }
    return;
  }

  if (localExists && localHash !== remoteHash) {
    chooseServerCopy(remote, 'Найдены данные и на устройстве, и на сервере');
  } else if (localExists) {
    rememberServerSync(remoteRevision, localHash);
    await enableServerSync();
    toast('Данные устройства уже совпадают с сервером.');
  } else {
    try {
      await applyServerSnapshot(remote);
      await enableServerSync();
      toast('Данные восстановлены из серверной базы.');
    } catch(error) { reportServerSyncError(error); }
  }
}


function writeTelegramCloudSnapshot(){
  return new Promise(resolve => {
    if (!CS || typeof CS.setItems !== 'function') {
      syncCloudState = 'unavailable';
      renderSyncDiagnostics();
      resolve(false);
      return;
    }
    const json = JSON.stringify(buildSyncPayload());
    const items = {};
    let count = 0;
    for (let offset = 0; offset < json.length; offset += 3000) {
      items['pt_c' + count++] = json.slice(offset, offset + 3000);
    }
    items.pt_n = String(count);
    syncCloudState = 'syncing';
    renderSyncDiagnostics();
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true;
      if (error) {
        syncCloudState = 'error';
        resolve(false);
      } else {
        syncCloudState = 'synced';
        try { localStorage.setItem(CLOUD_LAST_SUCCESS_KEY, new Date().toISOString()); } catch(storageError) {}
        resolve(true);
      }
      renderSyncDiagnostics();
    };
    try { CS.setItems(items, finish); }
    catch(error) { finish(error); }
  });
}
function cloudSync(){
  if (CS) {
    clearTimeout(_cloudT);
    syncCloudState = 'queued';
    renderSyncDiagnostics();
    _cloudT = setTimeout(() => { writeTelegramCloudSnapshot(); }, 1500);
  } else {
    syncCloudState = 'unavailable';
  }
  scheduleServerSync();
  refreshSyncDiagnostics();
}
async function checkServerHealth(){
  if (!API_SYNC_URL) {
    syncHealthState = 'error';
    renderSyncDiagnostics();
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    syncHealthState = 'error';
    renderSyncDiagnostics();
    return false;
  }
  syncHealthState = 'checking';
  renderSyncDiagnostics();
  try {
    const healthUrl = API_SYNC_URL.replace(/\/api\/v1\/sync$/, '/health');
    const response = await fetch(healthUrl, { method: 'GET', cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.database !== 'connected' || result.ok !== true) throw new Error('health_unavailable');
    syncHealthState = 'connected';
    renderSyncDiagnostics();
    return true;
  } catch(error) {
    syncHealthState = 'error';
    renderSyncDiagnostics();
    return false;
  }
}
async function retrySyncNow(){
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    toast('Нет подключения к сети. Изменения сохранены на устройстве.');
    renderSyncDiagnostics();
    return;
  }
  await checkServerHealth();
  if ((!isTG || !TG.initData) && !window.PT_WEB_SESSION) {
    const webAuthEnabled = window.PT_RUNTIME_CONFIG && window.PT_RUNTIME_CONFIG.webAuthEnabled === true;
    toast(webAuthEnabled ? 'Подключите веб-версию через кнопку в Telegram-боте, чтобы включить облачную синхронизацию.' : 'Облачная синхронизация доступна при открытии приложения через Telegram.');
    return;
  }
  if (syncServerFailureType === 'auth') {
    toast('Откройте Mini App заново через Telegram. Повторная отправка без подтверждения входа отключена.');
    return;
  }
  if (syncServerFailureType === 'conflict') {
    serverSyncPaused = false;
    syncServerFailureType = '';
    await initializeServerSync();
    renderSyncDiagnostics();
    return;
  }
  if (CS) await writeTelegramCloudSnapshot();
  if (!serverSyncReady) await initializeServerSync();
  else await flushServerSync();
  renderSyncDiagnostics();
}
function cloudRestore(auto){
  return new Promise(resolve => {
    if (!CS || !CS.getItem){ if (!auto) toast('Облако Telegram недоступно'); resolve(false); return; }
    CS.getItem('pt_n', (e, nRaw) => {
      const n = parseInt(nRaw, 10);
      if (e || !(n > 0)){ if (!auto) toast('В облаке нет данных'); resolve(false); return; }
      const keys = []; for (let k = 0; k < n; k++) keys.push('pt_c' + k);
      CS.getItems(keys, (e2, vals) => {
        try {
          if (e2) throw e2;
          const d = JSON.parse(keys.map(k => vals[k] || '').join(''));
          if (d.v !== 4 || !BackupValidation.validateCollections(d).valid ||
              !validPeptides(d.peptides) || !validInjections(d.injections) ||
              !validSettings(d.settings) || !validVials(d.vials)) throw new Error('bad');
          const go = () => {
            peptides = mergeCatalogDefaults(d.peptides || []);
            injections = d.injections;
            settings = Object.assign({}, d.settings, { pinHash: settings.pinHash });
            vials = (d.vials || []).map(normalizeStock);
            courses = d.courses || [];
            templates = d.templates || [];
            diary = d.diary || [];
            saveAll();
            renderAll();
            toast('Данные восстановлены из облака Telegram');
            resolve(true);
          };
          if (auto) go(); else askConfirm('Восстановить из облака?', 'Текущие данные будут перезаписаны.', go, () => resolve(false));
        } catch(err) {
          if (!err || err.message !== 'local_storage_write_failed') {
            toast('Не удалось прочитать облако Telegram');
          }
          resolve(false);
        }
      });
    });
  });
}
window.addEventListener('online', () => {
  if (serverSyncPaused) {
    renderSyncDiagnostics();
    checkServerHealth();
    return;
  }
  if (serverSyncReady) {
    setSyncStatus("syncing");
    scheduleServerSync();
  } else {
    void initializeServerSync();
  }
  checkServerHealth();
});
window.addEventListener('offline', () => { renderSyncDiagnostics(); });


/* ================= Инвентарь: флаконы и картриджи ================= */
const toMcg = (d, u) => u === 'мкг' ? d : u === 'мг' ? d * 1000 : null;
const vTotal = v => Number(v.mg) * 1000;
const vRemaining = v => typeof v.remainingMcg === 'number' && Number.isFinite(v.remainingMcg) ? v.remainingMcg : vTotal(v);
const stockIdOf = inj => (inj && (inj.stockId || inj.vialId)) || '';
function dateEndOfDay(value){
  if (!value) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)){
    const p = value.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2] + 1).getTime() - 1;
  }
  return new Date(value).getTime();
}
function vialExpiry(v){
  const dates = [];
  if (v.expiryISO){ const t = dateEndOfDay(String(v.expiryISO).slice(0, 10)); if (Number.isFinite(t)) dates.push(t); }
  if (v.openedISO && Number(v.shelfDays) > 0){
    const t = new Date(v.openedISO).getTime();
    if (Number.isFinite(t)) dates.push(t + Number(v.shelfDays) * 24 * HOUR);
  }
  // Legacy entries had only openedISO + shelfDays.
  return dates.length ? Math.min.apply(null, dates) : Infinity;
}
// Retain the old priming calculation only for legacy records that already stored it.
// New pen cartridges do not assume any universal dial/click or U-100 conversion.
const vPrimeMcg = v => (v.pen && Number(v.prime) > 0 && Number(v.unitsPerMl) > 0 && Number(v.waterMl) > 0)
  ? Number(v.prime) / (Number(v.unitsPerMl) * Number(v.waterMl)) * vTotal(v) : 0;
const vUse = (v, m) => m + vPrimeMcg(v);
function normalizeStock(v){
  if (v.kind === 'supply') return Object.assign({}, v, {
    kind: 'supply', name: String(v.name || '').trim(), category: v.category || 'other',
    quantity: Number.isFinite(Number(v.quantity)) ? Math.max(0, Number(v.quantity)) : 0,
    unit: v.unit || 'шт.', lowThreshold: Number.isFinite(Number(v.lowThreshold)) ? Math.max(0, Number(v.lowThreshold)) : 0,
    expiryISO: v.expiryISO || ''
  });
  const total = Number(v.mg) * 1000;
  const normalized = Object.assign({}, v, {
    pen: !!v.pen,
    remainingMcg: typeof v.remainingMcg === 'number' && Number.isFinite(v.remainingMcg) ? Math.max(0, Math.min(total, v.remainingMcg)) : Math.max(0, total - (Array.isArray(injections) ? injections.filter(i => i.status === 'done' && stockIdOf(i) === v.id).reduce((sum, i) => { const m = toMcg(Number(i.dose), i.unit); return sum + (m == null ? 0 : vUse(v, m)); }, 0) : 0)),
    shelfDays: v.shelfDays != null && v.shelfDays !== '' && Number.isFinite(Number(v.shelfDays)) ? Math.max(0, Number(v.shelfDays)) : 0,
    openedISO: v.openedISO || '', expiryISO: v.expiryISO || '', model: v.model || '',
    penCapacityUnits: v.penCapacityUnits != null && Number.isFinite(Number(v.penCapacityUnits)) && Number(v.penCapacityUnits)>0 ? Number(v.penCapacityUnits) : null,
    maxWindowUnits: v.maxWindowUnits != null && Number.isFinite(Number(v.maxWindowUnits)) && Number(v.maxWindowUnits)>0 ? Number(v.maxWindowUnits) : null
  });
  delete normalized.lot;
  return normalized;
}
function inventoryGuard(inj, oldInj){
  const id = stockIdOf(inj);
  if (id){
    const v = byId(vials, id);
    if (!v || v.kind === 'supply') return 'Выбранный запас препарата не найден. Выберите флакон или картридж.';
    if (v.peptideId !== inj.peptideId) return 'Выбранный флакон или картридж относится к другому пептиду.';
    if (inj.status === 'done'){
      const m = toMcg(Number(inj.dose), inj.unit);
      if (m == null) return 'Для учёта остатка нужны единицы мг или мкг. Единицы МЕ нельзя автоматически переводить в массу вещества.';
      let available = vRemaining(v);
      if (oldInj && oldInj.status === 'done' && stockIdOf(oldInj) === id){ const oldMcg = toMcg(Number(oldInj.dose), oldInj.unit); if (oldMcg != null) available += vUse(v, oldMcg); }
      const needed = vUse(v, m);
      if (needed > available + 1e-7) return 'Недостаточно остатка: доступно ' + (+(available / 1000).toFixed(3)) + ' мг, требуется ' + (+(needed / 1000).toFixed(3)) + ' мг. Проверьте выбранный запас и запись.';
      if (vialExpiry(v) < Date.now()) return 'Срок использования этого запаса истёк. Проверьте маркировку и не отмечайте его как использованный.';
    }
  }
  const used = Array.isArray(inj.consumables) ? inj.consumables : [];
  const seenConsumables = new Set();
  for (const item of used){
    if (item && seenConsumables.has(item.stockId)) return 'Один расходник выбран дважды. Удалите повтор и укажите суммарное количество.';
    if (item) seenConsumables.add(item.stockId);
    if (!item || typeof item.stockId !== 'string' || !(Number(item.quantity) > 0) || !Number.isFinite(Number(item.quantity))) return 'Проверьте количество выбранных расходников.';
    const supply = byId(vials, item.stockId);
    if (!supply || supply.kind !== 'supply') return 'Один из выбранных расходников больше не найден в запасах.';
    if (inj.status !== 'done') continue;
    let available = Number(supply.quantity) || 0;
    if (oldInj && oldInj.status === 'done'){
      const previous = (Array.isArray(oldInj.consumables) ? oldInj.consumables : []).find(c => c.stockId === item.stockId);
      if (previous) available += Number(previous.quantity) || 0;
    }
    if (Number(item.quantity) > available + 1e-9) return 'Недостаточно расходника «' + supply.name + '»: осталось ' + available + ' ' + supply.unit + ', требуется ' + item.quantity + '.';
    if (supply.expiryISO && dateEndOfDay(String(supply.expiryISO).slice(0,10)) < Date.now()) return 'Срок годности расходника «' + supply.name + '» истёк.';
  }
  return '';
}
// Списание / возврат выполняется только при переходе через статус «Сделано».
function syncVial(inj, from, to){
  if (from === to) return;
  const movingToDone = from !== 'done' && to === 'done';
  const movingFromDone = from === 'done' && to !== 'done';
  if (!movingToDone && !movingFromDone) return;
  const v = byId(vials, stockIdOf(inj)), m = toMcg(Number(inj.dose), inj.unit);
  if (v && v.kind !== 'supply' && m != null){
    const used = vUse(v, m), before = vRemaining(v);
    if (movingToDone){
      v.remainingMcg = Math.max(0, before - used);
      if (v.pen && !v.openedISO) v.openedISO = new Date().toISOString();
    }
    if (movingFromDone) v.remainingMcg = Math.min(vTotal(v), before + used);
  }
  const syncedConsumables = new Set();
  (Array.isArray(inj.consumables) ? inj.consumables : []).forEach(item => {
    if (!item || syncedConsumables.has(item.stockId)) return;
    syncedConsumables.add(item.stockId);
    const supply = byId(vials, item.stockId); if (!supply || supply.kind !== 'supply') return;
    const qty = Number(item.quantity); if (!(qty > 0) || !Number.isFinite(qty)) return;
    if (movingToDone) supply.quantity = Math.max(0, Number(supply.quantity) - qty);
    if (movingFromDone) supply.quantity = Math.max(0, Number(supply.quantity) + qty);
  });
}
function activateStock(id){
  const v = byId(vials, id); if (!v || v.openedISO) return;
  if (vialExpiry(v) < Date.now()){ toast('Срок годности на упаковке истёк.'); return; }
  v.openedISO = new Date().toISOString(); saveAll(); renderAll(); toast('Картридж отмечен как вскрытый');
}
function renderVials(){
  const el = $('#vialList'); if (!el) return; el.innerHTML = '';
  if (!vials.length){ el.innerHTML = '<div class="card muted" style="text-align:center">Запасов пока нет.<br>Добавьте флакон, картридж ручки, шприц, иглы или другие расходники.</div>'; return; }
  vials.forEach(v => {
    if (v.kind === 'supply'){
      const q = Number(v.quantity) || 0, low = q <= Number(v.lowThreshold || 0);
      const expired = !!(v.expiryISO && dateEndOfDay(String(v.expiryISO).slice(0,10)) < Date.now());
      const pct = Number(v.lowThreshold) > 0 ? Math.max(0, Math.min(100, Math.round(q / (Number(v.lowThreshold) * 3) * 100))) : (q > 0 ? 100 : 0);
      const category = {syringe:'Шприц',needle:'Игла',wipe:'Спиртовая салфетка',swab:'Тампон / марля',other:'Другое'}[v.category] || 'Расходник';
      const div = document.createElement('div'); div.className = 'card';
      div.innerHTML = '<div class="row"><div class="grow"><b>🧰 ' + esc(v.name) + '</b> <span class="chip">' + category + '</span> ' + (expired ? '<span class="chip bad">Срок истёк</span>' : '') + (low ? '<span class="chip warn">Мало остатка</span>' : '') + '</div></div>' +
        '<div class="bar"><i class="' + (low ? 'low' : '') + '" style="width:' + pct + '%"></i></div>' +
        '<div class="muted small">Осталось ' + q + ' ' + esc(v.unit) + ' · порог: ' + Number(v.lowThreshold || 0) + ' ' + esc(v.unit) + '</div>' +
        (v.expiryISO ? '<div class="muted small">Срок годности: ' + esc(fmtDay(dateEndOfDay(String(v.expiryISO).slice(0,10)))) + '</div>' : '') +
        '<div class="btn-row"><button class="btn" data-act="edit">Изменить остаток</button><button class="btn btn-danger" data-act="del">Удалить</button></div>';
      div.querySelector('[data-act="edit"]').onclick = () => openVialForm(null, null, null, v.id);
      div.querySelector('[data-act="del"]').onclick = () => {
        if (injections.some(i => (i.consumables || []).some(c => c.stockId === v.id))){ toast('Нельзя удалить расходник, пока с ним связаны записи инъекций.'); return; }
        askConfirm('Удалить расходник?', 'Запись будет удалена из запасов.', () => { vials = vials.filter(x => x.id !== v.id); saveAll(); renderAll(); });
      };
      el.appendChild(div); return;
    }
    const total = vTotal(v), remaining = vRemaining(v), pct = total > 0 ? Math.max(0, Math.min(100, Math.round(remaining / total * 100))) : 0;
    const expiry = vialExpiry(v), hasExpiry = Number.isFinite(expiry), left = hasExpiry ? Math.ceil((expiry - Date.now()) / (24 * HOUR)) : null;
    const expired = hasExpiry && left <= 0, low = pct <= 20;
    const kind = v.pen ? 'Картридж ручки' : 'Флакон';
    const name = v.pen ? (v.model ? esc(v.model) : 'Картридж') : 'Флакон';
    const dateText = v.openedISO ? 'Вскрыт / разведен: ' + esc(fmtDay(new Date(v.openedISO).getTime())) : 'Запечатан · дата вскрытия не указана';
    const remainingText = remaining >= 1000 ? (+(remaining / 1000).toFixed(3)) + ' мг' : Math.round(remaining) + ' мкг';
    const forecast = v.pen ? DEVICE_INVENTORY.forecastPenStock(v, injections, Date.now(), 30, vPrimeMcg(v)) : null;
    const forecastText = !v.pen ? '' : forecast.ok
      ? '<div class="pen-forecast">📊 Средний расход: ' + DEVICE_INVENTORY.format(forecast.dailyUseMg, 4) + ' мг/день · ' +
        forecast.eventCount + ' инъекций за ' + DEVICE_INVENTORY.format(forecast.observationDays, 1) + ' дн.<br>' +
        'Остатка хватит примерно на ' + (forecast.daysLeft <= 0 ? 0 : Math.ceil(forecast.daysLeft)) + ' дн. · прогноз окончания: ' +
        esc(fmtDay(forecast.projectedEmptyAt)) +
        (forecast.ignoredUnitCount ? '<br>Исключено записей с неподдерживаемыми единицами (например, МЕ): ' + forecast.ignoredUnitCount + '.' : '') +
        '<br><span class="muted small">Оценка по фактическим записям; это не рекомендация по дозировке и не гарантия даты.</span></div>'
      : '<div class="pen-forecast muted small">📈 ' +
        (forecast.reason === 'no_recent_use'
          ? 'Пока нет завершённых инъекций за последние 30 дней, привязанных к этому картриджу.'
          : 'Для прогноза нужны минимум 2 завершённые инъекции за последние 30 дней и не менее 7 дней наблюдения.') +
        '</div>';
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>' + (v.pen ? '🖊 ' : '🧪 ') + esc(pepName(v.peptideId)) + '</b> <span class="chip">' + kind + '</span> ' +
      (expired ? '<span class="chip bad">Срок истёк</span>' : hasExpiry && left <= 5 ? '<span class="chip warn">Осталось ' + left + ' дн.</span>' : '') +
      (low ? '<span class="chip bad">Мало остатка</span>' : '') + '</div></div>' +
      '<div class="bar"><i class="' + (low ? 'low' : '') + '" style="width:' + pct + '%"></i></div>' +
      '<div class="muted small">Осталось ' + remainingText + ' из ' + (+(total / 1000).toFixed(3)) + ' мг (' + pct + '%)</div>' +
      forecastText +
      '<div class="muted small">' + kind + ': ' + name + '</div>' +
      (v.waterMl > 0 ? '<div class="muted small">' + (v.pen ? 'Объём картриджа: ' : 'Объём жидкости: ') + Number(v.waterMl) + ' мл</div>' : '') +
      (v.pen && Number(v.penCapacityUnits)>0 ? '<div class="muted small">Заявленная вместимость по маркировке: ' + Number(v.penCapacityUnits) + ' ед.</div>' : '') +
      (v.pen && Number(v.maxWindowUnits)>0 ? '<div class="muted small">Максимальное значение на окне за установку: ' + Number(v.maxWindowUnits) + ' ед. (по инструкции)</div>' : '') +
      '<div class="muted small">' + dateText + (Number(v.shelfDays) > 0 ? ' · после вскрытия: ' + v.shelfDays + ' дн.' : '') + '</div>' +
      (v.expiryISO ? '<div class="muted small">Срок на упаковке: ' + esc(fmtDay(dateEndOfDay(String(v.expiryISO).slice(0,10)))) + '</div>' : '') +
      '<div class="btn-row">' + (!v.openedISO && v.pen ? '<button class="btn" data-act="open">Отметить вскрытие</button>' : '') +
      '<button class="btn" data-act="edit">Изменить данные</button><button class="btn btn-danger" data-act="del">Удалить</button></div>';
    const openBtn = div.querySelector('[data-act="open"]'); if (openBtn) openBtn.onclick = () => askConfirm('Отметить картридж вскрытым?', 'Будет сохранена текущая дата. Срок после вскрытия учитывается только при заданном количестве дней.', () => activateStock(v.id));
    div.querySelector('[data-act="edit"]').onclick = () => openVialForm(v.peptideId, v.mg, v.waterMl, v.id);
    div.querySelector('[data-act="del"]').onclick = () => {
      const linked = injections.some(i => stockIdOf(i) === v.id);
      if (linked){ toast('Нельзя удалить запас, пока с ним связаны записи инъекций. Удалите или отвяжите эти записи сначала.'); return; }
      askConfirm('Удалить запас?', 'Эта запись картриджа / флакона будет удалена.', () => { vials = vials.filter(x => x.id !== v.id); saveAll(); renderAll(); });
    };
    el.appendChild(div);
  });
}
let vKind = 'vial', editingStockId = null;
function setVKind(k){
  vKind = k;
  document.querySelectorAll('#v-kind button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#v-drugbox').style.display = k === 'supply' ? 'none' : 'block';
  $('#v-penbox').style.display = k === 'pen' ? 'block' : 'none';
  $('#v-supplybox').style.display = k === 'supply' ? 'block' : 'none';
  $('#v-mgLbl').textContent = k === 'pen' ? 'Количество вещества в картридже по маркировке, мг' : 'Количество вещества во флаконе, мг';
  $('#v-waterLbl').textContent = k === 'pen' ? 'Объём картриджа по маркировке, мл' : 'Добавлено воды / объём раствора, мл';
  $('#v-dateLbl').textContent = k === 'pen' ? 'Дата вскрытия (оставьте пустым для запечатанного картриджа)' : 'Дата разведения';
}
$('#v-kind').onclick = e => { const b = e.target.closest('button'); if (b && !editingStockId) setVKind(b.dataset.k); };
function openVialForm(pepId, mg, water, editId){
  editingStockId = editId || null;
  const existing = editingStockId ? byId(vials, editingStockId) : null;
  const isSupply = !!(existing && existing.kind === 'supply');
  const sel = $('#v-pep'); sel.innerHTML = '';
  peptides.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  if (pepId) sel.value = pepId;
  setVKind(isSupply ? 'supply' : existing ? (existing.pen ? 'pen' : 'vial') : 'vial');
  $('#v-title').textContent = existing ? 'Изменить данные запаса' : 'Новый запас';
  $('#v-mg').value = existing && !isSupply ? existing.mg : (mg || '');
  $('#v-water').value = existing && !isSupply ? (existing.waterMl || '') : (water || '');
  $('#v-model').value = existing && !isSupply ? (existing.model || '') : '';
  $('#v-pen-capacity').value = existing && existing.pen && existing.penCapacityUnits ? existing.penCapacityUnits : '';
  $('#v-pen-max').value = existing && existing.pen && existing.maxWindowUnits ? existing.maxWindowUnits : '';
  $('#v-date').value = existing && !isSupply && existing.openedISO ? existing.openedISO.slice(0,10) : '';
  $('#v-expiry').value = existing && !isSupply && existing.expiryISO ? existing.expiryISO.slice(0,10) : '';
  $('#v-shelf').value = existing && !isSupply ? (existing.shelfDays || 0) : 0;
  $('#v-category').value = isSupply ? existing.category || 'other' : 'syringe';
  $('#v-name').value = isSupply ? existing.name : '';
  $('#v-qty').value = isSupply ? existing.quantity : '';
  $('#v-supply-unit').value = isSupply ? existing.unit || 'шт.' : 'шт.';
  $('#v-low').value = isSupply ? (existing.lowThreshold || 0) : 5;
  $('#v-supply-expiry').value = isSupply && existing.expiryISO ? existing.expiryISO.slice(0,10) : '';
  $('#v-pep').disabled = !!existing && !isSupply; $('#v-mg').disabled = !!existing && !isSupply; $('#v-water').disabled = !!existing && !isSupply;
  $('#v-kind').style.opacity = existing ? '.5' : '1';
  $('#v-err').classList.remove('show');
  openModal('mVial');
}
$('#btnAddVial').onclick = () => openVialForm();
$('#v-save').onclick = () => {
  const n = id => parseFloat(String($('#' + id).value).replace(',', '.'));
  const mg = n('v-mg'), w = n('v-water'), sh = parseInt($('#v-shelf').value, 10), d = $('#v-date').value, expiry = $('#v-expiry').value;
  const pen = vKind === 'pen', existing = editingStockId ? byId(vials, editingStockId) : null;
  const penCapacityRaw = $('#v-pen-capacity').value.trim(), maxWindowRaw = $('#v-pen-max').value.trim();
  const penCapacityUnits = penCapacityRaw ? n('v-pen-capacity') : null;
  const maxWindowUnits = maxWindowRaw ? n('v-pen-max') : null;
  let err = '';
  if (vKind === 'supply'){
    const name = $('#v-name').value.trim(), qty = n('v-qty'), low = n('v-low'), unit = $('#v-supply-unit').value, exp = $('#v-supply-expiry').value;
    if (!name) err = 'Укажите название расходника.';
    else if (!(qty >= 0) || !Number.isFinite(qty)) err = 'Количество должно быть числом не меньше нуля.';
    else if (!(low >= 0) || !Number.isFinite(low)) err = 'Порог остатка должен быть числом не меньше нуля.';
    else if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) err = 'Проверьте дату срока годности.';
    if (err){ const e = $('#v-err'); e.textContent = err; e.classList.add('show'); return; }
    const rec = { id: existing ? existing.id : uid(), kind: 'supply', category: $('#v-category').value, name, quantity: qty, unit, lowThreshold: low, expiryISO: exp ? exp + 'T00:00:00' : '' };
    if (existing) Object.assign(existing, rec); else vials.push(rec);
    saveAll(); closeModal($('#mVial')); $('#v-pep').disabled = false; $('#v-mg').disabled = false; $('#v-water').disabled = false;
    editingStockId = null; renderAll(); toast(existing ? 'Расходник обновлён' : 'Расходник добавлен'); return;
  }
  if (!existing && !(mg > 0)) err = pen ? 'Укажите количество вещества в картридже по маркировке, мг.' : 'Укажите объём флакона в мг.';
  else if (!existing && !pen && !(w > 0)) err = 'Укажите количество воды.';
  else if (!pen && !d) err = 'Укажите дату разведения.';
  else if (pen && penCapacityRaw && !(penCapacityUnits > 0)) err = 'Вместимость по шкале должна быть положительным числом или оставьте поле пустым.';
  else if (pen && maxWindowRaw && !(maxWindowUnits > 0)) err = 'Максимальное значение на окне должно быть положительным числом или оставьте поле пустым.';
  else if (pen && penCapacityUnits != null && maxWindowUnits != null && maxWindowUnits > penCapacityUnits) err = 'Максимальное значение на окне не может превышать заявленную общую вместимость.';
  else if (pen && d && !(sh > 0)) err = 'Укажите срок использования после вскрытия либо оставьте 0, если он не задан.';
  else if (!(sh >= 0) || !Number.isInteger(sh)) err = 'Срок после вскрытия должен быть целым числом не меньше 0.';
  else if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) err = 'Проверьте дату срока годности на упаковке.';
  if (err){ const e = $('#v-err'); e.textContent = err; e.classList.add('show'); return; }
  const meta = { openedISO: d ? d + 'T00:00:00' : '', shelfDays: sh, expiryISO: expiry ? expiry + 'T00:00:00' : '', model: pen ? $('#v-model').value.trim() : '',
    penCapacityUnits: pen ? penCapacityUnits : null, maxWindowUnits: pen ? maxWindowUnits : null };
  if (existing){ Object.assign(existing, meta); delete existing.lot; }
  else {
    const rec = { id: uid(), peptideId: $('#v-pep').value, mg, waterMl: pen ? (w > 0 ? w : 0) : w,
      openedISO: meta.openedISO, shelfDays: sh, expiryISO: meta.expiryISO, remainingMcg: mg * 1000,
      pen, model: meta.model, penCapacityUnits: meta.penCapacityUnits, maxWindowUnits: meta.maxWindowUnits };
    vials.push(rec);
  }
  saveAll(); closeModal($('#mVial')); $('#v-pep').disabled = false; $('#v-mg').disabled = false; $('#v-water').disabled = false;
  editingStockId = null; renderAll(); toast(existing ? 'Данные запаса обновлены' : (pen ? 'Картридж добавлен' : 'Флакон добавлен'));
};
// Список источников привязан к конкретному флакону или отдельному картриджу.
function fillVialSelect(selected){
  const sel = $('#f-vial'), pid = $('#f-pep').value;
  sel.innerHTML = '<option value="">Без флакона / картриджа</option>';
  vials.filter(v => v.kind !== 'supply' && v.peptideId === pid && (v.id === selected || (vRemaining(v) > 0 && vialExpiry(v) > Date.now()))).forEach(v => {
    const o = document.createElement('option'); o.value = v.id;
    o.textContent = (v.pen ? '🖊 ' + (v.model || 'Картридж') : '🧪 Флакон') + ' · ' + (+(vRemaining(v) / 1000).toFixed(3)) + ' мг осталось';
    sel.appendChild(o);
  });
  if (selected) sel.value = selected; else if (sel.options.length > 1 && !editingId) sel.selectedIndex = 1;
  updateUHint();
}
function updateUHint(){
  const v = byId(vials, $('#f-vial').value), h = $('#f-uhint');
  const m = toMcg(parseFloat(String($('#f-dose').value).replace(',', '.')), $('#f-unit').value);
  if (!v || !(m > 0)){ h.textContent = ''; return; }
  if (v.pen){ h.textContent = '🖊 Остаток картриджа спишется по мг / мкг. Перевод в клики или деления ручки не рассчитывается.'; return; }
  h.textContent = '💉 Остаток флакона учитывается по мг / мкг. Объём и деления обычного шприца сверяйте с концентрацией и маркировкой конкретного шприца.';
}
$('#f-pep').addEventListener('change', () => fillVialSelect());
['f-dose', 'f-unit', 'f-vial'].forEach(id => { $('#' + id).addEventListener('input', updateUHint); $('#' + id).addEventListener('change', updateUHint); });

function fillConsumables(selected){
  const el = $('#f-supply-list'); if (!el) return;
  el.innerHTML = '';
  const chosen = Array.isArray(selected) ? selected : [];
  const items = vials.filter(v => v.kind === 'supply' && ((Number(v.quantity) > 0) || chosen.some(c => c.stockId === v.id)));
  if (!items.length){ const msg = document.createElement('span'); msg.className = 'muted small'; msg.textContent = 'Нет расходников в наличии. Добавьте их на экране «Запасы».'; el.appendChild(msg); return; }
  items.forEach(item => {
    const saved = chosen.find(c => c.stockId === item.id);
    const row = document.createElement('div'); row.className = 'row'; row.style.padding = '6px 0';
    const check = document.createElement('input'); check.type = 'checkbox'; check.style.width = '20px'; check.style.flex = '0 0 20px'; check.checked = !!saved; check.dataset.stockId = item.id;
    const title = document.createElement('div'); title.className = 'grow muted small'; title.textContent = item.name + ' · осталось ' + item.quantity + ' ' + item.unit;
    const qty = document.createElement('input'); qty.type = 'number'; qty.min = '0.01'; qty.step = 'any'; qty.inputMode = 'decimal'; qty.style.width = '88px'; qty.value = saved ? saved.quantity : '1'; qty.disabled = !saved; qty.setAttribute('aria-label', 'Количество расходника ' + item.name);
    check.addEventListener('change', () => { qty.disabled = !check.checked; });
    row.appendChild(check); row.appendChild(title); row.appendChild(qty); el.appendChild(row);
  });
}
function collectConsumables(){
  const el = $('#f-supply-list'); if (!el) return [];
  return Array.from(el.querySelectorAll('input[type="checkbox"]')).filter(c => c.checked).map(c => {
    const row = c.closest('.row'), qty = Number(row.querySelector('input[type="number"]').value);
    return { stockId: c.dataset.stockId, quantity: qty };
  });
}

/* ================= Проверка дозы ================= */
let forceSave = false;
function doseWarnings(pepId, dose, unit, ts, stockId){
  const w = [], p = byId(peptides, pepId), m = toMcg(dose, unit);
  if (p){
    let r = null;
    if (p.doseDefault === true && Number(p.typicalDose) > 0){
      if (unit === p.unit) r = dose / p.typicalDose;
      else if (m != null && toMcg(p.typicalDose, p.unit) > 0) r = m / toMcg(p.typicalDose, p.unit);
    }
    if (r != null && r >= 3) w.push('Введённая доза заметно отличается от вашей личной отметки. Проверьте запись и назначение.');
  }
  const dup = injections.find(i => i.id !== editingId && i.peptideId === pepId && i.status !== 'skipped' && Math.abs(new Date(i.datetimeISO).getTime() - ts) < 2 * HOUR);
  if (dup) w.push('Похожая инъекция уже есть: ' + fmtDT(new Date(dup.datetimeISO).getTime()) + '.');
  const v = byId(vials, stockId);
  if (v && m == null) w.push('Единица МЕ не переводится в массу для списания из этого запаса.');
  if (v && m != null){
    let available = vRemaining(v);
    const old = editingId ? byId(injections, editingId) : null;
    if (old && old.status === 'done' && stockIdOf(old) === v.id){ const oldMcg = toMcg(old.dose, old.unit); if (oldMcg != null) available += vUse(v, oldMcg); }
    if (vUse(v, m) > available) w.push('Остатка в выбранном запасе меньше указанной записи.');
  }
  if (v && vialExpiry(v) < Date.now()) w.push('Срок использования выбранного запаса истёк.');
  return w;
}

/* ================= Ротация мест ================= */
const SITES = ['Живот', 'Бедро', 'Плечо', 'Ягодица'];
function suggestSite(){
  const last = {};
  injections.forEach(i => { const t = new Date(i.datetimeISO).getTime(); if (i.status !== 'skipped' && i.site && t <= Date.now() && (!last[i.site] || t > last[i.site])) last[i.site] = t; });
  let best = SITES[0], bt = Infinity;
  SITES.forEach(x => { const t = last[x] || 0; if (t < bt){ bt = t; best = x; } });
  return { site: best, text: '↻ Ротация: ' + best + (bt ? ' (последний раз ' + Math.floor((Date.now() - bt) / (24 * HOUR)) + ' дн. назад)' : ' (ещё не использовалось)') };
}

/* ================= Курсы ================= */
function renderCourseCalendar(container,mine,offset){
  const now=new Date(),month=new Date(now.getFullYear(),now.getMonth()+offset,1);
  const year=month.getFullYear(),monthIndex=month.getMonth(),daysInMonth=new Date(year,monthIndex+1,0).getDate();
  const leading=(month.getDay()+6)%7,eventsByDate={};
  mine.forEach(record=>{const key=dayKey(new Date(record.datetimeISO).getTime());(eventsByDate[key]||(eventsByDate[key]=[])).push(record);});
  const headings=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(day=>'<span class="course-calendar-weekday">'+day+'</span>').join('');
  let cells='';
  for(let index=0;index<leading;index++)cells+='<span class="course-calendar-empty"></span>';
  for(let day=1;day<=daysInMonth;day++){
    const key=dayKey(new Date(year,monthIndex,day).getTime()),events=eventsByDate[key]||[];
    const done=events.filter(record=>record.status==='done').length;
    const pending=events.filter(record=>record.status==='pending').length;
    const skipped=events.filter(record=>record.status==='skipped').length;
    const title=events.map(record=>fmtTime(new Date(record.datetimeISO).getTime())+' · '+(STATUS_LABEL[record.status]||record.status)).join('\n');
    cells+='<div class="course-calendar-day'+(events.length?' has-events':'')+'" title="'+esc(title)+'"><span>'+day+'</span>'+
      (events.length?'<small>'+events.length+' · '+done+'✓ '+pending+'◷ '+skipped+'×</small>':'')+'</div>';
  }
  container.dataset.offset=String(offset);
  container.innerHTML='<div class="course-calendar-nav"><button type="button" class="btn" data-month="-1">‹</button><b>'+month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})+'</b><button type="button" class="btn" data-month="1">›</button></div>'+
    '<div class="course-calendar-grid">'+headings+cells+'</div>';
}
function renderCourses(){
  const el=$('#courseList');if(!el)return;el.innerHTML='';
  courses=courses.filter(course=>injections.some(record=>record.courseId===course.id));
  courses.forEach(course=>{
    const mine=injections.filter(record=>String(record.courseId)===String(course.id));
    const done=mine.filter(record=>record.status==='done').length;
    const pending=mine.filter(record=>record.status==='pending').length;
    const paused=!!course.paused;
    const keys=Array.from(new Set(mine.map(record=>dayKey(new Date(record.datetimeISO).getTime())))).sort();
    const day=Math.min(keys.length,keys.filter(key=>key<=dayKey(Date.now())).length);
    const status=paused?'Расписание приостановлено':pending?(day?'День '+day+' из '+keys.length:'Ещё не началось'):'Курс завершён';
    const div=document.createElement('div');div.className='card';
    div.innerHTML='<div class="row"><div class="grow"><b>📅 '+esc(course.name)+'</b><div class="muted small">'+status+' · сделано '+done+' из '+mine.length+'</div></div></div>'+
      '<div class="bar"><i style="width:'+Math.round(done/mine.length*100)+'%"></i></div>'+
      '<div class="btn-row"><button type="button" class="btn" data-a="edit">Изменить</button>'+
      (pending?'<button type="button" class="btn" data-a="pause">'+(paused?'Возобновить':'Пауза')+'</button>':'')+
      '<button type="button" class="btn" data-a="calendar">Календарь</button>'+
      (pending&&!paused?'<button type="button" class="btn" data-a="shift">Сдвинуть на +1 день</button>':'')+
      '<button type="button" class="btn btn-danger" data-a="del">'+(pending?'Удалить курс':'Убрать')+'</button></div>'+
      '<div class="course-calendar" hidden></div>';
    div.querySelector('[data-a="edit"]').addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();openScheduleEditor(course.id);
    });
    const pause=div.querySelector('[data-a="pause"]');
    if(pause)pause.onclick=()=>{course.paused=!course.paused;saveAll();renderAll();toast(course.paused?'Расписание приостановлено':'Расписание возобновлено');};
    const calendar=div.querySelector('.course-calendar');
    calendar.addEventListener('click',event=>{
      const button=event.target.closest('[data-month]');if(!button)return;
      renderCourseCalendar(calendar,mine,Number(calendar.dataset.offset||0)+Number(button.dataset.month));
    });
    div.querySelector('[data-a="calendar"]').onclick=()=>{
      calendar.hidden=!calendar.hidden;
      if(!calendar.hidden){
        const now=new Date();
        const nextEvent=mine.filter(record=>record.status==='pending'&&new Date(record.datetimeISO).getTime()>=now.getTime())
          .sort((left,right)=>new Date(left.datetimeISO)-new Date(right.datetimeISO))[0];
        const firstDate=nextEvent?new Date(nextEvent.datetimeISO):now;
        const initialOffset=Math.max(0,(firstDate.getFullYear()-now.getFullYear())*12+firstDate.getMonth()-now.getMonth());
        renderCourseCalendar(calendar,mine,initialOffset);
      }
    };
     const shift=div.querySelector('[data-a="shift"]');
     if(shift)shift.onclick=()=>{
       const moving=mine.filter(record=>record.status==='pending');
       const movingIds=new Set(moving.map(record=>record.id));
       const reserved=new Set(injections.filter(record=>!movingIds.has(record.id))
         .map(record=>String(record.peptideId)+'|'+String(record.datetimeISO||'').slice(0,16)));
       const nextRecords=moving.map(record=>{
         const source=new Date(record.datetimeISO);
         const target=new Date(source.getFullYear(),source.getMonth(),source.getDate()+1,
           source.getHours(),source.getMinutes(),source.getSeconds(),0);
         const preservesLocalTime=target.getHours()===source.getHours()&&target.getMinutes()===source.getMinutes();
         return {record,datetimeISO:localDTInput(target.getTime())+':00',preservesLocalTime};
       });
       if(nextRecords.some(item=>!item.preservesLocalTime)){
         toast('Сдвиг отменён: на следующей дате выбранное местное время не существует из-за перехода на летнее время.');
         return;
       }
       const nextKeys=new Set();
       const duplicate=nextRecords.some(({record,datetimeISO})=>{
         const key=String(record.peptideId)+'|'+datetimeISO.slice(0,16);
         if(reserved.has(key)||nextKeys.has(key))return true;
         nextKeys.add(key);return false;
       });
       if(duplicate){toast('Сдвиг отменён: на новой дате уже есть запись с таким временем.');return;}
       nextRecords.forEach(({record,datetimeISO})=>{record.datetimeISO=datetimeISO;});
       if(course.schedule){
         const addDay=value=>{const date=new Date(String(value)+'T00:00');date.setDate(date.getDate()+1);return dayKey(date.getTime());};
         if(course.schedule.pattern==='dates'&&Array.isArray(course.schedule.dates))course.schedule.dates=course.schedule.dates.map(addDay);
         else if(course.schedule.startDate)course.schedule.startDate=addDay(course.schedule.startDate);
       }
       saveAll();renderAll();toast('Курс сдвинут на день');
     };
     div.querySelector('[data-a="del"]').onclick=()=>askConfirm('Удалить курс?','Невыполненные события курса будут удалены, выполненные останутся в истории.',()=>{
      injections=injections.filter(record=>record.courseId!==course.id||record.status!=='pending');
      injections.forEach(record=>{if(record.courseId===course.id)delete record.courseId;});
      courses=courses.filter(item=>item.id!==course.id);
      saveAll();renderAll();toast('Курс удалён');
    });
    el.appendChild(div);
  });
}

/* ================= Шаблоны ================= */
function autoVial(pid){ const v = vials.find(x => x.peptideId === pid && x.remainingMcg > 0 && vialExpiry(x) > Date.now()); return v ? v.id : ''; }
function mkInj(it, ts){
  return { id: uid(), peptideId: it.peptideId, dose: it.dose, unit: it.unit, datetimeISO: localDTInput(ts) + ':00',
    dosageForm:it.dosageForm,quantity:it.quantity,strength:it.strength,strengthUnit:it.strengthUnit,route:it.route||'subcutaneous',
    site: it.site || '', note: '', status: 'pending', effects: [], vialId: autoVial(it.peptideId) };
}
function renderTpl(){
  const el = $('#tplList'); el.innerHTML = '';
  templates.forEach(t => {
    const div = document.createElement('div'); div.className = 'card';
    if (t.historyConfig) {
      const config = t.historyConfig;
      const modeLabel = config.pattern === 'weekdays' ? 'по дням недели' :
        config.pattern === 'interval' ? 'каждые ' + config.intervalDays + ' дн.' : 'по выбранным датам';
      const weekdays = Array.isArray(config.weekdays) ? config.weekdays : [];
      const weekdayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
      const daysLabel = config.pattern === 'weekdays' ? ' · ' + weekdays.map(day => weekdayNames[day]).join(', ') : '';
      const compound = t.historyItem && t.historyItem.peptideId ? pepName(t.historyItem.peptideId) : 'Препарат не выбран';
      div.innerHTML = '<b>' + esc(t.name) + '</b><div class="muted small">Шаблон истории · ' + esc(compound) + ' · ' +
        esc(modeLabel + daysLabel) + '</div><div class="btn-row">' +
        '<button type="button" class="btn" data-a="history">Применить для прошлых дат</button>' +
        '<button type="button" class="btn btn-danger" data-a="del">Удалить</button></div>';
      div.querySelector('[data-a="history"]').onclick = () => {
        closeModal($('#mTpl'));
        openInjection();
        applyHistoryTemplate(t.id);
      };
      div.querySelector('[data-a="del"]').onclick = () => {
        templates = templates.filter(x => x.id !== t.id);
        saveAll(); renderTpl(); renderHistoryTemplateOptions();
      };
      el.appendChild(div);
      return;
    }
    const addable = t.items.filter(item => canScheduleCompound(byId(peptides,item.peptideId)));
    div.innerHTML = '<b>' + esc(t.name) + '</b><div class="muted small">' + t.items.map(item => esc(pepName(item.peptideId)) + ' ' + recordedDoseLabel(item)).join(', ') + '</div>' +
      '<div class="btn-row"><button class="btn" data-a="add" ' + (addable.length?'':'disabled') + '>' +
      (addable.length?'Добавить на сейчас':'Нет доступных для расписания записей') +
      '</button><button type="button" class="btn btn-danger" data-a="del">Удалить</button></div>';
    div.querySelector('[data-a="add"]').onclick = () => {
      if (!addable.length) return;
      const now = Date.now(); addable.forEach(it => injections.push(mkInj(it, now)));
      saveAll(); closeModal($('#mTpl')); renderAll(); toast('Добавлено: ' + addable.length);
    };
    div.querySelector('[data-a="del"]').onclick = () => { templates = templates.filter(x => x.id !== t.id); saveAll(); renderTpl(); };
    el.appendChild(div);
  });
}
$('#btnTpl').onclick = () => { $('#tpl-name').value = ''; $('#tpl-err').classList.remove('show'); renderTpl(); openModal('mTpl'); };
$('#tpl-save').onclick = () => {
  const name = $('#tpl-name').value.trim(), k = dayKey(Date.now());
  const items = injections.filter(i => i.status !== 'skipped' && dayKey(new Date(i.datetimeISO).getTime()) === k &&
      canScheduleCompound(byId(peptides,i.peptideId)))
    .map(i => ({ peptideId: i.peptideId, dose: i.dose, unit: i.unit, site: i.site,
      route:i.route,dosageForm:i.dosageForm,quantity:i.quantity,strength:i.strength,strengthUnit:i.strengthUnit }));
  let err = !name ? 'Введите название шаблона.' : !items.length ? 'Сегодня нет записей, разрешённых для создания расписания.' : '';
  if (err){ const e = $('#tpl-err'); e.textContent = err; e.classList.add('show'); return; }
  templates.push({ id: uid(), name, items }); saveAll(); $('#tpl-name').value = ''; renderTpl(); toast('Шаблон сохранён');
};
$('#tpl-yday').onclick = () => {
  const n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1), k = dayKey(y.getTime());
  const src = injections.filter(i => i.status !== 'skipped' && dayKey(new Date(i.datetimeISO).getTime()) === k &&
    canScheduleCompound(byId(peptides,i.peptideId)));
  if (!src.length){ toast('Вчера записей не было'); return; }
  src.forEach(i => { const d = new Date(i.datetimeISO); injections.push(mkInj(i, new Date(n.getFullYear(), n.getMonth(), n.getDate(), d.getHours(), d.getMinutes()).getTime())); });
  saveAll(); closeModal($('#mTpl')); renderAll(); toast('Добавлено: ' + src.length);
};

/* ================= Статистика и дневник ================= */
function dayStats(){
  const m = {}, now = Date.now();
  injections.forEach(i => {
    const t = new Date(i.datetimeISO).getTime(), k = dayKey(t), d = m[k] || (m[k] = { done: 0, missed: 0, next: 0 });
    if (i.status === 'done') d.done++; else if (i.status === 'skipped' || t < now) d.missed++; else d.next++;
  });
  return m;
}
function renderStats(){
  const m = dayStats(), now = Date.now(); let dn = 0, ms = 0;
  for (let k = 0; k < 30; k++){ const d = m[dayKey(now - k * 24 * HOUR)]; if (d){ dn += d.done; ms += d.missed; } }
  $('#stPct').textContent = dn + ms ? Math.round(dn / (dn + ms) * 100) + '%' : '—';
  let streak = 0;
  const ks = Object.keys(m).filter(k => m[k].done + m[k].missed > 0).sort().reverse();
  for (const k of ks){ if (m[k].missed > 0) break; streak++; }
  $('#stStreak').textContent = streak + ' дн.';
  // Тепловая карта: 12 недель, колонки — недели, строки — Пн–Вс
  const n = new Date(), mon = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7) - 77);
  let h = '';
  for (let c = 0; c < 84; c++){
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + c), k = dayKey(d.getTime()), st = m[k]; let cls = '';
    if (st){ if (st.missed) cls = 'hb'; else if (st.done) cls = 'h' + Math.min(3, st.done); }
    if (d.getTime() > now) cls += ' fut';
    h += '<i class="' + cls + '" title="' + k + '"></i>';
  }
  $('#heat').innerHTML = h;
  // Побочки по пептидам и местам (считаются только выполненные инъекции)
  const fx = $('#fxStats'); fx.innerHTML = ''; let any = false;
  const bar = (label, a, b) => '<div class="muted small" style="margin-top:6px">' + esc(label) + ': ' + a + ' из ' + b + ' (' + Math.round(a / b * 100) + '%)</div><div class="bar"><i class="' + (a / b >= .5 ? 'low' : '') + '" style="width:' + Math.round(a / b * 100) + '%"></i></div>';
  peptides.forEach(p => {
    const mine = injections.filter(i => i.peptideId === p.id && i.status === 'done'), cnt = {};
    mine.forEach(i => (i.effects || []).forEach(e => cnt[e] = (cnt[e] || 0) + 1));
    const ent = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]); if (!ent.length) return;
    any = true;
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML = '<b>' + esc(p.name) + '</b><span class="muted small"> · сделано ' + mine.length + '</span>' + ent.map(e => bar(e, cnt[e], mine.length)).join('');
    fx.appendChild(div);
  });
  const done = injections.filter(i => i.status === 'done');
  const sites = SITES.map(x => { const a = done.filter(i => i.site === x); return a.length ? bar(x, a.filter(i => i.effects && i.effects.length).length, a.length) : ''; }).join('');
  if (sites){ any = true; const div = document.createElement('div'); div.className = 'card'; div.innerHTML = '<b>По местам инъекций</b><div class="muted small">Доля инъекций с побочками</div>' + sites; fx.appendChild(div); }
  if (!any) fx.innerHTML = '<div class="card muted" style="text-align:center">Побочки не отмечены. Отмечайте их в форме инъекции — здесь появится сводка.</div>';
  // Дневник: история обновляется отдельно, форма не заполняется повторно после сохранения.
  renderDiaryHistory();
  drawWeight();
}
let diaryEditingId = null;
let diaryFormDirty = false;
const DIARY_DRAFT_KEY = 'pt_diary_draft';
const DIARY_FIELD_IDS = ['d-w', 'd-s', 'd-m', 'd-symptom', 'd-severity'];
function diaryFormValues(){
  return {
    weight: parseFloat(String($('#d-w').value).replace(',', '.')),
    sleep: parseFloat(String($('#d-s').value).replace(',', '.')),
    mood: parseInt($('#d-m').value, 10),
    symptom: $('#d-symptom').value.trim(),
    symptomSeverity: $('#d-severity').value === '' ? undefined : Number($('#d-severity').value)
  };
}
function diaryHasValues(values){
  return (values.weight > 0) || (values.sleep > 0) || Boolean(values.mood) ||
    Boolean(values.symptom) || values.symptomSeverity != null;
}
function updateDiaryClosingConfirmation(enabled){
  try {
    if (!TG) return;
    if (enabled && typeof TG.enableClosingConfirmation === 'function') TG.enableClosingConfirmation();
    if (!enabled && typeof TG.disableClosingConfirmation === 'function') TG.disableClosingConfirmation();
  } catch(error) {}
}
function clearDiaryDraft(){
  try { localStorage.removeItem(DIARY_DRAFT_KEY); } catch(error) {}
  diaryFormDirty = false;
  updateDiaryClosingConfirmation(false);
}
function setDiaryEditingState(entry){
  diaryEditingId = entry ? String(entry.id) : null;
  $('#d-save').textContent = entry ? 'Сохранить изменения' : 'Сохранить за сегодня';
  $('#d-cancel-edit').hidden = !entry;
}
function resetDiaryForm(){
  DIARY_FIELD_IDS.forEach(id => { const field = $('#' + id); if (field) field.value = ''; });
  setDiaryEditingState(null);
  clearDiaryDraft();
}
function persistDiaryDraft(){
  const draft = { version: 1, editingId: diaryEditingId, values: {
    weight: $('#d-w').value, sleep: $('#d-s').value, mood: $('#d-m').value,
    symptom: $('#d-symptom').value, symptomSeverity: $('#d-severity').value
  }};
  try { localStorage.setItem(DIARY_DRAFT_KEY, JSON.stringify(draft)); } catch(error) {}
}
function markDiaryFormDirty(){
  diaryFormDirty = true;
  persistDiaryDraft();
  updateDiaryClosingConfirmation(true);
}
function restoreDiaryDraft(){
  try {
    const raw = localStorage.getItem(DIARY_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (!draft || draft.version !== 1 || !draft.values || typeof draft.values !== 'object') return;
    const entry = draft.editingId ? diary.find(item => String(item.id) === String(draft.editingId)) : null;
    if (draft.editingId && !entry) return;
    $('#d-w').value = draft.values.weight || '';
    $('#d-s').value = draft.values.sleep || '';
    $('#d-m').value = draft.values.mood || '';
    $('#d-symptom').value = draft.values.symptom || '';
    $('#d-severity').value = draft.values.symptomSeverity || '';
    setDiaryEditingState(entry);
    diaryFormDirty = true;
    updateDiaryClosingConfirmation(true);
    toast('Черновик дневника восстановлен');
  } catch(error) {}
}
function renderDiaryHistory(){
  const mood = ['', '😖', '😕', '😐', '🙂', '😄'];
  const entries = diary.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $('#diaryList').innerHTML = entries.length ? entries.map(entry => {
    const dateLabel = fmtDay(new Date(entry.date + 'T00:00:00').getTime());
    const details = [
      Number(entry.weight) > 0 ? '⚖ ' + esc(entry.weight) + ' кг' : '',
      Number(entry.sleep) > 0 ? '😴 ' + esc(entry.sleep) + ' ч' : '',
      mood[Number(entry.mood)] || ''
    ].filter(Boolean).join(' · ');
    const symptom = entry.symptom ? '<div class="diary-entry-note">' + esc(entry.symptom) +
      (entry.symptomSeverity != null ? ' · выраженность ' + esc(entry.symptomSeverity) + '/5' : '') + '</div>' : '';
    return '<article class="card diary-entry">' +
      '<div class="diary-entry-heading"><b>' + esc(dateLabel) + '</b>' +
      '<div class="diary-entry-actions">' +
      '<button type="button" class="btn diary-action-btn" data-diary-edit="' + esc(entry.id) + '">Изменить</button>' +
      '<button type="button" class="btn btn-danger diary-action-btn" data-diary-delete="' + esc(entry.id) + '">Удалить</button>' +
      '</div></div>' +
      (details ? '<div class="muted small diary-entry-details">' + details + '</div>' : '') +
      symptom + '</article>';
  }).join('') : '<div class="card muted small">Записей пока нет</div>';
}
DIARY_FIELD_IDS.forEach(id => {
  const field = $('#' + id);
  field.addEventListener('input', markDiaryFormDirty);
  field.addEventListener('change', markDiaryFormDirty);
});
$('#d-save').onclick = () => {
  const values = diaryFormValues();
  if (!diaryHasValues(values)){ toast('Заполните хотя бы одно поле'); return; }
  const editing = Boolean(diaryEditingId);
  const existing = editing ? diary.find(entry => String(entry.id) === String(diaryEditingId)) : null;
  const date = editing ? existing && existing.date : dayKey(Date.now());
  if (!date){ toast('Запись для редактирования не найдена'); resetDiaryForm(); return; }
  const result = DiaryJournal.upsert(diary, date, {
    weight: values.weight > 0 ? values.weight : undefined,
    sleep: values.sleep > 0 ? values.sleep : undefined,
    mood: values.mood || undefined,
    symptom: values.symptom || undefined,
    symptomSeverity: values.symptomSeverity
  }, diaryEditingId, uid);
  if (!result.ok){ toast('Не удалось найти запись. История не изменена'); return; }
  diary = result.entries;
  try { saveAll(); }
  catch(error){ toast('Не удалось сохранить. Данные оставлены в форме — попробуйте ещё раз'); return; }
  resetDiaryForm();
  renderStats();
  toast(editing ? 'Изменения сохранены' : 'Запись сохранена');
};
$('#d-cancel-edit').onclick = () => {
  resetDiaryForm();
  toast('Редактирование отменено');
};
$('#diaryList').addEventListener('click', event => {
  const editButton = event.target.closest('[data-diary-edit]');
  const deleteButton = event.target.closest('[data-diary-delete]');
  if (editButton){
    const entry = diary.find(item => String(item.id) === String(editButton.dataset.diaryEdit));
    if (!entry){ toast('Запись не найдена'); return; }
    $('#d-w').value = entry.weight == null ? '' : String(entry.weight);
    $('#d-s').value = entry.sleep == null ? '' : String(entry.sleep);
    $('#d-m').value = entry.mood == null ? '' : String(entry.mood);
    $('#d-symptom').value = entry.symptom || '';
    $('#d-severity').value = entry.symptomSeverity == null ? '' : String(entry.symptomSeverity);
    setDiaryEditingState(entry);
    clearDiaryDraft();
    $('#d-w').scrollIntoView({behavior:'smooth', block:'center'});
    return;
  }
  if (deleteButton){
    const entry = diary.find(item => String(item.id) === String(deleteButton.dataset.diaryDelete));
    if (!entry){ toast('Запись уже отсутствует'); return; }
    const label = fmtDay(new Date(entry.date + 'T00:00:00').getTime());
    askConfirm('Удалить запись?', 'Запись за ' + label + ' будет удалена. Это действие нельзя отменить.', () => {
      const previous = diary;
      diary = DiaryJournal.remove(diary, entry.id);
      try { saveAll(); }
      catch(error){ diary = previous; toast('Не удалось удалить запись. История сохранена'); return; }
      if (String(diaryEditingId) === String(entry.id)) resetDiaryForm();
      renderStats();
      toast('Запись удалена');
    });
  }
});
$('#d-cancel-edit').hidden = true;
window.addEventListener('beforeunload', event => {
  if (!diaryFormDirty) return;
  event.preventDefault();
  event.returnValue = '';
});
restoreDiaryDraft();
// PDF export is owned by ./js/report-export.js. Do not assign another
// onclick handler here: that would overwrite the report generator.
function drawWeight(){
  const c = $('#weightCanvas'), ctx = c.getContext('2d'), dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = 160;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
  ctx.font = '11px sans-serif'; ctx.fillStyle = cssVar('--muted'); ctx.textAlign = 'center';
  const e = diary.filter(d => d.weight > 0).sort((a, b) => a.date < b.date ? -1 : 1);
  if (e.length < 2){ ctx.fillText('Нужно минимум две записи веса', W / 2, H / 2); return; }
  const T = d => new Date(d + 'T00:00:00').getTime(), t0 = T(e[0].date), t1 = T(e[e.length - 1].date), span = Math.max(t1 - t0, 1);
  let lo = Math.min.apply(null, e.map(d => d.weight)), hi = Math.max.apply(null, e.map(d => d.weight));
  if (hi - lo < 0.5){ lo -= 0.5; hi += 0.5; }
  const pl = 38, pr = 10, pt = 10, pb = 22, x = t => pl + (t - t0) / span * (W - pl - pr), y = w => pt + (1 - (w - lo) / (hi - lo)) * (H - pt - pb);
  ctx.strokeStyle = hexA(cssVar('--accent'), .3);
  new Set(injections.filter(i => i.status === 'done').map(i => dayKey(new Date(i.datetimeISO).getTime()))).forEach(k => {
    const t = T(k); if (t >= t0 && t <= t1){ ctx.beginPath(); ctx.moveTo(x(t), pt); ctx.lineTo(x(t), H - pb); ctx.stroke(); }
  });
  ctx.textAlign = 'right'; ctx.fillText(hi.toFixed(1), pl - 5, pt + 8); ctx.fillText(lo.toFixed(1), pl - 5, H - pb);
  ctx.textAlign = 'center';
  [e[0], e[e.length - 1]].forEach(d => { const dt = new Date(T(d.date)); ctx.fillText(pad(dt.getDate()) + '.' + pad(dt.getMonth() + 1), x(T(d.date)), H - 6); });
  ctx.beginPath(); e.forEach((d, n) => n ? ctx.lineTo(x(T(d.date)), y(d.weight)) : ctx.moveTo(x(T(d.date)), y(d.weight)));
  ctx.strokeStyle = cssVar('--accent'); ctx.lineWidth = 2; ctx.stroke();
  e.forEach(d => { ctx.beginPath(); ctx.arc(x(T(d.date)), y(d.weight), 3, 0, 6.283); ctx.fillStyle = cssVar('--accent'); ctx.fill(); });
}
$('#btnStats').onclick = () => {
  screens.forEach(s => $('#screen-' + s).classList.remove('active'));
  $('#screen-settings').classList.remove('active'); $('#screen-stats').classList.add('active');
  document.querySelectorAll('#nav button').forEach(b => b.classList.remove('active'));
  renderStats(); trackAnalyticsEvent('screen_stats'); scrollAppContentToTop();
};
$('#btnAdminPanel').onclick = () => { show('admin'); loadAdminOverview(); };
$('#btnAdminRefresh').onclick = loadAdminOverview;
$('#btnAdminBack').onclick = () => { $('#screen-admin').classList.remove('active'); $('#screen-stats').classList.add('active'); renderStats(); scrollAppContentToTop(); };

/* ================= Календарь (.ics) ================= */
function exportICS(){
  const pend = injections.filter(i => i.status === 'pending' && !isCoursePaused(i) && new Date(i.datetimeISO).getTime() > Date.now());
  if (!pend.length){ toast('Нет будущих инъекций'); return; }
  const f = iso => iso.replace(/[-:]/g, '').slice(0, 15), esc2 = t => String(t).replace(/([,;\\])/g, '\\$1');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Peptide Tracker//RU', 'CALSCALE:GREGORIAN'];
  pend.forEach(i => {
    const t = new Date(i.datetimeISO).getTime();
    L.push('BEGIN:VEVENT', 'UID:' + i.id + '@peptide-tracker', 'DTSTAMP:' + stamp, 'DTSTART:' + f(i.datetimeISO), 'DTEND:' + f(localDTInput(t + 15 * MIN) + ':00'),
      'SUMMARY:' + esc2('💉 ' + pepName(i.peptideId) + ' ' + i.dose + ' ' + i.unit), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Инъекция',
      'TRIGGER:-PT' + (settings.reminderMinutesBefore || 0) + 'M', 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'peptide-tracker.ics'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Календарь скачан (' + pend.length + ')');
}
$('#btnIcs').onclick = exportICS;

/* ================= PIN и биометрия ================= */
const BM = TG && TG.BiometricManager;
let lockMode = 'unlock', lockBuf = '', lockFirst = '', hiddenAt = 0;
async function hashPin(p){
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pt:' + p)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch(e){ return 'x' + btoa(p); }
}
function lockDots(){ $('#lockDots').textContent = '●'.repeat(lockBuf.length) + '○'.repeat(4 - lockBuf.length); }
function lockShow(mode){
  lockMode = mode; lockBuf = ''; lockFirst = ''; $('#lockErr').textContent = '';
  $('#lockTitle').textContent = mode === 'unlock' ? 'Введите PIN' : 'Придумайте PIN из 4 цифр';
  $('#lockBio').style.display = mode === 'unlock' && BM ? 'block' : 'none';
  $('#lockCancel').style.display = mode === 'unlock' ? 'none' : 'block';
  $('#lock').classList.add('open'); lockDots();
}
function lockHide(){ $('#lock').classList.remove('open'); }
async function lockKey(k){
  $('#lockErr').textContent = '';
  if (k === '<'){ lockBuf = lockBuf.slice(0, -1); lockDots(); return; }
  if (lockBuf.length >= 4) return;
  lockBuf += k; lockDots(); if (lockBuf.length < 4) return;
  const h = await hashPin(lockBuf), entered = lockBuf; lockBuf = ''; lockDots();
  if (lockMode === 'unlock'){ if (h === settings.pinHash) lockHide(); else { $('#lockErr').textContent = 'Неверный PIN'; haptic('heavy'); } }
  else if (lockMode === 'set1'){ lockFirst = entered; lockMode = 'set2'; $('#lockTitle').textContent = 'Повторите PIN'; }
  else if (entered === lockFirst){ settings.pinHash = h; saveAll(); lockHide(); renderSettings(); toast('PIN включён'); }
  else { lockMode = 'set1'; $('#lockTitle').textContent = 'Придумайте PIN из 4 цифр'; $('#lockErr').textContent = 'PIN не совпал, попробуйте снова'; }
}
$('#lockPad').innerHTML = ['1','2','3','4','5','6','7','8','9','_','0','<'].map(k => k === '_' ? '<span></span>' : '<button type="button" data-k="' + k + '">' + (k === '<' ? '⌫' : k) + '</button>').join('');
$('#lockPad').onclick = e => { const b = e.target.closest('button'); if (b) lockKey(b.dataset.k); };
$('#lockCancel').onclick = lockHide;
$('#lockBio').onclick = () => {
  if (!BM) return;
  BM.init(() => {
    if (!BM.isBiometricAvailable){ toast('Биометрия недоступна'); return; }
    const go = () => BM.authenticate({ reason: 'Вход в Peptide Tracker' }, ok => { if (ok) lockHide(); });
    if (BM.isAccessGranted) go(); else BM.requestAccess({ reason: 'Быстрый вход по биометрии' }, g => { if (g) go(); });
  });
};
$('#btnPin').onclick = () => {
  if (settings.pinHash) askConfirm('Отключить PIN?', 'Приложение будет открываться без кода.', () => { delete settings.pinHash; saveAll(); renderSettings(); toast('PIN отключён'); });
  else lockShow('set1');
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60000) lockShow('unlock');
});

/* ================= График ================= */


let pkTimelineInteraction=null;
let pkTimelineDragging=false;
function pkTimeLabel(ts){
 const d=new Date(ts);
 return d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function formatUserReportedHours(hours){
 if(!Number.isFinite(Number(hours))||Number(hours)<0)return '—';
 const value=Number(hours);
 if(value<1)return Math.round(value*60)+' мин';
 if(value<24)return (Math.round(value*10)/10).toString().replace('.',',')+' ч';
 if(value<48)return Math.round(value)+' ч';
 return (Math.round(value/24*10)/10).toString().replace('.',',')+' дн.';
}
function renderUserReportedTime(item){
 const panel=$('#pkReportedTime');
 if(!panel)return;
 const data=item&&item.userReportedTime;
 if(!item){panel.innerHTML='';panel.hidden=true;return;}
 panel.hidden=false;
 if(!data){
  panel.innerHTML='<div class="pk-reported-time-title">Время из присланного списка</div><p class="muted small">Для этого соединения отдельное значение в списке не найдено.</p>';
  return;
 }
 const entries=Array.isArray(data.entries)?data.entries:[];
 if(!entries.length){
  panel.innerHTML='<div class="pk-reported-time-title">Время из присланного списка</div><span class="pk-reported-unverified">Численное значение не указано</span><p class="muted small">'+esc(data.note||'В присланном списке для этого соединения нет численного временного интервала.')+'</p>';
  return;
 }
 const maxValue=Math.max(1/60,...entries.map(value=>Number(value.maxHours)||0));
 const scale=maxValue*1.15;
 const rows=entries.map(value=>{
  const min=Math.max(0,Number(value.minHours)||0),max=Math.max(min,Number(value.maxHours)||min);
  const left=Math.max(0,Math.min(100,min/scale*100));
  const width=Math.max(2.5,Math.min(100-left,(max-min)/scale*100));
  const heading=(value.component?esc(value.component)+' · ':'')+esc(value.raw||'Время не указано');
  const kind=esc(value.kindLabel||'Тип времени не подтверждён');
  return '<div class="pk-reported-time-item"><div class="pk-reported-time-head"><b>'+heading+'</b><span>'+kind+'</span></div>'+
   '<div class="pk-reported-track" role="img" aria-label="'+heading+'; непроверенный временной интервал"><i style="left:'+left.toFixed(2)+'%;width:'+width.toFixed(2)+'%"></i></div>'+
   '<div class="pk-reported-axis"><span>0</span><span>'+esc(formatUserReportedHours(scale))+'</span></div></div>';
 }).join('');
 const verified=hasValidatedHumanPK(item);
 const verifiedText=verified?'Проверенный человеческий t½ указан отдельно выше и используется только в научной модели.':'Для этого соединения нет подтверждённого человеческого t½, поэтому эта полоса не строит кривую выведения.';
 panel.innerHTML='<div class="pk-reported-time-title">Время из присланного списка</div>'+
  '<span class="pk-reported-unverified">Не подтверждено как человеческий t½</span>'+
  '<p class="muted small">Полоса показывает только указанный диапазон на временной шкале. Она не рассчитывает остаток вещества и не подменяет научную PK-модель.</p>'+
  rows+(data.note?'<p class="muted small">'+esc(data.note)+'</p>':'')+
  '<p class="muted small">'+esc(verifiedText)+'</p>';
}
let pkAllReportedTimesRendered=false;
function renderAllUserReportedTimes(){
 if(pkAllReportedTimesRendered)return;
 const panel=$('#pkAllTimesList'),dataset=window.PT_USER_REPORTED_TIME;
 if(!panel||!dataset||!Array.isArray(dataset.entries))return;
 const personalRecords=peptides.filter(item=>item&&item.isCustom).map(item=>({
  id:item.id,name:item.name,personal:true
 }));
 const records=dataset.entries.concat(personalRecords);
 panel.innerHTML=records.map(record=>{
  const item=record.id?byId(peptides,record.id):null;
  const id=item?item.id:'';
  const times=record.personal
   ?(Number(item&&item.halfLifeHours)>0
      ?'Личная запись · введённое пользователем значение t½: '+formatUserReportedHours(item.halfLifeHours)+' (не проверено)'
      :'Личная запись · пользовательское значение t½ не указано')
   :(record.entries&&record.entries.length
      ?record.entries.map(value=>(value.component?value.component+': ':'')+value.raw).join(' · ')
      :(record.note||'Не указано в присланном списке'));
  const human=item&&item.pkDetails&&item.pkDetails.human||{};
  const validated=!record.personal&&item&&hasValidatedHumanPK(item);
  const verified=validated?(human.halfLifeText||formatUserReportedHours(item.halfLifeHours)):'Не установлен';
  const content='<span class="pk-all-times-name">'+esc(record.name)+'</span>'+
   '<span class="pk-all-times-user">'+esc(times)+'</span>'+
   '<span class="pk-all-times-verified">'+esc(verified)+'</span>';
  return id?'<button type="button" class="pk-all-times-row" data-compound-id="'+esc(id)+'">'+content+'</button>':
   '<div class="pk-all-times-row is-unlinked">'+content+'</div>';
 }).join('');
 panel.querySelectorAll('button[data-compound-id]').forEach(button=>{
  button.onclick=()=>{
   const id=button.getAttribute('data-compound-id');
   if(!byId(peptides,id))return;
   $('#chartPep').value=id;
   $('#pkElapsedHours').value='';
   $('#pkRepeatIntervalHours').value='';
   renderHalfLifeReference();
   drawChart();
  };
 });
 pkAllReportedTimesRendered=true;
}
function renderHalfLifeRegistry(){
 const panel=$('#pkHalfLifeRows');
 if(!panel)return;
 const items=peptides.filter(item=>item&&item.catalogVisible!==false);
 if(!items.length){
  panel.innerHTML='<p class="muted small">Каталог не содержит доступных соединений.</p>';
  return;
 }
 const verifiedRows=[],limitedHumanRows=[],userRows=[],unknownRows=[];
 items.forEach(item=>{
  const params=PKModel.resolveParameters(item);
  const human=item.pkDetails&&item.pkDetails.human||{};
  const userEntered=!!(item.isCustom||item.pkEvidence==='user_entered')&&Number(item.halfLifeHours)>0;
  let value='Нет подтверждённых данных на людях';
  let status='Человеческий t½ не установлен; абсолютная модель недоступна';
  let group='unknown';
  if(userEntered){
   value=formatUserReportedHours(Number(item.halfLifeHours));
   status='Личное значение — не подтверждено; не используется в модели';
   group='user';
  } else if(params.eligible){
   value=human.halfLifeText||PKModel.formatRange(params.halfLifeHours,'ч',1);
   status=params.concentrationEligible
    ?'Человеческий t½ подтверждён; полный набор параметров прошёл проверку'
    :'Человеческий t½ подтверждён; нет полного набора для расчёта мг-экв.';
   group='verified';
  } else {
   const reported=String(human.halfLifeText||'').trim();
   const hasHumanReportedTime=['label','human_study'].includes(item.pkEvidence)&&reported&&
    !/(не установлен|не подтвержд|не указан|нет проверенных)/i.test(reported);
   if(hasHumanReportedTime||params.depotRelease){
    value=reported||'Человеческий период депо-высвобождения';
    status=params.depotRelease
     ?'Человеческие данные есть; depot-release нельзя моделировать как обычное выведение'
     :'Есть человеческое PK-упоминание, но терминальный t½ не допущен к модели';
    group='limited';
   }
  }
  const row='<button type="button" class="pk-half-life-row" data-compound-id="'+esc(item.id)+'" aria-current="'+(item.id===$('#chartPep').value?'true':'false')+'">'+
   '<span><span class="pk-half-life-name">'+esc(item.name)+'</span><span class="pk-half-life-status">'+esc(status)+'</span></span>'+
   '<span class="pk-half-life-value">'+esc(value)+'</span></button>';
  if(group==='verified')verifiedRows.push(row);
  else if(group==='limited')limitedHumanRows.push(row);
  else if(group==='user')userRows.push(row);
  else unknownRows.push(row);
 });
 const group=(title,rows,empty)=>'<section class="pk-half-life-group"><b>'+title+' ('+rows.length+')</b>'+
  (rows.length?rows.join(''):'<p class="muted small">'+empty+'</p>')+'</section>';
 panel.innerHTML=
  group('Подтверждённый человеческий t½',verifiedRows,'Подтверждённых человеческих значений пока нет.')+
  group('Человеческие сведения, не допущенные к обычной модели',limitedHumanRows,'Нет частичных человеческих PK-записей.')+
  group('Пользовательские значения t½',userRows,'Пользовательские значения t½ не добавлены.')+
  group('Нет подтверждённых данных на людях',unknownRows,'Все доступные записи имеют человеческие PK-источники.');
 panel.querySelectorAll('button[data-compound-id]').forEach(button=>{
  button.onclick=()=>{
   const id=button.getAttribute('data-compound-id');
   if(!byId(peptides,id))return;
   $('#chartPep').value=id;
   $('#pkElapsedHours').value='';
   $('#pkRepeatIntervalHours').value='';
   renderHalfLifeReference();
   drawChart();
  };
 });
}

function formatModelAmountMg(value){
 if(!Number.isFinite(value)||value<0)return '—';
 if(value===0)return '0';
 if(value>=1)return value.toFixed(3).replace(/0+$/,'').replace(/\.$/,'');
 if(value>=0.01)return value.toFixed(4).replace(/0+$/,'').replace(/\.$/,'');
 if(value>=0.0001)return value.toFixed(6).replace(/0+$/,'').replace(/\.$/,'');
 return value.toExponential(2);
}
function formatModelAmountMgRange(values){
 const clean=values.filter(Number.isFinite);
 if(!clean.length)return 'не рассчитывается';
 const min=Math.min(...clean),max=Math.max(...clean);
 const a=formatModelAmountMg(min),b=formatModelAmountMg(max);
 return Math.abs(max-min)<Math.max(1e-12,Math.abs(max)*0.0005)?a+' мг-экв.':a+'–'+b+' мг-экв.';
}
function renderHalfLifeReference(){
 const item=byId(peptides,$('#chartPep').value);
 const canvas=$('#pkReferenceCanvas'),label=$('#pkReferenceText'),source=$('#pkReferenceSource');
 const metrics=$('#pkReferenceMetrics'),details=$('#pkReferenceDetails'),breakdown=$('#pkInjectionBreakdown');
 const elapsedInput=$('#pkElapsedHours');
 const slider=$('#pkTimelineSlider'),sliderLabel=$('#pkTimelineSliderLabel'),readout=$('#pkTimelineReadout');
 renderHalfLifeRegistry();
 renderAllUserReportedTimes();
 renderUserReportedTime(item);
 if(!canvas||!label||!source||!metrics||!details)return;
 const ctx=canvas.getContext('2d'),dpr=window.devicePixelRatio||1;
 const rect=canvas.getBoundingClientRect(),W=Math.max(1,Math.round(rect.width||canvas.clientWidth||320)),H=Math.max(1,Math.round(rect.height||canvas.clientHeight||230));
 canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
 const emptyGraph=message=>{ctx.fillStyle=cssVar('--muted');ctx.font='13px sans-serif';ctx.textAlign='center';ctx.fillText(message,W/2,H/2);};
 const disableTimeline=message=>{
  pkTimelineInteraction=null;pkTimelineDragging=false;
  if(slider)slider.disabled=true;
  if(readout)readout.textContent=message||'Временная шкала недоступна';
  if(breakdown)breakdown.innerHTML='';
  if(elapsedInput)elapsedInput.value='';
 };
 const metric=(title,value)=>'<div class="pk-metric"><span>'+esc(title)+'</span><b>'+esc(value)+'</b></div>';
 if(!item){
  label.textContent='Выберите препарат из журнала.';
  metrics.innerHTML='';details.textContent='';source.innerHTML='';
  if($('#pkIntervalModeHint'))$('#pkIntervalModeHint').textContent='Ожидание записей журнала.';
  disableTimeline('Выберите препарат');
  emptyGraph('Нет выбранного соединения');
  return;
 }
 const human=item.pkDetails&&item.pkDetails.human||{};
 const parameters=PKModel.resolveParameters(item);
 const t12Text=parameters.eligible
  ?(human.halfLifeText||PKModel.formatRange(parameters.halfLifeHours,'ч',1))
  :(human.halfLifeText||'Человеческий t½ не установлен / не подтверждён.');
 const tmaxText=parameters.tmaxHours?PKModel.formatRange(parameters.tmaxHours,'ч',1):(human.tmax||'Не установлен');
 const routeText=human.route||item.route||'путь не уточнён';
 const confidence=human.confidenceLabel||(item.pkEvidence==='label'?'Официальная инструкция':item.pkEvidence==='human_study'?'Исследование у людей':'Не подтверждено у людей');
 const profileVolumes=parameters.scenarioProfiles
  ?parameters.scenarioProfiles.map(profile=>Number(profile.apparentVolumeL)).filter(Number.isFinite):[];
 const volumeRange=parameters.apparentVolumeL||
  (profileVolumes.length?[Math.min(...profileVolumes),Math.max(...profileVolumes)]:null);
 const volumeText=volumeRange
  ?PKModel.formatRange(volumeRange,'л',1)+' (apparent V/F)'
  :parameters.apparentClearanceLPerHour?'вычисляется из CL/F ÷ ke':'Не опубликован';
 const clearanceText=parameters.apparentClearanceLPerHour
  ?PKModel.formatRange(parameters.apparentClearanceLPerHour,'л/ч',3)+' (apparent CL/F)'
  :parameters.scenarioProfiles&&parameters.scenarioProfiles.length
   ?PKModel.formatRange([Math.min(...parameters.scenarioProfiles.map(p=>Number(p.apparentClearanceLPerHour)).filter(Number.isFinite)),Math.max(...parameters.scenarioProfiles.map(p=>Number(p.apparentClearanceLPerHour)).filter(Number.isFinite))],'л/ч',3)+' (CL/F)'
   :'Не опубликован';
 metrics.innerHTML=metric('Человеческий t½',t12Text)+
  metric('Tmax',tmaxText)+metric('Форма / путь',routeText)+
  metric('Apparent V/F',volumeText)+metric('Apparent CL/F',clearanceText)+metric('Источник данных',confidence);
 const sourceUrl=human.sourceUrl||item.sourceUrl;
 source.innerHTML=sourceUrl&&/^https:\/\/\//.test(sourceUrl)
  ?'<a href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(human.sourceLabel||item.sourceLabel||'Источник PK')+' ↗</a>':'';
 (item.sources||[]).forEach(s=>{if(s&&s.url&&/^https:\/\/\//.test(s.url))source.innerHTML+=' · <a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label||'Дополнительный источник')+' ↗</a>';});
 if(!parameters.eligible){
  label.textContent=t12Text+' Для человеческой временной модели нет подтверждённого набора PK-параметров.';
  details.textContent='Пользовательские интервалы и данные животных показаны отдельно и не считаются человеческим t½. По ним оценка количества в модельном компартменте не рассчитывается.';
  if($('#pkIntervalModeHint'))$('#pkIntervalModeHint').textContent='Нет пригодного подтверждённого человеческого t½ для выбранной формы/пути.';
  disableTimeline('Нет подтверждённого человеческого t½');
  emptyGraph('Человеческий t½ не подтверждён');
  return;
 }
 if(!parameters.concentrationEligible){
  label.textContent='t½ подтверждён: '+t12Text+'. Но для оценки количества в модельном компартменте не хватает Tmax и/или apparent V/F для этой конкретной формы и пути.';
  details.textContent=parameters.concentrationReason||'Неизвестный параметр не заменяется средним или предполагаемым значением. График в мг-экв. будет доступен только при наличии всех необходимых PK-данных.';
  if($('#pkIntervalModeHint'))$('#pkIntervalModeHint').textContent='Период полувыведения показан в карточке, но кривая мг-экв. не рассчитывается: отсутствует полный набор человеческих параметров.';
  disableTimeline('Недостаточно данных для расчёта мг-экв.');
  emptyGraph('Нет V/F или Tmax — мг-экв. не рассчитывается');
  return;
 }
 const routeCompatible=PKModel.routeMatches(item.route,human.route);
 if(!routeCompatible){
  label.textContent='PK-данные опубликованы для другого пути введения. Для выбранной формы график не строится.';
  details.textContent='Совпадение формы и пути обязательно: нельзя переносить подкожную модель на пероральную, внутривенную или другую форму.';
  if($('#pkIntervalModeHint'))$('#pkIntervalModeHint').textContent='Путь введения в каталоге не совпадает с путём, для которого опубликованы PK-параметры.';
  disableTimeline('Не совпадает путь введения');
  emptyGraph('Несовпадение пути введения');
  return;
 }
 const now=Date.now();
 const related=injections.filter(record=>record&&record.peptideId===item.id);
 const done=related.filter(record=>record.status==='done'&&Number.isFinite(new Date(record.datetimeISO).getTime())&&new Date(record.datetimeISO).getTime()<=now);
 const routeExcluded=done.filter(record=>!PKModel.routeMatches(record.route||item.route,human.route));
 const routeOk=done.filter(record=>PKModel.routeMatches(record.route||item.route,human.route));
 const doseRange=human.concentrationModel&&Array.isArray(human.concentrationModel.doseRangeMg)
  ?human.concentrationModel.doseRangeMg.map(Number):null;
 const doseEntries=routeOk.map(record=>({record,time:new Date(record.datetimeISO).getTime(),amount:doseToMg(record.dose,record.unit)}));
 const unitExcluded=doseEntries.filter(entry=>entry.amount==null);
 const doseExcluded=doseRange?doseEntries.filter(entry=>entry.amount>0&&
  (entry.amount<doseRange[0]-1e-12||entry.amount>doseRange[1]+1e-12)):[];
 const logged=doseEntries.filter(entry=>entry.amount>0&&Number.isFinite(entry.time)&&!doseExcluded.includes(entry))
  .sort((a,b)=>a.time-b.time);
 const pending=related.filter(record=>record.status==='pending'&&Number.isFinite(new Date(record.datetimeISO).getTime())&&new Date(record.datetimeISO).getTime()>now);
 const skippedCount=related.filter(record=>record.status==='skipped').length;
 if($('#pkIntervalModeHint'))$('#pkIntervalModeHint').textContent=
  'Используются только завершённые записи: фактические дата/время, доза и единицы. Время отображается по часовому поясу устройства. Включено '+logged.length+
  ' записей; исключено из-за пути '+routeExcluded.length+', неподдерживаемых единиц '+unitExcluded.length+
  ', выхода за исследованный диапазон доз '+doseExcluded.length+
  '. Будущие планы ('+pending.length+') и пропущенные записи ('+skippedCount+') не входят в кривую.';
 if(!logged.length){
  label.textContent='t½ и параметры модели известны, но нет завершённых записей с подходящими дозой, единицами и путём введения.';
  details.textContent='Добавьте фактическую запись и отметьте её как «Сделано». Приложение не подставляет условную дозу и не рисует выдуманную концентрацию. Записи в МЕ не переводятся в мг автоматически.';
  if(metrics)metrics.innerHTML+=metric('Записей в расчёте','0');
  disableTimeline('Нет завершённых подходящих записей');
  emptyGraph('Нет завершённых записей для расчёта');
  return;
 }
 const scenarios=PKModel.buildConcentrationScenarios(parameters);
 if(!scenarios.length){
  label.textContent='Не удалось сформировать модель количества с опубликованными параметрами.';
  details.textContent='Проверьте карточку PK и её источник. Значения не будут восстановлены предположением.';
  disableTimeline('Модель недоступна');
  emptyGraph('Модель недоступна');
  return;
 }
 const baseTime=logged[0].time;
 const events=logged.map(entry=>({timeHours:(entry.time-baseTime)/HOUR,amount:entry.amount,record:entry.record,datetimeISO:entry.record.datetimeISO}));
 const nowElapsed=Math.max(0,(now-baseTime)/HOUR);
 const rangeDays=chartRange==='30d'?30:chartRange==='90d'?90:chartRange==='all'?null:7;
 const xStart=rangeDays==null?0:Math.max(0,nowElapsed-rangeDays*24);
 const xEnd=Math.max(xStart+1/60,nowElapsed);
 const domain=xEnd-xStart||1;
 const sampleTimes=new Set();
 const sampleCount=chartRange==='all'?720:480;
 for(let n=0;n<=sampleCount;n++)sampleTimes.add(xStart+domain*n/sampleCount);
 events.forEach(event=>{
  if(event.timeHours>=xStart&&event.timeHours<=xEnd)sampleTimes.add(event.timeHours);
  scenarios.forEach(scenario=>{
   const peakAt=event.timeHours+scenario.tmaxHours;
   if(Number.isFinite(peakAt)&&peakAt>=xStart&&peakAt<=xEnd)sampleTimes.add(peakAt);
  });
 });
 const times=Array.from(sampleTimes).sort((a,b)=>a-b);
 const curves=scenarios.map(scenario=>times.map(time=>({
  time,value:PKModel.sumApparentAmountMg(time,scenario,events)
 })));
 const allValues=curves.flat().map(point=>point.value).filter(Number.isFinite);
 const maximum=Math.max(0,...allValues);
 if(!(maximum>0)){
  label.textContent='По выбранным дозам и данным модели расчётное количество равно нулю или не может быть рассчитано.';
  details.textContent='Проверьте даты, единицы и дозы записей. Значения МЕ не переводятся в мг без отдельного подтверждённого коэффициента конкретного препарата.';
  disableTimeline('Нет расчётных значений');
  emptyGraph('Нет расчётных значений');
  return;
 }
 const magnitude=Math.pow(10,Math.floor(Math.log10(maximum)));
 const ratio=maximum/magnitude;
 const stepFactor=[1,2,2.5,5,10].find(v=>ratio<=v)||10;
 const yMax=magnitude*stepFactor;
 const left=58,right=12,top=18,bottom=50,plotW=Math.max(1,W-left-right),plotH=Math.max(1,H-top-bottom);
 const x=time=>left+(time-xStart)/domain*plotW;
 const y=value=>top+(1-value/yMax)*plotH;
 pkTimelineInteraction={xStart,xEnd,baseTime,left,plotW,mode:'journal'};
 let elapsed=String(elapsedInput&&elapsedInput.value||'').trim()===''?nowElapsed:Number(elapsedInput.value);
 if(!Number.isFinite(elapsed))elapsed=nowElapsed;
 elapsed=Math.max(xStart,Math.min(xEnd,elapsed));
 if(elapsedInput)elapsedInput.value=String(elapsed);
 const selectedSlider=Math.round((elapsed-xStart)/domain*1000);
 if(slider){slider.disabled=false;slider.min='0';slider.max='1000';slider.step='1';slider.value=String(Math.max(0,Math.min(1000,selectedSlider)));}
 const selectedTime=baseTime+elapsed*HOUR;
 if(sliderLabel)sliderLabel.textContent='Двигайте ползунок или курсор по графику, чтобы выбрать дату и время (местное время устройства)';
 const atSelection=scenarios.map(s=>PKModel.sumApparentAmountMg(elapsed,s,events));
 const currentValues=scenarios.map(s=>PKModel.sumApparentAmountMg(nowElapsed,s,events));
 const currentAverage=currentValues.reduce((sum,v)=>sum+v,0)/currentValues.length;
 const selectedAverage=atSelection.reduce((sum,v)=>sum+v,0)/atSelection.length;
 if(readout)readout.textContent=pkTimeLabel(selectedTime)+' · '+formatModelAmountMg(selectedAverage)+' мг-экв. · выбранный момент';
 const peakValue=maximum;
 const metricValues=metric('Количество в выбранный момент',formatModelAmountMgRange(atSelection))+
  metric('Количество сейчас',formatModelAmountMgRange(currentValues))+
  metric('Максимум на видимом отрезке',formatModelAmountMg(peakValue)+' мг-экв.')+
  metric('Завершённых записей',String(logged.length));
 metrics.innerHTML+=metricValues;
 const formatTick=value=>formatModelAmountMg(value);
 ctx.font='10px sans-serif';ctx.textAlign='right';ctx.fillStyle=cssVar('--muted');
 [0,0.25,0.5,0.75,1].forEach(f=>{
  const value=yMax*f,yy=y(value);
  ctx.fillText(formatTick(value),left-7,yy+3);
  ctx.strokeStyle=cssVar('--line');ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(W-right,yy);ctx.stroke();
 });
 ctx.save();ctx.translate(12,top+plotH/2);ctx.rotate(-Math.PI/2);ctx.textAlign='center';ctx.fillStyle=cssVar('--muted');ctx.fillText('мг-экв.',0,0);ctx.restore();
 ctx.textAlign='center';ctx.fillStyle=cssVar('--muted');ctx.font='10px sans-serif';
 for(let n=0;n<=2;n++){
  const time=xStart+domain*n/2;
  const tickDate=new Date(baseTime+time*HOUR);
  const date=tickDate.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});
  const clock=tickDate.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  ctx.fillText(date,x(time),H-23);
  ctx.fillText(clock,x(time),H-8);
 }
 const center=times.map((time,index)=>({
  time,
  value:curves.reduce((sum,curve)=>sum+curve[index].value,0)/curves.length
 }));
 if(curves.length>1){
  const upper=times.map((time,index)=>({time,value:Math.max(...curves.map(curve=>curve[index].value))}));
  const lower=times.map((time,index)=>({time,value:Math.min(...curves.map(curve=>curve[index].value))}));
  ctx.beginPath();upper.forEach((point,index)=>index?ctx.lineTo(x(point.time),y(point.value)):ctx.moveTo(x(point.time),y(point.value)));
  lower.slice().reverse().forEach(point=>ctx.lineTo(x(point.time),y(point.value)));
  ctx.closePath();ctx.fillStyle='rgba(10,132,255,.16)';ctx.fill();
 }
 ctx.beginPath();center.forEach((point,index)=>index?ctx.lineTo(x(point.time),y(point.value)):ctx.moveTo(x(point.time),y(point.value)));
 ctx.strokeStyle=cssVar('--accent');ctx.lineWidth=2.2;ctx.stroke();
 events.forEach(event=>{
  if(event.timeHours<xStart||event.timeHours>xEnd)return;
  const value=scenarios.reduce((sum,s)=>sum+PKModel.sumApparentAmountMg(event.timeHours,s,events),0)/scenarios.length;
  ctx.save();ctx.strokeStyle=cssVar('--ok');ctx.setLineDash([2,4]);ctx.beginPath();
  ctx.moveTo(x(event.timeHours),top);ctx.lineTo(x(event.timeHours),H-bottom);ctx.stroke();
  ctx.beginPath();ctx.arc(x(event.timeHours),y(value),3.5,0,Math.PI*2);ctx.fillStyle=cssVar('--ok');ctx.fill();ctx.restore();
 });
 const selectedY=y(selectedAverage);
 ctx.save();ctx.strokeStyle=cssVar('--ok');ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x(elapsed),top);ctx.lineTo(x(elapsed),H-bottom);ctx.stroke();
 ctx.beginPath();ctx.arc(x(elapsed),selectedY,5,0,Math.PI*2);ctx.fillStyle=cssVar('--ok');ctx.fill();ctx.restore();
 const delta=currentAverage-selectedAverage;
 const curveExplanation = scenarios.length === 1
  ? 'синяя линия — один номинальный сценарий; статистический диапазон неопределённости не построен.'
  : 'синяя линия — средняя оценка по '+scenarios.length+' сценариям; полоса показывает min–max этих сценариев, а не доверительный интервал.';
 label.textContent='Расчётное количество '+item.name+' в модельном распределительном компартменте (мг-экв.) по '+logged.length+
  ' завершённым записям. Значение получается из модельной концентрации, умноженной на apparent V/F. Зелёные отметки — фактические даты введения; '+curveExplanation;
 const detailsParts=[
  'Выбранный момент: '+pkTimeLabel(selectedTime)+'.',
  'Расчётное количество в модельном компартменте: '+formatModelAmountMgRange(atSelection)+'.',
  'Сейчас: '+formatModelAmountMgRange(currentValues)+'.',
  'Изменение от выбранной точки до сейчас по средней кривой: '+(delta>=0?'+':'')+formatModelAmountMg(delta)+' мг-экв.',
  'Модель использует дозы в мг, точные даты/время завершённых записей и подтверждённые человеческие параметры этой формы/пути.',
  'Оценка количества рассчитывается как модельная концентрация × apparent V/F для соответствующего сценария.',
  curveExplanation,
  'Исключено из-за несовпадения пути: '+routeExcluded.length+'; неподдерживаемых единиц (например, МЕ): '+unitExcluded.length+'; доз вне опубликованного исследованного диапазона: '+doseExcluded.length+'; будущие планы не включены: '+pending.length+'.',
  human.concentrationModel&&human.concentrationModel.note||'',
  'Это популяционная оценка количества в модельном компартменте (мг-экв.), а не точная масса препарата во всех тканях и органах и не результат измерения.'
 ].filter(Boolean);
 details.textContent=detailsParts.join(' ');
 if(breakdown){
  const contributions=events.map(event=>{
   const vals=scenarios.map(s=>PKModel.sumApparentAmountMg(elapsed,s,[event]));
   return {event,low:Math.min(...vals),high:Math.max(...vals),mean:vals.reduce((sum,v)=>sum+v,0)/vals.length};
  }).sort((a,b)=>b.mean-a.mean);
  const rows=contributions.slice(0,10).map(entry=>{
   const record=entry.event.record;
   const value=Math.abs(entry.high-entry.low)<Math.max(1e-12,entry.high*0.0005)
    ?formatModelAmountMg(entry.mean)+' мг-экв.':formatModelAmountMg(entry.low)+'–'+formatModelAmountMg(entry.high)+' мг-экв.';
   return '<div class="pk-injection-row"><span>'+esc(pkTimeLabel(new Date(record.datetimeISO).getTime()))+
    '<span class="muted">'+esc(String(record.dose)+' '+String(record.unit||''))+'</span></span><b>'+value+'</b></div>';
  }).join('');
  const hidden=contributions.length>10?'<p class="muted small">И ещё '+(contributions.length-10)+' более ранних записей.</p>':'';
  breakdown.innerHTML='<h4>Вклад каждой завершённой записи в модельное количество</h4>'+rows+hidden;
 }
}

function fillChartSelect(){
  const sel = $('#chartPep'), cur = sel.value;
  sel.innerHTML = '';
  const latestFirst = injections.slice().sort((a,b) => new Date(b.datetimeISO) - new Date(a.datetimeISO));
  const usedIds = [...new Set(latestFirst.map(record => record.peptideId).filter(Boolean))];
  const list = usedIds.map(id => byId(peptides,id)).filter(Boolean);
  if (!list.length){
    const o = document.createElement('option'); o.value = ''; o.textContent = 'Сначала добавьте запись в свой журнал'; sel.appendChild(o);
    renderHalfLifeReference();
    return;
  }
  list.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  sel.value = list.some(p=>p.id===cur) ? cur : list[0].id;
  renderHalfLifeReference();
}
$('#chartPep').onchange = () => {
  $('#pkElapsedHours').value='';
  renderHalfLifeReference();
  drawChart();
};
// The hidden elapsed field is controlled by the date-axis slider and canvas pointer.
function pkScrubFromPointer(event){
 const state=pkTimelineInteraction,canvas=$('#pkReferenceCanvas'),input=$('#pkElapsedHours');
 if(!state||!canvas||!input)return;
 const rect=canvas.getBoundingClientRect();
 const px=Math.max(state.left,Math.min(state.left+state.plotW,event.clientX-rect.left));
 const ratio=(px-state.left)/(state.plotW||1);
 const hours=state.xStart+ratio*(state.xEnd-state.xStart);
 input.value=Math.max(0,hours).toFixed(1);
 renderHalfLifeReference();
}
const pkTimelineCanvas=$('#pkReferenceCanvas');
if(pkTimelineCanvas){
 pkTimelineCanvas.addEventListener('pointerdown',event=>{
  if(!pkTimelineInteraction||$('#pkTimelineSlider').disabled)return;
  pkTimelineDragging=true;
  if(pkTimelineCanvas.setPointerCapture)pkTimelineCanvas.setPointerCapture(event.pointerId);
  pkScrubFromPointer(event);
 });
 pkTimelineCanvas.addEventListener('pointermove',event=>{if(pkTimelineDragging)pkScrubFromPointer(event);});
 const finishScrub=event=>{
  if(!pkTimelineDragging)return;
  pkTimelineDragging=false;
  if(pkTimelineCanvas.releasePointerCapture&&pkTimelineCanvas.hasPointerCapture&&pkTimelineCanvas.hasPointerCapture(event.pointerId))pkTimelineCanvas.releasePointerCapture(event.pointerId);
 };
 pkTimelineCanvas.addEventListener('pointerup',finishScrub);
 pkTimelineCanvas.addEventListener('pointercancel',finishScrub);
}
const pkTimelineSlider=$('#pkTimelineSlider');
if(pkTimelineSlider)pkTimelineSlider.addEventListener('input',()=>{
 const state=pkTimelineInteraction,input=$('#pkElapsedHours');
 if(!state||!input)return;
 const ratio=Number(pkTimelineSlider.value)/1000;
 input.value=(state.xStart+ratio*(state.xEnd-state.xStart)).toFixed(1);
 renderHalfLifeReference();
});
function showChartEmpty(message){
 const canvas=$('#chartCanvas'),empty=$('#chartEmpty');
 if(canvas)canvas.hidden=true;
 if(empty)empty.hidden=false;
 const label=$('#chartEmptyText');if(label)label.textContent=message||'Нет данных';
 chartHoverPoints=[];
}
function showChartCanvas(){const canvas=$('#chartCanvas'),empty=$('#chartEmpty');if(canvas)canvas.hidden=false;if(empty)empty.hidden=true;}
$('#chartPkDetails').onclick=()=>{const p=byId(peptides,$('#chartPep').value);if(p){show('peptides');openPepCard(p.id);}};

// Совместимость с прежними вызовами: значение — только модельный остаточный эквивалент в мг.
function concAt(pep, ts){
  const result = calculateResidualMg(pep, injections, ts);
  return result.value == null ? 0 : result.value;
}
window.concAt = concAt;
let chartRange = '7d', chartHoverPoints = [], chartDrawFrame = 0;
document.querySelectorAll('#chartTimeframe button').forEach(b => b.onclick = () => {
  if (chartRange === b.dataset.range) return;
  chartRange = b.dataset.range;
  document.querySelectorAll('#chartTimeframe button').forEach(x => x.classList.toggle('on', x === b));
  drawChart();
});
function chartPlaceholder(canvas, msg){
  const ctx = canvas.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const W = Math.max(1, canvas.clientWidth), H = canvas.clientHeight || 290;
  canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H); ctx.fillStyle = cssVar('--muted'); ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(msg, W/2, H/2);
  chartHoverPoints = [];
}
function renderChartNow(){
  renderJournalTimeline();
  renderHalfLifeReference();
  const pep = byId(peptides, $('#chartPep').value);
  const canvas = $('#chartCanvas'), warn = $('#chartWarn'), nowBox = $('#chartNow'), titleEl = $('#chartTitle');
  const tooltip = $('#chartTooltip'), now = Date.now();
  const compareLabelEl=$('#chartCompareLabel'),compareSelectEl=$('#chartPep2');
  const rangeDays = chartRange === '30d' ? 30 : chartRange === '90d' ? 90 : chartRange === 'all' ? null : 7;
  if (titleEl) titleEl.textContent = pep ? 'Расчётное количество в модельном компартменте (мг-экв.) · ' + pep.name : 'Расчётное количество в модельном компартменте · мг-экв.';
  if (!pep){
    nowBox.textContent = 'Выберите соединение для построения модели.';
    warn.style.display = 'none';
    showChartEmpty('Выберите соединение для построения модели.');
    return;
  }
  const canModel = hasScalarHumanPK(pep);
  const legacyPlot = $('#chartPlotContainer');
  const legacySummary = $('#chartLegacySummary');
  if (!canModel){
    if (legacyPlot) legacyPlot.hidden = true;
    if (legacySummary) legacySummary.hidden = true;
    if (compareLabelEl) compareLabelEl.hidden = true;
    if (compareSelectEl) compareSelectEl.hidden = true;
    if (titleEl && hasValidatedHumanPK(pep)) titleEl.textContent='Модельное количество · мг-экв. · '+(chartRange==='all'?'вся история':rangeDays+' дней')+' · журнал инъекций';
    warn.style.display = 'none';
    nowBox.textContent = hasValidatedHumanPK(pep) ? 'Человеческий t½ доступен как диапазон; модель остаточного эквивалента не сводит его к одной точке. Смотрите отдельный график t½ выше.' : 'Модель остаточного эквивалента недоступна: человеческий t½ не подтверждён для этой формы/пути. Смотрите отдельный график t½ и источник выше.';
    showChartEmpty((pep.pkDetails&&pep.pkDetails.human&&pep.pkDetails.halfLifeText)||('Для '+pep.name+' нет подтверждённого человеческого t½.'));
    if (tooltip) tooltip.textContent = 'Животные и неподтверждённые значения не включаются в человеческую модель.';
    return;
  }
  if (legacyPlot) legacyPlot.hidden = false;
  if (legacySummary) legacySummary.hidden = false;
  if (compareLabelEl) compareLabelEl.hidden = false;
  if (compareSelectEl) compareSelectEl.hidden = false;
  showChartCanvas();
  const ctx = canvas.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(1, Math.round(rect.width || canvas.clientWidth));
  const H = Math.max(1, Math.round(rect.height || canvas.clientHeight || 290));
  canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);
  const done = injections.filter(i => i.peptideId === pep.id && i.status === 'done' && new Date(i.datetimeISO).getTime() <= now);
  const future = injections.filter(i => i.peptideId === pep.id && i.status === 'pending' && new Date(i.datetimeISO).getTime() > now);
  let start = now - (rangeDays || 365) * 24 * HOUR;
  if (chartRange === 'all' && done.length){
    const earliest = Math.min.apply(null, done.map(i => new Date(i.datetimeISO).getTime()));
    start = Math.min(earliest - 24 * HOUR, now - 7 * 24 * HOUR);
  }
  const latestFuture = future.length ? Math.min(Math.max.apply(null, future.map(i => new Date(i.datetimeISO).getTime())), now + 7 * 24 * HOUR) : now;
  const end = Math.max(now, latestFuture);
  const span = Math.max(1, end - start);
  const times = [];
  const count = chartRange === 'all' ? 360 : Math.max(160, Math.min(900, Math.ceil((now-start)/(3*HOUR))));
  for (let n=0;n<=count;n++) times.push(start + (now-start)*n/count);
  times.push(now);
  done.forEach(i => {
    const t = new Date(i.datetimeISO).getTime();
    if (t >= start && t <= now){ times.push(t); times.push(t-1); }
  });
  times.sort((a,b)=>a-b);
  const points=[]; let last=-Infinity;
  times.forEach(t=>{
    if (t-last > .5){
      const res = calculateResidualMg(pep,injections,t);
      points.push({t,v:res.value || 0,ignored:res.ignoredUnits || 0});
      last=t;
    }
  });
  const maxValue = points.reduce((m,p)=>Math.max(m,p.v),0);
  const nowResult = calculateResidualMg(pep,injections,now);
  const ignoredUnits = nowResult.ignoredUnits || 0;
  if (!done.length || !(maxValue > 0)){
    chartPlaceholder(canvas, 'Нет завершённых записей с поддерживаемыми единицами');
    nowBox.textContent = 'Нет фактических записей для расчёта. Будущие планы не считаются выполненными.';
    warn.style.display = ignoredUnits ? 'block' : 'none';
    if (ignoredUnits) warn.textContent = 'Часть записей в МЕ или другой несопоставимой единице исключена: автоматический перевод в массу небезопасен.';
    if (tooltip) tooltip.textContent = 'Записи со статусом «Ожидает» и «Пропущено» не входят в расчёт.';
    return;
  }
  warn.style.display = ignoredUnits ? 'block' : 'none';
  if (ignoredUnits) warn.textContent = 'Исключено записей с неподдерживаемыми единицами (например, МЕ): для них нельзя автоматически рассчитать массу.';
  else warn.textContent = '';
  const pow = Math.pow(10,Math.floor(Math.log10(maxValue)));
  let nice = pow*10;
  [1,2,2.5,5,10].some(m=>{if(maxValue<=m*pow){nice=m*pow;return true;}return false;});
  const pl=52, pr=38, pt=18, pb=32, plotH=H-pt-pb, plotW=W-pl-pr;
  const x=t=>pl+(t-start)/span*plotW;
  const y=v=>pt+(1-v/nice)*plotH;
  ctx.strokeStyle=cssVar('--line'); ctx.fillStyle=cssVar('--muted'); ctx.font='10px sans-serif'; ctx.textAlign='right';
  for(let g=0;g<=4;g++){
    const v=nice*g/4, yy=y(v);
    ctx.beginPath();ctx.moveTo(pl,yy);ctx.lineTo(W-pr,yy);ctx.stroke();
    ctx.fillText(v>=10?v.toFixed(1):v.toFixed(v<.1?3:2),pl-6,yy+3);
  }
  ctx.textAlign='left';ctx.fillText('мг-экв.',4,pt+2);
  ctx.textAlign='right';
  [0,0.5,1].forEach(r=>ctx.fillText(Math.round(r*100)+'%',W-3,pt+(1-r)*plotH+3));
  ctx.textAlign='center';
  const ticks=6;
  for(let j=0;j<=ticks;j++){
    const t=start+span*j/ticks, dt=new Date(t);
    const label=pad(dt.getDate())+'.'+pad(dt.getMonth()+1)+(dt.getFullYear()!==new Date(now).getFullYear()?' '+String(dt.getFullYear()).slice(-2):'');
    ctx.fillText(label,x(t),H-8);
  }
  // Вертикальная отметка текущего времени.
  ctx.save();ctx.setLineDash([3,4]);ctx.strokeStyle=cssVar('--muted');ctx.beginPath();ctx.moveTo(x(now),pt);ctx.lineTo(x(now),H-pb);ctx.stroke();ctx.restore();
  // Фактическая модель заканчивается на «сейчас»; будущее не экстраполируется.
  const actualPoints=points.filter(p=>p.t<=now);
  const accent=cssVar('--accent');
  if(actualPoints.length){
    const grad=ctx.createLinearGradient(0,pt,0,H-pb);
    grad.addColorStop(0,hexA(accent,.28));grad.addColorStop(1,hexA(accent,0));
    ctx.beginPath();ctx.moveTo(x(actualPoints[0].t),y(actualPoints[0].v));
    actualPoints.forEach(p=>ctx.lineTo(x(p.t),y(p.v)));
    ctx.lineTo(x(actualPoints[actualPoints.length-1].t),H-pb);ctx.lineTo(x(actualPoints[0].t),H-pb);ctx.closePath();
    ctx.fillStyle=grad;ctx.fill();
    ctx.beginPath();ctx.moveTo(x(actualPoints[0].t),y(actualPoints[0].v));
    actualPoints.forEach(p=>ctx.lineTo(x(p.t),y(p.v)));
    ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
  }
  // Planned future administrations are dashed markers, never added to the actual curve.
  future.filter(i=>new Date(i.datetimeISO).getTime()<=end).forEach(i=>{
    const t=new Date(i.datetimeISO).getTime(), xx=x(t);
    ctx.save();ctx.setLineDash([4,3]);ctx.strokeStyle=cssVar('--warn');ctx.beginPath();ctx.moveTo(xx,pt);ctx.lineTo(xx,H-pb);ctx.stroke();ctx.restore();
  });
  // Completed administration markers.
  done.forEach(i=>{
    const t=new Date(i.datetimeISO).getTime();if(t<start||t>now)return;
    const v=calculateResidualMg(pep,[i],t).value || 0;
    ctx.beginPath();ctx.arc(x(t),y(v),3.5,0,Math.PI*2);
    ctx.fillStyle=(i.effects&&i.effects.length)?cssVar('--warn'):cssVar('--ok');ctx.fill();
  });
  // Optional comparison: each compound is scaled independently to 100%, right axis.
  const pep2=byId(peptides,$('#chartPep2').value);
  let compareLabel='';
  if(pep2&&pep2.id!==pep.id&&hasScalarHumanPK(pep2)){
    const c2=actualPoints.map(p=>calculateResidualMg(pep2,injections,p.t).value||0);
    const m2=c2.reduce((m,v)=>Math.max(m,v),0);
    if(m2>0){
      ctx.save();ctx.beginPath();ctx.setLineDash([6,4]);ctx.strokeStyle=cssVar('--warn');ctx.lineWidth=1.8;
      c2.forEach((v,n)=>{const yy=pt+(1-v/m2)*plotH;n?ctx.lineTo(x(actualPoints[n].t),yy):ctx.moveTo(x(actualPoints[n].t),yy);});
      ctx.stroke();ctx.restore();compareLabel=' · пунктир: '+pep2.name+' (свой масштаб 0–100%)';
    }
  }
  const peak=actualPoints.reduce((best,p)=>p.v>best.v?p:best,actualPoints[0]);
  const current=nowResult.value || 0;
  const futureLabel=future.length?' · будущих планов: '+future.length:'';
  nowBox.textContent='Сейчас: '+current.toFixed(4)+' мг-экв. · максимум на графике: '+peak.v.toFixed(4)+' мг-экв.'+futureLabel+
    ' · t½ '+pep.halfLifeHours+' ч · модель: экспоненциальный остаточный индекс, не концентрация';
  ctx.fillStyle=cssVar('--muted');ctx.font='10px sans-serif';ctx.textAlign='left';
  ctx.fillText(pep.name+compareLabel,pl+4,pt+11);
  ctx.fillStyle=cssVar('--ok');ctx.fillRect(pl+4,pt+20,7,7);ctx.fillStyle=cssVar('--muted');ctx.fillText('фактическая запись',pl+15,pt+27);
  if(future.length){ctx.fillStyle=cssVar('--warn');ctx.fillRect(pl+122,pt+20,7,7);ctx.fillStyle=cssVar('--muted');ctx.fillText('план (пунктир)',pl+133,pt+27);}
  chartHoverPoints=actualPoints.map(p=>({x:x(p.t),t:p.t,v:p.v}));
  if(tooltip) tooltip.textContent='Сейчас: '+current.toFixed(4)+' мг-экв. · кривая построена только по выполненным записям.';
}

/* ================= Личный график записей =================
   Это хронология реальных записей, а не PK-оценка и не шкала концентрации.
   Данные берутся напрямую из injections — отдельная копия графика не хранится. */
const JournalTimeline = window.PT_JOURNAL_TIMELINE;
if (!JournalTimeline) throw new Error('Journal timeline module did not load');
let journalTimelineRange = '30d';
let journalTimelineDragging = false;
let journalTimelineState = null;
let journalTimelineScrubValue = 1000;

function drawJournalTimelineEmpty(message){
  const canvas = $('#journalTimelineCanvas');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 320));
  const height = Math.max(1, Math.round(rect.height || 250));
  canvas.width = width*dpr; canvas.height = height*dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  ctx.fillStyle = cssVar('--muted'); ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(message, width/2, height/2);
  journalTimelineState = null;
  $('#journalTimelineSlider').disabled = true;
  $('#journalTimelineReadout').textContent = message;
  $('#journalTimelineSummary').textContent = '';
}
function journalStatusLabel(status){
  return status === 'done' ? 'Сделано' : status === 'pending' ? 'Ожидает' : status === 'skipped' ? 'Пропущено' : 'Неизвестный статус';
}
function journalStatusColor(status){
  return status === 'done' ? cssVar('--ok') : status === 'pending' ? cssVar('--accent') : cssVar('--muted');
}
function renderJournalTimeline(){
  const canvas = $('#journalTimelineCanvas');
  if (!canvas) return;
  const pep = byId(peptides, $('#chartPep').value);
  if (!pep){ drawJournalTimelineEmpty('В личном журнале пока нет записей'); return; }
  const now = Date.now();
  const records = JournalTimeline.selectRecords(injections, pep.id, journalTimelineRange, now);
  if (!records.length){ drawJournalTimelineEmpty('За выбранный период записей нет'); return; }
  const bounds = JournalTimeline.getBounds(records, journalTimelineRange, now);
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 320));
  const height = Math.max(1, Math.round(rect.height || 250));
  canvas.width = width*dpr; canvas.height = height*dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,width,height);
  const left=76,right=18,top=22,bottom=34,plotWidth=Math.max(1,width-left-right),plotHeight=height-top-bottom;
  const xForTime=time=>left+(time-bounds.start)/(bounds.end-bounds.start||1)*plotWidth;
  const lanes=[
    {status:'done',label:'Сделано',y:top+plotHeight*.2},
    {status:'pending',label:'Ожидает',y:top+plotHeight*.52},
    {status:'skipped',label:'Пропущено',y:top+plotHeight*.84}
  ];
  ctx.font='10px sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
  lanes.forEach(lane=>{
    ctx.fillStyle=cssVar('--muted');ctx.fillText(lane.label,left-9,lane.y);
    ctx.strokeStyle=cssVar('--line');ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,lane.y);ctx.lineTo(width-right,lane.y);ctx.stroke();
  });
  const dateFormatter=new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'short'});
  [0,.5,1].forEach(ratio=>{
    const time=bounds.start+ratio*(bounds.end-bounds.start);
    const x=left+ratio*plotWidth;
    ctx.strokeStyle=cssVar('--line');ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,height-bottom+2);ctx.stroke();
    ctx.fillStyle=cssVar('--muted');ctx.textAlign=ratio===0?'left':ratio===1?'right':'center';ctx.textBaseline='alphabetic';
    ctx.fillText(dateFormatter.format(new Date(time)),x,height-8);
  });
  const value=Number(journalTimelineScrubValue)/1000;
  const selectedTime=bounds.start+value*(bounds.end-bounds.start);
  const selected=JournalTimeline.nearestRecord(records,selectedTime);
  const selectedTimeValue=selected?new Date(selected.datetimeISO).getTime():selectedTime;
  const laneByStatus=new Map(lanes.map(lane=>[lane.status,lane]));
  const groupedAtTime=new Map();
  records.forEach(record=>{
    const time=new Date(record.datetimeISO).getTime();
    const lane=laneByStatus.get(record.status)||lanes[1];
    const x=xForTime(time),y=lane.y;
    const groupKey=record.status+':'+Math.round(x/4);
    const stack=groupedAtTime.get(groupKey)||0;groupedAtTime.set(groupKey,stack+1);
    const offset=(stack%3-1)*7;
    ctx.strokeStyle=hexA(journalStatusColor(record.status),.55);ctx.beginPath();ctx.moveTo(x+offset,y-9);ctx.lineTo(x+offset,y+9);ctx.stroke();
    ctx.fillStyle=journalStatusColor(record.status);ctx.beginPath();ctx.arc(x+offset,y,4.2,0,Math.PI*2);ctx.fill();
    if(records.length<=8){
      ctx.fillStyle=cssVar('--text');ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(String(record.dose)+' '+String(record.unit||''),x+offset,y-8);
    }
    if(record.id===selected.id){
      ctx.strokeStyle=cssVar('--text');ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x+offset,y,8,0,Math.PI*2);ctx.stroke();
    }
  });
  const selectedX=xForTime(selectedTimeValue);
  ctx.strokeStyle=cssVar('--accent');ctx.setLineDash([4,3]);ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(selectedX,top-5);ctx.lineTo(selectedX,height-bottom+2);ctx.stroke();ctx.setLineDash([]);
  const slider=$('#journalTimelineSlider');slider.disabled=false;slider.value=String(Math.max(0,Math.min(1000,journalTimelineScrubValue)));
  const selectedTs=new Date(selected.datetimeISO).getTime();
  $('#journalTimelineReadout').textContent=new Date(selectedTs).toLocaleString('ru-RU')+' · '+selected.dose+' '+selected.unit+' · '+journalStatusLabel(selected.status)+(selected.site?' · '+selected.site:'')+(selected.note?' · '+selected.note:'');
  const counts=JournalTimeline.summarize(records);
  $('#journalTimelineSummary').textContent='Записей за период: '+records.length+' · Сделано: '+counts.done+' · Ожидает: '+counts.pending+' · Пропущено: '+counts.skipped;
  journalTimelineState={start:bounds.start,end:bounds.end,left,plotWidth};
}
function updateJournalTimelineFromPointer(event){
  const state=journalTimelineState,canvas=$('#journalTimelineCanvas');
  if(!state||!canvas)return;
  const rect=canvas.getBoundingClientRect(),px=Math.max(state.left,Math.min(state.left+state.plotWidth,event.clientX-rect.left));
  journalTimelineScrubValue=Math.round((px-state.left)/(state.plotWidth||1)*1000);
  renderJournalTimeline();
}
$('#journalTimelineSlider').addEventListener('input',()=>{
  journalTimelineScrubValue=Number($('#journalTimelineSlider').value);
  renderJournalTimeline();
});
$('#journalTimelineRanges').querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{
  journalTimelineRange=button.dataset.range;journalTimelineScrubValue=1000;
  $('#journalTimelineRanges').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===button));
  renderJournalTimeline();
}));
const journalTimelineCanvas=$('#journalTimelineCanvas');
journalTimelineCanvas.addEventListener('pointerdown',event=>{
  if(!journalTimelineState)return;
  journalTimelineDragging=true;
  if(journalTimelineCanvas.setPointerCapture)journalTimelineCanvas.setPointerCapture(event.pointerId);
  updateJournalTimelineFromPointer(event);
});
journalTimelineCanvas.addEventListener('pointermove',event=>{if(journalTimelineDragging)updateJournalTimelineFromPointer(event);});
const finishJournalTimelineScrub=event=>{
  if(!journalTimelineDragging)return;
  journalTimelineDragging=false;
  if(journalTimelineCanvas.releasePointerCapture&&journalTimelineCanvas.hasPointerCapture&&journalTimelineCanvas.hasPointerCapture(event.pointerId))journalTimelineCanvas.releasePointerCapture(event.pointerId);
};
journalTimelineCanvas.addEventListener('pointerup',finishJournalTimelineScrub);
journalTimelineCanvas.addEventListener('pointercancel',finishJournalTimelineScrub);
$('#advancedPk').addEventListener('toggle',()=>{if($('#advancedPk').open)drawChart();});

function drawChart(){
  if (chartDrawFrame) cancelAnimationFrame(chartDrawFrame);
  chartDrawFrame = requestAnimationFrame(() => {
    chartDrawFrame = 0;
    const screen = $('#screen-chart');
    if (!screen || !screen.classList.contains('active')) return;
    renderChartNow();
  });
}
function fillChart2(){
  const sel = $('#chartPep2'), cur = sel.value;
  sel.innerHTML = '<option value="">Не сравнивать</option>';
  const used = new Set(injections.map(i => i.peptideId));
  peptides.filter(p => used.has(p.id) && hasScalarHumanPK(p))
    .forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  sel.value = [].some.call(sel.options, o => o.value === cur) ? cur : '';
}
$('#chartPep2').onchange = drawChart;
// Достать значение CSS-переменной
function cssVar(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
// Добавить прозрачность к hex-цвету; если цвет не hex — вернуть как есть
function hexA(hex, a){
  const m = hex && hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}
$('#chartCanvas').addEventListener('pointermove', e => {
  if (!chartHoverPoints.length) return;
  const rect = $('#chartCanvas').getBoundingClientRect(), px = e.clientX - rect.left;
  let best = chartHoverPoints[0];
  chartHoverPoints.forEach(p => { if (Math.abs(p.x-px) < Math.abs(best.x-px)) best=p; });
  if ($('#chartTooltip')) $('#chartTooltip').textContent = new Date(best.t).toLocaleString('ru-RU') + ' · ' + best.v.toFixed(4) + ' мг-экв. (расчётный остаток)';
});
$('#chartCanvas').addEventListener('pointerleave', () => {
  if ($('#chartTooltip')) $('#chartTooltip').textContent = 'Коснитесь или наведите курсор для значения в точке графика.';
});
const chartCanvasForResize = $('#chartCanvas');
if (chartCanvasForResize && typeof ResizeObserver !== 'undefined') {
  const chartResizeObserver = new ResizeObserver(entries => {
    const entry = entries && entries[0];
    if (!entry || !entry.contentRect || entry.contentRect.width < 1) return;
    if ($('#screen-chart').classList.contains('active')) drawChart();
  });
  chartResizeObserver.observe(chartCanvasForResize.parentElement || chartCanvasForResize);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    if ($('#screen-chart').classList.contains('active')) drawChart();
  });
}
window.addEventListener('resize', () => {
  syncAppViewport();
  if ($('#screen-chart').classList.contains('active')) drawChart();
});
window.addEventListener('orientationchange', () => { if ($('#screen-chart').classList.contains('active')) drawChart(); });

/* ================= Напоминания (MVP) =================
   Раз в 60 секунд проверяем «ожидающие» инъекции; если время подошло —
   показываем popup и помечаем напоминание выданным. */
function checkReminders(){
  // Telegram Mini App users receive server-side bot messages; suppress the foreground popup to avoid duplicates.
  if (!settings.remindersEnabled || isTG) return;
  const now = Date.now();
  let changed = false;
  injections.forEach(inj => {
    if (inj.status !== 'pending' || inj.remindedAt || isCoursePaused(inj)) return;
    const ts = new Date(inj.datetimeISO).getTime();
    if (now >= ts - (settings.reminderMinutesBefore || 0) * MIN){
      inj.remindedAt = now; changed = true;
      const msg = pepName(inj.peptideId) + ' — ' + inj.dose + ' ' + inj.unit + ', ' + fmtTime(ts);
      if (TG && TG.showPopup){
        TG.showPopup({ title:'Напоминание', message: msg,
          buttons: [{ type:'default', text:'Сделано', id:'d' }, { type:'default', text:'Пропустить', id:'s' }, { type:'cancel', id:'c' }] },
          r => { if (r === 'd') setStatus(inj.id, 'done'); else if (r === 's') setStatus(inj.id, 'skipped'); });
      } else toast('⏰ Пора: ' + msg);
    }
  });
  if (changed){ saveAll(); renderToday(); renderHistory(); }
}
setInterval(() => { checkReminders(); renderBanner(); renderToday(); }, 60000);

/* ================= Запуск ================= */
// Загружаем данные: сохранённые или стартовый справочник
const savedPeptides = load(LS.p, null);
peptides = Array.isArray(savedPeptides) ? savedPeptides : DEFAULT_PEPTIDES.map(p => Object.assign({}, p));
DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(def => {
  const existing = byId(peptides, def.id);
  if (!existing) peptides.push(Object.assign({}, def));
  else Object.keys(def).forEach(k => { if (existing[k] == null) existing[k] = Array.isArray(def[k]) ? def[k].slice() : def[k]; });
});
peptides = mergeCatalogDefaults(peptides);
peptides.forEach(p => {
  applyCatalogMetadata(p);
  if (p.isCustom && p.doseDefault == null) p.doseDefault = Number(p.typicalDose) > 0;
  if (!p.isCustom) p.doseDefault = false;
  if (!p.lastVerified && !p.isCustom) p.lastVerified = PK_VERIFIED_ON;
});
injections = load(LS.i, []);
settings   = load(LS.s, { remindersEnabled: true, reminderMinutesBefore: 15 });
delete settings.workerUrl;
vials = (Array.isArray(load(LS.v, [])) ? load(LS.v, []) : []).filter(v => v && typeof v === 'object').map(normalizeStock); courses = load(LS.c, []); templates = load(LS.t, []); diary = load(LS.d, []);
// Подтягиваем новые поля справочника в ранее сохранённые стандартные пептиды
peptides.forEach(p => {
  if (p.isCustom) return;
  const d = byId(DEFAULT_PEPTIDES, p.id);
  if (d) ['typicalDose','frequency','storage','reconstitution','cycle','stackWith','pros','cons','notes'].forEach(k => delete p[k]);
});
function renderAll(){
  renderToday(); renderHistory(); renderPeptides(); fillChartSelect(); renderSettings(); renderBanner(); renderVials(); renderCourses(); fillChart2(); renderSyncDiagnostics();
  if ($('#screen-chart').classList.contains('active')) drawChart();
  if ($('#screen-stats').classList.contains('active')) renderStats();
}
$('#btnAddToday').onclick = () => openInjection();
function openTodayDiary(fieldId){
  $('#btnStats').click();
  const field = fieldId ? $('#' + fieldId) : $('#d-symptom');
  if (field) {
    window.setTimeout(() => {
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      field.focus({ preventScroll: true });
    }, 60);
  }
}
$('#btnTodayWeight').onclick = () => openTodayDiary('d-w');
$('#btnTodayHistory').onclick = () => show('history');
// Баннер просрочки: открыть историю только с просроченными инъекциями
$('#overdueBanner').onclick = () => { overdueOnly = true; setHistRange('all'); $('#histFilter').value = ''; show('history'); };
renderAll();
renderBadge();
setSyncStatus(isTG || window.PT_WEB_SESSION ? "checking" : "local");
function openCompoundDeepLink(){
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('compound');
  const fromTelegram = TG && TG.initDataUnsafe && TG.initDataUnsafe.start_param;
  const id = CatalogUX.resolveCompound(peptides, fromQuery || fromTelegram);
  if (!id) return;
  show('peptides');
  openPepCard(id);
}
openCompoundDeepLink();
checkReminders();
trackAnalyticsEvent('app_open');
trackAnalyticsEvent('screen_today');
const initialTelegramRestore = isTG && !LocalStateStorage.hasStoredInjectionState(localStorage) ? cloudRestore(true) : Promise.resolve(false);
initialTelegramRestore.then(() => initializeServerSync()).then(() => { renderBadge(); return probeAdminAccess(); });
$('#btnCloudRestore').onclick = () => cloudRestore(false);
$('#btnSyncRetry').onclick = retrySyncNow;
$('#btnWebLogout').onclick = async () => {
  if (!window.PT_WEB_SESSION || !runtimeApiOrigin) return;
  const button = $('#btnWebLogout');
  button.disabled = true;
  try {
    const response = await fetch(runtimeApiOrigin + '/api/v1/web-auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      credentials: 'include',
      cache: 'no-store'
    });
    if (!response.ok) throw new Error('logout_failed');
    window.PT_WEB_SESSION = false;
    serverSyncReady = false;
    serverSyncPaused = true;
    setSyncStatus('local');
    renderBadge();
    toast('Вы вышли из веб-версии. Записи на сервере сохранены.');
  } catch(error) {
    toast('Не удалось завершить веб-сессию. Попробуйте ещё раз.');
  } finally {
    button.disabled = false;
  }
};
if (settings.pinHash) lockShow('unlock');
$('#btnOverdueAll').onclick = () => askConfirm('Отметить все?', 'Все просроченные инъекции будут отмечены как сделанные.', () => { injections.filter(isOverdue).forEach(i => setStatus(i.id, 'done', true)); toast('Отмечено'); });
