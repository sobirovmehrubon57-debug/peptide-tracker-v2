
'use strict';

// Catalogue data is isolated in its own closure to prevent browser global lexical collisions.
const { DEFAULT_PEPTIDES, DEFAULT_COMPOUNDS, LEGACY_CATALOG_META, PK_VERIFIED_ON, mergeCatalogDefaults, hasValidatedHumanPK } = window.PT_CATALOG;

/* ================= Поиск и метаданные каталога ================= */
function normalizeCatalogText(value){
  return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}
function catalogSearchScore(item, query){
  const q = normalizeCatalogText(query);
  if (!q) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  const name = normalizeCatalogText(item.name || '');
  const aliases = normalizeCatalogText((item.aliases || []).join(' '));
  const targets = normalizeCatalogText(item.target || '');
  const mechanism = normalizeCatalogText(item.mechanism || '');
  const body = [name, aliases, targets, mechanism, item.regulatoryStatus || '', item.catalogType || '', item.catalogStatus || ''].map(normalizeCatalogText).join(' ');
  if (!tokens.every(t => body.includes(t))) return 0;
  let score = 10;
  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 50;
  if (aliases.split(' ').some(a => a === q)) score += 25;
  if (targets.includes(q)) score += 15;
  return score;
}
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
function routeIsOral(item){ return !!item && item.route === 'oral'; }
function configureAdministrationForm(item){
  const oral = routeIsOral(item);
  $('#injTitle').textContent = editingId ? 'Редактировать запись' : (oral ? 'Добавить приём препарата' : 'Добавить введение');
  $('#f-date-label').textContent = oral ? 'Дата и время приёма' : 'Дата и время введения';
  $('#f-site-fields').style.display = oral ? 'none' : 'block';
  $('#f-stock-fields').style.display = oral ? 'none' : 'block';
  $('#btnCourse').textContent = oral ? '📅 Создать напоминания по введённой схеме' : '📅 Создать расписание по введённой схеме';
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
  if (u === 'мкг' || u === 'µg' || u === 'ug' || u === 'mcg') return n / 1000;
  if (u === 'г' || u === 'g') return n * 1000;
  return null;
}
function calculateResidualMg(item, records, timestamp){
  if (!hasValidatedHumanPK(item)) return { value: null, ignoredUnits: 0, eligible: false };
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
const TG = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const isTG = !!(TG && TG.initData);
if (TG) {
 TG.ready();TG.expand();
 const syncViewport=()=>{const height=TG.viewportStableHeight||TG.viewportHeight||window.innerHeight;document.documentElement.style.setProperty('--app-height',height+'px');};
 syncViewport();if(TG.onEvent)TG.onEvent('viewportChanged',syncViewport);
}
window.addEventListener('resize',()=>{if($('#screen-chart').classList.contains('active'))drawChart();});

// Применяем цвета темы Telegram; значения по умолчанию — тёмные
function applyTheme(){
  const t = (TG && TG.themeParams) || {}, s = document.documentElement.style;
  s.setProperty('--bg',     t.bg_color            || '#0f1115');
  s.setProperty('--panel',  t.secondary_bg_color  || '#171a20');
  s.setProperty('--panel2', t.bg_color            || '#1e222a');
  s.setProperty('--text',   t.text_color          || '#e9ecf1');
  s.setProperty('--muted',  t.hint_color          || '#8b93a1');
  s.setProperty('--accent', t.link_color || t.button_color || '#4da3ff');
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
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; }
  catch(e){ return def; }
}
let peptides, injections, settings, vials = [], courses = [], templates = [], diary = []; // заполняются в разделе «Запуск» после DEFAULT_PEPTIDES
function saveAll(){
  localStorage.setItem(LS.p, JSON.stringify(peptides));
  localStorage.setItem(LS.i, JSON.stringify(injections));
  localStorage.setItem(LS.s, JSON.stringify(settings));
  localStorage.setItem(LS.v, JSON.stringify(vials));
  localStorage.setItem(LS.c, JSON.stringify(courses));
  localStorage.setItem(LS.t, JSON.stringify(templates));
  localStorage.setItem(LS.d, JSON.stringify(diary));
  cloudSync();
}

/* ================= Просрочка и баннер ================= */
// Время прошло (для красного чипа) / просрочено более чем на 1 час (для баннера)
function isPast(i){ return i.status === 'pending' && Date.now() >= new Date(i.datetimeISO).getTime(); }
function isOverdue(i){ return i.status === 'pending' && Date.now() - new Date(i.datetimeISO).getTime() > HOUR; }
function renderBanner(){
  const n = injections.filter(isOverdue).length, b = $('#overdueBanner');
  b.classList.toggle('show', n > 0);
  if (n) b.textContent = '🚨 У вас есть просроченные инъекции (' + n + ')! Нажмите, чтобы отметить';
}
// Бейдж в шапке: только если открыто вне Telegram
function renderBadge(){ $('#badge').classList.toggle('show', !isTG); }

/* ================= Стартовый справочник =================
   Значения типичные, ориентировочные; t1/2 — приблизительные. */
const DEFAULT_PEPTIDES = [
 {id:'d1',  name:'BPC-157', halfLifeHours:4, typicalDose:250, unit:'мкг', frequency:'1–2 раза в день, курсом 2–4 недели', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"2–4 нед, перерыв не меньше 2–4 нед", stackWith:"TB-500, GHK-Cu",
  pros:['Ускоряет заживление связок, мышц и ЖКТ','Противовоспалительный эффект','Обычно хорошо переносится'],
  cons:['Доказательная база — в основном на животных','Реакция в месте укола, редко головная боль','Долгосрочная безопасность не изучена'],
  notes:'Раствор в воде для инъекций, хранить в холодильнике. Не смешивать в одном шприце с другими пептидами.'},
 {id:'d2',  name:'TB-500', halfLifeHours:20, typicalDose:2.5, unit:'мг', frequency:'2 раза в неделю', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"4–6 нед, затем перерыв", stackWith:"BPC-157",
  pros:['Ускоряет заживление тканей','Уменьшает спайки и воспаление'],
  cons:['Эффект развивается неделями','Редко головокружение и усталость','Мало данных по безопасности'],
  notes:'Курс обычно 4–6 недель с последующим перерывом.'},
 {id:'d3',  name:'CJC-1295 (без DAC)', halfLifeHours:1, typicalDose:100, unit:'мкг', frequency:'1–2 раза в день, натощак', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"8–12 нед, затем перерыв", stackWith:"Ipamorelin, GHRP-2",
  pros:['Стимулирует собственный гормон роста','Улучшает сон и восстановление'],
  cons:['Покраснение и раздражение в месте укола','Головная боль, приливы','Может влиять на уровень глюкозы'],
  notes:'Не путать с CJC-1295 DAC (t1/2 ~168 ч) — это другая версия молекулы.'},
 {id:'d4',  name:'Ipamorelin', halfLifeHours:2, typicalDose:200, unit:'мкг', frequency:'2–3 раза в день', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"8–12 нед, затем перерыв", stackWith:"CJC-1295 (без DAC), Mod GRF 1-29",
  pros:['Мягкий стимулятор ГР','Почти не повышает кортизол и пролактин','Хорошо переносится'],
  cons:['Головная боль, вялость','Иногда лёгкий голод','Долгосрочные данные ограничены'],
  notes:'Часто комбинируют с Mod GRF 1-29 (так называемый «пентапептидный стек»).' },
 {id:'d5',  name:'GHRP-2', halfLifeHours:0.5, typicalDose:100, unit:'мкг', frequency:'2–3 раза в день, натощак', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"8–12 нед; частые перерывы из-за десенситизации", stackWith:"CJC-1295 (без DAC), Mod GRF 1-29",
  pros:['Мощный выброс гормона роста','Работает в небольших дозах'],
  cons:['Сильный голод','Повышает кортизол и пролактин','Тахикардия и приливы при больших дозах'],
  notes:'Действует быстро, принимать за 30–40 минут до еды.'},
 {id:'d6',  name:'GHRP-6', halfLifeHours:0.5, typicalDose:100, unit:'мкг', frequency:'2–3 раза в день', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"8–12 нед; частые перерывы из-за десенситизации", stackWith:"CJC-1295 (без DAC), Mod GRF 1-29",
  pros:['Выраженный выброс ГР','Стимулирует аппетит — плюс для набора массы'],
  cons:['Сильный голод','Задержка воды','Сонливость после введения'],
  notes:'Аналог GHRP-2 с более выраженным влиянием на аппетит.'},
 {id:'d7',  name:'Semax', halfLifeHours:0.3, typicalDose:100, unit:'мкг', frequency:'1–3 раза в день, интраназально', isCustom:false,
   storage:"Готовый раствор: прохладное тёмное место или 2–8°C, беречь от света", reconstitution:"Готовая форма — разведение не требуется", cycle:"10–14 дней, перерыв 2–4 нед", stackWith:"Selank",
  pros:['Улучшает концентрацию и память','Нейропротекция','Отпускается в РФ без рецепта'],
  cons:['Раздражение слизистой носа','Бессонница при позднем приёме','Долгосрочные данные ограничены'],
  notes:'Интраназальный раствор; дозу обычно считают в каплях или единицах препарата.'},
 {id:'d8',  name:'Selank', halfLifeHours:0.3, typicalDose:250, unit:'мкг', frequency:'1–3 раза в день, интраназально', isCustom:false,
   storage:"Готовый раствор: прохладное тёмное место или 2–8°C, беречь от света", reconstitution:"Готовая форма — разведение не требуется", cycle:"10–14 дней, перерыв 2–4 нед", stackWith:"Semax",
  pros:['Противотревожный эффект без седации','Поддерживает настроение и когнитивные функции'],
  cons:['Раздражение слизистой','Индивидуальная реакция','Мало долгосрочных данных'],
  notes:'Аналог туфтелина; эффект — быстро, но недолгий.'},
 {id:'d9',  name:'Melanotan II', halfLifeHours:2, typicalDose:500, unit:'мкг', frequency:'1 раз в день (поддержка — реже)', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"Фаза загара 1–2 нед, затем поддержка реже", stackWith:"Обычно без стека",
  pros:['Загар без активного солнца','Снижение аппетита'],
  cons:['Тошнота и рвота в начале курса','Спонтанные эрекции','Рост родинок и риск меланомы при долгом применении'],
  notes:'Начинать с малых доз. Обязателен контроль родинок у дерматолога.'},
 {id:'d10', name:'PT-141', halfLifeHours:2, typicalDose:1000, unit:'мкг', frequency:'По необходимости, не чаще 1 раза в 2–3 дня', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"По необходимости, не чаще 1 раза в 2–3 дня", stackWith:"Обычно без стека",
  pros:['Работает при снижении либидо','Действует независимо от сосудистых причин'],
  cons:['Тошнота, приливы, головная боль','Ринорея (при назальной форме)','Снижение артериального давления'],
  notes:'Подкожно или интраназально; эффект через 2–4 часа.'},
 {id:'d11', name:'GHK-Cu', halfLifeHours:0.2, typicalDose:2000, unit:'мкг', frequency:'1 раз в день', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"4–12 нед", stackWith:"BPC-157, TB-500",
  pros:['Регенерация кожи и волос','Противовоспалительный и антиоксидантный эффект'],
  cons:['Раздражение кожи при наружном применении','Данные по инъекциям ограничены','Избыток меди нежелателен'],
  notes:'Чаще применяется наружно в кремах и сыворотках.'},
 {id:'d12', name:'Epitalon', halfLifeHours:1, typicalDose:3000, unit:'мкг', frequency:'1 раз в день, курсом 10–20 дней', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"10–20 дней, 2–3 раза в год", stackWith:"Thymosin Alpha-1",
  pros:['Поддержка выработки мелатонина и сна','Пилотные данные об удлинении теломер'],
  cons:['Мало исследований на людях','Реакция в месте укола','Долгосрочные эффекты неизвестны'],
  notes:'Курсы обычно 2–3 раза в год.'},
 {id:'d13', name:'Thymosin Alpha-1', halfLifeHours:2, typicalDose:1.6, unit:'мг', frequency:'2 раза в неделю', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"6–12 нед", stackWith:"Epitalon, BPC-157",
  pros:['Иммуномодуляция','Применяется в клиниках (препарат Задаксин)','Хорошо изучен по сравнению с другими пептидами'],
  cons:['Покраснение в месте укола','Редко гриппоподобные симптомы','Дорогостоящий'],
  notes:'В РФ продаётся под торговым наименованием «Тимоген».'},
 {id:'d14', name:'Tesamorelin', halfLifeHours:0.5, typicalDose:2000, unit:'мкг', frequency:'1 раз в день', isCustom:false,
   storage:"Согласно инструкции препарата (обычно 2–8°C до разведения); после разведения — сразу использовать", reconstitution:"Растворитель из комплекта препарата", cycle:"Только по назначению врача", stackWith:"Ipamorelin",
  pros:['Одобрен FDA для лечения липодистрофии','Снижает висцеральный жир','Стимулирует ГР'],
  cons:['Задержка жидкости, отёки','Реакция в месте укола','Головная боль, тошнота'],
  notes:'Препарат Egrifta; применять только по назначению врача.'},
 {id:'d15', name:'Sermorelin', halfLifeHours:0.25, typicalDose:300, unit:'мкг', frequency:'1 раз в день, на ночь', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"3–6 мес курсами", stackWith:"Ipamorelin, GHRP-2",
  pros:['Мягкая стимуляция ГР','Улучшает сон и восстановление','Длительная история клинического применения'],
  cons:['Реакция в месте укола','Головная боль, приливы','Слабее прямого введения ГР'],
  notes:'На ночь, за 2–3 часа до последнего приёма пищи.'},
 {id:'d16', name:'Hexarelin', halfLifeHours:0.5, typicalDose:100, unit:'мкг', frequency:'1–2 раза в день', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"Не более 4–6 нед (быстрая десенситизация)", stackWith:"Mod GRF 1-29",
  pros:['Один из сильнейших секретагогов','Заметный эффект от малых доз'],
  cons:['Быстро вызывает десенситизацию рецепторов','Повышает кортизол и пролактин','Учащённое сердцебиение'],
  notes:'Из-за десенситизации не подходит для постоянного применения.'},
 {id:'d17', name:'Mod GRF 1-29', halfLifeHours:0.5, typicalDose:100, unit:'мкг', frequency:'1–2 раза в день, натощак', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"8–12 нед, затем перерыв", stackWith:"Ipamorelin, GHRP-2",
  pros:['Аналог GHRH, стабильнее природного гормона','Часто комбинируется с Ipamorelin'],
  cons:['Покраснение и зуд в месте укола','Головная боль','Короткий эффект — нужны частые введения'],
  notes:'Также известен как «CJC-1295 без DAC» в узком смысле.'},
 {id:'d18', name:'Tirzepatide', halfLifeHours:120, typicalDose:2.5, unit:'мг', frequency:'1 раз в неделю', isCustom:false,
   storage:"Готовая ручка/раствор: холодильник 2–8°C, не замораживать", reconstitution:"Не требуется (готовый раствор)", cycle:"Длительно, титрование по схеме врача", stackWith:"Монотерапия по назначению врача",
  pros:['Снижение веса','Контроль глюкозы'],
  cons:['Тошнота','Риск панкреатита'],
  notes:'Двойной агонист GIP/GLP-1. Действует около недели, уровень накапливается курс за курсом — доза наращивается постепенно.'},
 {id:'d19', name:'Retatrutide', halfLifeHours:144, typicalDose:2, unit:'мг', frequency:'1 раз в неделю', isCustom:false,
   storage:"Лиофилизат: холодильник 2–8°C, беречь от света; после разведения 2–8°C, до 3–4 нед.", reconstitution:"Бактериостатическая вода (BAC water)", cycle:"Исследуется; схема — только по протоколу/врачу", stackWith:"Обычно монотерапия",
  pros:['Мощное сжигание жира'],
  cons:['Тошнота','Учащение пульса'],
  notes:'Тройной агонист GIP/GLP-1/GCG (исследуется). Эффект накопительный: уровень растёт в течение нескольких недель.'},
 {id:'d20', name:'Semaglutide', halfLifeHours:168, typicalDose:0.25, unit:'мг', frequency:'1 раз в неделю', isCustom:false,
   storage:"Готовая ручка/раствор: холодильник 2–8°C, не замораживать", reconstitution:"Не требуется (готовый раствор)", cycle:"Длительно, титрование по схеме врача", stackWith:"Монотерапия по назначению врача",
  pros:['Доказанная эффективность'],
  cons:['ЖКТ-побочки','Усталость'],
  notes:'Агонист GLP-1 (Ozempic/Wegovy). Период полувыведения около недели — равновесная концентрация достигается за 4–5 недель.'},
 {id:'d21', name:'Testosterone Enanthate', halfLifeHours:120, typicalDose:250, unit:'мг', frequency:'1 раз в неделю', isCustom:false,
   storage:"Комнатная температура до 25°C, беречь от света", reconstitution:"Масляный раствор, разведение не требуется", cycle:"Определяется врачом", stackWith:"Определяется врачом",
  pros:['Рост мышц'],
  cons:['Подавление ГСПГ'],
  notes:'Эфиры тестостерона действуют долго, концентрация в крови — накопительная. Не пептид: добавлен для отслеживания инъекций.'}
];


/* ================= Расширенный научный каталог =================
   Это справочник, не список назначений. Дозы/курсы намеренно не задаются.
   Статусы сверены по указанным источникам на 2026-11-29. */
const DEFAULT_COMPOUNDS = [
 {id:'d22',name:'Exenatide (immediate-release)',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'Препарат с одобрением FDA для определённых показаний; эта карточка относится к форме немедленного высвобождения BYETTA. Статус и доступность зависят от страны.',aliases:['Byetta','эксенатид'],target:'GLP-1 receptor (GLP-1R)',mechanism:'Агонист рецептора GLP-1',route:'subcutaneous',unit:'мкг',halfLifeHours:2.4,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/021773Orig1s051lbl.pdf',sourceLabel:'FDA label BYETTA'},
 {id:'d23',name:'Liraglutide',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'Препарат с одобрением FDA для отдельных показаний; показание зависит от бренда и страны.',aliases:['Victoza','Saxenda','лираглутид'],target:'GLP-1R',mechanism:'Агонист рецептора GLP-1',route:'subcutaneous',unit:'мг',halfLifeHours:13,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/022341s043lbl.pdf',sourceLabel:'FDA label liraglutide'},
 {id:'d24',name:'Dulaglutide',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'Препарат с одобрением FDA для определённых показаний при диабете 2 типа; региональная регистрация зависит от страны.',aliases:['Trulicity','дулаглутид'],target:'GLP-1R',mechanism:'Агонист рецептора GLP-1',route:'subcutaneous',unit:'мг',halfLifeHours:120,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=463050bd-2b1c-40f5-b3c3-0a04bb433309',sourceLabel:'DailyMed Trulicity'},
 {id:'d25',name:'Lixisenatide',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'FDA label exists for selected type 2 diabetes indication; check current authorization and availability in the relevant country.',aliases:['Adlyxin','Lyxumia','ликсисенатид'],target:'GLP-1R',mechanism:'Агонист рецептора GLP-1',route:'subcutaneous',unit:'мкг',halfLifeHours:3,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf',sourceLabel:'FDA label ADLYXIN'},
 {id:'d26',name:'Pramlintide',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'FDA-approved product information exists for selected diabetes indications; current product availability may differ by country.',aliases:['Symlin','прамлинтид'],target:'Amylin receptor / calcitonin receptor complex',mechanism:'Аналог амилина',route:'subcutaneous',unit:'мкг',halfLifeHours:0.8,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://medicalinformation.astrazeneca-us.com/prescribing-information/symlin.html',sourceLabel:'Manufacturer prescribing information'},
 {id:'d27',name:'Teriparatide',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'FDA-approved PTH analogue for defined osteoporosis indications; verify local product authorization.',aliases:['Forteo','Forsteo','терипаратид','PTH 1-34'],target:'PTH1 receptor',mechanism:'Аналог паратиреоидного гормона 1–34',route:'subcutaneous',unit:'мкг',halfLifeHours:1,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/021318Orig1s059lbl.pdf',sourceLabel:'FDA label FORTEO'},
 {id:'d28',name:'Calcitonin salmon (injectable)',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'FDA-approved injectable formulation for limited indications when alternatives are unsuitable; nasal and injectable forms have different PK.',aliases:['Miacalcin injection','кальцитонин лосося'],target:'Calcitonin receptor',mechanism:'Агонист рецептора кальцитонина',route:'subcutaneous',unit:'МЕ',halfLifeHours:1,pkEvidence:'label',absorptionLagHours:0,trackable:true,sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0365ebf8-0cb6-49ce-bfde-707d42b9ab00',sourceLabel:'DailyMed calcitonin salmon injection'},
 {id:'d29',name:'Glucagon',catalogType:'peptide',catalogStatus:'approved',regulatoryStatus:'FDA-approved in multiple formulations for specific indications; route/formulation affect PK.',aliases:['глюкагон','Baqsimi','Gvoke'],target:'Glucagon receptor (GCGR)',mechanism:'Агонист рецептора глюкагона',route:'subcutaneous',unit:'мг',halfLifeHours:null,pkEvidence:'label',trackable:true,sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3',sourceLabel:'DailyMed glucagon'},
 {id:'d30',name:'Erdafitinib',catalogType:'small_molecule',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA и разрешён в ЕС для определённых взрослых пациентов с уротелиальным раком и подходящими изменениями FGFR3; это не универсальный ингибитор для самостоятельного применения.',aliases:['Balversa','эрдафитиниб','JNJ-42756493'],target:'FGFR1, FGFR2, FGFR3, FGFR4',mechanism:'Пероральный тирозинкиназный ингибитор FGFR1–4',route:'oral',unit:'мг',halfLifeHours:59,pkEvidence:'label',absorptionLagHours:2.5,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/212018s011lbl.pdf',sourceLabel:'FDA label BALVERSA',sources:[{label:'EMA product information',url:'https://www.ema.europa.eu/en/medicines/human/EPAR/balversa'}]},
 {id:'d31',name:'Infigratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'KK8398: фаза III в Японии при ахондроплазии (реестр jRCT; актуальная запись 16.10.2026). Прежнее ускоренное одобрение FDA для FGFR2-положительной холангиокарциномы отозвано 16.05.2024; это отдельное показание.',aliases:['KK8398','NVP-BGJ398','BGJ398','Truseltiq','инфигратиниб'],target:'FGFR1, FGFR2, FGFR3',mechanism:'Малая молекула — ингибитор FGFR1–3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://www.kyowakirin.com/what_we_do/pipeline/index.html',sourceLabel:'Kyowa Kirin pipeline (30 Sep 2026)',sources:[{label:'jRCT2031240562',url:'https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562'},{label:'FDA withdrawal notice',url:'https://www.fda.gov/drugs/cancer-approvals/withdrawn-fda-grants-accelerated-approval-infigratinib-metastatic-cholangiocarcinoma'}]},
 {id:'d32',name:'Dabogratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR3; по данным компании, несколько программ находились в фазе II на осень 2026 года. Не одобрен как лекарство.',aliases:['TYRA-300','дабогратиниб'],target:'FGFR3 (селективный)',mechanism:'Обратимый селективный ингибитор FGFR3, в том числе разрабатываемый против отдельных резистентных вариантов',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://tyra.bio/pipeline/',sourceLabel:'Tyra Biosciences pipeline',sources:[{label:'Tyra SEC filing 2026',url:'https://www.sec.gov/Archives/edgar/data/1863127/000119312526454481/tyra-20260930.htm'}]},
 {id:'d33',name:'Vepugratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR3; FORAGER-1 — фаза I, запись ClinicalTrials.gov обновлялась 20.08.2026, статус набора указан как Recruiting. Не одобрен.',aliases:['LOXO-435','LY3866288','вепугратиниб'],target:'FGFR3 (селективный)',mechanism:'Ковалентный селективный ингибитор FGFR3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://clinicaltrials.gov/study/NCT05614739',sourceLabel:'ClinicalTrials.gov NCT05614739'},
 {id:'d34',name:'KIN-3248',catalogType:'small_molecule',catalogStatus:'research',regulatoryStatus:'Программа фазы I NCT05242822 была досрочно прекращена по коммерческим причинам; рекомендуемая фаза II доза не была установлена. Исторический исследовательский кандидат, не одобрен.',aliases:['KN-4802'],target:'FGFR1, FGFR2, FGFR3, FGFR4',mechanism:'Необратимый пероральный ингибитор FGFR1–4',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/38602417/',sourceLabel:'Phase I publication / PubMed'},
 {id:'d35',name:'KNT-0919',catalogType:'small_molecule',catalogStatus:'preclinical',regulatoryStatus:'Доклиническая молекула, описанная в публикации 2026 года; клинический статус не подтверждён. Не одобрена.',aliases:['KNT0919'],target:'FGFR2, FGFR3',mechanism:'Ковалентный ингибитор FGFR2/3; опубликованы in-vitro и животные модели',route:'other',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/42258344/',sourceLabel:'2026 preclinical publication / PubMed'},
 {id:'d36',name:'Lavengratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR2/3 (ABSK061); фаза II при ахондроплазии, предварительные данные компании опубликованы 21.09.2026. Не одобрен.',aliases:['ABSK061','лавенгратиниб'],target:'FGFR2, FGFR3',mechanism:'Пероральный селективный ингибитор FGFR2/3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://www.abbisko.com/newsDetail/256.html',sourceLabel:'Abbisko company update (21 Sep 2026)'},
 {id:'d38',name:'BGP-31172',catalogType:'small_molecule',catalogStatus:'preclinical',regulatoryStatus:'Доклинический кандидат из научного обзора 2026 года; клиническая разработка не подтверждена.',aliases:['BGP31172'],target:'FGFR3',mechanism:'Ковалентный ингибитор FGFR3; доклинический уровень',route:'other',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://aacrjournals.org/mct/article/24/10_Supplement/B067/766516/Abstract-B067-Discovery-of-a-highly-potent-and',sourceLabel:'AACR 2025 abstract'},
 {id:'d39',name:'MOTS-c',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Экспериментальный митохондриально-кодируемый пептид; клиническая применимость и стандартизованная PK-модель не установлены.',aliases:['MOTSc'],target:'AMPK-related metabolic signaling (preclinical)',mechanism:'Исследуемый митохондриальный пептид; эффекты описаны преимущественно в доклинических моделях',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=MOTS-c+peptide',sourceLabel:'PubMed literature search'},
 {id:'d40',name:'KPV',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский трипептид; клинические PK-данные и одобренные лекарственные формы не подтверждены.',aliases:['Lys-Pro-Val'],target:'Melanocortin / inflammatory signaling (preclinical)',mechanism:'Исследуемый фрагмент α-MSH; механизм и эффекты зависят от модели',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=KPV+peptide',sourceLabel:'PubMed literature search'},
 {id:'d41',name:'AOD-9604',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский фрагмент гормона роста; не одобрен как лекарство FDA/EMA.',aliases:['AOD9604','hGH fragment 176-191'],target:'Исследуемые метаболические пути',mechanism:'Фрагмент hGH 176–191; клиническая эффективность не установлена',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=AOD-9604',sourceLabel:'PubMed literature search'},
 {id:'d42',name:'LL-37',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский антимикробный пептид; не одобрен как системное лекарство.',aliases:['Cathelicidin antimicrobial peptide','CAMP'],target:'Microbial membranes / innate immune signaling',mechanism:'Эндогенный антимикробный пептид; эффекты и безопасность зависят от ткани и модели',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=LL-37+peptide',sourceLabel:'PubMed literature search'},
 {id:'d43',name:'Follistatin-344',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский белок/пептидный вариант; клинические PK и безопасность для самостоятельного применения не установлены.',aliases:['FS344','FST-344'],target:'Myostatin / activin family',mechanism:'Связывает миостатин и активины в экспериментальных системах',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=follistatin+344',sourceLabel:'PubMed literature search'},
 {id:'d44',name:'IGF-1 LR3',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Экспериментальный аналог IGF-1; не одобрен как лекарство для самостоятельного применения.',aliases:['Long R3 IGF-1','LR3 IGF-1'],target:'IGF-1 receptor',mechanism:'Модифицированный аналог IGF-1; клиническая PK и безопасность не установлены',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=Long+R3+IGF-1',sourceLabel:'PubMed literature search'},
 {id:'d45',name:'PEG-MGF',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский пептидный вариант MGF; клинические PK и безопасность не установлены.',aliases:['PEG mechano growth factor','PEGylated MGF'],target:'IGF-1 / muscle repair signaling (preclinical)',mechanism:'PEG-модифицированный исследовательский вариант MGF',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=PEG-MGF',sourceLabel:'PubMed literature search'},
 {id:'d46',name:'Pemigatinib',catalogType:'small_molecule',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA/EMA для определённых взрослых пациентов с FGFR2 fusion/rearrangement-положительной холангиокарциномой; это не FGFR3-селективный препарат.',aliases:['Pemazyre','пемигатиниб','INCB054828'],target:'FGFR1, FGFR2, FGFR3',mechanism:'Пероральный ингибитор FGFR1–3 с клинически значимой активностью преимущественно по FGFR2',route:'oral',unit:'мг',halfLifeHours:15.4,pkEvidence:'label',absorptionLagHours:1.5,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/213736s009lbl.pdf',sourceLabel:'FDA label PEMAZYRE'},
 {id:'d47',name:'Futibatinib',catalogType:'small_molecule',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA для определённых взрослых пациентов с FGFR2 fusion/rearrangement-положительной холангиокарциномой; не является FGFR3-селективным препаратом.',aliases:['Lytgobi','футибатиниб','TAS-120'],target:'FGFR1, FGFR2, FGFR3, FGFR4',mechanism:'Ковалентный необратимый ингибитор FGFR1–4',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2022/214801s000lbl.pdf',sourceLabel:'FDA label LYTGOBI'}
];
const LEGACY_CATALOG_META = {
 d1:{aliases:['Body Protection Compound-157'],target:'Не установлена валидированная клиническая мишень',mechanism:'Исследовательский пептид; механизм у человека не установлен',catalogStatus:'research',regulatoryStatus:'Исследовательский продукт; надёжная доказательная база и клинический статус ограничены.',pkEvidence:'unverified'},
 d2:{aliases:['Thymosin beta-4 fragment'],target:'Актиновая регуляция / тканевые процессы (исследовательские данные)',mechanism:'Исследовательский фрагмент/производное тимозина β4',catalogStatus:'research',regulatoryStatus:'Не следует считать одобренным лекарством; человеческие PK-данные ограничены.',pkEvidence:'unverified'},
 d3:{aliases:['CJC-1295 no DAC'],target:'GHRH receptor',mechanism:'Аналог/фрагмент GHRH; точное соответствие кода и структуры следует проверять по продукту',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; не отображать схемы применения как рекомендации.',pkEvidence:'unverified'},
 d4:{aliases:['Ipamorelin'],target:'GHSR1a',mechanism:'Агонист рецептора грелина / секретагог GH',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; одобрение FDA/EMA не подтверждено.',pkEvidence:'unverified'},
 d5:{aliases:['GHRP-2','Pralmorelin (related, not assumed synonym)'],target:'GHSR1a',mechanism:'Пептидный секретагог GH',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; продуктовые формы и качество источников различаются.',pkEvidence:'unverified'},
 d6:{aliases:['GHRP-6'],target:'GHSR1a',mechanism:'Пептидный секретагог GH',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; продуктовые формы и качество источников различаются.',pkEvidence:'unverified'},
 d7:{aliases:['Semax','Семакс'],target:'Не установлена общепринятая клиническая мишень',mechanism:'Синтетический пептид; клиническая PK-модель не подтверждена',route:'intranasal',catalogStatus:'research',regulatoryStatus:'Региональный статус зависит от страны и конкретного продукта; не считать автоматически одобренным в ЕС/США.',pkEvidence:'unverified'},
 d8:{aliases:['Selank','Селанк'],target:'Не установлена общепринятая клиническая мишень',mechanism:'Синтетический пептид; клиническая PK-модель не подтверждена',route:'intranasal',catalogStatus:'research',regulatoryStatus:'Региональный статус зависит от страны и конкретного продукта; не считать автоматически одобренным в ЕС/США.',pkEvidence:'unverified'},
 d9:{aliases:['Melanotan II','MT-II'],target:'Melanocortin receptors',mechanism:'Агонист меланокортиновых рецепторов',catalogStatus:'research',regulatoryStatus:'Не одобрен как лекарство FDA/EMA; существуют предупреждения по безопасности.',pkEvidence:'unverified'},
 d10:{aliases:['Bremelanotide','Vyleesi'],target:'Melanocortin receptors',mechanism:'Агонист меланокортиновых рецепторов; лекарственная форма и путь введения имеют значение',catalogStatus:'approved',regulatoryStatus:'Бремеланотид/Vyleesi имеет одобрение FDA для ограниченного показания; не переносить статус на несанкционированные PT-141 продукты.',pkEvidence:'unverified'},
 d11:{aliases:['Copper tripeptide-1','GHK Cu'],target:'Многочисленные исследовательские пути',mechanism:'Медно-связывающий трипептид; наружные косметические формы не равны инъекционным',catalogStatus:'research',regulatoryStatus:'Косметические и экспериментальные формы нельзя считать взаимозаменяемыми лекарствами.',pkEvidence:'unverified'},
 d12:{aliases:['Epithalon'],target:'Не установлена валидированная клиническая мишень',mechanism:'Исследовательский тетрапептид',catalogStatus:'research',regulatoryStatus:'Качественные клинические данные и стандартизованная PK-модель отсутствуют.',pkEvidence:'unverified'},
 d13:{aliases:['Thymosin alpha-1','Thymalfasin','Zadaxin'],target:'Иммунные клетки / TLR-регуляция (описано в литературе)',mechanism:'Иммуномодулирующий пептид; регистрационный статус различается по странам',catalogStatus:'research',regulatoryStatus:'Региональные разрешения/исследования зависят от юрисдикции; не считать универсально одобренным FDA/EMA.',pkEvidence:'unverified'},
 d14:{aliases:['Egrifta','Tesamorelin'],target:'GHRH receptor',mechanism:'Аналог GHRH',catalogStatus:'approved',regulatoryStatus:'FDA-approved для конкретного показания при ВИЧ-ассоциированной липодистрофии; не является универсальным средством для снижения жира.',pkEvidence:'unverified'},
 d15:{aliases:['Sermorelin'],target:'GHRH receptor',mechanism:'Аналог GHRH',catalogStatus:'research',regulatoryStatus:'Регуляторный и рыночный статус зависит от формы/страны; не использовать универсальные схемы.',pkEvidence:'unverified'},
 d16:{aliases:['Hexarelin'],target:'GHSR1a',mechanism:'Пептидный секретагог GH',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; нет проверенной стандартной схемы для самостоятельного применения.',pkEvidence:'unverified'},
 d17:{aliases:['Mod GRF 1-29','Modified GRF 1-29'],target:'GHRH receptor',mechanism:'Аналог/фрагмент GHRH; не объединять автоматически с каждым продуктом, маркированным CJC-1295 без DAC',catalogStatus:'research',regulatoryStatus:'Исследовательское соединение; точную структуру следует проверять по спецификации.',pkEvidence:'unverified'},
 d18:{aliases:['Mounjaro','Zepbound','Tirzepatide'],target:'GIP receptor and GLP-1 receptor',mechanism:'Двойной агонист GIP/GLP-1',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA/EMA для отдельных показаний; режим зависит от конкретного бренда, показания и инструкции.',pkEvidence:'label'},
 d19:{aliases:['LY3437943','Retatrutide'],target:'GIPR, GLP-1R, GCGR',mechanism:'Тройной агонист GIP/GLP-1/глюкагоновых рецепторов',catalogStatus:'clinical',regulatoryStatus:'Исследуемый препарат; по состоянию на 2026-11-29 не является одобренным лекарством.',pkEvidence:'unverified'},
 d20:{aliases:['Ozempic','Wegovy','Rybelsus','Semaglutide'],target:'GLP-1R',mechanism:'Агонист рецептора GLP-1; пероральная и инъекционная формы имеют различные профили',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA/EMA для конкретных показаний и лекарственных форм; использовать локальную официальную инструкцию.',pkEvidence:'label'},
 d21:{aliases:['Testosterone enanthate','Тестостерона энантат'],catalogType:'hormone',target:'Androgen receptor',mechanism:'Эфир тестостерона; это не пептид',catalogStatus:'approved',regulatoryStatus:'Рецептурный гормональный препарат; регистрация и показания различаются по странам.',pkEvidence:'unverified'}
};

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
  } else if (confirm(text)) onYes();
}

/* ================= Навигация ================= */
const screens = ['today','history','peptides','chart','vials'];
function show(name){
  screens.forEach(s => $('#screen-' + s).classList.toggle('active', s === name));
  $('#screen-settings').classList.remove('active'); $('#screen-stats').classList.remove('active');
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
  if (name === 'chart') drawChart();
  if (name === 'today'){ renderToday(); renderBanner(); }
  if (name === 'history') renderHistory();
  if (name === 'vials') renderVials();
  window.scrollTo(0, 0);
}
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { overdueOnly = false; show(b.dataset.screen); });

/* ================= Модалки ================= */
function openModal(id){ $('#'+id).classList.add('open'); if (TG && TG.BackButton){ TG.BackButton.show(); TG.BackButton.onClick(closeTopModal); } }
function closeModal(el){ el.classList.remove('open'); if (el.id === 'mInj' && TG && TG.MainButton) TG.MainButton.hide(); if (TG && TG.MainButton) TG.MainButton.offClick(saveInjection); if (TG && TG.BackButton){ TG.BackButton.offClick(closeTopModal); TG.BackButton.hide(); } }
function closeTopModal(){ const open = document.querySelector('.modal.open'); if (open) closeModal(open); }
document.querySelectorAll('[data-close]').forEach(el => el.onclick = () => { const m = el.closest('.modal'); if (m) closeModal(m); });

/* ================= Инъекции ================= */
const modalInj = $('#mInj');
let editingId = null, injStatus = 'pending';

// Заполняем select пептидов с учётом поискового фильтра
function renderPepOptions(filter, includeId){
  const sel = $('#f-pep'); sel.innerHTML = '';
  const f = (filter || '').trim();
  peptides.filter(p => p.trackable !== false && (p.catalogVisible !== false || p.id === includeId) && catalogSearchScore(p, f) > 0).forEach(p => {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.name + (p.doseDefault && Number(p.typicalDose) > 0 ? ' — личная отметка ' + p.typicalDose + ' ' + p.unit : ' — дозу введите по назначению / инструкции');
    sel.appendChild(o);
  });
}
// Автозаполнение дозы и единицы по выбранному пептиду
// prevUnit — предыдущая единица, нужна для пересчёта дозы при смене единиц
let prevUnit = null;
function setUnit(u){ $('#f-unit').value = u; prevUnit = u; }
$('#f-pep').onchange = () => {
  const p = byId(peptides, $('#f-pep').value);
  if (p){ $('#f-dose').value = p.doseDefault && Number(p.typicalDose) > 0 ? p.typicalDose : ''; setUnit(p.unit || 'мг'); configureAdministrationForm(p); }
};
$('#f-search').oninput = () => renderPepOptions($('#f-search').value);

// Пересчёт дозы при смене единиц: мкг↔мг ×1000, при участии МЕ — очистить поле
$('#f-unit').addEventListener('change', () => {
  const sel = $('#f-unit'), cur = sel.value, old = prevUnit;
  prevUnit = cur;
  if (!old || old === cur) return;
  if (old === 'МЕ' || cur === 'МЕ'){ $('#f-dose').value = ''; return; }
  const v = parseFloat(String($('#f-dose').value).replace(',', '.'));
  if (!isFinite(v) || !(v > 0)) return;
  if (old === 'мкг' && cur === 'мг') $('#f-dose').value = String(v / 1000);
  else if (old === 'мг' && cur === 'мкг') $('#f-dose').value = String(v * 1000);
});

// Сегмент выбора статуса
$('#f-status').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  injStatus = b.dataset.v;
  document.querySelectorAll('#f-status button').forEach(x => x.classList.toggle('on', x === b));
};

// Открыть форму: без id — новая инъекция, с id — редактирование
function openInjection(id){
  editingId = id || null;
  const inj = editingId ? byId(injections, editingId) : null;
  $('#f-search').value = '';
  renderPepOptions('', inj && inj.peptideId);
  if (inj){
    $('#f-pep').value = inj.peptideId;
    $('#f-dose').value = inj.dose; setUnit(inj.unit);
    $('#f-dt').value = inj.datetimeISO.slice(0, 16);
    $('#f-site').value = inj.site || 'Живот';
    $('#f-note').value = inj.note || '';
    injStatus = inj.status || 'pending';
  } else {
    if ($('#f-pep').options.length){
      $('#f-pep').selectedIndex = 0;
      const p = byId(peptides, $('#f-pep').value);
      if (p){ $('#f-dose').value = p.doseDefault && Number(p.typicalDose) > 0 ? p.typicalDose : ''; setUnit(p.unit || 'мг'); }
    }
    $('#f-dt').value = localDTInput(Date.now());
    $('#f-site').value = 'Живот'; $('#f-note').value = '';
    injStatus = 'pending';
  }
  const selectedItem = byId(peptides, $('#f-pep').value);
  configureAdministrationForm(selectedItem);
  if (!editingId && !routeIsOral(selectedItem)){ const sg = suggestSite(); $('#f-site').value = sg.site; $('#f-sitehint').textContent = sg.text; }
  else $('#f-sitehint').textContent = '';
  fillVialSelect(inj && (inj.stockId || inj.vialId));
  fillConsumables(inj && inj.consumables);
  const fx = (inj && inj.effects) || [];
  const known = [].map.call(document.querySelectorAll('#f-fx .tag'), b => b.dataset.t);
  document.querySelectorAll('#f-fx .tag').forEach(b => b.classList.toggle('on', fx.includes(b.dataset.t)));
  $('#f-fx-other').value = fx.filter(x => !known.includes(x)).join(', ');
  $('#courseBox').style.display = 'none';
  $('#btnCourse').style.display = editingId ? 'none' : 'flex';
  $('#c-start').value = localDTInput(Date.now()).slice(0, 10);
  document.querySelectorAll('#f-status button').forEach(x => x.classList.toggle('on', x.dataset.v === injStatus));
  $('#f-err').classList.remove('show');
  openModal('mInj');
  // Кнопка «Сохранить» на MainButton в Telegram; в обычном браузере — кнопка в форме
  if (TG && TG.MainButton){ TG.MainButton.setText('Сохранить'); TG.MainButton.show(); TG.MainButton.onClick(saveInjection); }
  else $('#f-save').style.display = 'flex';
}
$('#f-save').onclick = saveInjection;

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

/* ================= Конструктор курсов ================= */
$('#btnCourse').onclick = () => { const b = $('#courseBox'); b.style.display = b.style.display === 'block' ? 'none' : 'block'; };
$('#c-gen').onclick = () => {
  const pepId = $('#f-pep').value;
  const dose = parseFloat(String($('#f-dose').value).replace(',', '.'));
  const times = $('#c-times').value.split(/[,;\s]+/).filter(Boolean);
  const days = parseInt($('#c-days').value, 10), start = $('#c-start').value;
  let err = '';
  if (!byId(peptides, pepId)) err = 'Выберите пептид.';
  else if (!(dose > 0)) err = 'Доза должна быть больше нуля.';
  else if (!times.length || !times.every(t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t))) err = 'Время укажите как ЧЧ:ММ через запятую, например 09:00, 21:00.';
  else if (!(days >= 1 && days <= 365)) err = 'Количество дней: от 1 до 365.';
  else if (days * times.length > 1000) err = 'Слишком много инъекций (максимум 1000 за раз).';
  else if (!start) err = 'Укажите дату начала.';
  if (err){ const e = $('#f-err'); e.textContent = err; e.classList.add('show'); return; }
  const p = start.split('-').map(Number), made = [], cid = uid();
  let n = 0;
  for (let k = 0; k < days; k++){
    times.forEach(t => {
      const hm = t.split(':').map(Number);
      const ts = new Date(p[0], p[1] - 1, p[2] + k, hm[0], hm[1]).getTime();
      made.push({ id: uid() + (n++), peptideId: pepId, dose: dose, unit: $('#f-unit').value,
        datetimeISO: localDTInput(ts) + ':00', site: $('#f-site').value, note: $('#f-note').value.trim(),
        status: 'pending', effects: [], courseId: cid, vialId: $('#f-vial').value || '' });
    });
  }
  injections = injections.concat(made);
  courses.push({ id: cid, name: pepName(pepId) + ' · ' + days + ' дн. · ' + times.join(', ') });
  haptic('medium'); saveAll(); closeModal(modalInj); renderAll();
  toast('Создано инъекций: ' + made.length);
};

// Валидация и сохранение инъекции
function saveInjection(){
  const pepId = $('#f-pep').value;
  const dose = parseFloat(String($('#f-dose').value).replace(',', '.'));
  const dtVal = $('#f-dt').value;
  const ts = dtVal ? new Date(dtVal).getTime() : NaN;
  let err = '';
  if (!byId(peptides, pepId)) err = 'Выберите пептид.';
  else if (!(dose > 0) || !isFinite(dose)) err = 'Доза должна быть больше нуля.';
  else if (isNaN(ts)) err = 'Укажите дату и время.';
  if (err){ const e = $('#f-err'); e.textContent = err; e.classList.add('show'); return; }
  const old = editingId ? byId(injections, editingId) : null;
  const rec = {
    id: editingId || uid(),
    peptideId: pepId,
    dose: dose,
    unit: $('#f-unit').value,
    datetimeISO: dtVal.length === 16 ? dtVal + ':00' : dtVal,
    site: routeIsOral(byId(peptides, pepId)) ? '' : $('#f-site').value,
    route: (byId(peptides, pepId) || {}).route || 'subcutaneous',
    note: $('#f-note').value.trim(),
    status: injStatus,
    effects: collectEffects(),
    stockId: routeIsOral(byId(peptides, pepId)) ? '' : ($('#f-vial').value || ''),
    vialId: routeIsOral(byId(peptides, pepId)) ? '' : ($('#f-vial').value || ''), // backward compatibility
    consumables: routeIsOral(byId(peptides, pepId)) ? [] : collectConsumables()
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
  toast('Инъекция сохранена');
}

/* ================= Экран «Сегодня» ================= */
const STATUS_LABEL = { pending:'Ожидает', done:'Сделано', skipped:'Пропущено' };
function renderToday(){
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayEnd = dayStart + 24 * HOUR;
  $('#todayTitle').textContent = fmtDay(now.getTime());
  const list = injections
    .filter(i => { const ts = new Date(i.datetimeISO).getTime(); return ts >= dayStart && ts < dayEnd; })
    .sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO));
  const el = $('#todayList'); el.innerHTML = '';
  if (!list.length){
    el.innerHTML = '<div class="card muted" style="text-align:center; padding:28px 14px">На сегодня записей нет.<br>Добавьте инъекцию кнопкой ниже.</div>';
    return;
  }
  list.forEach(i => {
    const ts = new Date(i.datetimeISO).getTime();
    const due = isPast(i);
    const chipCls = i.status === 'done' ? 'chip done' : i.status === 'skipped' ? 'chip skipped' : (due ? 'chip bad' : 'chip');
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>' + esc(pepName(i.peptideId)) + '</b>' +
      '<div class="muted small">' + fmtTime(ts) + ' · ' + i.dose + ' ' + esc(i.unit) + ' · ' + esc(i.site || '') + (i.note ? ' · ' + esc(i.note) : '') + '</div>' + fxLine(i) + consumablesLine(i) + '</div>' +
      '<span class="' + chipCls + '">' + (due ? 'Пора!' : STATUS_LABEL[i.status] || '') + '</span></div>' +
      '<div class="btn-row">' +
      (i.status === 'pending'
        ? '<button class="btn" data-act="done">Сделано</button><button class="btn" data-act="skipped">Пропустить</button>'
        : '<button class="btn" data-act="pending">Вернуть в ожидание</button>') +
      '</div>';
    div.querySelectorAll('[data-act]').forEach(b => b.onclick = () => setStatus(i.id, b.dataset.act));
    el.appendChild(div);
  });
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
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>' + esc(pepName(i.peptideId)) + '</b> ' +
      '<span class="' + cls + '">' + label + '</span>' +
      '<div class="muted small">' + fmtTime(ts) + ' · ' + i.dose + ' ' + esc(i.unit) + ' · ' + esc(i.site || '') + (i.note ? ' · ' + esc(i.note) : '') + '</div>' + fxLine(i) + consumablesLine(i) + '</div></div>' +
      (i.status === 'pending' ? '<div class="btn-row"><button class="btn" data-act="done">Сделано</button><button class="btn" data-act="skipped">Пропустить</button></div>' : '') +
      '<div class="btn-row"><button class="btn" data-act="edit">Изменить</button><button class="btn btn-danger" data-act="del">Удалить</button></div>';
    ['done', 'skipped'].forEach(a => { const b = div.querySelector('[data-act="' + a + '"]'); if (b) b.onclick = () => setStatus(i.id, a); });
    div.querySelector('[data-act="edit"]').onclick = () => openInjection(i.id);
    div.querySelector('[data-act="del"]').onclick = () => askConfirm('Удалить запись?', 'Инъекция будет удалена безвозвратно.', () => {
      syncVial(i, i.status, 'pending');
      injections = injections.filter(x => x.id !== i.id); saveAll(); renderAll(); toast('Удалено');
    });
    el.appendChild(div);
  });
}
$('#histFilter').onchange = renderHistory;

/* ================= Экран «Пептиды» ================= */
function renderPeptides(){
  const el = $('#pepList'); el.innerHTML = '';
  const q = $('#catalogSearch') ? $('#catalogSearch').value : '';
  const cat = $('#catalogCategory') ? $('#catalogCategory').value : 'all';
  const status = $('#catalogStatus') ? $('#catalogStatus').value : 'all';
  const list = peptides.map(applyCatalogMetadata).filter(p =>
    p.catalogVisible !== false &&
    (cat === 'all' || p.catalogType === cat) &&
    (status === 'all' || p.catalogStatus === status) &&
    catalogSearchScore(p, q) > 0
  ).sort((a,b) => catalogSearchScore(b,q) - catalogSearchScore(a,q) || a.name.localeCompare(b.name, 'ru'));
  $('#catalogCount').textContent = 'Найдено: ' + list.length + ' из ' + peptides.length + ' · поиск учитывает синонимы, коды и мишени';
  if (!list.length){ el.innerHTML = '<div class="card muted" style="text-align:center">Ничего не найдено. Проверьте написание или снимите фильтры.</div>'; return; }
  list.forEach(p => {
    const kind = p.catalogType === 'small_molecule' ? 'Малая молекула' : p.catalogType === 'hormone' ? 'Гормон / другое' : 'Пептид / белок';
    const statusLabel = {approved:'Одобрено для отдельных показаний',clinical:'Клиническое исследование',preclinical:'Доклинические данные',research:'Исследовательское / ограниченные данные'}[p.catalogStatus] || 'Статус не проверен';
    const human = p.pkDetails && p.pkDetails.human;
    const pkLabel = hasValidatedHumanPK(p) ? 'Человеческий t½: ' + (human.halfLifeText || p.halfLifeHours + ' ч') :
      (p.pkDetails && p.pkDetails.nonclinical && p.pkDetails.nonclinical.length ? 'Только доклиническая PK' : 'Человеческие PK не установлены');
    const div = document.createElement('div'); div.className = 'card catalog-card';
    div.innerHTML = '<div class="row"><div class="grow"><b>' + esc(p.name) + '</b>' +
      (p.isCustom ? ' <span class="chip">личная запись</span>' : '') +
      '<div style="margin-top:4px"><span class="catalog-chip">' + esc(kind) + '</span><span class="catalog-chip">' + esc(statusLabel) + '</span></div>' +
      '<div class="muted small">' + esc((p.target || 'Мишень не указана')) + ' · ' + esc(pkLabel) + '</div></div>' +
      '<span class="muted">›</span></div>';
    div.onclick = () => openPepCard(p.id);
    el.appendChild(div);
  });
}
$('#catalogSearch').oninput = renderPeptides;
$('#catalogCategory').onchange = renderPeptides;
$('#catalogStatus').onchange = renderPeptides;
// Строка «ключ — значение» для карточки
const kv = (k, v) => '<div class="kv"><span>' + k + '</span><b>' + esc(v || '—') + '</b></div>';
const CALC_HTML =
  '<div class="card calc"><b>🧪 Калькулятор разведения</b>' +
  '<div class="row"><div class="grow"><label>Объём флакона, мг</label><input id="c-vial" type="number" min="0" step="any" inputmode="decimal" placeholder="5"></div>' +
  '<div class="grow"><label>Добавлено воды, мл</label><input id="c-water" type="number" min="0" step="any" inputmode="decimal" placeholder="2"></div></div>' +
  '<label>Желаемая доза, мкг</label><input id="c-dose" type="number" min="0" step="any" inputmode="decimal">' +
  '<div class="muted small">Расчёт объёма дан только для обычного шприца с маркировкой U-100. Для ручек, других шкал и устройств используйте инструкцию производителя.</div>' +
  '<div id="c-out" style="margin-top:12px"></div><button class="btn" id="c-save-vial" style="margin-top:10px">💾 Сохранить как флакон</button></div>';
// Юниты U-100: (доза / (флакон·1000)) · (вода·100)
function initCalc(p){
  $('#c-dose').value = p.unit === 'мкг' ? p.typicalDose : p.unit === 'мг' ? p.typicalDose * 1000 : '';
  const calc = () => {
    const n = id => parseFloat(String($('#' + id).value).replace(',', '.'));
    const v = n('c-vial'), w = n('c-water'), d = n('c-dose'), out = $('#c-out');
    if (!(v > 0 && w > 0 && d > 0)){ out.innerHTML = '<span class="muted small">Введите объём флакона, количество воды и дозу</span>'; return; }
    const u = (d / (v * 1000)) * (w * 100);
    out.innerHTML = '<div class="calc-big">' + (+u.toFixed(1)) + ' U</div>' +
      '<div class="muted small">≈ ' + (+(u / 100).toFixed(3)) + ' мл · концентрация ' + (+(v * 1000 / w).toFixed(1)) + ' мкг/мл (' + 'обычный шприц U-100' + ')</div>' +
      (u > 100 ? '<div class="err show">Больше 100 U — не поместится в шприц 1 мл. Увеличьте воду или разделите дозу.</div>' : '');
  };
  ['c-vial', 'c-water', 'c-dose'].forEach(id => $('#' + id).oninput = calc);
  calc();
  $('#c-save-vial').onclick = () => { closeModal($('#mPepCard')); openVialForm(p.id, $('#c-vial').value, $('#c-water').value); };
}
// Карточка соединения: научные поля отделены от личных записей.

function pkDetailsMarkup(item){
 const details=item.pkDetails||{},human=details.human||{},rows=[];
 const add=(label,value)=>{if(value!=null&&value!=='')rows.push(kv(label,value));};
 add('Человеческий терминальный t½',human.halfLifeText||'Не установлен');
 add('Изученная форма / путь',human.route);add('Популяция / дизайн',human.population);
 add('Tmax',human.tmax);add('Абсолютная биодоступность',human.bioavailability);
 add('Объём распределения',human.volumeDistribution);add('Связывание с белками',human.proteinBinding);
 add('Клиренс',human.clearance);add('Накопление',human.accumulation);
 add('Метаболизм',human.metabolism);add('Выведение',human.excretion);
 add('Ограничения / примечания',human.note||details.evidenceNote);
 (details.additional||[]).forEach(x=>add(x.label,x.value));
 const animals=(details.nonclinical||[]).map(x=>'<div class="pk-animal"><b>'+esc(x.species||'Доклинические данные')+'</b><span>'+
 esc([x.route,x.halfLifeText?'t½ '+x.halfLifeText:''].filter(Boolean).join(' · '))+'</span></div>').join('');
 const unknown=human.status==='not_established'?'<div class="pk-unknown">Человеческий PK-профиль не установлен. Значения животных, клеточных моделей и длительность эффекта не подменяют человеческий t½.</div>':'';
 return '<section class="pk-panel"><b>Фармакокинетика</b><div class="pk-grid">'+rows.join('')+'</div>'+unknown+
 (animals?'<div class="pk-subtitle">Доклинические данные — не для человеческого графика</div>'+animals:'')+
 '<p class="muted small">PK зависит от молекулярной формы, соли, формуляции, пути и популяции исследования. Не переносить параметры между продуктами автоматически.</p></section>';
}

function openPepCard(id){
  const p = byId(peptides, id); if (!p) return;
  applyCatalogMetadata(p);
  const kind = p.catalogType === 'small_molecule' ? 'Малая молекула' : p.catalogType === 'hormone' ? 'Гормон / другое' : 'Пептид / белок';
  const status = {approved:'Одобрено для отдельных показаний',clinical:'Клиническое исследование',preclinical:'Доклинические данные',research:'Исследовательское / статус ограничен'}[p.catalogStatus] || 'Статус не проверен';
  const human = p.pkDetails && p.pkDetails.human;
  const pk = hasValidatedHumanPK(p) ? (human.halfLifeText || p.halfLifeHours + ' ч') : ((human && human.halfLifeText) || 'Человеческий t½ не установлен');
  const sourceRows = [];
  const sourceMap = new Map();
  const addPKSource = (url,label) => { if (typeof url === 'string' && url.startsWith('https://') && !sourceMap.has(url)) sourceMap.set(url,label || 'Источник'); };
  addPKSource(p.sourceUrl,p.sourceLabel); addPKSource(human && human.sourceUrl,human && human.sourceLabel);
  (p.sources || []).forEach(s => { if (s) addPKSource(s.url,s.label); });
  sourceMap.forEach((label,url) => sourceRows.push('<a class="catalog-source" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>'));
  $('#pepCardBody').innerHTML =
    '<h2>' + esc(p.name) + '</h2>' +
    '<div><span class="chip">' + esc(kind) + '</span><span class="chip">' + esc(status) + '</span>' + (p.isCustom ? '<span class="chip">личная запись</span>' : '') + '</div>' +
    '<div class="kvbox">' +
    kv('Регуляторный / исследовательский статус', p.regulatoryStatus || 'Не проверен') +
    kv('Синонимы и кодовые названия', (p.aliases || []).join(', ') || '—') +
    kv('Мишень', p.target || 'Не указана') +
    kv('Механизм действия', p.mechanism || 'Не подтверждён / не указан') +
    kv('Путь / форма', p.route || 'Не указан') +
    kv('Фармакокинетика', pk) +
    kv('Качество PK-данных', p.pkEvidence === 'label' ? 'Официальная инструкция' : p.pkEvidence === 'human_study' ? 'Опубликованные данные у людей' : p.pkEvidence === 'user_entered' ? 'Введено пользователем; требует проверки' : 'Нет проверенного источника') +
    kv('Последняя проверка карточки', p.lastVerified || (p.isCustom ? 'Пользовательская запись' : '29.11.2026')) +
    '</div>' +
    (sourceRows.length ? '<div style="margin-top:8px">' + sourceRows.join('') + '</div>' : '') +
    pkDetailsMarkup(p) +
    '<div class="muted small" style="margin-top:10px">Справочная карточка не является назначением. Для препаратов с одобрением важны конкретные показания, лекарственная форма, страна и актуальная официальная инструкция. Для экспериментальных соединений не приводятся дозы, курсы или рекомендации по сочетанию.</div>' +
    (p.notes ? '<label>Личная / справочная заметка</label><div class="muted">' + esc(p.notes) + '</div>' : '') +
    (p.isCustom ? '<label>Личная отметка дозы</label><div class="muted">' + (Number(p.typicalDose) > 0 ? esc(p.typicalDose + ' ' + p.unit) : 'Не задана') + '</div>' : '') +
    (p.trackable !== false ? '<button class="btn btn-primary" id="pep-use" style="margin-top:12px">＋ Добавить запись приёма / введения</button>' : '<div class="muted small" style="margin-top:12px">Доклиническая / архивная запись: добавление в журнал отключено.</div>');
  $('#btnDelPep').style.display = p.isCustom ? 'flex' : 'none';
  const useBtn = $('#pep-use');
  if (useBtn) useBtn.onclick = () => {
    closeModal($('#mPepCard'));
    openInjection();
    $('#f-pep').value = p.id;
    $('#f-dose').value = p.doseDefault && Number(p.typicalDose) > 0 ? p.typicalDose : '';
    setUnit(p.unit || 'мг');
    configureAdministrationForm(p);
  };
  $('#btnDelPep').onclick = () => {
    if (injections.some(i => i.peptideId === p.id)){ toast('Сначала удалите связанные инъекции'); return; }
    askConfirm('Удалить пептид?', p.name + ' будет удалён из справочника.', () => {
      peptides = peptides.filter(x => x.id !== p.id); saveAll(); closeModal($('#mPepCard')); renderAll(); toast('Пептид удалён');
    });
  };
  openModal('mPepCard');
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
  saveAll(); closeModal($('#mPepForm')); renderAll(); toast('Соединение добавлено');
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
$('#wipe-ok').onclick = () => {
  if (!wipeOk()) return;
  injections = []; vials = []; courses = []; templates = []; diary = [];
  peptides = mergeCatalogDefaults([]);
  settings = { remindersEnabled: true, reminderMinutesBefore: 15 };
  overdueOnly = false;
  saveAll(); closeModal($('#mWipe')); renderAll(); renderBadge(); toast('Данные очищены');
};
$('#btnSettings').onclick = () => {
  screens.forEach(s => $('#screen-' + s).classList.remove('active'));
  $('#screen-stats').classList.remove('active');
  $('#screen-settings').classList.add('active');
  document.querySelectorAll('#nav button').forEach(b => b.classList.remove('active'));
  window.scrollTo(0, 0);
};

/* ================= Бэкап ================= */
function exportBackup(){
  const data = { app: 'peptide-tracker', version: 4, exportedAt: new Date().toISOString(), peptides, injections, settings: Object.assign({}, settings, { pinHash: undefined }), vials, courses, templates, diary };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = 'peptide-tracker-backup-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Бэкап скачан');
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
  const head = ['Дата', 'Время', 'Пептид', 'Доза', 'Единица', 'Место', 'Источник', 'Модель / LOT', 'Расходники', 'Побочки', 'Заметка', 'Статус'];
  const rows = injections.slice().sort((a, b) => new Date(a.datetimeISO) - new Date(b.datetimeISO)).map(i => {
    const d = new Date(i.datetimeISO);
    return [pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(), fmtTime(d.getTime()), pepName(i.peptideId),
      i.dose, i.unit, i.site || '', (byId(vials, stockIdOf(i)) ? (byId(vials, stockIdOf(i)).pen ? 'Картридж' : 'Флакон') : ''), (byId(vials, stockIdOf(i)) ? [byId(vials, stockIdOf(i)).model, byId(vials, stockIdOf(i)).lot].filter(Boolean).join(' / ') : ''), (i.consumables || []).map(c => { const q = byId(vials, c.stockId); return q ? q.name + ' × ' + c.quantity + ' ' + q.unit : ''; }).filter(Boolean).join(', '), (i.effects || []).join(', '), i.note || '', STATUS_LABEL[i.status] || i.status];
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
  reader.onload = () => {
    let data;
    try { data = JSON.parse(String(reader.result)); }
    catch(err){ toast('Ошибка: файл не является корректным JSON'); return; }
    if (!data || typeof data !== 'object' ||
        !validPeptides(data.peptides) || !validInjections(data.injections) || !validSettings(data.settings) || !validVials(data.vials || [])) {
      askConfirm('Неверный файл', 'В бэкапе отсутствуют или повреждены разделы peptides, injections, vials или settings. Данные не были изменены.', null);
      return;
    }
    askConfirm('Загрузить бэкап?', 'Текущие пептиды, инъекции и настройки будут перезаписаны данными из файла.', () => {
      peptides = data.peptides;
      injections = data.injections;
      settings = Object.assign({}, data.settings, { pinHash: settings.pinHash });
      vials = Array.isArray(data.vials) ? data.vials.map(normalizeStock) : []; courses = Array.isArray(data.courses) ? data.courses : [];
      templates = Array.isArray(data.templates) ? data.templates : []; diary = Array.isArray(data.diary) ? data.diary : [];
      saveAll();
      renderAll();
      renderBadge();
      toast('Бэкап загружен');
    });
  };
  reader.onerror = () => toast('Не удалось прочитать файл');
  reader.readAsText(file);
};

/* ================= Облако Telegram ================= */
const CS = TG && TG.CloudStorage;
let _cloudT;
function cloudSync(){
  if (!CS) return;
  clearTimeout(_cloudT);
  _cloudT = setTimeout(() => {
    const json = JSON.stringify({ v: 4, peptides: peptides.filter(p => p.isCustom), injections, settings: Object.assign({}, settings, { pinHash: undefined }), vials, courses, templates, diary });
    const items = {}; let n = 0;
    for (let k = 0; k < json.length; k += 3000) items['pt_c' + (n++)] = json.slice(k, k + 3000);
    items.pt_n = String(n);
    try { CS.setItems(items, err => { if (err) console.warn('cloud', err); }); } catch(e){ console.warn(e); }
  }, 1500);
}
function cloudRestore(auto){
  if (!CS || !CS.getItem){ if (!auto) toast('Облако Telegram недоступно'); return; }
  CS.getItem('pt_n', (e, nRaw) => {
    const n = parseInt(nRaw, 10);
    if (e || !(n > 0)){ if (!auto) toast('В облаке нет данных'); return; }
    const keys = []; for (let k = 0; k < n; k++) keys.push('pt_c' + k);
    CS.getItems(keys, (e2, vals) => {
      try {
        if (e2) throw e2;
        const d = JSON.parse(keys.map(k => vals[k] || '').join(''));
        if (!validInjections(d.injections) || !validSettings(d.settings) || !validVials(d.vials || [])) throw new Error('bad');
        const go = () => {
          peptides = mergeCatalogDefaults(d.peptides || []);
          injections = d.injections; settings = Object.assign({}, d.settings, { pinHash: settings.pinHash }); vials = (d.vials || []).map(normalizeStock); courses = d.courses || []; templates = d.templates || []; diary = d.diary || [];
          saveAll(); renderAll(); toast('Данные восстановлены из облака');
        };
        if (auto) go(); else askConfirm('Восстановить из облака?', 'Текущие данные будут перезаписаны.', go);
      } catch(err){ toast('Не удалось прочитать облако'); }
    });
  });
}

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
  return Object.assign({}, v, {
    pen: !!v.pen,
    remainingMcg: typeof v.remainingMcg === 'number' && Number.isFinite(v.remainingMcg) ? Math.max(0, Math.min(total, v.remainingMcg)) : Math.max(0, total - (Array.isArray(injections) ? injections.filter(i => i.status === 'done' && stockIdOf(i) === v.id).reduce((sum, i) => { const m = toMcg(Number(i.dose), i.unit); return sum + (m == null ? 0 : vUse(v, m)); }, 0) : 0)),
    shelfDays: v.shelfDays != null && v.shelfDays !== '' && Number.isFinite(Number(v.shelfDays)) ? Math.max(0, Number(v.shelfDays)) : 0,
    openedISO: v.openedISO || '', expiryISO: v.expiryISO || '', model: v.model || '', lot: v.lot || ''
  });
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
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>' + (v.pen ? '🖊 ' : '🧪 ') + esc(pepName(v.peptideId)) + '</b> <span class="chip">' + kind + '</span> ' +
      (expired ? '<span class="chip bad">Срок истёк</span>' : hasExpiry && left <= 5 ? '<span class="chip warn">Осталось ' + left + ' дн.</span>' : '') +
      (low ? '<span class="chip bad">Мало остатка</span>' : '') + '</div></div>' +
      '<div class="bar"><i class="' + (low ? 'low' : '') + '" style="width:' + pct + '%"></i></div>' +
      '<div class="muted small">Осталось ' + remainingText + ' из ' + (+(total / 1000).toFixed(3)) + ' мг (' + pct + '%)</div>' +
      '<div class="muted small">' + kind + ': ' + name + (v.lot ? ' · LOT ' + esc(v.lot) : '') + '</div>' +
      (v.waterMl > 0 ? '<div class="muted small">Объём жидкости: ' + Number(v.waterMl) + ' мл</div>' : '') +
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
  $('#v-mgLbl').textContent = k === 'pen' ? 'Вещество в одном картридже, мг' : 'Объём флакона, мг';
  $('#v-waterLbl').textContent = k === 'pen' ? 'Объём картриджа, мл (необязательно)' : 'Добавлено воды, мл';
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
  $('#v-lot').value = existing && !isSupply ? (existing.lot || '') : '';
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
  else if (pen && d && !(sh > 0)) err = 'Укажите срок использования после вскрытия либо оставьте 0, если он не задан.';
  else if (!(sh >= 0) || !Number.isInteger(sh)) err = 'Срок после вскрытия должен быть целым числом не меньше 0.';
  else if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) err = 'Проверьте дату срока годности на упаковке.';
  if (err){ const e = $('#v-err'); e.textContent = err; e.classList.add('show'); return; }
  const meta = { openedISO: d ? d + 'T00:00:00' : '', shelfDays: sh, expiryISO: expiry ? expiry + 'T00:00:00' : '', model: pen ? $('#v-model').value.trim() : '', lot: pen ? $('#v-lot').value.trim() : '' };
  if (existing){ Object.assign(existing, meta); }
  else {
    const rec = { id: uid(), peptideId: $('#v-pep').value, mg, waterMl: pen ? (w > 0 ? w : 0) : w,
      openedISO: meta.openedISO, shelfDays: sh, expiryISO: meta.expiryISO, remainingMcg: mg * 1000,
      pen, model: meta.model, lot: meta.lot };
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
function renderCourses(){
  const el = $('#courseList'); if (!el) return; el.innerHTML = '';
  courses = courses.filter(c => injections.some(i => i.courseId === c.id));
  courses.forEach(c => {
    const mine = injections.filter(i => i.courseId === c.id);
    const done = mine.filter(i => i.status === 'done').length, pend = mine.filter(i => i.status === 'pending').length;
    const keys = Array.from(new Set(mine.map(i => dayKey(new Date(i.datetimeISO).getTime())))).sort();
    const day = Math.min(keys.length, keys.filter(k => k <= dayKey(Date.now())).length);
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML =
      '<div class="row"><div class="grow"><b>📅 ' + esc(c.name) + '</b><div class="muted small">' +
      (pend ? (day ? 'День ' + day + ' из ' + keys.length : 'Ещё не начался') : 'Курс завершён') + ' · сделано ' + done + ' из ' + mine.length + '</div></div></div>' +
      '<div class="bar"><i style="width:' + Math.round(done / mine.length * 100) + '%"></i></div>' +
      '<div class="btn-row">' + (pend ? '<button class="btn" data-a="shift">Сдвинуть на +1 день</button>' : '') + '<button class="btn btn-danger" data-a="del">' + (pend ? 'Удалить курс' : 'Убрать') + '</button></div>';
    const sh = div.querySelector('[data-a="shift"]');
    if (sh) sh.onclick = () => {
      mine.filter(i => i.status === 'pending').forEach(i => { const t = new Date(i.datetimeISO); t.setDate(t.getDate() + 1); i.datetimeISO = localDTInput(t.getTime()) + ':00'; });
      saveAll(); renderAll(); toast('Курс сдвинут на день');
    };
    div.querySelector('[data-a="del"]').onclick = () => askConfirm('Удалить курс?', 'Невыполненные инъекции курса будут удалены, выполненные останутся в истории.', () => {
      injections = injections.filter(i => i.courseId !== c.id || i.status !== 'pending');
      injections.forEach(i => { if (i.courseId === c.id) delete i.courseId; });
      saveAll(); renderAll(); toast('Курс удалён');
    });
    el.appendChild(div);
  });
}

/* ================= Шаблоны ================= */
function autoVial(pid){ const v = vials.find(x => x.peptideId === pid && x.remainingMcg > 0 && vialExpiry(x) > Date.now()); return v ? v.id : ''; }
function mkInj(it, ts){
  return { id: uid(), peptideId: it.peptideId, dose: it.dose, unit: it.unit, datetimeISO: localDTInput(ts) + ':00',
    site: it.site || 'Живот', note: '', status: 'pending', effects: [], vialId: autoVial(it.peptideId) };
}
function renderTpl(){
  const el = $('#tplList'); el.innerHTML = '';
  templates.forEach(t => {
    const div = document.createElement('div'); div.className = 'card';
    div.innerHTML = '<b>' + esc(t.name) + '</b><div class="muted small">' + t.items.map(i => esc(pepName(i.peptideId)) + ' ' + i.dose + ' ' + esc(i.unit)).join(', ') + '</div>' +
      '<div class="btn-row"><button class="btn" data-a="add">Добавить на сейчас</button><button class="btn btn-danger" data-a="del">Удалить</button></div>';
    div.querySelector('[data-a="add"]').onclick = () => {
      const now = Date.now(); t.items.forEach(it => injections.push(mkInj(it, now)));
      saveAll(); closeModal($('#mTpl')); renderAll(); toast('Добавлено: ' + t.items.length);
    };
    div.querySelector('[data-a="del"]').onclick = () => { templates = templates.filter(x => x.id !== t.id); saveAll(); renderTpl(); };
    el.appendChild(div);
  });
}
$('#btnTpl').onclick = () => { $('#tpl-name').value = ''; $('#tpl-err').classList.remove('show'); renderTpl(); openModal('mTpl'); };
$('#tpl-save').onclick = () => {
  const name = $('#tpl-name').value.trim(), k = dayKey(Date.now());
  const items = injections.filter(i => i.status !== 'skipped' && dayKey(new Date(i.datetimeISO).getTime()) === k)
    .map(i => ({ peptideId: i.peptideId, dose: i.dose, unit: i.unit, site: i.site }));
  let err = !name ? 'Введите название шаблона.' : !items.length ? 'Сегодня нет инъекций, из которых можно собрать шаблон.' : '';
  if (err){ const e = $('#tpl-err'); e.textContent = err; e.classList.add('show'); return; }
  templates.push({ id: uid(), name, items }); saveAll(); $('#tpl-name').value = ''; renderTpl(); toast('Шаблон сохранён');
};
$('#tpl-yday').onclick = () => {
  const n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1), k = dayKey(y.getTime());
  const src = injections.filter(i => i.status !== 'skipped' && dayKey(new Date(i.datetimeISO).getTime()) === k);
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
  // Дневник
  const today = diary.find(x => x.date === dayKey(now));
  ['d-w', 'd-s', 'd-m'].forEach((id, n2) => $('#' + id).value = today ? (today[['weight', 'sleep', 'mood'][n2]] || '') : '');
  $('#d-symptom').value = today ? (today.symptom || '') : '';
  $('#d-severity').value = today && today.symptomSeverity != null ? String(today.symptomSeverity) : '';
  const MOOD = ['', '😖', '😕', '😐', '🙂', '😄'];
  $('#diaryList').innerHTML = diary.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 7).map(e =>
    '<div class="card muted small">' + esc(fmtDay(new Date(e.date + 'T00:00:00').getTime())) + ' · ' + (e.weight ? '⚖ ' + e.weight + ' кг · ' : '') + (e.sleep ? '😴 ' + e.sleep + ' ч · ' : '') + (MOOD[e.mood] || '') + (e.symptom ? '<div style="margin-top:6px">' + esc(e.symptom) + (e.symptomSeverity != null ? ' · выраженность ' + e.symptomSeverity + '/5' : '') + '</div>' : '') + '</div>').join('');
  drawWeight();
}
$('#d-save').onclick = () => {
  const n = id => parseFloat(String($('#' + id).value).replace(',', '.'));
  const w = n('d-w'), sl = n('d-s'), mo = parseInt($('#d-m').value, 10), k = dayKey(Date.now());
  const symptom = $('#d-symptom').value.trim(), severityRaw = $('#d-severity').value;
  const severity = severityRaw === '' ? undefined : Number(severityRaw);
  if (!(w > 0) && !(sl > 0) && !mo && !symptom && severity == null){ toast('Заполните хотя бы одно поле'); return; }
  let e = diary.find(x => x.date === k); if (!e){ e = { id: uid(), date: k }; diary.push(e); }
  e.weight = w > 0 ? w : undefined; e.sleep = sl > 0 ? sl : undefined; e.mood = mo || undefined;
  e.symptom = symptom || undefined; e.symptomSeverity = severity;
  saveAll(); renderStats(); toast('Записано');
};
$('#btnPrintReport').onclick = () => {
  const statsScreen = $('#screen-stats');
  if (!statsScreen.classList.contains('active')) {
    screens.forEach(s => $('#screen-' + s).classList.remove('active'));
    $('#screen-settings').classList.remove('active');
    statsScreen.classList.add('active');
  }
  window.print();
};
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
  renderStats(); window.scrollTo(0, 0);
};

/* ================= Календарь (.ics) ================= */
function exportICS(){
  const pend = injections.filter(i => i.status === 'pending' && new Date(i.datetimeISO).getTime() > Date.now());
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
function fillChartSelect(){
  const sel = $('#chartPep'), cur = sel.value;
  sel.innerHTML = '';
  // Только пептиды, по которым есть хотя бы одна инъекция
  const used = new Set(injections.map(i => i.peptideId));
  const list = peptides.filter(p => used.has(p.id));
  if (!list.length){
    const o = document.createElement('option'); o.value = ''; o.textContent = 'Нет данных об инъекциях'; sel.appendChild(o);
    return;
  }
  list.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  if (![].some.call(sel.options, o => o.value === cur)) sel.value = list[0].id;
}
$('#chartPep').onchange = drawChart;
function showChartEmpty(message){
 const canvas=$('#chartCanvas'),empty=$('#chartEmpty');
 if(canvas)canvas.hidden=true;
 if(empty)empty.hidden=false;
 const label=$('#chartEmptyText');if(label)label.textContent=message||'Нет данных';
 chartHoverPoints=[];
}
function showChartCanvas(){const canvas=$('#chartCanvas'),empty=$('#chartEmpty');if(canvas)canvas.hidden=false;if(empty)empty.hidden=true;}
$('#chartPkDetails').onclick=()=>{const p=byId(peptides,$('#chartPep').value);if(p){show('peptides');openPepCard(p.id);}};

// Диапазон графика объявлен в новом PK-разделе ниже.
document.querySelectorAll('#chartTimeframe button').forEach(b => b.onclick = () => {
  if (chartRange === b.dataset.range) return;
  chartRange = b.dataset.range;
  document.querySelectorAll('#chartTimeframe button').forEach(x => x.classList.toggle('on', x === b));
  drawChart();
});

// Заглушка на пустом канвасе
function chartPlaceholder(canvas, msg){
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight || 260;
  canvas.width = W * dpr; canvas.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = cssVar('--muted'); ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(msg, W / 2, H / 2);
}

// Совместимость с прежними вызовами: значение — только модельный остаточный эквивалент в мг.
function concAt(pep, ts){
  const result = calculateResidualMg(pep, injections, ts);
  return result.value == null ? 0 : result.value;
}
let chartRange = '7d', chartHoverPoints = [];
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
function drawChart(){
  const pep = byId(peptides, $('#chartPep').value);
  const canvas = $('#chartCanvas'), warn = $('#chartWarn'), nowBox = $('#chartNow'), titleEl = $('#chartTitle');
  const tooltip = $('#chartTooltip'), now = Date.now();
  const rangeDays = chartRange === '30d' ? 30 : chartRange === '90d' ? 90 : chartRange === 'all' ? null : 7;
  if (titleEl) titleEl.textContent = chartRange === 'all' ? 'Модель остаточного эквивалента · вся история' : 'Модельный остаточный эквивалент · ' + rangeDays + ' дней истории';
  if (!pep){
    nowBox.textContent = 'Выберите соединение для построения модели.';
    warn.style.display = 'none';
    showChartEmpty('Выберите соединение для построения модели.');
    return;
  }
  const canModel = hasValidatedHumanPK(pep);
  if (!canModel){
    warn.style.display = 'none';
    nowBox.textContent = 'Модель недоступна: человеческий t½ не подтверждён для этой формы/пути. В PK-карточке показаны доступные сведения и пробелы.';
    showChartEmpty((pep.pkDetails&&pep.pkDetails.human&&pep.pkDetails.halfLifeText)||('Для '+pep.name+' нет подтверждённого человеческого t½.'));
    if (tooltip) tooltip.textContent = 'Животные и неподтверждённые значения не включаются в человеческую модель.';
    return;
  }
  showChartCanvas();
  const ctx = canvas.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const W = Math.max(1, canvas.clientWidth), H = canvas.clientHeight || 290;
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
  if(pep2&&pep2.id!==pep.id&&hasValidatedHumanPK(pep2)){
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
function fillChart2(){
  const sel = $('#chartPep2'), cur = sel.value;
  sel.innerHTML = '<option value="">Не сравнивать</option>';
  const used = new Set(injections.map(i => i.peptideId));
  peptides.filter(p => used.has(p.id) && hasValidatedHumanPK(p))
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
window.addEventListener('resize', () => { if ($('#screen-chart').classList.contains('active')) drawChart(); });

/* ================= Напоминания (MVP) =================
   Раз в 60 секунд проверяем «ожидающие» инъекции; если время подошло —
   показываем popup и помечаем напоминание выданным. */
function checkReminders(){
  if (!settings.remindersEnabled) return;
  const now = Date.now();
  let changed = false;
  injections.forEach(inj => {
    if (inj.status !== 'pending' || inj.remindedAt) return;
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
  renderToday(); renderHistory(); renderPeptides(); fillChartSelect(); renderSettings(); renderBanner(); renderVials(); renderCourses(); fillChart2();
  if ($('#screen-chart').classList.contains('active')) drawChart();
  if ($('#screen-stats').classList.contains('active')) renderStats();
}
$('#btnAddToday').onclick = () => openInjection();
// Баннер просрочки: открыть историю только с просроченными инъекциями
$('#overdueBanner').onclick = () => { overdueOnly = true; setHistRange('all'); $('#histFilter').value = ''; show('history'); };
renderAll();
renderBadge();
checkReminders();
if (!localStorage.getItem(LS.i)) cloudRestore(true);
$('#btnCloudRestore').onclick = () => cloudRestore(false);
if (settings.pinHash) lockShow('unlock');
$('#btnOverdueAll').onclick = () => askConfirm('Отметить все?', 'Все просроченные инъекции будут отмечены как сделанные.', () => { injections.filter(isOverdue).forEach(i => setStatus(i.id, 'done', true)); toast('Отмечено'); });
