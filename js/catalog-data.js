(function (global) {
'use strict';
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



/* Source-backed pharmacokinetic registry. Null = no validated human value found.
   Animal values are displayed separately and are never substituted into the human graph. */
const PK_VERIFIED_ON = "2026-11-29";
const PK_UPDATES = {
 d1:{halfLifeHours:null,pkEvidence:"preclinical",sourceUrl:"https://www.fda.gov/media/193773/download",sourceLabel:"FDA PCAC review, July 2026",
  pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен для человека; FDA сообщает, что PK-профили для предложенных путей неизвестны."},nonclinical:[
   {species:"Beagle dog",route:"IV, free base",halfLifeText:"5.3 мин",halfLifeMinutes:5.3},
   {species:"Sprague Dawley rat",route:"IV, free base",halfLifeText:"15.2 мин",halfLifeMinutes:15.2}],
   evidenceNote:"FDA: BPC-157 не обнаруживался в плазме в двух исследованиях после ректального введения; для oral, SC, nasal и transdermal человеческие PK неизвестны. Животные цифры не используются в графике."}},
 d2:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Валидированный человеческий t½ не установлен."},nonclinical:[],evidenceNote:"TB-500, полная thymosin beta-4 и продукты под торговым названием TB-500 нельзя автоматически считать одной молекулярной формой."}},
 d3:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Для CJC-1295 без DAC численный человеческий t½ не подтверждён."},nonclinical:[],evidenceNote:"Не переносить 5.8–8.1 суток из исследований CJC-1295 с DAC: это отдельная молекулярная форма."}},
 d4:{halfLifeHours:2,pkEvidence:"human_study",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10496658/",sourceLabel:"Human PK/PD study, PubMed",
  pkDetails:{human:{status:"reported",halfLifeText:"2 ч",route:"15-минутная IV-инфузия",population:"48 здоровых взрослых мужчин",volumeDistribution:"Vss 0.22 л/кг",clearance:"0.078 л/ч/кг",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10496658/",graphEligible:true,note:"Значение относится к исследованному IV пути; не переносить автоматически на другие формы."},nonclinical:[]}},
 d5:{halfLifeHours:0.555,pkEvidence:"human_study",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",sourceLabel:"Review of human PK studies",
  pkDetails:{human:{status:"reported",halfLifeText:"0.42–0.69 ч (для модели используется середина 0.555 ч)",route:"IV; GHRP-2 / pralmorelin",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",graphEligible:true,note:"Опубликованный диапазон из обзора исследований у людей. Модельное значение — только середина диапазона."},nonclinical:[]}},
 d6:{halfLifeHours:2.5,pkEvidence:"human_study",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/23099431/",sourceLabel:"Human IV PK study, 9 healthy volunteers, PubMed",
  pkDetails:{human:{status:"reported",halfLifeText:"2.5 ± 1.1 ч (элиминация; после IV bolus)",route:"IV bolus",population:"9 здоровых мужчин; single-dose study, 100/200/400 мкг/кг",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/23099431/",sourceLabel:"Human IV PK study, PMID 23099431",note:"Результат относится к внутривенному болюсу; не переносить автоматически на SC путь. Распределительный t½ отдельно сообщался как 7.6 ± 1.9 мин."},nonclinical:[]}},
 d7:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://www.fda.gov/media/193348/download",sourceLabel:"FDA Semax review, literature search through Dec 2025",
  pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен: FDA не обнаружило исследований человеческой PK для Semax free base или acetate ни по одному пути.",sourceUrl:"https://www.fda.gov/media/193348/download",sourceLabel:"FDA review"},nonclinical:[],evidenceNote:"Клинический эффект, предполагаемая длительность действия и распад in vitro не являются плазменным t½."}},
 d8:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=Selank+pharmacokinetics+human",sourceLabel:"PubMed literature search",pkDetails:{human:{status:"not_established",halfLifeText:"Надёжный численный человеческий t½ не подтверждён.",note:"В российской инструкции встречается утверждение о снижении плазменной концентрации за 5–5.5 мин после интраназального введения; это не равнозначно измеренному терминальному периоду полувыведения, а клиническая кривая PK не опубликована."},nonclinical:[]}},
 d9:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Нет проверенного человеческого значения."},nonclinical:[]}},
 d10:{halfLifeHours:2.7,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f1d0c1b5-2f39-4bad-a6a4-0066e3ad5dcf",sourceLabel:"DailyMed / FDA VYLEESI label",
  pkDetails:{human:{status:"reported",halfLifeText:"2.7 ч (диапазон 1.9–4.0 ч)",route:"SC, VYLEESI",tmax:"~1 ч (0.5–1 ч)",bioavailability:"~100%",volumeDistribution:"25.0 ± 5.8 л",proteinBinding:"21%",clearance:"6.5 ± 1.0 л/ч",excretion:"64.8% радиоактивности в моче; 22.8% в кале",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f1d0c1b5-2f39-4bad-a6a4-0066e3ad5dcf",graphEligible:true},nonclinical:[]}},
 d11:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=GHK-Cu+pharmacokinetics+human",sourceLabel:"PubMed literature search",pkDetails:{human:{status:"not_established",halfLifeText:"Валидированный человеческий t½ комплекса GHK-Cu не установлен."},nonclinical:[],evidenceNote:"Наружный GHK, косметические формы и комплекс GHK-Cu не взаимозаменяемы по PK."}},
 d12:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=epitalon+pharmacokinetics",sourceLabel:"PubMed literature search",pkDetails:{human:{status:"not_established",halfLifeText:"Надёжный количественный человеческий t½ не установлен."},nonclinical:[]}},
 d13:{halfLifeHours:2,pkEvidence:"human_study",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10027483/",sourceLabel:"Human PK crossover study, PubMed",pkDetails:{human:{status:"reported",halfLifeText:"Около 2 ч; первичное исследование указывает <3 ч",route:"SC; три лекарственные формы",population:"Здоровые добровольцы",tmax:"1–2 ч",volumeDistribution:"VZ/F 30–40 л",accumulation:"Накопление после повторного введения не отмечено",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10027483/",sourceLabel:"Human PK crossover study; review estimate ~2 h",graphEligible:true,note:"Это приближённая оценка около 2 ч из клинического обзора; первичное сравнение форм сообщает терминальный t½ менее 3 ч. Не переносить на модифицированные/PEG-формы."},nonclinical:[]}},
 d14:{halfLifeHours:11/60,pkEvidence:"label",absorptionLagHours:0.15,sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75",sourceLabel:"DailyMed EGRIFTA WR label",pkDetails:{human:{status:"reported",halfLifeText:"11 мин (0.183 ч)",route:"SC; EGRIFTA WR, formulation 11.6 мг/флакон",population:"Здоровые взрослые после однократного введения",tmax:"0.15 ч",bioavailability:"<4% для исходной EGRIFTA 1 мг/флакон",volumeDistribution:"4.8 ± 1.9 л/кг для EGRIFTA WR",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75",graphEligible:true,note:"Разные формуляции EGRIFTA и EGRIFTA WR описываются отдельно."},nonclinical:[]}},
 d15:{halfLifeHours:11.5/60,pkEvidence:"human_study",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",sourceLabel:"Review of human PK studies",pkDetails:{human:{status:"reported",halfLifeText:"11–12 мин после SC (в модели используется середина 11.5 мин)",route:"SC",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",graphEligible:true,note:"Диапазон из обзора человеческих исследований; не путать с периодом полувыведения гормона роста."},nonclinical:[]}},
 d16:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/7957536/",sourceLabel:"Hexarelin human pharmacology study, PubMed",
  pkDetails:{human:{status:"not_established",halfLifeText:"Плазменный t½ самого Hexarelin не установлен в доступных PK-данных.",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/7957536/",note:"Часто цитируемые ~55 мин относятся к спаду GH-ответа после Hexarelin, а не к исчезновению самого пептида из плазмы."},nonclinical:[]}},
 d17:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен для отдельного Mod GRF 1-29 / no-DAC варианта."},nonclinical:[]}},
 d18:{halfLifeHours:120,pkEvidence:"label",sourceUrl:"https://www.ema.europa.eu/en/documents/product-information/mounjaro-epar-product-information_en.pdf",sourceLabel:"EMA Mounjaro product information",pkDetails:{human:{status:"reported",halfLifeText:"~5 дней (120 ч)",route:"SC",tmax:"8–72 ч",bioavailability:"~80%",volumeDistribution:"~10.3 л",proteinBinding:"~99% к альбумину",clearance:"~0.06 л/ч",sourceUrl:"https://www.ema.europa.eu/en/documents/product-information/mounjaro-epar-product-information_en.pdf",graphEligible:true},nonclinical:[]}},
 d19:{halfLifeHours:144,pkEvidence:"human_study",sourceUrl:"https://www.nejm.org/doi/full/10.1056/NEJMoa2301972",sourceLabel:"NEJM Phase 2 publication, human PK reference",pkDetails:{human:{status:"reported",halfLifeText:"~6 дней (около 144 ч)",route:"SC; исследуемое соединение",population:"Клиническая программа фаз 1b/2",sourceUrl:"https://www.nejm.org/doi/full/10.1056/NEJMoa2301972",graphEligible:true,note:"Исследуемое соединение, не утверждённая инструкция; параметры могут обновляться по мере развития программы."},nonclinical:[]}},
 d20:{halfLifeHours:168,pkEvidence:"label",sourceUrl:"https://www.ema.europa.eu/en/documents/product-information/wegovy-epar-product-information_en.pdf",sourceLabel:"EMA Wegovy product information",pkDetails:{human:{status:"reported",halfLifeText:"~1 неделя (168 ч)",route:"SC; пероральная форма имеет другой профиль",volumeDistribution:"~12.5 л",proteinBinding:">99%",clearance:"~0.05 л/ч",excretion:"Около 3% абсорбированной дозы выводится с мочой неизменённой",sourceUrl:"https://www.ema.europa.eu/en/documents/product-information/wegovy-epar-product-information_en.pdf",graphEligible:true,note:"После последней дозы 2.4 мг может присутствовать в циркуляции около 7 недель."},nonclinical:[]}},
 d21:{halfLifeHours:null,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e89d6458-428c-4256-97a3-f1fa851293c1",sourceLabel:"DailyMed testosterone enanthate label (2026)",
  pkDetails:{human:{status:"not_established",halfLifeText:"Единый терминальный t½ масляного depot-эфира в инструкции не указан.",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e89d6458-428c-4256-97a3-f1fa851293c1",note:"Инструкция описывает медленное всасывание энантата из масляного депо. Указанный в старом тексте разброс 10–100 мин относится к свободному тестостерону в плазме, а не к терминальному t½ инъекционного testosterone enanthate."},nonclinical:[]}},
 d28:{halfLifeHours:1.03,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0365ebf8-0cb6-49ce-bfde-707d42b9ab00",sourceLabel:"DailyMed injectable calcitonin label",pkDetails:{human:{status:"reported",halfLifeText:"58 мин IM; 59–64 мин SC",route:"IM / SC; injectable calcitonin salmon",tmax:"~23 мин после SC",bioavailability:"66% IM; 71% SC",volumeDistribution:"0.15–0.3 л/кг",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0365ebf8-0cb6-49ce-bfde-707d42b9ab00",note:"Для упрощённой модели используется ~62 мин; route-specific значения показаны отдельно.",graphEligible:true},nonclinical:[]}},
 d29:{halfLifeHours:13/60,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3",sourceLabel:"DailyMed glucagon injection label",
  pkDetails:{human:{status:"reported",halfLifeText:"8–18 мин (в модели графика используется середина диапазона ~13 мин)",route:"IV / IM / SC; конкретная форма зависит от инструкции",population:"Взрослые добровольцы",volumeDistribution:"~0.25 л/кг",clearance:"~13.5 мл/мин/кг",metabolism:"Разрушается в печени, почках и плазме",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3",graphEligible:true,note:"Официальная инструкция сообщает диапазон 8–18 мин. Число для упрощённого графика — только середина диапазона, не индивидуальное значение."},nonclinical:[]}},
 d30:{halfLifeHours:59,pkEvidence:"label",pkDetails:{human:{status:"reported",halfLifeText:"~59 ч",route:"Oral",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/212018s011lbl.pdf",graphEligible:true},nonclinical:[]}},
 d31:{halfLifeHours:33.5,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/downloadpdffile.cfm?setId=af9a96cf-1cd7-8ace-e053-2a95a90a18cc",sourceLabel:"TRUSELTIQ prescribing information (historical US label)",pkDetails:{human:{status:"reported",halfLifeText:"33.5 ч (steady state)",route:"Oral",volumeDistribution:"1600 л (apparent, steady state)",proteinBinding:"96.8%",clearance:"33.1 л/ч (CL/F)",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/downloadpdffile.cfm?setId=af9a96cf-1cd7-8ace-e053-2a95a90a18cc",graphEligible:true,note:"Историческая инструкция infigratinib (Truseltiq). Продукт больше не продаётся в США; KK8398 — кодовый алиас того же действующего вещества, а не новый препарат."},nonclinical:[]}},
 d32:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Публичный валидированный количественный человеческий t½ не найден."},nonclinical:[]}},
 d33:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Публичный валидированный количественный человеческий t½ не найден."},nonclinical:[]}},
 d34:{halfLifeHours:4,pkEvidence:"human_study",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC11060137/",sourceLabel:"Phase I human study, KIN-3248",
  pkDetails:{human:{status:"reported",halfLifeText:"~4 ч (geometric mean at steady state)",route:"Oral",population:"Phase I; patients with advanced FGFR2/3-driven solid tumours",tmax:"~2–4 ч",clearance:"CL/F 23.3–32.1 л/ч",volumeDistribution:"Vz/F 135–200 л",accumulation:"Не наблюдалось в первых двух циклах",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC11060137/",sourceLabel:"Phase I KIN-3248 publication",graphEligible:true,note:"Показатель steady state в раннем клиническом исследовании; экспериментальный онкологический препарат, не инструкция к самостоятельному применению."},nonclinical:[]}},
 d35:{halfLifeHours:null,pkEvidence:"preclinical",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/42258344/",sourceLabel:"KNT-0919 discovery / preclinical paper, 2026",
  pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен: опубликованная работа сообщает клеточную активность и доклиническую оптимизацию, не человеческую PK."},nonclinical:[],evidenceNote:"Не переносить клеточные IC50 и время связывания с FGFR на плазменный период полувыведения."}},
 d36:{halfLifeHours:null,pkEvidence:"preclinical",sourceUrl:"https://cdn.clinicaltrials.gov/large-docs/46/NCT07007546/Prot_000.pdf",sourceLabel:"ABSK061 sponsor protocol — nonclinical PK",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий терминальный t½ не опубликован в доступном источнике."},nonclinical:[
   {species:"Rat",route:"Oral",halfLifeText:"1.2 ч"},
   {species:"Dog",route:"Oral",halfLifeText:"0.9 ч"}],
   evidenceNote:"Значения 1.2 ч (крысы) и 0.9 ч (собаки) — доклинические; не являются человеческой PK и не включаются в человеческий график."}},
 d38:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Публичный валидированный количественный человеческий t½ не найден."},nonclinical:[]}},
 d39:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://www.fda.gov/media/193773/download",sourceLabel:"FDA PCAC review, July 2026",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ не установлен; FDA не выявило клинических исследований или human exposure data по MOTS-c.",sourceUrl:"https://www.fda.gov/media/193773/download"},nonclinical:[],evidenceNote:"FDA не выявило in-vivo PK исследований даже у животных; in-vitro hydrolysis in human whole blood за 15–60 минут не является человеческим плазменным t½."}},
 d40:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://www.fda.gov/media/193773/download",sourceLabel:"FDA PCAC review, July 2026",pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен; FDA не обнаружило клинических исследований или human exposure data для KPV ни по одному пути.",sourceUrl:"https://www.fda.gov/media/193773/download"},nonclinical:[]}},
 d41:{halfLifeHours:null,pkEvidence:"preclinical",sourceUrl:"https://www.fda.gov/media/183891/download",sourceLabel:"FDA PCAC review, Dec 2024",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ не установлен; FDA не выявило клинических PK/PD исследований AOD-9604.",sourceUrl:"https://www.fda.gov/media/183891/download"},nonclinical:[
   {species:"Pig",route:"IV",halfLifeText:"~3 мин"}],
   evidenceNote:"FDA также описывает исчезновение AOD-9604 из human serum in vitro за 1 ч вследствие гидролиза; это лабораторное наблюдение, не человеческий плазменный t½."}},
 d46:{halfLifeHours:15.4,pkEvidence:"label",pkDetails:{human:{status:"reported",halfLifeText:"15.4 ч",route:"Oral",sourceUrl:"https://www.incytemi.com/document/Product%20Resources/Pemigatinib%20CCA%20Prescribing%20Information%20%28March%202026%29.pdf",graphEligible:true},nonclinical:[]}},
 d47:{halfLifeHours:2.9,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0b1332a1-0581-4707-9bf6-1eccfa39bef4",sourceLabel:"DailyMed LYTGOBI label",pkDetails:{human:{status:"reported",halfLifeText:"2.9 ч",route:"Oral",tmax:"Median 2 ч (1.2–23 ч)",volumeDistribution:"66 л",proteinBinding:"95%",clearance:"20 л/ч",excretion:"91% с калом; 9% с мочой",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0b1332a1-0581-4707-9bf6-1eccfa39bef4",graphEligible:true},nonclinical:[]}}
};
function setBuiltinPK(id,update){const item=DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).find(x=>x.id===id);if(item)Object.assign(item,update);}
Object.keys(PK_UPDATES).forEach(id=>setBuiltinPK(id,PK_UPDATES[id]));

DEFAULT_COMPOUNDS.push(
 {id:"d48",name:"Elamipretide (SS-31)",catalogType:"peptide",catalogStatus:"approved",
  regulatoryStatus:"FORZINITY получил ускоренное одобрение FDA 19.09.2025 только для улучшения мышечной силы у взрослых и детей с синдромом Барта массой не менее 30 кг. Одобрение не означает универсальное одобрение SS-31 для иных показаний или продуктов.",
  aliases:["SS-31","MTP-131","elamipretide","Эламипретид","Forzinity"],target:"Митохондриальный кардиолипин внутренней мембраны",
  mechanism:"Митохондриальный кардиолипин-связывающий пептид",route:"subcutaneous",unit:"мг",halfLifeHours:2.8,pkEvidence:"label",trackable:true,
  sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=146bf34c-76f2-48db-ac07-fb29cce2cd75",sourceLabel:"DailyMed FORZINITY label",
  pkDetails:{human:{status:"reported",halfLifeText:"2.8 ± 0.3 ч (steady state; n=5)",route:"SC; FORZINITY (elamipretide hydrochloride)",population:"PK после 40 мг SC ежедневно 7 дней; FDA NDA review",tmax:"0.5–1 ч",bioavailability:"~92%",volumeDistribution:"~0.5 л/кг",proteinBinding:"~39%",clearance:"~100–110 мл/ч/кг",accumulation:"Минимальное; AUC accumulation ratio 1.03 ± 0.08",metabolism:"C-концевое расщепление с образованием M1 и M2; метаболиты неактивны",excretion:"Почти 100% однократной дозы обнаружено в моче как исходное вещество или метаболиты",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/nda/2025/215244Orig1s000IntegratedR.pdf",sourceLabel:"FDA Integrated Review NDA 215244",graphEligible:true,note:"2.8 ± 0.3 ч получено в небольшом PK-наборе n=5; значение относится к изученной SC формуляции FORZINITY, не к любому продукту с названием SS-31."},nonclinical:[]}},
 {id:"d49",name:"CJC-1295 (с DAC)",catalogType:"peptide",catalogStatus:"research",regulatoryStatus:"Длиннодействующий исследовательский аналог GHRH; не одобрен как универсальный препарат. Данные не переносятся на CJC-1295 без DAC / Mod GRF 1-29.",
  aliases:["CJC-1295 DAC","CJC with DAC","long-acting GHRH analog"],target:"GHRH receptor",mechanism:"Длиннодействующий аналог GHRH с Drug Affinity Complex (DAC)",route:"subcutaneous",unit:"мкг",halfLifeHours:166.8,pkEvidence:"human_study",trackable:true,sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/16352683/",sourceLabel:"Teichman et al. 2006, PubMed",
  pkDetails:{human:{status:"reported",halfLifeText:"5.8–8.1 суток (139.2–194.4 ч; для модели середина 6.95 суток)",route:"SC",population:"Здоровые взрослые добровольцы 21–61 года",tmax:"1–1.5 ч",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/16352683/",graphEligible:true,note:"Опубликованный диапазон из клинического исследования; модель использует середину диапазона только как репрезентативную константу. Не путать с no-DAC."},nonclinical:[]}},
 {id:"d50",name:"Humanin",catalogType:"peptide",catalogStatus:"research",regulatoryStatus:"Исследовательский митохондриально-производный пептид; не одобрен как лекарство.",
  aliases:["HN","mitochondrial-derived peptide","MDP"],target:"Исследуемые цитопротективные и митохондриальные сигнальные пути",mechanism:"Митохондриально-производный сигнальный пептид",route:"other",unit:"мкг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=humanin+human+pharmacokinetics",sourceLabel:"PubMed literature search",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ Humanin не установлен; контролируемых клинических исследований экзогенного Humanin не выявлено."},nonclinical:[
   {species:"Wild-type mouse; HNG analog",route:"IP",halfLifeText:"~30 мин"},
   {species:"Rat; HNG analog",route:"IP",halfLifeText:">4 ч"}],
   evidenceNote:"Эти животные значения относятся к аналогу HNG (S14G humanin), а не к исходному Humanin; не переносить на человека или исходный пептид."}},
 {id:"d51",name:"Kisspeptin-10",catalogType:"peptide",catalogStatus:"research",regulatoryStatus:"Исследовательский пептид; клиническое исследование человеческой PK не является одобрением препарата.",
  aliases:["KISS1","KP-10","метастин (fragment)"],target:"KISS1R / GPR54",mechanism:"Агонист рецептора kisspeptin",route:"other",unit:"мкг",halfLifeHours:3.8/60,pkEvidence:"human_study",trackable:false,sourceUrl:"https://www.fda.gov/media/183017/download",sourceLabel:"FDA PCAC 2024 review",
  pkDetails:{human:{status:"partial",halfLifeText:"3.8 ± 0.3 мин после IV-инфузии у здоровых мужчин",route:"IV; после SC peak levels ниже, но абсолютная SC биодоступность не сообщена",sourceUrl:"https://www.fda.gov/media/183017/download",note:"Для SC/IM путь-специфичная PK не подтверждена; карточка не включена в график и журнал введений."},nonclinical:[{species:"Rat",route:"IV",halfLifeText:"<1 мин"}]}},
 {id:"d52",name:"Cibinetide (ARA-290)",catalogType:"peptide",catalogStatus:"clinical",regulatoryStatus:"Исследуемый пептидный аналог; не является одобренным лекарством для самостоятельного использования.",
  aliases:["ARA-290","Cibinetide"],target:"Innate repair receptor (IRR)",mechanism:"Исследуемый пептидный аналог эритропоэтина, направленный на тканевую защиту",route:"other",unit:"мкг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=ARA-290+cibinetide+pharmacokinetics",sourceLabel:"PubMed literature search",
  pkDetails:{human:{status:"not_established",halfLifeText:"Подтверждённый численный человеческий t½ не установлен.",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC4365069/",note:"В статье 2015 года приводится ссылка на ранее выполненный анализ у здоровых добровольцев с оценкой около 20 мин, но первичный источник PK не индексируется; обзор 2026 года отмечает, что эта цифра не имеет проверяемого опубликованного human PK источника и отказывается её считать установленной."},nonclinical:[]}}
,

 {id:"d53",name:"Thymosin beta-4 (full-length)",catalogType:"peptide",catalogStatus:"clinical",
  regulatoryStatus:"Полноразмерный Tβ4 исследовался в клинических программах; исследование PK не означает одобрение препарата. Не тождественен фрагменту LKKTETQ, который продаётся как TB-500.",
  aliases:["Tβ4","TB4","Thymosin β4","Thymosin beta-4 full length"],target:"Актин-связывающие и тканевые репаративные сигнальные пути",
  mechanism:"Эндогенный 43-аминокислотный пептид; многочисленные предполагаемые эффекты исследуются",
  route:"IV",unit:"мг",halfLifeHours:null,pkEvidence:"human_study",trackable:false,
  sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC8419156/",sourceLabel:"Phase I human PK study, NL005",
  pkDetails:{human:{status:"reported_range",halfLifeText:"0.5–2.08 ч в зависимости от дозы; диапазон после однократного IV введения в исследовании NL005",route:"IV; recombinant human thymosin β4 (NL005)",population:"Phase I; 54 здоровых добровольца, single-dose cohorts 0.25–25 μg/kg",tmax:"3–15 мин",volumeDistribution:"Vz 119.9–490.5 мл/кг в single-dose cohorts",clearance:"CLss 155–188 мл/ч/кг в single-dose cohorts",accumulation:"При повторном введении в течение 10 дней явного накопления не отмечено",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC8419156/",sourceLabel:"Phase I human PK study, full text",note:"Данные относятся к рекомбинантному полноразмерному Tβ4 NL005 при IV введении. Диапазон выраженно зависит от дозы; единственное значение для графика не выбирается. Это не PK TB-500/LKKTETQ."},nonclinical:[]}},
 {id:"d54",name:"Cagrilintide",catalogType:"peptide",catalogStatus:"clinical",
  regulatoryStatus:"Длительно действующий аналог амилина в клинической разработке; не считать одобренным препаратом во всех странах. PK относится к изученным SC-формам.",
  aliases:["Cagrilintide","Cagri","NN9838"],target:"Рецептор кальцитонина и AMY1/AMY2/AMY3",
  mechanism:"Длительно действующий агонист рецепторов амилина",
  route:"subcutaneous",unit:"мг",halfLifeHours:180,pkEvidence:"human_study",trackable:true,
  sourceUrl:"https://link.springer.com/article/10.1007/s40262-026-01654-0",sourceLabel:"2026 clinical PK review",
  pkDetails:{human:{status:"reported",halfLifeText:"≈180 ч (≈7.5 суток); в обзоре клинических исследований приводится 184 ± 7.4 ч",route:"SC",tmax:"Около 24 ч в ранних клинических данных",sourceUrl:"https://link.springer.com/article/10.1007/s40262-026-01654-0",sourceLabel:"Clinical pharmacokinetic review, 2026",graphEligible:true,note:"Оценка относится к исследованным клиническим формам cagrilintide. Не переносить автоматически на смесь CagriSema или иной продукт."},nonclinical:[]}},
 {id:"d55",name:"Survodutide",catalogType:"peptide",catalogStatus:"clinical",
  regulatoryStatus:"Двойной агонист GLP-1/глюкагоновых рецепторов в клинической разработке; статус и показания зависят от страны. Не является универсально одобренным лекарством.",
  aliases:["BI 456906","survodutide"],target:"GLP-1R и глюкагоновый рецептор (GCGR)",
  mechanism:"Двойной агонист GLP-1R/GCGR",
  route:"subcutaneous",unit:"мг",halfLifeHours:125,pkEvidence:"human_study",trackable:true,
  sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/43074490/",sourceLabel:"Phase I human PK study, 2026",
  pkDetails:{human:{status:"reported",halfLifeText:"118–126 ч после первой дозы; 125–130 ч на 6 мг при повторном введении",route:"SC",population:"Phase I; 30 китайских взрослых с избыточной массой тела/ожирением",tmax:"48 ч после первой дозы; 7.5–10.5 ч после повторных доз в указанных когортах",volumeDistribution:"Vz/F 9.79 и 8.07 л после первой дозы; 8.70 и 6.78 л на steady state",clearance:"CL/F 0.957 и 0.739 мл/мин после первой дозы; 0.803 и 0.601 мл/мин на steady state",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/43074490/",sourceLabel:"Qian et al., Diabetes Obesity and Metabolism, first published 23 Nov 2026",graphEligible:true,note:"Для упрощённой модели используется около 125 ч. Значения различаются между первой дозой и steady state, группами BMI и исследовательскими условиями."},nonclinical:[]}},
 {id:"d56",name:"Mazdutide",catalogType:"peptide",catalogStatus:"clinical",
  regulatoryStatus:"Двойной агонист GLP-1/глюкагоновых рецепторов; регуляторный статус зависит от страны и конкретного показания. Карточка описывает клинические PK-исследования, а не назначение.",
  aliases:["IBI362","LY3305677","mazdutide"],target:"GLP-1R и глюкагоновый рецептор (GCGR)",
  mechanism:"Двойной агонист GLP-1R/GCGR",
  route:"subcutaneous",unit:"мг",halfLifeHours:192,pkEvidence:"human_study",trackable:true,
  sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/",sourceLabel:"Phase I human study, 2025",
  pkDetails:{human:{status:"reported",halfLifeText:"Около 8 суток (≈192 ч) в исследовании 16 мг SC",route:"SC",population:"Phase I; 32 взрослых с избыточной массой тела/ожирением, PK-анализ у 21 участника",tmax:"В раннем исследовании медиана около 72 ч; зависит от дозы/этапа",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/",sourceLabel:"High-dose Phase I human study, 2025",graphEligible:true,note:"Оценка ~8 суток относится к режиму 16 мг в отдельном исследовании. В более раннем исследовании после первой дозы сообщался широкий диапазон 7.3–44.8 суток; это указывает на существенную вариабельность PK."},nonclinical:[]}}

);
const ARCHIVED_CATALOG_IDS = new Set(["d21"]);
const FEATURED_CATALOG_IDS = new Set([
 "d1","d2","d3","d4","d6","d7","d8","d9","d10","d11","d13","d14","d15","d16","d18","d19","d20",
 "d39","d40","d41","d42","d43","d44","d45","d48","d49","d50","d51","d52","d53","d54","d55","d56"
]);
DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(item=>{
 item.lastVerified=PK_VERIFIED_ON;
 item.catalogVisible=!ARCHIVED_CATALOG_IDS.has(item.id);
 item.catalogFeatured=FEATURED_CATALOG_IDS.has(item.id);
 if(!item.pkDetails){
  const source=item.sourceUrl||"";
  const known=["label","human_study"].includes(item.pkEvidence)&&Number(item.halfLifeHours)>0&&/^https:\/\//.test(source);
  item.pkDetails={human:known?{status:"reported",halfLifeText:"~"+item.halfLifeHours+" ч",route:item.route,sourceUrl:source,graphEligible:true,note:"Дополнительные параметры требуют сверки с первичным источником."}:{status:"not_established",halfLifeText:"Проверенное численное человеческое t½ не внесено."},nonclinical:[]};
 }
 item.doseDefault=false;
 ["typicalDose","frequency","cycle","stackWith","reconstitution","storage","pros","cons","notes"].forEach(k=>delete item[k]);
});
function cloneCatalogRecord(record){return record==null?record:JSON.parse(JSON.stringify(record));}
function mergeCatalogDefaults(saved){
 const source=Array.isArray(saved)?saved.filter(p=>p&&typeof p.id==="string"):[];
 const byId=new Map(source.map(p=>[p.id,p]));
 const keys=["name","catalogType","catalogStatus","catalogVisible","catalogFeatured","regulatoryStatus","aliases","target","mechanism","route","unit","halfLifeHours","pkEvidence","pkDetails","absorptionLagHours","trackable","sourceUrl","sourceLabel","sources","lastVerified","doseDefault"];
 DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(def=>{
  const old=byId.get(def.id);
  if(!old){byId.set(def.id,cloneCatalogRecord(def));return;}
  if(old.isCustom)return;
  keys.forEach(k=>{if(Object.prototype.hasOwnProperty.call(def,k))old[k]=cloneCatalogRecord(def[k]);else delete old[k];});
  old.doseDefault=false;
  ["typicalDose","frequency","cycle","stackWith","reconstitution","storage","pros","cons","notes"].forEach(k=>delete old[k]);
 });
 return [...byId.values()];
}
function hasValidatedHumanPK(item){
 const h=item&&item.pkDetails&&item.pkDetails.human,source=h&&(h.sourceUrl||item.sourceUrl);
 return !!item&&!!h&&h.graphEligible===true&&["label","human_study"].includes(item.pkEvidence)&&Number(item.halfLifeHours)>0&&/^https:\/\//.test(source||"");
}

global.PT_CATALOG = {
  DEFAULT_PEPTIDES,
  DEFAULT_COMPOUNDS,
  LEGACY_CATALOG_META,
  PK_VERIFIED_ON,
  mergeCatalogDefaults,
  hasValidatedHumanPK
};
})(window);
