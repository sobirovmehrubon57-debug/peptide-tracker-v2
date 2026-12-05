(function (global) {
'use strict';
/* ================= Стартовый справочник =================
   Значения типичные, ориентировочные; t1/2 — приблизительные. */
const DEFAULT_PEPTIDES = [
 {id:'d1',  name:'BPC-157', halfLifeHours:4, unit:'мкг', isCustom:false, regulatoryStatus:'США: BPC-157 не одобрен FDA как лекарственный препарат. С 30.10.2026 политика HHS по 503A предусматривает временное enforcement discretion только для BPC-157 acetate и только при выполнении всех условий политики; в Appendix B указаны SC, IM, oral и topical формы. Это не FDA approval, не включение в окончательный 503A bulks list и не подтверждение эффективности; свободная форма, иные соли и продукты без требуемого CoA не следует считать автоматически охваченными.',
  pros:['Ускоряет заживление связок, мышц и ЖКТ','Противовоспалительный эффект','Обычно хорошо переносится'],
  cons:['Доказательная база — в основном на животных','Реакция в месте укола, редко головная боль','Долгосрочная безопасность не изучена'],
  notes:'Раствор в воде для инъекций, хранить в холодильнике. Не смешивать в одном шприце с другими пептидами.'},
 {id:'d2',  name:'TB-500', halfLifeHours:20, unit:'мг', isCustom:false, regulatoryStatus:'США: TB-500 — семиаминокислотный фрагмент thymosin beta-4 (LKKTETQ), не полноразмерный TB-4. С 30.10.2026 политика HHS по 503A предусматривает временное enforcement discretion только для TB-500 acetate в SC/IM инъекционных формах при выполнении всех условий политики и требований к CoA. Это не FDA approval, не окончательное включение в 503A bulks list и не доказательство клинической эффективности; другие формы/соли и коммерческие продукты автоматически не охватываются.',
  pros:['Ускоряет заживление тканей','Уменьшает спайки и воспаление'],
  cons:['Эффект развивается неделями','Редко головокружение и усталость','Мало данных по безопасности'],
  notes:'Курс обычно 4–6 недель с последующим перерывом.'},
 {id:'d3',  name:'CJC-1295 (без DAC)', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'unverified', pkDetails:{human:{status:'not_established',halfLifeText:'Человеческий t½ для CJC-1295 без DAC не установлен; данные формы с DAC неприменимы.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: CJC-1295 не является одобренным FDA лекарственным препаратом. FDA описывает потенциальные риски иммуногенности и примесей, а также сообщения о серьёзных реакциях, включая учащение пульса и системную вазодилатацию. FDA compounding-list review не является одобрением препарата; статус формы без DAC и других форм нельзя смешивать.',
  pros:['Стимулирует собственный гормон роста','Улучшает сон и восстановление'],
  cons:['Покраснение и раздражение в месте укола','Головная боль, приливы','Может влиять на уровень глюкозы'],
  notes:'Не путать с CJC-1295 DAC (t1/2 ~168 ч) — это другая версия молекулы.'},
 {id:'d4',  name:'Ipamorelin', halfLifeHours:2, unit:'мкг', isCustom:false, pkEvidence:'human_study', pkDetails:{human:{status:'reported',halfLifeText:'Терминальный t½ около 2 ч (15-минутная IV-инфузия у здоровых мужчин).',sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/10496658/',confidence:'moderate',confidenceLabel:'Умеренный: опубликованное исследование у здоровых мужчин',route:'Внутривенная инфузия за 15 минут',population:'Здоровые мужчины; 5 уровней инфузии; 8 участников на уровень',note:'PK/PD исследование относится к IV-инфузии; не переносить на подкожное или интраназальное введение.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: ipamorelin acetate не является одобренным FDA лекарственным препаратом; субстанция находится в категории 2 для компаундирования по политике 503B из-за потенциальных рисков иммуногенности, агрегации и примесей. FDA также указывает на серьёзные события в исследовании внутривенного применения для моторики ЖКТ. Эти сведения относятся к указанной субстанции/контексту и не доказывают одинаковый риск всех форм.',
  pros:['Мягкий стимулятор ГР','Почти не повышает кортизол и пролактин','Хорошо переносится'],
  cons:['Головная боль, вялость','Иногда лёгкий голод','Долгосрочные данные ограничены'],
  notes:'Часто комбинируют с Mod GRF 1-29 (так называемый «пентапептидный стек»).' },
 {id:'d5',  name:'GHRP-2', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'unverified', pkDetails:{human:{status:'not_established',halfLifeText:'Человеческий терминальный t½ GHRP-2 не установлен по проверенным источникам.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: GHRP-2 для инъекционного и назального применения включён FDA в категорию 2 по политике 503B для компаундирования из-за потенциальных рисков иммуногенности и примесей; FDA также описывает сообщения о серьёзных событиях, причинная связь которых не установлена. Категория 2 — не маркетинговое одобрение и не универсальный запрет. Статус в других странах проверяется отдельно.',
  pros:['Мощный выброс гормона роста','Работает в небольших дозах'],
  cons:['Сильный голод','Повышает кортизол и пролактин','Тахикардия и приливы при больших дозах'],
  notes:'Действует быстро, принимать за 30–40 минут до еды.'},
 {id:'d6',  name:'GHRP-6', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'human_study', pkDetails:{human:{status:'reported',halfLifeText:'Терминальный t½ 2.5 ± 1.1 ч после однократного IV болюса (n=9).',sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/23099431/',confidence:'moderate',confidenceLabel:'Умеренный: небольшое опубликованное исследование у людей',route:'Однократный внутривенный болюс',population:'9 здоровых мужчин; исследование фазы I',note:'Диспозиция лучше описывалась двухэкспоненциальной моделью; однокамерная модель концентрации не обоснована, результаты нельзя переносить на другие пути введения.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: GHRP-6 включён FDA в категорию 2 по политике 503B для компаундирования. FDA указывает на потенциальную иммуногенность, примеси и ограниченность данных; среди сигналов безопасности отмечены возможные изменения кортизола и глюкозного обмена. Категория 2 не означает одобрение препарата или общий запрет вещества.',
  pros:['Выраженный выброс ГР','Стимулирует аппетит — плюс для набора массы'],
  cons:['Сильный голод','Задержка воды','Сонливость после введения'],
  notes:'Аналог GHRP-2 с более выраженным влиянием на аппетит.'},
 {id:'d7',  name:'Semax', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'unverified', pkDetails:{human:{status:'not_established',halfLifeText:'FDA не выявило исследований человеческой фармакокинетики Semax free base или acetate ни для одного пути введения.',sourceUrl:'https://www.fda.gov/media/193348/download#page=38',route:'Путь введения не установлен',population:'Публичные данные, рассмотренные FDA в 2026 году',note:'Человеческий t½ не установлен; не использовать неподтверждённое число для модели.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: Semax free base включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только при соблюдении всех условий и для intranasal use. Это не одобрение FDA, не окончательное включение в 503A bulks list и не подтверждение эффективности. Не переносить это положение на другие соли, пути введения или продукты; регистрацию и показания в РФ и других странах проверять отдельно по национальным реестрам.',
  pros:['Улучшает концентрацию и память','Нейропротекция','Отпускается в РФ без рецепта'],
  cons:['Раздражение слизистой носа','Бессонница при позднем приёме','Долгосрочные данные ограничены'],
  notes:'Интраназальный раствор; дозу обычно считают в каплях или единицах препарата.'},
 {id:'d8',  name:'Selank', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'unverified', pkDetails:{human:{status:'not_established',halfLifeText:'Человеческий t½ Selank не установлен; цифра 5–5.5 минут в некоторых инструкциях описывает снижение концентрации, а не измеренный t½.',sourceUrl:'https://www.rlsnet.ru/drugs/selank-36612',route:'Интраназальная форма; человеческий PK не установлен',population:'Нет проверенного исследования человеческой PK',note:'Не подменять терминальный период полувыведения временем снижения концентрации или длительностью субъективного эффекта.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Противотревожный эффект без седации','Поддерживает настроение и когнитивные функции'],
  cons:['Раздражение слизистой','Индивидуальная реакция','Мало долгосрочных данных'],
  notes:'Аналог туфтелина; эффект — быстро, но недолгий.'},
 {id:'d9',  name:'Melanotan II', halfLifeHours:2, unit:'мкг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Загар без активного солнца','Снижение аппетита'],
  cons:['Тошнота и рвота в начале курса','Спонтанные эрекции','Рост родинок и риск меланомы при долгом применении'],
  notes:'Начинать с малых доз. Обязателен контроль родинок у дерматолога.'},
 {id:'d10', name:'PT-141', halfLifeHours:null, unit:'мкг', isCustom:false, regulatoryStatus:'В США бремеланотид зарегистрирован как Vyleesi для узкого показания: приобретённое генерализованное гипоактивное расстройство сексуального желания у женщин до менопаузы. Это не одобрение для мужчин, повышения сексуальной производительности, назальных форм или любых продуктов под маркировкой PT-141. Статус и показания необходимо отдельно проверять по реестру каждой страны.',
  pros:['Клинические данные и регистрация относятся к конкретному препарату Vyleesi и строго определённой популяции'],
  cons:['Тошнота, приливы, головная боль и рвота; возможно временное повышение артериального давления и снижение частоты пульса','Не показан мужчинам и для повышения сексуальной производительности','Другие формы и продукты не эквивалентны зарегистрированному препарату'],
  notes:'PT-141 — исследовательское/обиходное обозначение бремеланотида. В США зарегистрирован конкретный препарат Vyleesi для ограниченного показания; не переносить его статус на назальные формы и продукты неизвестного происхождения.'},
 {id:'d11', name:'GHK-Cu', halfLifeHours:0.2, unit:'мкг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Регенерация кожи и волос','Противовоспалительный и антиоксидантный эффект'],
  cons:['Раздражение кожи при наружном применении','Данные по инъекциям ограничены','Избыток меди нежелателен'],
  notes:'Чаще применяется наружно в кремах и сыворотках.'},
 {id:'d12', name:'Epitalon', halfLifeHours:null, unit:'мкг', isCustom:false, pkEvidence:'unverified', pkDetails:{human:{status:'not_established',halfLifeText:'FDA не выявило человеческих фармакокинетических данных для Epitalon free base или acetate.',sourceUrl:'https://www.fda.gov/media/193345/download#page=36',route:'Путь введения не позволяет вывести валидированный t½',population:'FDA literature review through December 2025',note:'Не использовать неподтверждённое числовое значение t½ для модели.',graphEligible:false},nonclinical:[]}, regulatoryStatus:'США: Epitalon acetate включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только в SC/IM инъекционных формах, в intermittent courses и при соблюдении всех условий политики и требований к CoA. Это не одобрение FDA, не окончательное включение в 503A bulks list и не подтверждение эффективности; другие соли, формы и режимы автоматически не охватываются.',
  pros:['Поддержка выработки мелатонина и сна','Пилотные данные об удлинении теломер'],
  cons:['Мало исследований на людях','Реакция в месте укола','Долгосрочные эффекты неизвестны'],
  notes:'Курсы обычно 2–3 раза в год.'},
 {id:'d13', name:'Thymosin Alpha-1', halfLifeHours:2, unit:'мг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Иммуномодуляция','Применяется в клиниках (препарат Задаксин)','Хорошо изучен по сравнению с другими пептидами'],
  cons:['Покраснение в месте укола','Редко гриппоподобные симптомы','Дорогостоящий'],
  notes:'В РФ продаётся под торговым наименованием «Тимоген».'},
 {id:'d14', name:'Tesamorelin', halfLifeHours:0.5, unit:'мкг', isCustom:false, regulatoryStatus:'США: tesamorelin зарегистрирован в конкретных препаратах Egrifta SV/WR для уменьшения избыточного абдоминального жира у взрослых с ВИЧ-ассоциированной липодистрофией. FDA прямо указывает, что препарат не предназначен для общего снижения веса; длительная сердечно-сосудистая безопасность не установлена. Одобрение относится к указанным продуктам, формам и показанию, а не к любому исследовательскому tesamorelin.',
  pros:['Одобрен FDA для лечения липодистрофии','Снижает висцеральный жир','Стимулирует ГР'],
  cons:['Задержка жидкости, отёки','Реакция в месте укола','Головная боль, тошнота'],
  notes:'Препарат Egrifta; применять только по назначению врача.'},
 {id:'d15', name:'Sermorelin', halfLifeHours:0.25, unit:'мкг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Мягкая стимуляция ГР','Улучшает сон и восстановление','Длительная история клинического применения'],
  cons:['Реакция в месте укола','Головная боль, приливы','Слабее прямого введения ГР'],
  notes:'На ночь, за 2–3 часа до последнего приёма пищи.'},
 {id:'d16', name:'Hexarelin', halfLifeHours:null, unit:'мкг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Один из сильнейших секретагогов','Заметный эффект от малых доз'],
  cons:['Быстро вызывает десенситизацию рецепторов','Повышает кортизол и пролактин','Учащённое сердцебиение'],
  notes:'Из-за десенситизации не подходит для постоянного применения.'},
 {id:'d17', name:'Mod GRF 1-29', halfLifeHours:0.5, unit:'мкг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Аналог GHRH, стабильнее природного гормона','Часто комбинируется с Ipamorelin'],
  cons:['Покраснение и зуд в месте укола','Головная боль','Короткий эффект — нужны частые введения'],
  notes:'Также известен как «CJC-1295 без DAC» в узком смысле.'},
 {id:'d18', name:'Tirzepatide', halfLifeHours:120, unit:'мг', isCustom:false, regulatoryStatus:'США: tirzepatide одобрен в отдельных препаратах и показаниях. Mounjaro — для улучшения гликемического контроля при сахарном диабете 2 типа (включая указанные в актуальной маркировке возрастные группы) и снижения риска крупных сердечно-сосудистых событий у определённых взрослых; Zepbound — для долгосрочного снижения/поддержания веса при ожирении или избыточном весе с сопутствующим фактором риска, а также для лечения умеренного/тяжёлого обструктивного апноэ сна у взрослых с ожирением. Нельзя переносить показания и формы между продуктами без проверки маркировки конкретной страны.',
  pros:['Снижение веса','Контроль глюкозы'],
  cons:['Тошнота','Риск панкреатита'],
  notes:'Двойной агонист GIP/GLP-1. Действует около недели, уровень накапливается курс за курсом — доза наращивается постепенно.'},
 {id:'d19', name:'Retatrutide', halfLifeHours:144, unit:'мг', isCustom:false, regulatoryStatus:'Регистрация именно этой молекулы, формы и показания не подтверждена в рамках справочника. Нельзя делать вывод об одобрении по наличию исследований или продаже исследовательских материалов; требуется проверка национального реестра конкретной страны.',
  pros:['Мощное сжигание жира'],
  cons:['Тошнота','Учащение пульса'],
  notes:'Тройной агонист GIP/GLP-1/GCG (исследуется). Эффект накопительный: уровень растёт в течение нескольких недель.'},
 {id:'d20', name:'Semaglutide', halfLifeHours:168, unit:'мг', isCustom:false, regulatoryStatus:'США: semaglutide одобрен в нескольких конкретных продуктах и формах. Ozempic (подкожная форма) имеет показания при сахарном диабете 2 типа и отдельные показания снижения сердечно-сосудистого/почечного риска; Wegovy имеет собственные показания для контроля веса и снижения сердечно-сосудистого риска, а также отдельные показания для таблетированной формы. Не считать все формы и бренды взаимозаменяемыми: показания, дозировки и пути введения определяются актуальной инструкцией конкретного продукта и страны.',
  pros:['Доказанная эффективность'],
  cons:['ЖКТ-побочки','Усталость'],
  notes:'Агонист GLP-1 (Ozempic/Wegovy). Период полувыведения около недели — равновесная концентрация достигается за 4–5 недель.'},
 {id:'d21', name:'Testosterone Enanthate', catalogType:'steroid', catalogStatus:'research', catalogVisible:true, catalogFeatured:true, aliases:['Testosterone enanthate','тестостерона энантат','тест энантат'], target:'Андрогенный рецептор (AR)', mechanism:'Эфир тестостерона; после гидролиза высвобождает тестостерон.', route:'intramuscular', halfLifeHours:null, unit:'мг', pkEvidence:'not_used', trackable:true, doseDefault:false, regulatoryStatus:'Инъекционная рецептурная форма в отдельных странах; текущие показания и доступность зависят от юрисдикции.', sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=testosterone+enanthate+human+clinical+pharmacology', sourceLabel:'PubMed — testosterone enanthate', pkDetails:{human:{status:'not_established',halfLifeText:'Не используется в PK-графике: совместимая человеческая модель для этой формы не добавлена.',graphEligible:false},nonclinical:[]},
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
 {id:'d31',name:'Infigratinib',catalogType:'small_molecule',catalogStatus:'regulatory_review',regulatoryStatus:'Для ахондроплазии: глобальное Phase III PROPEL 3 опубликовано в NEJM в 2026 году; FDA приняло NDA на oral infigratinib и предоставило Priority Review 06.10.2026, целевая дата решения PDUFA — 04.02.2027. Заявка MAA подана в EMA и находится на рассмотрении. По состоянию на 05.12.2026 одобрения для ахондроплазии ещё нет. Отдельно: прежнее ускоренное одобрение FDA для FGFR2-положительной холангиокарциномы было отозвано 16.05.2024.',aliases:['KK8398','NVP-BGJ398','BGJ398','Truseltiq','инфигратиниб'],target:'FGFR1, FGFR2, FGFR3',mechanism:'Малая молекула — ингибитор FGFR1–3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562',sourceLabel:'jRCT2031240562 Phase III record for KK8398 (infigratinib), updated 16 Oct 2026',sources:[{label:'jRCT2031240562: Japan Phase III AOBA study',url:'https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562'},{label:'NEJM: Phase 3 Trial of Oral Infigratinib in Children with Achondroplasia (PMID 42370681)',url:'https://pubmed.ncbi.nlm.nih.gov/42370681/'},{label:'BridgeBio: FDA acceptance and Priority Review of achondroplasia NDA, PDUFA 04 Feb 2027',url:'https://investor.bridgebio.com/news/news-details/2026/BridgeBio-Announces-FDA-Acceptance-and-Priority-Review-of-NDA-for-Oral-Infigratinib-for-Children-with-Achondroplasia/default.aspx'},{label:'FDA: withdrawal of accelerated approval for infigratinib in cholangiocarcinoma',url:'https://www.fda.gov/drugs/cancer-approvals/withdrawn-fda-grants-accelerated-approval-infigratinib-metastatic-cholangiocarcinoma'}]},
 {id:'d32',name:'Dabogratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR3; по данным компании, несколько программ находились в фазе II на осень 2026 года. Не одобрен как лекарство.',aliases:['TYRA-300','дабогратиниб'],target:'FGFR3 (селективный)',mechanism:'Обратимый селективный ингибитор FGFR3, в том числе разрабатываемый против отдельных резистентных вариантов',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://tyra.bio/pipeline/',sourceLabel:'Tyra Biosciences pipeline',sources:[{label:'Tyra SEC filing 2026',url:'https://www.sec.gov/Archives/edgar/data/1863127/000119312526454481/tyra-20260930.htm'}]},
 {id:'d33',name:'Vepugratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR3. FORAGER-1 (NCT05614739) остаётся фазой I; FORAGER-2 (NCT07218380) — отдельное рандомизированное исследование фазы III в комбинации с enfortumab vedotin и pembrolizumab при FGFR3-изменённом уротелиальном раке, набор открыт в 2026 году. Ни одна программа не означает одобрение препарата.',aliases:['LOXO-435','LY3866288','вепугратиниб'],target:'FGFR3 (селективный)',mechanism:'Ковалентный селективный ингибитор FGFR3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://clinicaltrials.gov/study/NCT05614739',sourceLabel:'ClinicalTrials.gov FORAGER-1',sources:[{label:'ClinicalTrials.gov FORAGER-1 Phase I',url:'https://clinicaltrials.gov/study/NCT05614739'},{label:'Lilly FORAGER-2 Phase III',url:'https://www.lillyoncologypipeline.com/molecule/fgfr3-inhibitor/clinical-trial/NCT07218380'}]},
 {id:'d34',name:'KIN-3248',catalogType:'small_molecule',catalogStatus:'research',regulatoryStatus:'Программа фазы I NCT05242822 была досрочно прекращена по коммерческим причинам; рекомендуемая фаза II доза не была установлена. Исторический исследовательский кандидат, не одобрен.',aliases:['KN-4802'],target:'FGFR1, FGFR2, FGFR3, FGFR4',mechanism:'Необратимый пероральный ингибитор FGFR1–4',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/38602417/',sourceLabel:'Phase I publication / PubMed'},
 {id:'d35',name:'KNT-0919',catalogType:'small_molecule',catalogStatus:'preclinical',regulatoryStatus:'Доклиническая молекула, описанная в публикации 2026 года; клинический статус не подтверждён. Не одобрена.',aliases:['KNT0919'],target:'FGFR2, FGFR3',mechanism:'Ковалентный ингибитор FGFR2/3; опубликованы in-vitro и животные модели',route:'other',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/42258344/',sourceLabel:'2026 preclinical publication / PubMed'},
 {id:'d36',name:'Lavengratinib',catalogType:'small_molecule',catalogStatus:'clinical',regulatoryStatus:'Исследуемый селективный ингибитор FGFR2/3 (ABSK061); фаза II при ахондроплазии, предварительные данные компании опубликованы 21.09.2026. Не одобрен.',aliases:['ABSK061','ABSK-061','лавенгратиниб'],target:'FGFR2, FGFR3',mechanism:'Пероральный селективный ингибитор FGFR2/3',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://www.abbisko.com/newsDetail/256.html',sourceLabel:'Abbisko company update (21 Sep 2026)'},
 {id:'d38',name:'BGP-31172',catalogType:'small_molecule',catalogStatus:'preclinical',regulatoryStatus:'Доклинический кандидат из научного обзора 2026 года; клиническая разработка не подтверждена.',aliases:['BGP31172'],target:'FGFR3',mechanism:'Ковалентный ингибитор FGFR3; доклинический уровень',route:'other',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:false,sourceUrl:'https://aacrjournals.org/mct/article/24/10_Supplement/B067/766516/Abstract-B067-Discovery-of-a-highly-potent-and',sourceLabel:'AACR 2025 abstract'},
 {id:'d39',name:'MOTS-c',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'США: MOTS-c acetate включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только в SC/IM инъекционных формах при соблюдении всех условий политики и требований к CoA. Это не одобрение FDA, не окончательное включение в 503A bulks list и не подтверждение клинической эффективности; другие соли, формы и продукты автоматически не охватываются.',aliases:['MOTSc'],target:'AMPK-related metabolic signaling (preclinical)',mechanism:'Исследуемый митохондриальный пептид; эффекты описаны преимущественно в доклинических моделях',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=MOTS-c+peptide',sourceLabel:'PubMed literature search'},
 {id:'d40',name:'KPV',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'США: KPV acetate включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только в topical и oral формах при соблюдении всех условий политики и требований к CoA. Это не одобрение FDA, не окончательное включение в 503A bulks list и не подтверждение клинической эффективности; свободная форма, иные соли и другие пути введения автоматически не охватываются.',aliases:['Lys-Pro-Val'],target:'Melanocortin / inflammatory signaling (preclinical)',mechanism:'Исследуемый фрагмент α-MSH; механизм и эффекты зависят от модели',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/?term=KPV+peptide',sourceLabel:'PubMed literature search'},
 {id:'d41',name:'AOD-9604',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский фрагмент гормона роста; не одобрен как лекарство FDA/EMA.',aliases:['AOD9604','hGH fragment 176-191'],target:'Исследуемые метаболические пути',mechanism:'Фрагмент hGH 176–191; клиническая эффективность не установлена',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://www.fda.gov/media/183891/download#page=105',sourceLabel:'FDA PCAC 2024 clinical effectiveness review'},
 {id:'d42',name:'LL-37',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский антимикробный пептид; не одобрен как системное лекарство.',aliases:['Cathelicidin antimicrobial peptide','CAMP'],target:'Microbial membranes / innate immune signaling',mechanism:'Эндогенный антимикробный пептид; эффекты и безопасность зависят от ткани и модели',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/34687253/',sourceLabel:'Phase IIb randomized placebo-controlled LL-37 trial (PMID 34687253)'},
 {id:'d43',name:'Follistatin-344',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский белок/пептидный вариант; клинические PK и безопасность для самостоятельного применения не установлены.',aliases:['FS344','FST-344'],target:'Myostatin / activin family',mechanism:'Связывает миостатин и активины в экспериментальных системах',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/25322757/',sourceLabel:'AAV1.CMV.FS344 Phase 1/2a gene-transfer study (PMID 25322757)'},
 {id:'d44',name:'IGF-1 LR3',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Экспериментальный аналог IGF-1; не одобрен как лекарство для самостоятельного применения.',aliases:['Long R3 IGF-1','LR3 IGF-1'],target:'IGF-1 receptor',mechanism:'Модифицированный аналог IGF-1; клиническая PK и безопасность не установлены',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/42395176/',sourceLabel:'2026 review: no human IGF-1 LR3 trials (PMID 42395176)',pkDetails:{human:{status:'not_established',halfLifeText:'Человеческий терминальный t½ не установлен; значение нативного IGF-1 или других аналогов нельзя переносить на LR3.'},nonclinical:[]}},
 {id:'d45',name:'PEG-MGF',catalogType:'peptide',catalogStatus:'research',regulatoryStatus:'Исследовательский пептидный вариант MGF; клинические PK и безопасность не установлены.',aliases:['PEG mechano growth factor','PEGylated MGF'],target:'IGF-1 / muscle repair signaling (preclinical)',mechanism:'PEG-модифицированный исследовательский вариант MGF',route:'other',unit:'мкг',halfLifeHours:null,pkEvidence:'unverified',trackable:false,sourceUrl:'https://pubmed.ncbi.nlm.nih.gov/42395176/',sourceLabel:'2026 review: no human PEG-MGF trials (PMID 42395176)'},
 {id:'d46',name:'Pemigatinib',catalogType:'small_molecule',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA/EMA для определённых взрослых пациентов с FGFR2 fusion/rearrangement-положительной холангиокарциномой; это не FGFR3-селективный препарат.',aliases:['Pemazyre','пемигатиниб','INCB054828'],target:'FGFR1, FGFR2, FGFR3',mechanism:'Пероральный ингибитор FGFR1–3 с клинически значимой активностью преимущественно по FGFR2',route:'oral',unit:'мг',halfLifeHours:15.4,pkEvidence:'label',absorptionLagHours:1.5,trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/213736s009lbl.pdf',sourceLabel:'FDA label PEMAZYRE'},
 {id:'d47',name:'Futibatinib',catalogType:'small_molecule',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA для определённых взрослых пациентов с FGFR2 fusion/rearrangement-положительной холангиокарциномой; не является FGFR3-селективным препаратом.',aliases:['Lytgobi','футибатиниб','TAS-120'],target:'FGFR1, FGFR2, FGFR3, FGFR4',mechanism:'Ковалентный необратимый ингибитор FGFR1–4',route:'oral',unit:'мг',halfLifeHours:null,pkEvidence:'not_used',trackable:true,sourceUrl:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2022/214801s000lbl.pdf',sourceLabel:'FDA label LYTGOBI'}
];
const AAS_GH_RECORDS = [
  {
    "id": "d102",
    "name": "Testosterone Cypionate",
    "catalogType": "steroid",
    "catalogStatus": "approved",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Инъекционная лекарственная форма имеет одобренные медицинские показания в отдельных странах. Американская инструкция описывает заместительную терапию при подтверждённом дефиците тестостерона; показания и доступность зависят от страны.",
    "aliases": [
      "Depo-Testosterone",
      "testosterone cypionate",
      "тестостерона ципионат",
      "тест ципионат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфир тестостерона; после гидролиза высвобождает тестостерон.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/216318Orig1s000lbl.pdf",
    "sourceLabel": "FDA label — testosterone cypionate",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Testosterone%20Cypionate"
      },
      {
        "label": "FDA — инструкция testosterone cypionate",
        "url": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/216318Orig1s000lbl.pdf"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d103",
    "name": "Testosterone Propionate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая инъекционная форма тестостерона; регистрация, наличие и утверждённые показания зависят от страны и конкретного продукта.",
    "aliases": [
      "Testoviron",
      "testosterone propionate",
      "тестостерона пропионат",
      "тест пропионат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Короткий эфир тестостерона; фармакология зависит от конкретной эфирной формы.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Testosterone%20Propionate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Testosterone%20Propionate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d73",
    "name": "Testosterone Undecanoate (injectable)",
    "catalogType": "steroid",
    "catalogStatus": "approved",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Длительно действующая инъекционная форма имеет одобренные показания для заместительной терапии в ряде стран. Не смешивать с пероральным тестостерона ундеканоатом: это отдельная лекарственная форма.",
    "aliases": [
      "Nebido",
      "Aveed",
      "Reandron",
      "testosterone undecanoate injection",
      "тестостерона ундеканоат",
      "тест ундеканоат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфир тестостерона; инъекционная депо-форма. PK этой формы не используется в журнале без отдельной проверенной модели.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Testosterone%20Undecanoate%20(injectable)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Testosterone%20Undecanoate%20(injectable)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d74",
    "name": "Nandrolone Decanoate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая рецептурная форма, применявшаяся при отдельных медицинских показаниях в некоторых странах. Текущая регистрация и доступность не универсальны.",
    "aliases": [
      "Deca-Durabolin",
      "Deca",
      "nandrolone decanoate",
      "нандролона деканоат",
      "дека"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфир нандролона; синтетический анаболический андрогенный стероид.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Nandrolone%20Decanoate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Nandrolone%20Decanoate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d75",
    "name": "Nandrolone Phenylpropionate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая инъекционная эфирная форма нандролона; современный статус и наличие зависят от страны.",
    "aliases": [
      "NPP",
      "Durabolin",
      "nandrolone phenylpropionate",
      "нандролона фенилпропионат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфир нандролона; отдельная молекулярная форма, не взаимозаменяемая по PK с деканоатом.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Nandrolone%20Phenylpropionate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Nandrolone%20Phenylpropionate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d76",
    "name": "Boldenone Undecylenate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Вещество известно прежде всего как ветеринарный препарат. Не является одобренным человеческим лекарством в США; ветеринарная регистрация не означает безопасность для человека.",
    "aliases": [
      "Equipoise",
      "Boldenone",
      "EQ",
      "болденона ундециленат",
      "болденон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; исторически используется в ветеринарных продуктах.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Boldenone%20Undecylenate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Boldenone%20Undecylenate"
      },
      {
        "label": "Zoetis — ветеринарная информация Equipoise",
        "url": "https://www.zoetisus.com/content/_assets/docs/vmips/safety-data-sheets/equipoise.pdf"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d77",
    "name": "Trenbolone Acetate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Официальные продукты с тренболоном описаны FDA как импланты для животных, выращиваемых на мясо. Одобренной человеческой лекарственной формы нет; поле пути используется только для журнала фактически внесённой пользователем записи.",
    "aliases": [
      "Finaplix",
      "trenbolone acetate",
      "тренболона ацетат",
      "трен ацетат",
      "ацетат тренболона"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид. Данные ветеринарных имплантов не доказывают безопасность или эффективность у людей.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://www.fda.gov/animal-veterinary/product-safety-information/steroid-hormone-implants-used-growth-food-producing-animals",
    "sourceLabel": "FDA — steroid hormone implants for food-producing animals",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Trenbolone%20Acetate"
      },
      {
        "label": "FDA — ветеринарные гормональные импланты",
        "url": "https://www.fda.gov/animal-veterinary/product-safety-information/steroid-hormone-implants-used-growth-food-producing-animals"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d78",
    "name": "Trenbolone Enanthate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Одобренная человеческая лекарственная форма не подтверждена. Коммерческие предложения под этим названием не следует считать свидетельством регистрации, качества или стерильности.",
    "aliases": [
      "Tren E",
      "trenbolone enanthate",
      "тренболона энантат",
      "трен энантат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Исследовательская эфирная форма тренболона; достоверные клинические сведения для человека ограничены.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Trenbolone%20Enanthate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Trenbolone%20Enanthate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d79",
    "name": "Trenbolone Hexahydrobenzylcarbonate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческое торговое наименование связано с отдельной эфирной формой тренболона. Наличие или упоминание исторического препарата не подтверждает текущую регистрацию.",
    "aliases": [
      "Parabolan",
      "Hexabolan",
      "trenbolone cyclohexylmethylcarbonate",
      "тренболона гексагидробензилкарбонат"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфирная форма тренболона; не переносить PK и безопасность других эфиров.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Trenbolone%20Hexahydrobenzylcarbonate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Trenbolone%20Hexahydrobenzylcarbonate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d80",
    "name": "Methenolone Enanthate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая рецептурная инъекционная форма; текущий регуляторный статус и доступность различаются между странами.",
    "aliases": [
      "Primobolan Depot",
      "Primobolan",
      "Primo E",
      "methenolone enanthate",
      "метенолона энантат",
      "примоболан депо"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Эфир метенолона, производного дигидротестостерона.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methenolone%20Enanthate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methenolone%20Enanthate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d81",
    "name": "Methenolone Acetate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая пероральная форма метенолона; статус и доступность зависят от страны и продукта.",
    "aliases": [
      "Primobolan tablets",
      "Primobolan oral",
      "methenolone acetate",
      "метенолона ацетат",
      "примоболан таблетки"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Пероральная эфирная форма метенолона; не считать эквивалентной инъекционной форме по PK.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methenolone%20Acetate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methenolone%20Acetate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d82",
    "name": "Drostanolone Propionate",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческая инъекционная форма; широкая доступность под этим названием не подтверждает современную регистрацию или качество продукта.",
    "aliases": [
      "Masteron",
      "Masteril",
      "drostanolone propionate",
      "дростанолона пропионат",
      "мастерон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андроген, производное дигидротестостерона.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Drostanolone%20Propionate%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Drostanolone%20Propionate"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d83",
    "name": "Stanozolol (oral)",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Пероральная лекарственная форма исторически существовала в отдельных странах; регистрационный статус и доступность меняются по рынкам.",
    "aliases": [
      "Winstrol tablets",
      "Stromba",
      "stanozolol oral",
      "станозолол таблетки",
      "станозолол пероральный"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический производный андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Stanozolol%20(oral)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Stanozolol%20(oral)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d84",
    "name": "Stanozolol (injectable)",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Инъекционная суспензия описывалась в отдельных лекарственных рынках; наличие продукта не подтверждает действующую регистрацию в конкретной стране.",
    "aliases": [
      "Winstrol Depot",
      "Winstrol injection",
      "stanozolol injectable",
      "станозолол инъекционный",
      "станозолол суспензия"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; инъекционная и пероральная формы не должны считаться PK-эквивалентными.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Stanozolol%20(injectable)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Stanozolol%20(injectable)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d85",
    "name": "Methandienone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческое торговое наименование Dianabol; регистрация и медицинские показания зависят от страны. Не является универсально одобренным препаратом.",
    "aliases": [
      "Methandrostenolone",
      "Dianabol",
      "D-bol",
      "метандиенон",
      "метандростенолон",
      "метан"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический пероральный анаболический андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methandienone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methandienone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d86",
    "name": "Oxymetholone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Исторически применялся по узким медицинским показаниям в отдельных юрисдикциях; актуальную инструкцию и регистрацию необходимо проверять по стране.",
    "aliases": [
      "Anadrol",
      "Anapolon",
      "oxymetholone",
      "оксиметолон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический пероральный анаболический андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Oxymetholone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Oxymetholone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d87",
    "name": "Oxandrolone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Исторически имел лекарственные показания в некоторых странах. Регуляторный статус меняется по юрисдикциям; карточка не означает доступность или рекомендацию.",
    "aliases": [
      "Anavar",
      "Oxandrin",
      "oxandrolone",
      "оксандролон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический пероральный анаболический андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Oxandrolone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Oxandrolone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d88",
    "name": "Chlorodehydromethyltestosterone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Не следует считать зарегистрированным лекарством для самостоятельного применения; источники описывают историческое и допинговое использование.",
    "aliases": [
      "Turinabol",
      "Oral Turinabol",
      "Tbol",
      "туринабол",
      "хлородегидрометилтестостерон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический анаболический андрогенный стероид; включён в антидопинговые списки.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Chlorodehydromethyltestosterone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Chlorodehydromethyltestosterone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d89",
    "name": "Fluoxymesterone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Halotestin — торговое название флуоксиместерона. Историческая рецептурная маркировка и текущая доступность различаются по странам; проверяйте конкретный зарегистрированный препарат.",
    "aliases": [
      "Halotestin",
      "Halo",
      "Halotest",
      "Халотест",
      "флуоксиместерон",
      "флуоксиместерон таблетки"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический пероральный андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Fluoxymesterone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Fluoxymesterone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d90",
    "name": "Methyltestosterone",
    "catalogType": "steroid",
    "catalogStatus": "approved",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Имеет/имел регистрационные лекарственные формы для отдельных медицинских показаний в некоторых странах; текущая регистрация и формы зависят от юрисдикции.",
    "aliases": [
      "Android",
      "Testred",
      "Methitest",
      "methyltestosterone",
      "метилтестостерон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический производный тестостерона; пероральная/буккальная форма зависит от продукта.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methyltestosterone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methyltestosterone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d91",
    "name": "Mesterolone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Рецептурный андроген, зарегистрированный в некоторых странах; не одобрен FDA в США для использования как универсальное средство.",
    "aliases": [
      "Proviron",
      "mesterolone",
      "местеролон",
      "провирон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Пероральный андроген, производное дигидротестостерона.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Mesterolone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Mesterolone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d92",
    "name": "Metribolone (Methyltrienolone)",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Экспериментальное вещество, упоминаемое в антидопинговых справочниках; одобренная человеческая лекарственная форма не подтверждена. Данные для безопасного медицинского применения отсутствуют.",
    "aliases": [
      "M-Tren",
      "M Tren",
      "Methyl-Tren",
      "Methyltrienolone",
      "metribolone",
      "метилтриенолон",
      "метрибалон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; в каталоге представлен только для идентификации и личной исторической записи.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Metribolone%20(Methyltrienolone)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Metribolone%20(Methyltrienolone)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d93",
    "name": "Norethandrolone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Историческое лекарственное вещество; современная регистрация и наличие не подтверждены во многих юрисдикциях.",
    "aliases": [
      "Nilevar",
      "norethandrolone",
      "норэтандролон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический анаболический андрогенный стероид.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Norethandrolone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Norethandrolone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d94",
    "name": "Trestolone Acetate (MENT)",
    "catalogType": "steroid",
    "catalogStatus": "preclinical",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Исследовательский андроген; одобренная человеческая лекарственная форма не подтверждена. Данные разработки нельзя трактовать как разрешение для самостоятельного применения.",
    "aliases": [
      "MENT",
      "7α-methyl-19-nortestosterone",
      "trestolone acetate",
      "тестолон ацетат",
      "тренстолон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический исследовательский андроген, изучавшийся в доклинических и ранних исследовательских контекстах.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Trestolone%20Acetate%20(MENT)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Trestolone%20Acetate%20(MENT)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d95",
    "name": "Methasterone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Не является одобренным лекарством; встречается в продуктах для бодибилдинга и может скрываться под неполной или недостоверной маркировкой.",
    "aliases": [
      "Superdrol",
      "Methasterone",
      "2α,17α-dimethyl-5α-androstan-3-one",
      "метастерон",
      "супердрол"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; состав коммерческих продуктов может быть ненадёжным.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methasterone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methasterone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d96",
    "name": "Methyl-1-Testosterone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Не имеет подтверждённой одобренной человеческой лекарственной формы; коммерческие продукты не следует считать лекарствами.",
    "aliases": [
      "M1T",
      "Methyl-1-test",
      "17α-methyl-5α-androst-1-en-17β-ol-3-one",
      "метил-1-тестостерон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; клиническая доказательная база ограничена.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Methyl-1-Testosterone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Methyl-1-Testosterone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d97",
    "name": "Mibolerone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Вещество связано преимущественно с ветеринарным/исследовательским контекстом; одобренное человеческое показание не подтверждено.",
    "aliases": [
      "Cheque Drops",
      "Mibolerone",
      "миболерон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андроген; профиль клинической безопасности у людей не установлен.",
    "route": "oral",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Mibolerone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Mibolerone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d98",
    "name": "Stenbolone",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": false,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Исторический анаболический стероид; актуальная регистрация человеческого лекарственного продукта не подтверждена.",
    "aliases": [
      "Anatrofin",
      "Stenbolone",
      "стенболон"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Синтетический андрогенный стероид; клиническая информация ограничена.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Stenbolone%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Stenbolone"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d101",
    "name": "Sustanon (mixed testosterone esters)",
    "catalogType": "steroid",
    "catalogStatus": "research",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Комбинация эфиров тестостерона; лекарственные продукты с таким названием зарегистрированы в отдельных странах. Точный состав, маркировка и статус проверяются по конкретному продукту.",
    "aliases": [
      "Sustanon 250",
      "Sustanon",
      "Omnadren",
      "Сустанон",
      "Омнадрен",
      "testosterone ester blend"
    ],
    "target": "Андрогенный рецептор (AR)",
    "mechanism": "Комбинированная эфирная форма тестостерона; это не отдельный новый гормон и не основание переносить PK между брендами.",
    "route": "intramuscular",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://pubmed.ncbi.nlm.nih.gov/?term=Sustanon%20(mixed%20testosterone%20esters)%20human%20clinical%20pharmacology",
    "sourceLabel": "PubMed — подборка публикаций по веществу",
    "sources": [
      {
        "label": "Merck Manual — анаболические андрогенные стероиды",
        "url": "https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/male-reproductive-endocrinology-and-related-disorders/anabolic-androgenic-steroids"
      },
      {
        "label": "WADA — запрещённый список",
        "url": "https://www.wada-ama.org/en/prohibited-list"
      },
      {
        "label": "FDA — риски продуктов для бодибилдинга",
        "url": "https://www.fda.gov/consumers/consumer-updates/caution-bodybuilding-products-can-be-risky"
      },
      {
        "label": "PubMed — публикации по веществу",
        "url": "https://pubmed.ncbi.nlm.nih.gov/?term=Sustanon%20(mixed%20testosterone%20esters)"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "androgen"
  },
  {
    "id": "d99",
    "name": "Somatropin (recombinant human growth hormone)",
    "catalogType": "hormone",
    "catalogStatus": "approved",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Рекомбинантный гормон роста с одобрением для отдельных эндокринологических и педиатрических показаний. Не одобрен как средство для спортивного улучшения или общего anti-aging; показания и бренды зависят от страны.",
    "aliases": [
      "HGH",
      "hGH",
      "Human Growth Hormone",
      "Human growth hormone",
      "Growth hormone",
      "GH",
      "Somatropin",
      "Соматропин",
      "Гормон роста",
      "ГР",
      "Humatrope",
      "Genotropin",
      "Norditropin",
      "Omnitrope",
      "Saizen",
      "Serostim"
    ],
    "target": "Рецептор гормона роста (GHR); сигнальная ось GH–IGF-1",
    "mechanism": "Рекомбинантный человеческий соматотропин; активирует рецептор гормона роста и влияет на продукцию IGF-1",
    "route": "subcutaneous",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/019640s111lbl.pdf",
    "sourceLabel": "FDA label — HUMATROPE (somatropin)",
    "sources": [
      {
        "label": "FDA — HUMATROPE label",
        "url": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/019640s111lbl.pdf"
      },
      {
        "label": "FDA — GENOTROPIN label",
        "url": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/020280s108lbl.pdf"
      },
      {
        "label": "DailyMed — HUMATROPE",
        "url": "https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=a774e1ae-3997-49ee-8b0e-99a2b315d409"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "growth_hormone_axis"
  },
  {
    "id": "d100",
    "name": "Mecasermin (recombinant IGF-1)",
    "catalogType": "hormone",
    "catalogStatus": "approved",
    "catalogVisible": true,
    "catalogFeatured": true,
    "lastVerified": "2026-12-05",
    "regulatoryStatus": "Рекомбинантный IGF-1 (Increlex) имеет узкое одобренное показание для детей с тяжёлым первичным дефицитом IGF-1 и отдельными случаями делеции гена GH с нейтрализующими антителами. Не является заменой соматропина при его показаниях.",
    "aliases": [
      "Increlex",
      "IGF-1",
      "IGF1",
      "recombinant human IGF-1",
      "Mecasermin",
      "мекасермин",
      "Инкрелекс"
    ],
    "target": "Рецептор IGF-1 (IGF1R)",
    "mechanism": "Рекомбинантный аналог человеческого инсулиноподобного фактора роста-1",
    "route": "subcutaneous",
    "unit": "мг",
    "halfLifeHours": null,
    "pkEvidence": "not_used",
    "trackable": true,
    "doseDefault": false,
    "sourceUrl": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/021839s033lbl.pdf",
    "sourceLabel": "FDA label — INCRELEX (mecasermin)",
    "sources": [
      {
        "label": "FDA — INCRELEX label",
        "url": "https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/021839s033lbl.pdf"
      },
      {
        "label": "DailyMed — INCRELEX",
        "url": "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d5b2b0e1-c523-468d-9a0b-4ae4e4a8dbce"
      }
    ],
    "pkDetails": {
      "human": {
        "status": "not_established",
        "halfLifeText": "Не используется в PK-графике: совместимые валидированные человеческие параметры для этой конкретной молекулы, формы и пути введения не внесены.",
        "graphEligible": false,
        "note": "Запись предназначена для личной хронологии. Не подменять отсутствие проверенной PK-модели расчётами по другим эфирам, аналогам или ветеринарным формам."
      },
      "nonclinical": []
    },
    "actionClass": "igf_growth"
  }
];
DEFAULT_COMPOUNDS.push(...AAS_GH_RECORDS);
const d21 = DEFAULT_PEPTIDES.find(item => item.id === 'd21');
if (d21) { d21.actionClass = 'androgen'; d21.lastVerified = '2026-12-05'; }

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
 d20:{aliases:['Ozempic','Wegovy','Semaglutide'],target:'GLP-1R',mechanism:'Агонист рецептора GLP-1; пероральная и инъекционная формы имеют различные профили',catalogStatus:'approved',regulatoryStatus:'Одобрен FDA/EMA для конкретных показаний и лекарственных форм; использовать локальную официальную инструкцию.',pkEvidence:'label'},
 d21:{aliases:['Testosterone enanthate','Тестостерона энантат'],catalogType:'hormone',target:'Androgen receptor',mechanism:'Эфир тестостерона; это не пептид',catalogStatus:'approved',regulatoryStatus:'Рецептурный гормональный препарат; регистрация и показания различаются по странам.',pkEvidence:'unverified'},
 d56:{catalogStatus:'jurisdiction_dependent',regulatoryStatus:'Mazdutide получил NMPA approval в Китае в июне 2025 для контроля массы тела; позднее получил китайское показание для диабета 2 типа. FDA/EMA approval не установлено. Китайская регистрация не переносится на другие страны.',pkEvidence:'human_study'}
};



/* Source-backed pharmacokinetic registry. Null = no validated human value found.
   Animal values are displayed separately and are never substituted into the human graph. */
const PK_VERIFIED_ON = "2026-11-29";
const PK_SOURCE = Object.freeze({
  retatrutide:{url:"https://doi.org/10.1016/j.cmet.2022.07.013",doi:"10.1016/j.cmet.2022.07.013",pmid:"35985340",year:2022,population:"45 здоровых добровольцев; Phase 1 single-ascending-dose cohorts",dose:"Однократные SC дозы 0.1–6 мг",route:"SC",evidence:"published_human_study"},
  tirzepatide:{url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/217806s031lbl.pdf",year:2025,population:"Здоровые участники и пациенты с ожирением/избыточной массой тела",dose:"SC; популяционный PK-анализ в диапазоне терапевтических доз",route:"SC",evidence:"regulatory_label"},
  semaglutideSC:{url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/209637s038lbl.pdf",year:2026,population:"Пациенты с диабетом 2 типа; популяционный PK-анализ",dose:"SC; инъекционная лекарственная форма",route:"SC",evidence:"regulatory_label"},
  exenatide:{url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/021773Orig1s051lbl.pdf",year:2025,population:"Пациенты с диабетом 2 типа",dose:"BYETTA immediate-release SC 5–10 мкг; Cmax/AUC после разовой дозы 10 мкг",route:"SC",evidence:"regulatory_label"},
  liraglutide:{url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/206321s020lbl.pdf",year:2025,population:"Пациенты с ожирением/избыточной массой тела; PK данные из регуляторной инструкции",dose:"SC; V/F указан после 3 мг у человека около 100 кг",route:"SC",evidence:"regulatory_label"},
  dulaglutide:{url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/125469s065lbl.pdf",year:2026,population:"Здоровые участники и пациенты с диабетом 2 типа",dose:"SC 0.75 и 1.5 мг для абсолютной F; популяционный анализ доз 0.75–4.5 мг",route:"SC",evidence:"regulatory_label"},
  cagrilintide:{url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC13356073/",doi:"10.1007/s40262-026-01654-0",pmid:"42228334",year:2026,population:"Нормальная функция почек, n=14; средний возраст 64.4 года, BMI 28.0 кг/м²; хорошее общее состояние здоровья",dose:"Однократная SC доза 0.6 мг",route:"SC",evidence:"published_human_study"},
  survodutide:{url:"https://doi.org/10.1111/dom.71591",doi:"10.1111/dom.71591",pmid:"43074490",year:2026,population:"30 китайских взрослых; две BMI-группы 27–40 и 24–27 кг/м²",dose:"Первая однократная SC доза 0.3 мг; PK-профили стратифицированы по BMI",route:"SC",evidence:"published_human_study"},
  mazdutide:{url:"https://doi.org/10.1016/j.eclinm.2021.101088",doi:"10.1016/j.eclinm.2021.101088",pmid:"34631822",year:2021,population:"Китайские взрослые с избыточной массой тела/ожирением; Phase 1b cohorts",dose:"SC; дозоэскалационные когорты",route:"SC",evidence:"published_human_study"},
  semaglutideOral:{url:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=27f15fac-7d98-4114-a2ec-92494a91da98",year:2026,population:"Пациенты с диабетом 2 типа; исследования таблетированных форм у здоровых добровольцев",dose:"RYBELSUS oral tablets 3, 7 и 14 мг",route:"oral",evidence:"regulatory_label"},
  orforglipron:{url:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=8ac446c5-feba-474f-a103-23facb9b5c62&type=display",year:2026,population:"Здоровые участники и пациенты с избыточной массой тела (BMI ≥27) или ожирением",dose:"FOUNDAYO oral tablets; F measured after 0.8 мг, systemic CL in IV PK cohorts",route:"oral",evidence:"regulatory_label"}
});
function pkParameter(source,value,unit,extra){
 const more=extra||{};
 return {
  value,unit,sourceUrl:source.url,year:source.year,population:source.population,
  dose:source.dose,route:source.route,evidence:more.evidence||source.evidence,
  ...(source.doi?{doi:source.doi}:{}),...(source.pmid?{pmid:source.pmid}:{}),
  ...(more.range?{range:more.range}:{}),...(more.cv!=null?{cv:more.cv}:{}),
  ...(more.method?{method:more.method}:{}),...(more.note?{note:more.note}:{})
 };
}

const PK_UPDATES = {
 d22:{halfLifeHours:2.4,pkEvidence:"label",route:"subcutaneous",sourceUrl:PK_SOURCE.exenatide.url,sourceLabel:"FDA BYETTA label (2025)",
  pkDetails:{human:{status:"reported",halfLifeText:"2.4 ч (терминальный)",route:"SC; exenatide immediate-release / BYETTA",population:"Пациенты с диабетом 2 типа",tmax:"Median 2.1 ч",tmaxHours:2.1,volumeDistribution:"Apparent volume after SC single dose 28.3 л",clearance:"Apparent clearance 9.1 л/ч",sourceUrl:PK_SOURCE.exenatide.url,sourceLabel:"FDA BYETTA label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.exenatide,2.4,"h"),tmax:pkParameter(PK_SOURCE.exenatide,2.1,"h"),apparentVolume:pkParameter(PK_SOURCE.exenatide,28.3,"L"),apparentClearance:pkParameter(PK_SOURCE.exenatide,9.1,"L/h")},concentrationModel:{type:"one_compartment_first_order_absorption",apparentClearanceLPerHour:9.1,clearanceBasis:"CL/F",doseRangeMg:[0.005,0.01],note:"Только BYETTA immediate-release; для одночастевой модели используется опубликованный CL/F 9.1 L/h, V/F внутри модели выводится как CL/F÷ke. Опубликованное среднее V/F 28.3 L хранится отдельно в parameterEvidence; из-за несовпадения независимых популяционных средних модель не подгоняет их одновременно."},graphEligible:true,halfLifeType:"terminal",note:"Параметры относятся именно к BYETTA immediate-release; модель не переносится на пролонгированную форму exenatide."},nonclinical:[]}},
 d23:{halfLifeHours:13,pkEvidence:"label",route:"subcutaneous",sourceUrl:PK_SOURCE.liraglutide.url,sourceLabel:"FDA liraglutide label (2025)",
  pkDetails:{human:{status:"reported",halfLifeText:"~13 ч после SC",proteinBinding:">98%",route:"SC; liraglutide",population:"Пациенты с ожирением/избыточной массой тела; apparent V опубликован после SC 3 мг у человека около 100 кг",tmax:"11 ч",tmaxHours:11,bioavailability:"~55%",volumeDistribution:"Apparent V/F 20–25 л при SC 3 мг",clearance:"Apparent CL/F 0.9–1.4 л/ч",sourceUrl:PK_SOURCE.liraglutide.url,sourceLabel:"FDA liraglutide label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.liraglutide,13,"h"),tmax:pkParameter(PK_SOURCE.liraglutide,11,"h"),apparentVolume:pkParameter(PK_SOURCE.liraglutide,22.5,"L",{range:[20,25]}),apparentClearance:pkParameter(PK_SOURCE.liraglutide,1.15,"L/h",{range:[0.9,1.4]})},concentrationModel:{type:"one_compartment_first_order_absorption",apparentVolumeL:[20,25],volumeBasis:"V/F",apparentClearanceLPerHour:[0.9,1.4],clearanceBasis:"CL/F",doseRangeMg:[0.6,3],note:"Популяционный apparent volume после SC 3 мг; диапазоны объёма и CL сохранены без схлопывания."},graphEligible:true,halfLifeType:"terminal",note:"SC liraglutide; данные не переносятся на другие GLP-1 аналоги или пероральный семаглутид."},nonclinical:[]}},
 d24:{halfLifeHours:120,pkEvidence:"label",route:"subcutaneous",sourceUrl:PK_SOURCE.dulaglutide.url,sourceLabel:"FDA TRULICITY label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"~5 суток (120 ч)",route:"SC; dulaglutide",population:"Здоровые участники и пациенты с диабетом 2 типа",tmax:"Median 48 ч (range 24–72 ч) at steady state",tmaxRangeHours:[24,72],bioavailability:"65% after 0.75 mg; 47% after 1.5 mg SC",volumeDistribution:"Apparent population mean central volume 3.09 л; peripheral volume 5.98 л (not Vz/F)",clearance:"Apparent population mean clearance 0.142 л/ч",sourceUrl:PK_SOURCE.dulaglutide.url,sourceLabel:"FDA TRULICITY label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.dulaglutide,120,"h"),tmax:pkParameter(PK_SOURCE.dulaglutide,48,"h",{range:[24,72]}),apparentClearance:pkParameter(PK_SOURCE.dulaglutide,0.142,"L/h")},concentrationModel:{type:"one_compartment_first_order_absorption",clearanceBasis:"CL/F",apparentClearanceLPerHour:0.142,doseRangeMg:[0.75,4.5],note:"FDA provides apparent population mean clearance and terminal t½ after SC use. The one-compartment apparent V/F is derived internally as CL/F÷ke; central and peripheral volumes are not added or misrepresented as Vz/F."},graphEligible:true,halfLifeType:"terminal",note:"Tmax and accumulation ratio are from steady-state weekly SC dosing; one-compartment apparent V/F is derived from label CL/F and terminal ke."},nonclinical:[]}},
 d25:{halfLifeHours:3,pkEvidence:"label",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf",sourceLabel:"FDA ADLYXIN label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"~3 ч (terminal, after multiple doses)",route:"SC",population:"Пациенты с диабетом 2 типа",tmax:"Median 1–3.5 ч",volumeDistribution:"Vz/F ~100 л",clearance:"CL/F ~35 л/ч",metabolism:"Предполагаемая гломерулярная фильтрация и протеолитическая деградация",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf",sourceLabel:"FDA ADLYXIN label, section 12.3",graphEligible:true,note:"Сведения относятся к SC lixisenatide; учитывать renal-function dependence из инструкции."},nonclinical:[]}},
 d26:{halfLifeHours:0.8,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=4aea30ff-eb0d-45c1-b114-3127966328ff",sourceLabel:"FDA SYMLIN label",
  pkDetails:{human:{status:"reported",halfLifeText:"~48 мин (healthy volunteers); single SC dose cohorts show 48–55 мин",route:"SC; SYMLIN",population:"Здоровые добровольцы; single dose 30–120 мкг in PK study",tmax:"19–21 мин in single-dose table",bioavailability:"~30–40%",proteinBinding:"~60% unbound (does not extensively bind albumin or red blood cells)",accumulation:"No bioaccumulation on repeat dosing",metabolism:"Primary metabolite Des-lys¹ pramlintide; kidney is major metabolic route",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=4aea30ff-eb0d-45c1-b114-3127966328ff",sourceLabel:"FDA SYMLIN label, section 12.3",graphEligible:true,note:"The listed single-dose SC t½ values vary 48–55 min by cohort; ~48 min is the label's summary for healthy individuals."},nonclinical:[]}},
 d27:{halfLifeHours:1,pkEvidence:"label",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/021318Orig1s059lbl.pdf",sourceLabel:"FDA FORTEO label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"~1 ч после SC",route:"SC",population:"Adults; PK pooled across 20, 40 and 80 mcg dose cohorts",tmax:"~30 мин",bioavailability:"~95%",volumeDistribution:"IV Vd ~0.12 л/кг",clearance:"~62 л/ч women; ~94 л/ч men",metabolism:"Hepatic and extrahepatic clearance; peripheral metabolism by nonspecific enzymatic pathways",excretion:"Metabolites believed to be excreted by kidneys; formal metabolism/excretion studies not performed",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/021318Orig1s059lbl.pdf",sourceLabel:"FDA FORTEO label 2026, section 12.3",graphEligible:true,note:"SC teriparatide; do not transfer the PK parameters to other PTH analogues or routes."},nonclinical:[]}},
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
 d10:{halfLifeHours:2.7,pkEvidence:"label",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf",sourceLabel:"FDA VYLEESI label, revised 2026-10, section 12.3",
  pkDetails:{human:{status:"reported",halfLifeText:"2.7 ч (диапазон 1.9–4.0 ч)",route:"SC, VYLEESI",tmax:"~1 ч (0.5–1 ч)",bioavailability:"~100%",volumeDistribution:"25.0 ± 5.8 л",proteinBinding:"21%",clearance:"6.5 ± 1.0 л/ч",excretion:"64.8% радиоактивности в моче; 22.8% в кале",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf",sourceLabel:"FDA VYLEESI label, revised 2026-10, section 12.3",graphEligible:true,note:"Параметры относятся к зарегистрированной SC-форме VYLEESI; не переносить их на другие меланокортиновые пептиды или исследовательские PT-141 продукты. Экспозиция растёт менее чем пропорционально дозе."},nonclinical:[]}},
 d11:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=GHK-Cu+pharmacokinetics+human",sourceLabel:"PubMed literature search",pkDetails:{human:{status:"not_established",halfLifeText:"Валидированный человеческий t½ комплекса GHK-Cu не установлен."},nonclinical:[],evidenceNote:"Наружный GHK, косметические формы и комплекс GHK-Cu не взаимозаменяемы по PK."}},
 d12:{halfLifeHours:null,pkEvidence:"unverified",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/?term=epitalon+pharmacokinetics",sourceLabel:"PubMed literature search",pkDetails:{human:{status:"not_established",halfLifeText:"Надёжный количественный человеческий t½ не установлен."},nonclinical:[]}},
 d13:{halfLifeHours:2,pkEvidence:"human_study",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10027483/",sourceLabel:"Human PK crossover study, PubMed",pkDetails:{human:{status:"reported",halfLifeText:"Около 2 ч; первичное исследование указывает <3 ч",route:"SC; три лекарственные формы",population:"Здоровые добровольцы",tmax:"1–2 ч",volumeDistribution:"VZ/F 30–40 л",accumulation:"Накопление после повторного введения не отмечено",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10027483/",sourceLabel:"Human PK crossover study; review estimate ~2 h",graphEligible:true,note:"Это приближённая оценка около 2 ч из клинического обзора; первичное сравнение форм сообщает терминальный t½ менее 3 ч. Не переносить на модифицированные/PEG-формы."},nonclinical:[]}},
 d14:{halfLifeHours:11/60,pkEvidence:"label",absorptionLagHours:0.15,sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75",sourceLabel:"DailyMed EGRIFTA WR label",pkDetails:{human:{status:"reported",halfLifeText:"11 мин (0.183 ч)",route:"SC; EGRIFTA WR, formulation 11.6 мг/флакон",population:"Здоровые взрослые после однократного введения",tmax:"0.15 ч",bioavailability:"<4% для исходной EGRIFTA 1 мг/флакон",volumeDistribution:"4.8 ± 1.9 л/кг для EGRIFTA WR",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75",graphEligible:true,note:"Разные формуляции EGRIFTA и EGRIFTA WR описываются отдельно."},nonclinical:[]}},
 d15:{halfLifeHours:11.5/60,pkEvidence:"human_study",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",sourceLabel:"Review of human PK studies",pkDetails:{human:{status:"reported",halfLifeText:"11–12 мин после SC (в модели используется середина 11.5 мин)",route:"SC",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",graphEligible:true,note:"Диапазон из обзора человеческих исследований; не путать с периодом полувыведения гормона роста."},nonclinical:[]}},
 d16:{halfLifeHours:null,pkEvidence:"preclinical",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/7957536/",sourceLabel:"Human GH-response study (PD, not PK), PMID 7957536",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий плазменный t½ самого Hexarelin не установлен по доступным концентрационно-временным данным.",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/7957536/",sourceLabel:"Human GH-response study, PMID 7957536",note:"Около 55 мин в этой работе — спад плазменного гормона роста после IV Hexarelin, а не период полувыведения самого пептида. Не включать в человеческий PK-график."},
  nonclinical:[
   {species:"Dog",route:"IV bolus",halfLifeText:"Terminal t½ 120 мин; clearance 4.28 мл/мин/кг; Vss 387.7 мл/кг",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/8545255/",sourceLabel:"Hexarelin dog PK study, PMID 8545255"},
   {species:"Rat",route:"IV bolus; SC dose cohorts",halfLifeText:"IV t½ 75.9 ± 9.3 мин; SC F 64%; CL/F 12–15 мл/мин/кг; Vz/F 1.208–1.222 л/кг",sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/10611139/",sourceLabel:"Hexarelin rat disposition study, PMID 10611139"}
  ],
  evidenceNote:"Человеческое PK не установлено. Числа 120 мин (собаки) и 75.9 ± 9.3 мин (крысы) — доклинические и не должны отображаться в человеческом графике."}},
 d17:{halfLifeHours:null,pkEvidence:"unverified",pkDetails:{human:{status:"not_established",halfLifeText:"Не установлен для отдельного Mod GRF 1-29 / no-DAC варианта."},nonclinical:[]}},
 d18:{halfLifeHours:null,halfLifeRangeHours:[120,144],pkEvidence:"label",route:"subcutaneous",sourceUrl:PK_SOURCE.tirzepatide.url,sourceLabel:"FDA ZEPBOUND label (2025)",
  pkDetails:{human:{status:"reported_range",halfLifeText:"5–6 суток (120–144 ч)",route:"SC; tirzepatide",population:"Здоровые участники и пациенты с ожирением/избыточной массой тела",tmax:"Медиана 24 ч; диапазон 8–72 ч",tmaxRangeHours:[8,72],bioavailability:"~80%",volumeDistribution:"Apparent steady-state V/F 9.7–11.8 л по популяционным группам",clearance:"Apparent CL/F ~0.06 л/ч",sourceUrl:PK_SOURCE.tirzepatide.url,sourceLabel:"FDA ZEPBOUND label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.tirzepatide,132,"h",{range:[120,144]}),tmax:pkParameter(PK_SOURCE.tirzepatide,24,"h",{range:[8,72]}),apparentClearance:pkParameter(PK_SOURCE.tirzepatide,0.06,"L/h"),apparentVolume:pkParameter(PK_SOURCE.tirzepatide,10.75,"L",{range:[9.7,11.8]})},concentrationModel:{type:"one_compartment_first_order_absorption",apparentVolumeL:[9.7,11.8],volumeBasis:"V/F",doseRangeMg:[2.5,15],note:"FDA reports apparent steady-state V/F and CL/F. The volume range preserves the two population estimates."},graphEligible:true,halfLifeType:"terminal",note:"Human PK for SC tirzepatide. Weekly steady state is reached after approximately 4 weeks."},nonclinical:[]}},
 d19:{halfLifeHours:144,halfLifeRangeHours:[134,165],pkEvidence:"human_study",route:"subcutaneous",sourceUrl:PK_SOURCE.retatrutide.url,sourceLabel:"Coskun et al., Cell Metabolism 2022, DOI 10.1016/j.cmet.2022.07.013",
  pkDetails:{human:{status:"reported_range",halfLifeText:"Модельное значение 144 ч; человеческий диапазон Phase 1 — 134–165 ч",route:"SC; LY3437943 / retatrutide",population:"45 здоровых добровольцев; Phase 1 single-ascending-dose cohorts",dose:"Однократные SC дозы 0.1–6 мг",tmax:"Опубликованный межкогортный диапазон медиан 12–72 ч; модельный Tmax около 48.4 ч",tmaxRangeHours:[12,72],sourceUrl:PK_SOURCE.retatrutide.url,sourceLabel:"Coskun et al. 2022, DOI 10.1016/j.cmet.2022.07.013; PMID 35985340",parameterEvidence:{
    halfLife:pkParameter(PK_SOURCE.retatrutide,144,"h",{range:[134,165]}),
    tmax:pkParameter(PK_SOURCE.retatrutide,48,"h",{range:[12,72],evidence:"derived",method:"48 ч — выбранная модельная точка внутри опубликованного межкогортного диапазона 12–72 ч; первичная таблица для когорты 6 мг сообщает медиану Tmax 24 ч (range 14–48 ч)."}),
    apparentClearance:pkParameter(PK_SOURCE.retatrutide,0.035,"L/h",{range:[0.027,0.043]}),
    apparentVolume:pkParameter(PK_SOURCE.retatrutide,7.2,"L",{range:[5.85,8.62]}),
    absorptionRate:pkParameter(PK_SOURCE.retatrutide,0.055,"1/h",{evidence:"derived",method:"Расчётный ka: выбран для Tmax модели около 48.4 ч при ke=CL/F÷V/F=0.035÷7.2=0.00486 ч⁻¹; ka в публикации не измерялся и не публиковался."})
  },concentrationModel:{type:"one_compartment_first_order_absorption",volumeBasis:"V/F",apparentVolumeL:7.2,clearanceBasis:"CL/F",apparentClearanceLPerHour:0.035,doseRangeMg:[0.1,6],scenarioProfiles:[{population:"Nominal Phase 1 model profile; 45 healthy volunteers; 0.1–6 mg single SC dose cohorts",halfLifeHours:144,tmaxHours:48,eliminationRatePerHour:0.035/7.2,absorptionRatePerHour:0.055,apparentVolumeL:7.2,apparentClearanceLPerHour:0.035}],validationControls:{doseMg:6,cmaxMgPerL:0.635,aucNgHourPerMl:150000},note:"Оценка по данным фазы 1, межиндивидуальный разброс большой, это не клинический расчёт. Cmax 0.635 мг/л и AUC0–∞ 150000 нг·ч/мл — контрольные значения когорты 6 мг. Для 6 мг в первичной таблице также указаны Tmax median 24 ч (14–48), t½ 149 ч, CL/F 0.0401 л/ч и Vz/F 8.62 л. Модельные .035 л/ч, 7.2 л и 144 ч — номинальные центральные значения по опубликованным межкогортным диапазонам; ka=.055 ч⁻¹ — расчётное допущение, а не опубликованный параметр."},graphEligible:true,halfLifeType:"terminal",note:"В модель не переносятся эффекты или индивидуальная клиническая экспозиция; kₐ является расчётным параметром."},nonclinical:[]},sources:[{url:"https://doi.org/10.1016/j.cmet.2022.07.013",label:"Первичное Phase 1 исследование, DOI 10.1016/j.cmet.2022.07.013"},{url:"https://pubmed.ncbi.nlm.nih.gov/35985340/",label:"PubMed PMID 35985340"},{url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC13708278/",label:"Обзор PK PMC13708278"}]},
 d20:{halfLifeHours:168,pkEvidence:"label",route:"subcutaneous",sourceUrl:PK_SOURCE.semaglutideSC.url,sourceLabel:"FDA OZEMPIC label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"~1 неделя (168 ч)",route:"SC; injectable semaglutide (oral tablet formulation is documented separately)",population:"Пациенты с диабетом 2 типа; популяционный PK-анализ",tmax:"24–72 ч (1–3 дня)",tmaxRangeHours:[24,72],bioavailability:"~89%",volumeDistribution:"Apparent V/F ~12.5 л",clearance:"Apparent CL/F ~0.05 л/ч",sourceUrl:PK_SOURCE.semaglutideSC.url,sourceLabel:"FDA OZEMPIC label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.semaglutideSC,168,"h"),tmax:pkParameter(PK_SOURCE.semaglutideSC,48,"h",{range:[24,72]}),apparentVolume:pkParameter(PK_SOURCE.semaglutideSC,12.5,"L"),apparentClearance:pkParameter(PK_SOURCE.semaglutideSC,0.05,"L/h")},concentrationModel:{type:"one_compartment_first_order_absorption",apparentVolumeL:12.5,volumeBasis:"V/F",doseRangeMg:[0.25,2.4],note:"Популяционный apparent volume после SC введения; эти параметры относятся только к инъекционному семаглутиду, не к пероральной форме."},graphEligible:true,halfLifeType:"terminal",note:"Steady state обычно достигается через 4–5 недель еженедельного SC введения."},nonclinical:[]}},
 d21:{halfLifeHours:null,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e89d6458-428c-4256-97a3-f1fa851293c1",sourceLabel:"DailyMed testosterone enanthate label (2026)",
  pkDetails:{human:{status:"not_established",halfLifeText:"Единый терминальный t½ масляного depot-эфира в инструкции не указан.",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e89d6458-428c-4256-97a3-f1fa851293c1",note:"Инструкция описывает медленное всасывание энантата из масляного депо. Указанный в старом тексте разброс 10–100 мин относится к свободному тестостерону в плазме, а не к терминальному t½ инъекционного testosterone enanthate."},nonclinical:[]}},
 d28:{halfLifeHours:1.03,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0365ebf8-0cb6-49ce-bfde-707d42b9ab00",sourceLabel:"DailyMed injectable calcitonin label",pkDetails:{human:{status:"reported",halfLifeText:"58 мин IM; 59–64 мин SC",route:"IM / SC; injectable calcitonin salmon",tmax:"~23 мин после SC",bioavailability:"66% IM; 71% SC",volumeDistribution:"0.15–0.3 л/кг",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0365ebf8-0cb6-49ce-bfde-707d42b9ab00",note:"Для упрощённой модели используется ~62 мин; route-specific значения показаны отдельно.",graphEligible:true},nonclinical:[]}},
 d29:{halfLifeHours:13/60,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3",sourceLabel:"DailyMed glucagon injection label",
  pkDetails:{human:{status:"reported",halfLifeText:"8–18 мин (в модели графика используется середина диапазона ~13 мин)",route:"IV / IM / SC; конкретная форма зависит от инструкции",population:"Взрослые добровольцы",volumeDistribution:"~0.25 л/кг",clearance:"~13.5 мл/мин/кг",metabolism:"Разрушается в печени, почках и плазме",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3",graphEligible:true,note:"Официальная инструкция сообщает диапазон 8–18 мин. Число для упрощённого графика — только середина диапазона, не индивидуальное значение."},nonclinical:[]}},
 d30:{halfLifeHours:59,pkEvidence:"label",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/212018s011lbl.pdf",sourceLabel:"FDA label BALVERSA",
  pkDetails:{human:{status:"reported",halfLifeText:"59 ч (effective half-life)",route:"Oral; erdafitinib",population:"Patients with cancer; label PK cohorts",tmax:"Median 2.5 ч (range 2–6 ч)",volumeDistribution:"V/F 29 л (FDA label; EMA reports 0.411 л/кг)",proteinBinding:"99.7%, primarily α1-acid glycoprotein",clearance:"CL/F 0.362 л/ч",accumulation:"~4-fold mean accumulation ratio; steady state after ~2 weeks",metabolism:"Primarily CYP2C9 and CYP3A4; no circulating metabolites identified",excretion:"69% recovered in feces (19% unchanged), 19% in urine (13% unchanged)",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/212018s011lbl.pdf",sourceLabel:"FDA BALVERSA label, section 12.3",graphEligible:true},nonclinical:[]}},
 d31:{halfLifeHours:33.5,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/downloadpdffile.cfm?setId=af9a96cf-1cd7-8ace-e053-2a95a90a18cc",sourceLabel:"TRUSELTIQ prescribing information (historical US label)",pkDetails:{human:{status:"reported",halfLifeText:"33.5 ч (steady state; historical US label)",route:"Oral; infigratinib",population:"Patients with cholangiocarcinoma in historical pivotal program",tmax:"Median 6 ч (range 2–7 ч) in FDA NDA review",volumeDistribution:"1600 л (apparent, steady state)",proteinBinding:">96% in clinical pharmacology data",clearance:"33.1 л/ч (CL/F)",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/downloadpdffile.cfm?setId=af9a96cf-1cd7-8ace-e053-2a95a90a18cc",sourceLabel:"TRUSELTIQ historical US label; FDA NDA review",graphEligible:true,note:"Historical US product label reports 33.5 h at steady state; FDA NDA review separately describes 11.6 h mean at steady state in its clinical patient dataset. The sources differ in study/population/analysis; keep label value explicitly tagged rather than treating this as a universal molecule constant. Product withdrawn from US market; KK8398 is an alias, not a separate drug."},nonclinical:[]}},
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
 d46:{halfLifeHours:15.4,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=9e1f2222-1d89-4e63-989c-ccebe2ab1eb4",sourceLabel:"DailyMed PEMAZYRE label",
  pkDetails:{human:{status:"reported",halfLifeText:"15.4 ч",route:"Oral; pemigatinib",tmax:"Median 1.13 ч (range 0.50–6.00 ч)",volumeDistribution:"V/F 235 л after 13.5 mg oral",proteinBinding:"90.6% (in vitro)",clearance:"CL/F 10.6 л/ч",metabolism:"Predominantly CYP3A4; unchanged pemigatinib is major plasma-related moiety",excretion:"82.4% feces (1.4% unchanged); 12.6% urine (1% unchanged)",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=9e1f2222-1d89-4e63-989c-ccebe2ab1eb4",sourceLabel:"DailyMed PEMAZYRE label, section 12.3",graphEligible:true},nonclinical:[]}},
 d47:{halfLifeHours:2.9,pkEvidence:"label",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0b1332a1-0581-4707-9bf6-1eccfa39bef4",sourceLabel:"DailyMed LYTGOBI label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"2.9 ч (mean; CV 27%)",route:"Oral; steady state in advanced solid tumor patients",tmax:"Median 2 ч (range 1.2–23 ч)",volumeDistribution:"V/F 66 л (CV 18%)",proteinBinding:"95%, primarily albumin and α1-acid glycoprotein",clearance:"CL/F 20 л/ч (CV 23%)",accumulation:"No accumulation at steady state",metabolism:"Primarily CYP3A; to lesser extent CYP2C9 and CYP2D6",excretion:"91% feces, 9% urine after radiolabeled oral dose",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0b1332a1-0581-4707-9bf6-1eccfa39bef4",sourceLabel:"DailyMed LYTGOBI label, section 12.3",graphEligible:true},nonclinical:[]}}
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
  aliases:["HN","mitochondrial-derived peptide","MDP"],target:"Исследуемые цитопротективные и митохондриальные сигнальные пути",mechanism:"Митохондриально-производный сигнальный пептид",route:"other",unit:"мкг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/32575074/",sourceLabel:"Yen et al. 2020 review: humanin biomarkers and animal HNG studies",
  pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ Humanin не установлен; контролируемых клинических исследований экзогенного Humanin не выявлено."},nonclinical:[
   {species:"Wild-type mouse; HNG analog",route:"IP",halfLifeText:"~30 мин"},
   {species:"Rat; HNG analog",route:"IP",halfLifeText:">4 ч"}],
   evidenceNote:"Эти животные значения относятся к аналогу HNG (S14G humanin), а не к исходному Humanin; не переносить на человека или исходный пептид."}},
 {id:"d51",name:"Kisspeptin-10",catalogType:"peptide",catalogStatus:"research",regulatoryStatus:"Исследовательский пептид; клиническое исследование человеческой PK не является одобрением препарата.",
  aliases:["KISS1","KP-10","метастин (fragment)"],target:"KISS1R / GPR54",mechanism:"Агонист рецептора kisspeptin",route:"other",unit:"мкг",halfLifeHours:3.8/60,pkEvidence:"human_study",trackable:false,sourceUrl:"https://www.fda.gov/media/183017/download",sourceLabel:"FDA PCAC 2024 review",
  pkDetails:{human:{status:"partial",halfLifeText:"3.8 ± 0.3 мин после IV-инфузии у здоровых мужчин",route:"IV; после SC peak levels ниже, но абсолютная SC биодоступность не сообщена",sourceUrl:"https://www.fda.gov/media/183017/download",note:"Для SC/IM путь-специфичная PK не подтверждена; карточка не включена в график и журнал введений."},nonclinical:[{species:"Rat",route:"IV",halfLifeText:"<1 мин"}]}},
 {id:"d52",name:"Cibinetide (ARA-290)",catalogType:"peptide",catalogStatus:"clinical",regulatoryStatus:"Исследуемый пептидный аналог; не является одобренным лекарством для самостоятельного использования.",
  aliases:["ARA-290","Cibinetide"],target:"Innate repair receptor (IRR)",mechanism:"Исследуемый пептидный аналог эритропоэтина, направленный на тканевую защиту",route:"other",unit:"мкг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/28475703/",sourceLabel:"Cibinetide Phase IIb randomized trial in sarcoidosis-associated small fiber neuropathy (PMID 28475703)",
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
  regulatoryStatus:"Длительно действующий аналог амилина в клинической разработке; PK относится к разовой SC форме 0.6 мг у участников с нормальной функцией почек.",
  aliases:["Cagrilintide","Cagri","NN9838"],target:"Рецептор кальцитонина и AMY1/AMY2/AMY3",
  mechanism:"Длительно действующий агонист рецепторов амилина",
  route:"subcutaneous",unit:"мг",halfLifeHours:186,halfLifeRangeHours:[149,244],pkEvidence:"human_study",trackable:true,
  sourceUrl:PK_SOURCE.cagrilintide.url,sourceLabel:"Nielsen et al., Clinical Pharmacokinetics 2026",
  pkDetails:{human:{status:"reported_range",halfLifeText:"186 ч (наблюдаемый диапазон 149–244 ч) при нормальной функции почек",route:"SC; cagrilintide",population:"Нормальная функция почек, n=14; средний возраст 64.4 года, BMI 28.0 кг/м²; хорошее общее состояние здоровья",dose:"Однократная SC доза 0.6 мг",tmax:"Median 72 ч (range 24–120 ч)",tmaxHours:72,tmaxRangeHours:[24,120],volumeDistribution:"Vz/F 13.9 л (geometric mean; CV 72.3%)",clearance:"CL/F 0.052 л/ч (geometric mean; CV 63.2%)",sourceUrl:PK_SOURCE.cagrilintide.url,sourceLabel:"Nielsen et al. 2026; DOI 10.1007/s40262-026-01654-0; PMID 42228334",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.cagrilintide,186,"h",{range:[149,244],cv:13.2}),tmax:pkParameter(PK_SOURCE.cagrilintide,72,"h",{range:[24,120]}),apparentClearance:pkParameter(PK_SOURCE.cagrilintide,0.052,"L/h",{cv:63.2}),apparentVolume:pkParameter(PK_SOURCE.cagrilintide,13.9,"L",{cv:72.3})},concentrationModel:{type:"one_compartment_first_order_absorption",apparentVolumeL:13.9,volumeBasis:"V/F",apparentClearanceLPerHour:0.052,clearanceBasis:"CL/F",doseRangeMg:[0.6,0.6],note:"Параметры взяты из normal renal-function group после разовой SC дозы 0.6 мг. CV CL/F 63.2% и Vz/F 72.3% велики; профиль нельзя экстраполировать на 2.4 мг или CagriSema без дополнительных данных."},graphEligible:true,halfLifeType:"terminal",note:"Рецензируемая человеческая PK публикация 2026 года; разовая SC доза 0.6 мг. Модель допускает только эту изученную дозу и не утверждает линейность при более высоких дозах."},nonclinical:[]}},
 {id:"d55",name:"Survodutide",catalogType:"peptide",catalogStatus:"clinical",
  regulatoryStatus:"Двойной агонист GLP-1/глюкагоновых рецепторов в клинической разработке; значения ниже относятся к первой SC дозе 0.3 мг в китайском Phase 1 исследовании.",
  aliases:["BI 456906","survodutide"],target:"GLP-1R и глюкагоновый рецептор (GCGR)",
  mechanism:"Двойной агонист GLP-1R/GCGR",
  route:"subcutaneous",unit:"мг",halfLifeHours:122,halfLifeRangeHours:[118,126],pkEvidence:"human_study",trackable:true,
  sourceUrl:PK_SOURCE.survodutide.url,sourceLabel:"Qian et al., Diabetes Obesity and Metabolism 2026",
  pkDetails:{human:{status:"reported_range",halfLifeText:"118 ч (BMI 27–40) и 126 ч (BMI 24–27) после первой дозы 0.3 мг SC",route:"SC; survodutide",population:"30 китайских взрослых; Group 1 BMI 27–40 кг/м² (PK t½/CL/F/Vz/F n=7), Group 2 BMI 24–27 кг/м² (PK n=14)",dose:"Первая однократная SC доза 0.3 мг",tmax:"Median 48 ч в обеих группах; Group 1 range 3–72.1 ч, Group 2 range 24–48 ч",tmaxHours:48,tmaxRangeHours:[3,72.1],sourceUrl:PK_SOURCE.survodutide.url,sourceLabel:"Qian et al. 2026; DOI 10.1111/dom.71591; PMID 43074490",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.survodutide,122,"h",{range:[118,126]}),tmax:pkParameter(PK_SOURCE.survodutide,48,"h",{range:[3,72.1],note:"Group-specific ranges: 3–72.1 h (BMI 27–40) and 24–48 h (BMI 24–27)."}),apparentClearance:pkParameter(PK_SOURCE.survodutide,0.05088,"L/h",{range:[0.04434,0.05742],note:"Group 1 0.957 mL/min=0.05742 L/h; Group 2 0.739 mL/min=0.04434 L/h."}),apparentVolume:pkParameter(PK_SOURCE.survodutide,8.93,"L",{range:[8.07,9.79],note:"Group 1 Vz/F 9.79 L; Group 2 Vz/F 8.07 L."})},concentrationModel:{type:"one_compartment_first_order_absorption",doseRangeMg:[0.3,0.3],scenarioProfiles:[{population:"Group 1, BMI 27–40 кг/м²; first SC dose 0.3 mg; PK terminal estimates n=7",halfLifeHours:118,tmaxHours:48,apparentClearanceLPerHour:0.957/1000*60,apparentVolumeL:9.79},{population:"Group 2, BMI 24–27 кг/м²; first SC dose 0.3 mg; PK terminal estimates n=14",halfLifeHours:126,tmaxHours:48,apparentClearanceLPerHour:0.739/1000*60,apparentVolumeL:8.07}],note:"Два опубликованных BMI-профиля сохранены раздельно, без усреднения. Это первая SC доза 0.3 мг; после повторного титрования до 6 мг Tmax и параметры изменяются. В этой версии график ограничен 0.3 мг."},graphEligible:true,halfLifeType:"terminal",note:"Первая SC доза 0.3 мг: группа BMI 27–40 — t½ 118 ч, CL/F 0.957 мл/мин, Vz/F 9.79 л; группа BMI 24–27 — t½ 126 ч, CL/F 0.739 мл/мин, Vz/F 8.07 л. График ограничен изученной первой дозой 0.3 мг; на другие дозы эти параметры не экстраполируются."},nonclinical:[]}},
 {id:"d56",name:"Mazdutide",catalogType:"peptide",catalogStatus:"jurisdiction_dependent",
  regulatoryStatus:"Mazdutide получил NMPA approval в Китае в июне 2025 для контроля массы тела; позднее получил китайское показание для диабета 2 типа. FDA/EMA approval не установлено. Китайская регистрация не переносится на другие страны. Человеческие t½/Tmax опубликованы, но полного набора apparent V/F или CL/F в проверенных рецензируемых PK-таблицах не найдено.",
  aliases:["IBI362","LY3305677","mazdutide"],target:"GLP-1R и глюкагоновый рецептор (GCGR)",
  mechanism:"Двойной агонист GLP-1R/GCGR",
  route:"subcutaneous",unit:"мг",halfLifeHours:null,halfLifeRangeHours:[150.9,403.5],pkEvidence:"human_study",trackable:true,
  sourceUrl:PK_SOURCE.mazdutide.url,sourceLabel:"Ji et al., EClinicalMedicine 2021 Phase 1b",
  pkDetails:{human:{status:"reported_range",halfLifeText:"150.9–403.5 ч (наблюдаемый диапазон Phase 1b; высокая межиндивидуальная вариабельность)",route:"SC; mazdutide / IBI362 / LY3305677",population:"Китайские взрослые с избыточной массой тела/ожирением; Phase 1b dose-escalation cohorts",dose:"SC; первые дозы в восходящих дозовых когортах",tmax:"Median около 72 ч; наблюдаемый диапазон 11.8–120 ч в ранних cohorts",tmaxHours:72,tmaxRangeHours:[11.8,120],sourceUrl:PK_SOURCE.mazdutide.url,sourceLabel:"Ji et al. 2021; DOI 10.1016/j.eclinm.2021.101088; PMID 34631822",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.mazdutide,277.2,"h",{range:[150.9,403.5]}),tmax:pkParameter(PK_SOURCE.mazdutide,72,"h",{range:[11.8,120]})},graphEligible:true,halfLifeType:"terminal",note:"В первичной Phase 1b публикации есть Cmax, Tmax, AUC и t½ после SC доз, но нет apparent CL/F или Vz/F в доступных PK-таблицах. В отдельной Phase 1 публикации 2025 года для 16 мг сообщён t½ около 8 суток, но также не представлен полный набор Tmax+CL/F/Vz/F. Поэтому t½ остаётся в человеческом списке, а абсолютная модель мг/л не включается."},nonclinical:[]}},
 {id:"d71",name:"Semaglutide (oral; RYBELSUS)",catalogType:"peptide",catalogStatus:"approved",
  regulatoryStatus:"Отдельная таблетированная пероральная форма семаглутида с SNAC; её PK-профиль не переносится на инъекционный семаглутид.",
  aliases:["RYBELSUS","Rybelsus tablets","oral semaglutide","semaglutide tablets","пероральный семаглутид"],
  target:"GLP-1 receptor",mechanism:"Агонист GLP-1-рецептора; oral tablet with SNAC, absorption predominantly in the stomach",
  route:"oral",unit:"мг",halfLifeHours:168,pkEvidence:"label",trackable:true,
  sourceUrl:PK_SOURCE.semaglutideOral.url,sourceLabel:"DailyMed / FDA RYBELSUS label (2026)",
  pkDetails:{human:{status:"reported",halfLifeText:"~1 неделя (168 ч)",route:"Oral; RYBELSUS tablets 3/7/14 мг with SNAC",population:"Пациенты с диабетом 2 типа; исследования таблетированных форм у здоровых добровольцев",dose:"RYBELSUS oral tablets 3, 7 и 14 мг",tmax:"Около 1 ч после приёма таблетки",tmaxHours:1,bioavailability:"Абсолютная биодоступность 0.4–1% для таблеток RYBELSUS 3/7/14 мг",volumeDistribution:"Абсолютный V ~8 л у пациентов с диабетом 2 типа; apparent V/F derived ~800–2000 л",clearance:"Абсолютный CL ~0.04 л/ч; apparent CL/F derived ~4–10 л/ч",sourceUrl:PK_SOURCE.semaglutideOral.url,sourceLabel:"FDA/DailyMed RYBELSUS label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.semaglutideOral,168,"h"),tmax:pkParameter(PK_SOURCE.semaglutideOral,1,"h"),bioavailability:pkParameter(PK_SOURCE.semaglutideOral,0.007,"fraction",{range:[0.004,0.01]}),apparentVolume:pkParameter(PK_SOURCE.semaglutideOral,1142.9,"L",{range:[800,2000],evidence:"derived",method:"V/F derived from absolute V≈8 L divided by oral bioavailability F=0.4–1% from the same label."}),apparentClearance:pkParameter(PK_SOURCE.semaglutideOral,5.714,"L/h",{range:[4,10],evidence:"derived",method:"CL/F derived from absolute CL≈0.04 L/h divided by oral bioavailability F=0.4–1% from the same label."})},concentrationModel:{type:"one_compartment_first_order_absorption",apparentVolumeL:[800,2000],volumeBasis:"V/F",apparentClearanceLPerHour:[4,10],clearanceBasis:"CL/F",doseRangeMg:[3,14],note:"Oral RYBELSUS form only. Apparent V/F and CL/F are derived from label absolute V and CL divided by reported F range; F varies with oral formulation and dose, so the resulting band is intentionally wide."},graphEligible:true,halfLifeType:"terminal",note:"Пероральная форма моделируется отдельно от инъекционного semaglutide. Apparent V/F and CL/F are derived from label F, not directly reported as apparent values. The reported oral Tmax≈1 h, t½≈1 week and oral F 0.4–1% are human label values."},nonclinical:[]}},
 {id:"d72",name:"Orforglipron (oral; FOUNDAYO)",catalogType:"small_molecule",catalogStatus:"approved",
  regulatoryStatus:"Пероральный непептидный агонист GLP-1-рецептора; FDA label 2026. Человеческие параметры относятся к oral FOUNDAYO/соответствующей исследуемой формуляции.",
  aliases:["Orforglipron","LY3502970","FOUNDAYO","orforglipron tablets"],
  target:"GLP-1 receptor",mechanism:"Пероральный непептидный агонист GLP-1-рецептора",
  route:"oral",unit:"мг",halfLifeHours:39,halfLifeRangeHours:[29,49],pkEvidence:"label",trackable:true,
  sourceUrl:PK_SOURCE.orforglipron.url,sourceLabel:"FDA/DailyMed FOUNDAYO label (2026)",
  pkDetails:{human:{status:"reported_range",halfLifeText:"29–49 ч после oral dose",route:"Oral; FOUNDAYO tablets",population:"Здоровые участники и пациенты с избыточной массой тела (BMI ≥27) или ожирением; FDA label PK population",dose:"FOUNDAYO oral tablets; F measured after 0.8 mg, systemic CL in IV PK cohorts",tmax:"4–8 ч после oral dose",tmaxRangeHours:[4,8],bioavailability:"Geometric mean absolute oral bioavailability 77% after 0.8 mg",volumeDistribution:"Mean Vss ~285 л after IV dosing; not used as oral V/F",clearance:"Systemic CL 7.15 л/ч (IV); apparent CL/F derived ~9.29 л/ч using oral F 77%",sourceUrl:PK_SOURCE.orforglipron.url,sourceLabel:"FDA/DailyMed FOUNDAYO label, section 12.3",parameterEvidence:{halfLife:pkParameter(PK_SOURCE.orforglipron,39,"h",{range:[29,49]}),tmax:pkParameter(PK_SOURCE.orforglipron,6,"h",{range:[4,8]}),bioavailability:pkParameter(PK_SOURCE.orforglipron,0.77,"fraction"),apparentClearance:pkParameter(PK_SOURCE.orforglipron,7.15/0.77,"L/h",{evidence:"derived",method:"CL/F derived from systemic clearance 7.15 L/h divided by absolute oral F=0.77 after 0.8 mg."})},concentrationModel:{type:"one_compartment_first_order_absorption",clearanceBasis:"CL/F",apparentClearanceLPerHour:7.15/0.77,doseRangeMg:[0.8,17.2],note:"CL/F is derived from systemic clearance reported in the FDA label and absolute oral bioavailability F=77%. The 285 L value is IV steady-state Vss, not oral Vz/F, and is intentionally not substituted."},graphEligible:true,halfLifeType:"terminal",note:"Human oral tablet model; label indicates PK is similar in healthy subjects and patients with overweight/obesity. Most PK data were generated with the corresponding investigational formulation except the food-effect study. Apparent CL/F is derived, not directly reported."},nonclinical:[]}},
 {id:"d57",name:"Octreotide (immediate-release)",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Sandostatin","octreotide acetate","октреотид","SMS 201-995"],target:"Somatostatin receptors (преимущественно SSTR2/SSTR5)",
  mechanism:"Агонист соматостатиновых рецепторов; подавляет секрецию ряда гормонов",route:"subcutaneous",unit:"мкг",
  halfLifeHours:null,halfLifeRangeHours:[1.7,1.9],pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобренные лекарственные формы и показания зависят от страны и конкретного продукта. Здесь описана форма immediate-release, не LAR.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2022/019667s073lbl.pdf",sourceLabel:"FDA SANDOSTATIN label",
  pkDetails:{human:{status:"reported_range",halfLifeText:"1.7–1.9 ч (терминальный плазменный t½; immediate-release)",route:"SC и IV; короткодействующий octreotide",population:"Здоровые добровольцы",tmax:"~0.4 ч после SC",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2022/019667s073lbl.pdf",sourceLabel:"FDA SANDOSTATIN label, pharmacokinetics",graphEligible:true,note:"Диапазон сохраняется на графике как полоса. Не переносить на депо-форму octreotide LAR."},nonclinical:[]}},
 {id:"d58",name:"Lanreotide (depot)",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Somatuline Depot","lanreotide acetate","ланреотид"],target:"Somatostatin receptors (SSTR2 и SSTR5)",
  mechanism:"Длительно действующий агонист соматостатиновых рецепторов; лекарственная форма формирует подкожное депо",route:"subcutaneous",unit:"мг",
  halfLifeHours:null,pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для отдельных показаний, включая акромегалию и гастроэнтеропанкреатические нейроэндокринные опухоли; показания зависят от юрисдикции.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/215395s008lbl.pdf",sourceLabel:"FDA SOMATULINE DEPOT label",
  pkDetails:{human:{status:"reported",halfLifeText:"23–30 суток — период полувыведения/высвобождения из депо по маркировке; это release-limited профиль, не терминальный плазменный t½ свободного вещества",route:"Глубокое SC введение; depot formulation",population:"Здоровые участники и пациенты с акромегалией / GEP-NET",tmax:"Пик в течение первого дня после введения",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/215395s008lbl.pdf",sourceLabel:"FDA SOMATULINE DEPOT label, section 12.3",note:"Не включается в стандартную кривую терминального выведения: скорость профиля ограничена высвобождением из депо. Не сравнивать напрямую с короткодействующим octreotide."},nonclinical:[]}},
 {id:"d59",name:"Pasireotide (subcutaneous)",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Signifor","pasireotide diaspartate","пасиреотид"],target:"Somatostatin receptors (SSTR1, SSTR2, SSTR3, SSTR5)",
  mechanism:"Мульти-рецепторный агонист соматостатина",route:"subcutaneous",unit:"мг",
  halfLifeHours:null,halfLifeRangeHours:[10,13],pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для отдельных эндокринных показаний; профиль зависит от SC или LAR формы.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/200677s012lbl.pdf",sourceLabel:"FDA SIGNIFOR label",
  pkDetails:{human:{status:"reported_range",halfLifeText:"Эффективный t½ около 12 ч (в среднем 10–13 ч по разным дозовым когортам)",route:"SC; SIGNIFOR immediate-release",population:"Здоровые добровольцы в исследованиях многократных доз",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/200677s012lbl.pdf",sourceLabel:"FDA SIGNIFOR label, steady-state PK",graphEligible:true,note:"Это эффективный t½, рассчитанный по AUC accumulation ratio, а не отдельная оценка терминальной фазы. График помечает этот тип отдельно."},nonclinical:[]}},
 {id:"d60",name:"Teduglutide",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Gattex","Revestive","teduglutide rDNA","тедуглутид"],target:"GLP-2 receptor (GLP-2R)",
  mechanism:"Аналог GLP-2; активирует трофическую сигнализацию кишечника",route:"subcutaneous",unit:"мг",
  halfLifeHours:null,halfLifeRangeHours:[1.3,2],pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для синдрома короткой кишки у пациентов, зависимых от парентеральной поддержки; возрастные показания зависят от юрисдикции.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/203441s022lbl.pdf",sourceLabel:"FDA GATTEX label",
  pkDetails:{human:{status:"reported_range",halfLifeText:"~2 ч у здоровых взрослых; ~1.3 ч у взрослых с синдромом короткой кишки",route:"SC",population:"Здоровые участники и пациенты с short bowel syndrome",volumeDistribution:"~103 мл/кг",clearance:"~123 мл/ч/кг у здоровых взрослых; почечный клиренс",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/203441s022lbl.pdf",sourceLabel:"FDA GATTEX label, section 12.3",graphEligible:true,note:"График показывает диапазон между указанными взрослыми популяциями; нарушение функции почек может увеличить экспозицию."},nonclinical:[]}},
 {id:"d61",name:"Setmelanotide",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Imcivree","setmelanotide acetate","сетмеланотид"],target:"Melanocortin-4 receptor (MC4R)",
  mechanism:"Агонист MC4R; восстанавливает сигнал насыщения в отдельных генетических формах ожирения",route:"subcutaneous",unit:"мг",
  halfLifeHours:11,pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для снижения и поддержания массы тела при отдельных генетических заболеваниях, соответствующих инструкции; не является универсальным препаратом для снижения веса.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/213793s007lbl.pdf",sourceLabel:"FDA IMCIVREE label",
  pkDetails:{human:{status:"reported",halfLifeText:"~11 ч (эффективный период выведения)",route:"SC",population:"Взрослые и педиатрические пациенты в популяционном PK анализе",tmax:"Медиана ~8 ч",volumeDistribution:"~75.2 л",proteinBinding:"~79.1%",clearance:"~7.15 л/ч у типичного взрослого пациента в label model",excretion:"~39% дозы выведено неизменённым с мочой за 24 часа",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/213793s007lbl.pdf",sourceLabel:"FDA IMCIVREE label, section 12.3",graphEligible:true,note:"Значение относится к конкретной SC лекарственной форме и популяционному PK модели; показания и ограничения строго специфичны."},nonclinical:[]}},
 {id:"d62",name:"Abaloparatide",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Tymlos","abaloparatide-SC","абалопаратид"],target:"PTH1 receptor",
  mechanism:"Аналог паратиреоид-связанного белка (PTHrP); агонист PTH1R",route:"subcutaneous",unit:"мкг",
  halfLifeHours:1,pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для определённых взрослых пациентов с остеопорозом; назначение зависит от показаний и локальной инструкции.",
  sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=712143d9-e21e-4013-bb3b-3426a21060a8",sourceLabel:"DailyMed TYMLOS label, updated 2026-08-11, section 12.3",
  pkDetails:{human:{status:"reported",halfLifeText:"~1 ч",route:"SC",population:"Здоровые мужчины и женщины в PK исследованиях; профиль сопоставим между полами",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=712143d9-e21e-4013-bb3b-3426a21060a8",sourceLabel:"DailyMed TYMLOS label, updated 2026-08-11, section 12.3",tmax:"0.51 ч (диапазон 0.25–0.52 ч)",bioavailability:"36% (здоровые женщины, SC 80 мкг)",volumeDistribution:"~50 л",proteinBinding:"~70%",graphEligible:true,note:"Актуальная инструкция подтверждает t½ около 1 ч, Tmax, биодоступность, объём распределения и связывание с белками. В инструкции нет CL/F, поэтому этих параметров недостаточно для абсолютной модели мг/л. Экспозиция возрастает при тяжёлой почечной недостаточности."},nonclinical:[]}},
 {id:"d63",name:"Vosoritide",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Voxzogo","vosoritide acetate","восоритид"],target:"Natriuretic peptide receptor B (NPR-B / NPR2)",
  mechanism:"Аналог C-type natriuretic peptide; активирует NPR-B и регулирует эндохондральный рост костей",route:"subcutaneous",unit:"мкг",
  halfLifeHours:null,halfLifeRangeHours:[21/60,27.9/60],pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для увеличения линейного роста у детей с ахондроплазией при открытых зонах роста; показания зависят от возраста и инструкции.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/214938s004lbl.pdf",sourceLabel:"FDA VOXZOGO label",
  pkDetails:{human:{status:"reported_range",halfLifeText:"21.0 ± 4.7 до 27.9 ± 9.9 мин в зависимости от периода наблюдения",route:"SC ежедневно",population:"Педиатрические пациенты с ахондроплазией; наблюдение до 52 недель",tmax:"Медиана ~15 мин",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/214938s004lbl.pdf",sourceLabel:"FDA VOXZOGO label, section 12.3",graphEligible:true,note:"Диапазон отражает mean ± SD в разные периоды терапии; график показывает внешний диапазон опубликованных средних, не индивидуальный прогноз."},nonclinical:[]}},
 {id:"d64",name:"Icatibant",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Firazyr","icatibant acetate","икатибант"],target:"Bradykinin B2 receptor (BDKRB2)",
  mechanism:"Селективный конкурентный антагонист брадикининового B2-рецептора",route:"subcutaneous",unit:"мг",
  halfLifeHours:1.4,pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Одобрен для лечения острых приступов наследственного ангионевротического отёка у отдельных групп пациентов; это не средство для общего воспаления.",
  sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=aeb5406c-9501-4f43-8134-5b02a7fa7451",sourceLabel:"DailyMed ICATIBANT label",
  pkDetails:{human:{status:"reported",halfLifeText:"1.4 ± 0.4 ч (mean ± SD)",route:"SC",population:"96 здоровых участников; профиль при HAE сходен",tmax:"~0.75 ч",bioavailability:"~97%",volumeDistribution:"Vss ~29 л",clearance:"245 ± 58 мл/мин",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=aeb5406c-9501-4f43-8134-5b02a7fa7451",sourceLabel:"DailyMed ICATIBANT label, section 12.3",graphEligible:true,note:"Официальная маркировка описывает средний терминальный elimination half-life; клиренс и экспозиция меняются с возрастом."},nonclinical:[]}},
 {id:"d65",name:"Eptifibatide",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Integrilin","eptifibatide injection","эптифибатид"],target:"Platelet glycoprotein IIb/IIIa (integrin αIIbβ3)",
  mechanism:"Циклический гептапептид; блокирует связывание фибриногена с тромбоцитами",route:"IV",unit:"мг",
  halfLifeHours:2.5,pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Внутривенный антитромбоцитарный препарат для определённых острых коронарных ситуаций; это не исследовательский пептид для самостоятельного использования.",
  sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=c0781dae-3ef6-4cab-b084-01d2e45f3764",sourceLabel:"DailyMed EPTIFIBATIDE label",
  pkDetails:{human:{status:"reported",halfLifeText:"~2.5 ч (плазменный elimination half-life)",route:"IV bolus / infusion",population:"Пациенты с коронарной болезнью сердца и здоровые добровольцы",proteinBinding:"~25%",clearance:"~55 мл/кг/ч при коронарной болезни",excretion:"Почечный клиренс составляет примерно половину общего; значительная часть выводится неизменённой",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=c0781dae-3ef6-4cab-b084-01d2e45f3764",sourceLabel:"DailyMed EPTIFIBATIDE label, section 12.3",graphEligible:true,note:"Плазменный t½ зависит от почечного клиренса; показан только как справочная PK характеристика."},nonclinical:[]}},
 {id:"d66",name:"Ganirelix acetate",catalogType:"peptide",catalogStatus:"approved",
  aliases:["Orgalutran","Antagon","ganirelix","ганиреликс"],target:"Gonadotropin-releasing hormone receptor (GnRHR)",
  mechanism:"Конкурентный антагонист GnRH-рецептора гипофиза; подавляет секрецию LH/FSH",route:"subcutaneous",unit:"мкг",
  halfLifeHours:null,halfLifeRangeHours:[12.8,16.2],pkEvidence:"label",trackable:true,catalogFeatured:true,
  regulatoryStatus:"Применяется в отдельных протоколах контролируемой стимуляции яичников; показания и режим строго определяются репродуктивным специалистом.",
  sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2020/021057s020lbl.pdf",sourceLabel:"FDA GANIRELIX label",
  pkDetails:{human:{status:"reported_range",halfLifeText:"12.8 ± 4.3 ч после однократной SC дозы; 16.2 ± 1.6 ч после повторных ежедневных введений",route:"SC",population:"Здоровые взрослые женщины; single dose и 7-day repeat-dose cohorts",tmax:"~1.1 ч",bioavailability:"~91.1%",volumeDistribution:"Vd/F ~43.7 л после однократной дозы",sourceUrl:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2020/021057s020lbl.pdf",sourceLabel:"FDA GANIRELIX label, Table I",graphEligible:true,note:"График отображает интервал средних значений single-dose и multiple-dose; показатели индивидуальной вариабельности приведены отдельно в тексте."},nonclinical:[]}},
 {id:"d67",name:"G-012",catalogType:"small_molecule",catalogStatus:"preclinical",regulatoryStatus:"Доклинический ковалентный ингибитор FGFR3; клиническая PK у людей не установлена.",aliases:["G-012","G012"],target:"FGFR3",mechanism:"Ковалентное ингибирование FGFR3; доклинический кандидат",route:"other",unit:"мг",halfLifeHours:null,pkEvidence:"preclinical",trackable:false,catalogFeatured:true,sourceUrl:"https://pubs.acs.org/jmcmar/article/69/21/24975/5453792/FGFR3-Selectivity-in-Drug-Discovery-Biological",sourceLabel:"Journal of Medicinal Chemistry 2026 review",pkDetails:{human:{status:"not_established",halfLifeText:"Человеческий t½ не установлен; кандидат описан на доклиническом уровне."},nonclinical:[]}},
 {id:"d68",name:"TYRA-430",catalogType:"small_molecule",catalogStatus:"clinical",regulatoryStatus:"Исследуемый ингибитор FGFR4/3; по состоянию на 2026 год компания сообщает о программе Phase 1.",aliases:["TYRA-430","FGFR4/3-biased inhibitor"],target:"FGFR4 / FGFR3",mechanism:"FGFR4/3-biased ингибитор малой молекулы",route:"oral",unit:"мг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,catalogFeatured:true,sourceUrl:"https://tyra.bio/pipeline/",sourceLabel:"Tyra Biosciences development pipeline",pkDetails:{human:{status:"not_established",halfLifeText:"Публичный численный человеческий t½ в проверенном источнике не указан."},nonclinical:[]}},
 {id:"d70",name:"CGT4859",catalogType:"small_molecule",catalogStatus:"clinical",regulatoryStatus:"NCT06777316 — открытое исследование фазы I/II у взрослых с холангиокарциномой или другими FGFR2/3-изменёнными опухолями; запись NCI указывает, что набор закрыт. Одобренного показания нет.",aliases:["CGT-4859"],target:"FGFR2 / FGFR3",mechanism:"Обратимый ингибитор FGFR2/3",route:"oral",unit:"мг",halfLifeHours:null,pkEvidence:"unverified",trackable:false,catalogFeatured:true,sourceUrl:"https://clinicaltrials.gov/study/NCT06777316",sourceLabel:"ClinicalTrials.gov study NCT06777316",pkDetails:{human:{status:"not_established",halfLifeText:"Численный человеческий t½ не внесён без подтверждённого первичного PK-источника."},nonclinical:[]}}
);

/* Human t½ ranges remain ranges. The graph renders an envelope rather than inventing a point estimate. */
function builtinById(id){return DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).find(x=>x.id===id);}
function setRange(id, range, text){
 const item=builtinById(id); if(!item) throw new Error("Missing built-in "+id);
 item.halfLifeHours=null;
 item.halfLifeRangeHours=range;
 if(text)item.pkDetails.human.halfLifeText=text;
 item.pkDetails.human.graphEligible=true;
 if(item.pkEvidence==="label")item.pkDetails.human.confidence="high";
 else if(item.pkEvidence==="human_study")item.pkDetails.human.confidence="moderate";
 if(!item.pkDetails.human.confidenceLabel&&item.pkDetails.human.confidence){
  item.pkDetails.human.confidenceLabel=item.pkDetails.human.confidence==="high"?"Высокий: официальный источник/инструкция":"Умеренный: опубликованные данные у людей";
 }
}
setRange("d18",[120,144],"~5–6 дней (120–144 ч; FDA label, cohort/population range)");
setRange("d19",[134,165],"134–165 ч (5.6–6.9 суток; geometric means by single-dose cohort; Phase 1b/2 summary ~6 days)");
setRange("d49",[139.2,194.4],"5.8–8.1 суток (139.2–194.4 ч; SC, human study)");
setRange("d53",[0.5,2.08],"0.5–2.08 ч (dose-dependent range after single IV administration; full-length thymosin β4)");
setRange("d54",[159,195],"159–195 ч (single-dose SC cohorts; cagrilintide)");
setRange("d55",[118,130],"118–126 ч after first dose; 125–130 ч after repeat 6 mg dosing");
/* Keep the published human t½/Tmax provenance explicit; lack of V/F or CL/F still blocks mg/L. */
(function ensureMazdutideParameterEvidence(){
 const item=builtinById("d56");
 const human=item&&item.pkDetails&&item.pkDetails.human;
 if(!human)return;
 human.halfLifeText=human.halfLifeText||"150.9–403.5 ч (наблюдаемый диапазон Phase 1b; высокая межиндивидуальная вариабельность)";
 human.tmax=human.tmax||"Median около 72 ч; наблюдаемый диапазон 11.8–120 ч";
 human.tmaxHours=human.tmaxHours||72;
 human.tmaxRangeHours=human.tmaxRangeHours||[11.8,120];
 human.route=human.route||"SC; mazdutide / IBI362 / LY3305677";
 human.population=human.population||PK_SOURCE.mazdutide.population;
 human.dose=human.dose||PK_SOURCE.mazdutide.dose;
 human.sourceUrl=human.sourceUrl||PK_SOURCE.mazdutide.url;
 human.parameterEvidence=human.parameterEvidence||{
  halfLife:pkParameter(PK_SOURCE.mazdutide,277.2,"h",{range:[150.9,403.5]}),
  tmax:pkParameter(PK_SOURCE.mazdutide,72,"h",{range:[11.8,120]})
 };
})();

/* Ensure directly declared range records have a source tier too (not only ranges created by setRange). */
DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(item=>{
 if(!Array.isArray(item.halfLifeRangeHours))return;
 const human=item.pkDetails&&item.pkDetails.human;
 if(!human)return;
 if(item.pkEvidence==="label")human.confidence="high";
 else if(item.pkEvidence==="human_study")human.confidence="moderate";
 if(!human.confidenceLabel&&human.confidence){
  human.confidenceLabel=human.confidence==="high"?"Высокий: официальный источник/инструкция":"Умеренный: опубликованные данные у людей";
 }
});
/* Hexarelin animal PK remains in nonclinical evidence; no human concentration PK is established. */
function addReference(id,reference){
 const item=builtinById(id); if(!item)throw new Error("Missing reference record "+id);
 item.pkDetails=item.pkDetails||{};
 item.pkDetails.referenceEstimate=reference;
}
addReference("d2",{label:"Ближайшая связанная молекула: full-length thymosin β4",valueText:"0.5–2.08 ч у людей после IV введения",relationship:"TB-500 fragment is not the same molecule; this is parent-protein comparator data, not TB-500 t½.",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC8419156/",sourceLabel:"Human PK study of full-length thymosin β4 (NL005)"});
addReference("d3",{label:"Ближайший GHRH-аналог: sermorelin",valueText:"11–12 мин после SC введения у людей",relationship:"Sermorelin is a related GHRH(1-29) analogue, not CJC-1295 no-DAC; value is not assigned to CJC.",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",sourceLabel:"Human PK review of GHRH analogues"});
addReference("d9",{label:"Ближайший клинически изученный агонист melanocortin receptors: bremelanotide (PT-141)",valueText:"~2.7 ч (SC; range 1.9–4.0 ч)",relationship:"Same broad receptor family, different peptide; not Melanotan II t½.",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f1d0c1b5-2f39-4bad-a6a4-0066e3ad5dcf",sourceLabel:"DailyMed VYLEESI label"});
addReference("d17",{label:"Ближайший GHRH-аналог: sermorelin",valueText:"11–12 мин после SC введения у людей",relationship:"Sermorelin is native GHRH(1-29); modified GRF 1-29 is a distinct analogue. No direct value is assigned.",sourceUrl:"https://onlinelibrary.wiley.com/doi/10.1002/rco2.9",sourceLabel:"Human PK review of GHRH analogues"});
addReference("d44",{label:"Сравнение с нативным IGF-1",valueText:"~10 мин для свободного нативного IGF-1",relationship:"IGF-1 LR3 has reduced IGF-binding-protein interaction; native IGF-1 half-life cannot be transferred to LR3.",sourceUrl:"https://www.compoundedevidence.com/monographs/igf-1-lr3/pharmacology/",sourceLabel:"IGF-1 LR3 pharmacology review"});
addReference("d31",{label:"Собственные человеческие данные расходятся между источниками",valueText:"33.5 ч в исторической инструкции; FDA NDA review reports a shorter ~11.6 ч estimate",relationship:"This is the same molecule, not an analogue. Keep both source contexts visible; the displayed historical label value is not silently replaced.",sourceUrl:"https://dailymed.nlm.nih.gov/dailymed/downloadpdffile.cfm?setId=af9a96cf-1cd7-8ace-e053-2a95a90a18cc",sourceLabel:"Historical US infigratinib label"});
/* Nonclinical values remain visibly separate from human and are not eligible for the human residual curve. */
{
 const humanin=builtinById("d50");
 humanin.pkDetails.nonclinical=[
  {species:"Mouse; native humanin",route:"IP; plasma immunoassay",halfLifeText:"<1 ч (animal estimate)",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC3776863/"},
  {species:"Rat; HNG humanin analogue (not native humanin)",route:"IP; plasma immunoassay",halfLifeText:">4 ч (analogue; animal data)",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC3776863/"}
 ];
 humanin.pkDetails.evidenceNote="No human PK. Species and analogue differences are retained; neither animal result is used as a human t½.";
}
builtinById("d39").pkDetails.evidenceNote="No dedicated PK study of MOTS-c has been published in any species; no defensible half-life proxy is available. The plasma estimate sometimes repeated online is based on an immunoassay and is not a validated PK measurement.";
builtinById("d40").pkDetails.evidenceNote="No formally characterised KPV plasma t½ was found in humans or animals. A structural-class guess is not displayed as a numerical half-life.";
builtinById("d58").pkDetails.human.halfLifeType="depot_release";
builtinById("d59").pkDetails.human.halfLifeType="effective";
builtinById("d61").pkDetails.human.halfLifeType="effective";

/* Action classes are mechanism-oriented; uncertain mechanisms are explicitly marked. */
const ACTION_CLASSES={
 growth_hormone_axis:"Ось GHRH / GHSR и секреция гормона роста",
 neuroactive_peptides:"Нейроактивные пептиды (механизм ограниченно изучен)",
 melanocortin:"Меланокортиновая сигнализация",
 tissue_repair:"Тканевая репарация / цитоскелет (экспериментально)",
 copper_signalling:"Медно-связывающая и матриксная сигнализация",
 uncertain_cellular:"Клеточная сигнализация (мишень не установлена)",
 immunomodulatory:"Иммуномодуляция / воспалительная сигнализация",
 incretin_metabolic:"Инкретиновая и метаболическая регуляция",
 amylin_satiety:"Амилиновые рецепторы / насыщение",
 bone_mineral:"Костно-минеральная гормональная сигнализация",
 glucagon_metabolic:"Глюкагоновая регуляция обмена",
 fgfr_inhibitors:"Ингибиторы FGFR (малые молекулы)",
 mitochondrial:"Митохондриальная сигнализация",
 anti_inflammatory:"Противовоспалительная / меланокортиновая сигнализация",
 antimicrobial:"Врожденный иммунитет / антимикробная активность",
 myostatin_activin:"Миостатин / активин / TGF-β",
 igf_growth:"IGF / ростовые факторы",
 reproductive:"Репродуктивная нейроэндокринная ось",
 somatostatin:"Соматостатиновые рецепторы",
 gut_trophic:"Трофическая сигнализация кишечника (GLP-2)",
 skeletal_growth:"NPR-B / C-type natriuretic peptide и рост скелета",
 bradykinin:"Брадикининовый B2-рецептор",
 antiplatelet:"Антитромбоцитарная блокада GPIIb/IIIa",
 androgen:"Андрогенная сигнализация",
 metabolic_enzyme:"Метаболические ферменты и AMP-киназная сигнализация",
 vascular_targeting:"Сосудистые мишени / ангиогенез",
 cellular_senescence:"Клеточное старение / p53–FOXO4",
 redox_metabolism:"Редокс-сигнализация / NAD⁺",
 extracellular_matrix:"Внеклеточный матрикс / косметические пептиды",
 monoamine_transport:"Транспорт моноаминов / нейромедиаторная сигнализация",
 nuclear_receptor_metabolism:"Метаболические ядерные рецепторы (ERR)",
 neurotransmitter_release:"Нейромедиаторный выброс / SNARE",
 combinations:"Комбинации нескольких компонентов",
 other_research:"Другой / механизм недостаточно установлен"
};
const ACTION_CLASS_BY_ID={
 d1:"tissue_repair",d2:"tissue_repair",d3:"growth_hormone_axis",d4:"growth_hormone_axis",d5:"growth_hormone_axis",d6:"growth_hormone_axis",
 d7:"neuroactive_peptides",d8:"neuroactive_peptides",d9:"melanocortin",d10:"melanocortin",d11:"copper_signalling",d12:"uncertain_cellular",
 d13:"immunomodulatory",d14:"growth_hormone_axis",d15:"growth_hormone_axis",d16:"growth_hormone_axis",d17:"growth_hormone_axis",
 d18:"incretin_metabolic",d19:"incretin_metabolic",d20:"incretin_metabolic",d21:"androgen",d22:"incretin_metabolic",d23:"incretin_metabolic",
 d24:"incretin_metabolic",d25:"incretin_metabolic",d26:"amylin_satiety",d27:"bone_mineral",d28:"bone_mineral",d29:"glucagon_metabolic",
 d30:"fgfr_inhibitors",d31:"fgfr_inhibitors",d32:"fgfr_inhibitors",d33:"fgfr_inhibitors",d34:"fgfr_inhibitors",d35:"fgfr_inhibitors",
 d36:"fgfr_inhibitors",d38:"fgfr_inhibitors",d39:"mitochondrial",d40:"anti_inflammatory",d41:"growth_hormone_axis",d42:"antimicrobial",
 d43:"myostatin_activin",d44:"igf_growth",d45:"igf_growth",d46:"fgfr_inhibitors",d47:"fgfr_inhibitors",d48:"mitochondrial",
 d49:"growth_hormone_axis",d50:"mitochondrial",d51:"reproductive",d52:"immunomodulatory",d53:"tissue_repair",d54:"amylin_satiety",
 d55:"incretin_metabolic",d56:"incretin_metabolic",d57:"somatostatin",d58:"somatostatin",d59:"somatostatin",d60:"gut_trophic",
 d61:"melanocortin",d62:"bone_mineral",d63:"skeletal_growth",d64:"bradykinin",d65:"antiplatelet",d66:"reproductive",
 d67:"fgfr_inhibitors",d68:"fgfr_inhibitors",d70:"fgfr_inhibitors",
 d71:"incretin_metabolic",d72:"incretin_metabolic",
 d102:"androgen",d103:"androgen",d73:"androgen",d74:"androgen",d75:"androgen",d76:"androgen",d77:"androgen",d78:"androgen",d79:"androgen",d80:"androgen",d81:"androgen",d82:"androgen",d83:"androgen",d84:"androgen",d85:"androgen",d86:"androgen",d87:"androgen",d88:"androgen",d89:"androgen",d90:"androgen",d91:"androgen",d92:"androgen",d93:"androgen",d94:"androgen",d95:"androgen",d96:"androgen",d97:"androgen",d98:"androgen",d99:"growth_hormone_axis",d100:"igf_growth",d101:"androgen"
};
DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(item=>{
 item.actionClass=ACTION_CLASS_BY_ID[item.id]||"other_research";
 item.actionClassLabel=ACTION_CLASSES[item.actionClass];
});
const ARCHIVED_CATALOG_IDS = new Set([]);
const FEATURED_CATALOG_IDS = new Set([
 "d1","d2","d3","d4","d6","d7","d8","d9","d10","d11","d13","d14","d15","d16","d18","d19","d20",
 "d21","d39","d40","d41","d42","d43","d44","d45","d48","d49","d50","d51","d52","d53","d54","d55","d56","d57","d58","d59","d60","d61","d62","d63","d64","d65","d66","d67","d68","d70","d102","d73","d74","d76","d77","d80","d82","d89","d92","d99","d100","d101"
]);
DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(item=>{
 if(!item.lastVerified)item.lastVerified=PK_VERIFIED_ON;
 item.catalogVisible=!ARCHIVED_CATALOG_IDS.has(item.id);
 item.catalogFeatured=FEATURED_CATALOG_IDS.has(item.id);
 if(!item.pkDetails){
  const source=item.sourceUrl||"";
  const known=["label","human_study"].includes(item.pkEvidence)&&Number(item.halfLifeHours)>0&&/^https:\/\//.test(source);
  item.pkDetails={human:known?{status:"reported",halfLifeText:"~"+item.halfLifeHours+" ч",route:item.route,sourceUrl:source,graphEligible:true,note:"Дополнительные параметры требуют сверки с первичным источником."}:{status:"not_established",halfLifeText:"Проверенное численное человеческое t½ не внесено."},nonclinical:[]};
 }
 const human = item.pkDetails && item.pkDetails.human;
 if (human && typeof item.halfLifeHours === "number" && Number.isFinite(item.halfLifeHours) && item.halfLifeHours > 0) {
  const source = human.sourceUrl || item.sourceUrl;
  if (typeof source === "string" && /^https:\/\//.test(source)) human.sourceUrl = source;
  if (!human.confidence) {
   if (item.pkEvidence === "label") human.confidence = "high";
   else if (item.pkEvidence === "human_study") human.confidence = "moderate";
  }
  if (!human.confidenceLabel && human.confidence) {
   human.confidenceLabel = human.confidence === "high"
    ? "Высокий: источник — официальная инструкция"
    : "Умеренный: источник — опубликованное исследование у людей";
  }
 }
 item.doseDefault=false;
 ["typicalDose","frequency","cycle","stackWith","reconstitution","storage","pros","cons","notes"].forEach(k=>delete item[k]);
});
const FOCUS_AREA_LABELS = Object.freeze({
  weight_loss: "Снижение веса",
  recovery: "Восстановление",
  muscle_growth: "Мышцы / ГР",
  neuro: "Нейро",
  antiaging: "Антивозраст",
  immunity: "Иммунитет",
  skin: "Кожа",
  libido: "Либидо"
});
const FOCUS_LABELS = FOCUS_AREA_LABELS;
const CATALOG_TYPE_LABELS = Object.freeze({
  peptide: "Пептид / белок",
  steroid: "ААС / анаболический стероид",
  small_molecule: "Малая молекула",
  hormone: "Гормон / другое",
  blend: "Смесь / комплекс",
  other: "Не классифицировано"
});
function catalogTypeLabel(type) {
  return CATALOG_TYPE_LABELS[type] || CATALOG_TYPE_LABELS.peptide;
}
function cloneCatalogRecord(record){return record==null?record:JSON.parse(JSON.stringify(record));}
function mergeCatalogDefaults(saved){
 const source=Array.isArray(saved)?saved.filter(p=>p&&typeof p.id==="string"):[];
 const byId=new Map(source.map(p=>[p.id,p]));
 const keys=["name","catalogType","catalogStatus","catalogVisible","catalogFeatured","regulatoryStatus","aliases","target","mechanism","route","unit","halfLifeHours","halfLifeRangeHours","actionClass","actionClassLabel","pkEvidence","pkDetails","absorptionLagHours","trackable","sourceUrl","sourceLabel","sources","lastVerified","doseDefault","focusAreas","recordOrigin","catalogNote","userReportedTime","catalogCuration","mixture","componentIds","compositionNote","scheduleEligible"];
 DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS).forEach(def=>{
  const old=byId.get(def.id);
  if(!old){byId.set(def.id,cloneCatalogRecord(def));return;}
  keys.forEach(k=>{if(Object.prototype.hasOwnProperty.call(def,k))old[k]=cloneCatalogRecord(def[k]);else delete old[k];});
  old.isCustom=false;
  old.doseDefault=false;
  ["typicalDose","frequency","cycle","stackWith","reconstitution","storage","pros","cons","notes"].forEach(k=>delete old[k]);
 });
 return [...byId.values()];
}
function hasValidatedHumanPK(item){
 const h=item&&item.pkDetails&&item.pkDetails.human,source=h&&(h.sourceUrl||item.sourceUrl);
 const scalar=Number(item&&item.halfLifeHours)>0;
 const range=Array.isArray(item&&item.halfLifeRangeHours)&&item.halfLifeRangeHours.length===2&&
  item.halfLifeRangeHours.every(v=>Number.isFinite(Number(v))&&Number(v)>0)&&
  Number(item.halfLifeRangeHours[0])<=Number(item.halfLifeRangeHours[1]);
 return !!item&&!!h&&h.graphEligible===true&&["label","human_study"].includes(item.pkEvidence)&&
  (scalar||range)&&/^https:\/\//.test(source||"");
}


const REGULATORY_STATUS_OVERRIDES = {
 d1: {catalogStatus:'research', regulatoryStatus:'США: BPC-157 не одобрен FDA как лекарственный препарат. С 30.10.2026 опубликована политика HHS по 503A enforcement discretion только для BPC-157 acetate и только при выполнении всех условий политики; Appendix B указывает SC, IM, oral и topical формы. Это не FDA approval и не окончательное включение в 503A bulks list; свободная форма, иные соли и продукты без требуемого CoA не охватываются автоматически.', sources:[{label:'FDA: compounding safety information for BPC-157',url:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks'},{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: exact identity, quality and route limitations',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d2: {catalogStatus:'research', regulatoryStatus:'США: TB-500 — семиаминокислотный фрагмент thymosin beta-4 (LKKTETQ), а не полноразмерный TB4. С 30.10.2026 политика HHS по 503A предусматривает enforcement discretion только для TB-500 acetate в SC/IM инъекционных формах при выполнении всех условий политики и требований к CoA. Это не FDA approval и не окончательное включение в 503A bulks list; другие соли, формы и коммерческие продукты автоматически не охватываются.', sources:[{label:'FDA: compounding safety information for TB-500',url:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks'},{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: exact identity, quality and route limitations',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d7: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Семакс имеет действующую регистрацию в РФ как конкретная интраназальная лекарственная форма; это не FDA/EMA approval. В США Semax free base включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только для intranasal use и при выполнении всех условий политики. Это не одобрение FDA и не разрешение других солей, путей введения или продуктов.', sourceUrl:'https://grls.pharm-portal.ru/grls/8cd94589-2f90-45a7-92b9-7dfd4e80e86b?page=468&sort%5Breg_date%5D=desc&sort%5Btrade_name%5D=', sourceLabel:'GRLS-linked current Russian registration record for Semax', sources:[{label:'Russian registration record for Semax',url:'https://grls.pharm-portal.ru/grls/8cd94589-2f90-45a7-92b9-7dfd4e80e86b?page=468&sort%5Breg_date%5D=desc&sort%5Btrade_name%5D='},{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: Semax free-base identity and intranasal limitation',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d8: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Селанк имеет действующую российскую регистрацию как конкретные интраназальные капли 0,15% (регистрационная запись ЛП-№(010951)-(РГ-RU), 2025). Это не означает одобрение FDA/EMA и не распространяется на другие формы или продукты.', sourceUrl:'https://www.rlsnet.ru/drugs/selank-36612', sourceLabel:'Russian product instruction for Selank, registration LP-010951', sources:[{label:'Current Russian product instruction and registration number',url:'https://www.rlsnet.ru/drugs/selank-36612'},{label:'GRLS-linked registration record',url:'https://grls.pharm-portal.ru/grls/334ef9a5-f4ce-4ba1-97e3-ee2672df24d3?page=338&sort%5Breg_date%5D=desc&sort%5Btrade_name%5D='}]},
 d9: {catalogStatus:'research', regulatoryStatus:'Melanotan II не имеет подтверждённого FDA/EMA marketing authorisation. Не путать с afamelanotide (Scenesse): у него отдельная зарегистрированная имплант-форма и узкое показание при эритропоэтической протопорфирии; одобрение Scenesse не распространяется на Melanotan II.', sources:[{label:'FDA/EMA approved afamelanotide is a distinct product and indication',url:'https://www.ema.europa.eu/en/medicines/human/EPAR/scenesse'}]},
 d11: {catalogStatus:'research', regulatoryStatus:'GHK-Cu не является FDA-approved лекарственным препаратом. FDA относит GHK-Cu для неинъекционных путей к 503A Category 1 (under evaluation), а компаундированные инъекционные формы отдельно связывает с риском иммуногенности, агрегации и пептидных примесей. Category 1 — не одобрение лекарства и не подтверждение эффективности косметических заявлений.', sourceUrl:'https://www.fda.gov/media/94155/download?attachment=', sourceLabel:'FDA 503A bulk substances list, updated May 14 2026', sources:[{label:'FDA 503A category update for non-injectable GHK-Cu',url:'https://www.fda.gov/media/94155/download?attachment='},{label:'FDA safety concerns for injectable GHK-Cu',url:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks'}]},
 d12: {catalogStatus:'research', regulatoryStatus:'Epitalon не является FDA-approved лекарственным препаратом. С 30.10.2026 политика HHS по 503A предусматривает enforcement discretion только для Epitalon acetate в SC/IM инъекционных формах, отпускаемых в intermittent courses, при выполнении всех условий политики и требований к CoA. Это не FDA approval и не окончательное включение в 503A bulks list; другие соли, формы и режимы автоматически не охватываются.', sources:[{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: Epitalon acetate identity and route/form limitations',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d13: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Thymosin alpha-1 (thymalfasin/Zadaxin) не имеет одобрения FDA или EMA. Препараты/регистрации встречаются в отдельных странах; статус, форма и показания нужно проверять по конкретному национальному реестру. Клинические исследования не равны универсальному международному разрешению.', sources:[{label:'PubMed: thymosin alpha-1 clinical evidence',url:'https://pubmed.ncbi.nlm.nih.gov/?term=thymosin+alpha-1+clinical+trial'}]},
 d14: {catalogStatus:'approved', regulatoryStatus:'Tesamorelin (Egrifta SV/WR) одобрен FDA для уменьшения избытка абдоминального жира у взрослых с ВИЧ-ассоциированной липодистрофией. Не показан для общего снижения веса; долгосрочная сердечно-сосудистая безопасность не установлена. Форма и инструкция имеют значение.', sourceUrl:'https://dailymed-beta.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3d783378-b02d-4f19-99dd-0fc91a042224', sourceLabel:'DailyMed EGRIFTA SV label, updated July 2026', sources:[{label:'FDA/DailyMed EGRIFTA SV indication and limitations',url:'https://dailymed-beta.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3d783378-b02d-4f19-99dd-0fc91a042224'}]},
 d15: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Sermorelin acetate (Geref) получил FDA approval в 1997 году для конкретного педиатрического показания; продукт позднее был прекращён и находится в discontinued drug product list. FDA в 2013 определило, что Geref не был снят с рынка по причинам безопасности или эффективности. Историческое одобрение не означает текущую доступность или разрешение компаундированных продуктов.', sources:[{label:'FDA orphan drug record: Geref marketing approval',url:'https://www.accessdata.fda.gov/scripts/opdlisting/oopd/detailedIndex.cfm?cfgridkey=24687'},{label:'Federal Register: Geref not withdrawn for safety/effectiveness',url:'https://www.govinfo.gov/content/pkg/FR-2013-03-04/html/2013-04827.htm'}]},
 d16: {catalogStatus:'research', regulatoryStatus:'Hexarelin имеет опубликованные исследования человеческого гормонального ответа, но одобренный FDA/EMA лекарственный продукт и зарегистрированное терапевтическое показание не установлены.', sources:[{label:'PubMed: human hexarelin pharmacology',url:'https://pubmed.ncbi.nlm.nih.gov/8719303/'},{label:'PubMed: prolactin and cortisol response',url:'https://pubmed.ncbi.nlm.nih.gov/8954038/'}]},
 d17: {catalogStatus:'research', regulatoryStatus:'Mod GRF 1-29 (CJC-1295 без DAC) не имеет подтверждённого FDA/EMA marketing authorisation. Не смешивать с CJC-1295 с DAC: это разные молекулярные формы с разной фармакокинетикой.', sources:[{label:'FDA compounding safety context for CJC-1295',url:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks'}]},
 d18: {catalogStatus:'approved', regulatoryStatus:'Tirzepatide имеет FDA-approved продукты с разными показаниями: Mounjaro — контроль гликемии при диабете 2 типа (с дополнительными показаниями по актуальной инструкции), Zepbound — длительное снижение/поддержание веса у взрослых с ожирением или избыточным весом с коморбидностью и лечение умеренного/тяжёлого OSA у взрослых с ожирением. Одобрение конкретного бренда/показания не переносится на нерегулируемые смеси.', sourceUrl:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=487cd7e7-434c-4925-99fa-aa80b1cc776b', sourceLabel:'DailyMed ZEPBOUND label, updated November 2026', sources:[{label:'DailyMed ZEPBOUND current label',url:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=487cd7e7-434c-4925-99fa-aa80b1cc776b'},{label:'DailyMed MOUNJARO current label',url:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d2d7da5d-ad07-4228-955f-cf7e355c8cc0'}]},
 d19: {catalogStatus:'research', regulatoryStatus:'Retatrutide остаётся исследовательским тройным агонистом GLP-1/GIP/glucagon; по состоянию на декабрь 2026 года Lilly сообщает о продолжающихся исследованиях фазы III. FDA и другие регуляторы не одобрили препарат; коммерческие продукты под этим названием не являются зарегистрированным лекарством.', sources:[{label:'Developer statement: retatrutide remains investigational, October 2026',url:'https://www.lilly.com/news/stories/what-to-know-about-retatrutide'},{label:'ClinicalTrials.gov: retatrutide trials',url:'https://clinicaltrials.gov/search?term=retatrutide'}]},
 d20: {catalogStatus:'approved', regulatoryStatus:'Инъекционные формы semaglutide (Ozempic и Wegovy) имеют FDA-approved показания, различающиеся по бренду и инструкции. Эта карточка относится к инъекционным формам; пероральный semaglutide вынесен в отдельную карточку d71. Пероральная и инъекционная формы имеют разные инструкции и PK; не переносить статус одной формы на другую.', sourceUrl:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ee06186f-2aa3-4990-a760-757579d8f77b', sourceLabel:'DailyMed WEGOVY current label, June 2026', sources:[{label:'DailyMed WEGOVY label',url:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ee06186f-2aa3-4990-a760-757579d8f77b'},{label:'DailyMed OZEMPIC label',url:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=42bdd912-2393-44c4-b7e0-47672ca28991'}]},
 d21: {catalogStatus:'approved', regulatoryStatus:'Testosterone enanthate имеет действующие FDA-approved human prescription injection products для заместительной терапии при подтверждённом дефиците тестостерона у мужчин. Это не одобрение спортивного применения; продукт и показания должны соответствовать инструкции.', sourceUrl:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=82a98132-9d5f-40a5-8c4f-f52f2a5de60e', sourceLabel:'DailyMed testosterone enanthate label, June 2026', sources:[{label:'DailyMed testosterone enanthate current label',url:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=82a98132-9d5f-40a5-8c4f-f52f2a5de60e'},{label:'Federal Register FDA determination on Delatestryl',url:'https://public-inspection.federalregister.gov/2024-17649.pdf'}]},
 d39: {catalogStatus:'research', regulatoryStatus:'MOTS-c не является FDA-approved лекарством. С 30.10.2026 политика HHS по 503A предусматривает enforcement discretion только для MOTS-c acetate в SC/IM инъекционных формах при выполнении всех условий политики и требований к CoA. Это не FDA approval и не окончательное включение в 503A bulks list; другие соли, формы и продукты автоматически не охватываются.', sources:[{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: MOTS-c acetate identity and route/form limitations',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d40: {catalogStatus:'research', regulatoryStatus:'KPV не является FDA-approved лекарством. С 30.10.2026 политика HHS по 503A предусматривает enforcement discretion только для KPV acetate в topical и oral формах при выполнении всех условий политики и требований к CoA. Это не FDA approval и не окончательное включение в 503A bulks list; свободная форма, другие соли и пути введения автоматически не охватываются.', sources:[{label:'Federal Register: HHS 503A interim peptide enforcement-discretion policy (30 Oct 2026)',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-30/html/2026-22192.htm'},{label:'HHS Appendix B: KPV acetate identity and route/form limitations',url:'https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf'}]},
 d56: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Mazdutide получил NMPA approval в Китае в июне 2025 для хронического контроля массы тела у взрослых с ожирением/избыточным весом с коморбидностью; позднее получил китайское показание для контроля гликемии при диабете 2 типа. FDA/EMA approval не установлено. Китайская регистрация не переносится на другие страны.', sourceUrl:'https://en.innoventbio.com/InvestorsAndMedia/PressReleaseDetail?key=602', sourceLabel:'Innovent official release: NMPA approvals for mazdutide', sources:[{label:'Innovent official NMPA approval announcement',url:'https://en.innoventbio.com/InvestorsAndMedia/PressReleaseDetail?key=602'},{label:'Innovent announcement on first NMPA approval for weight management',url:'https://www1.hkexnews.hk/listedco/listconews/sehk/2025/0627/2025062700759.pdf'}]},
 d22: {catalogStatus:'approved', regulatoryStatus:'BYETTA (exenatide immediate-release) остаётся FDA-approved для улучшения гликемического контроля у взрослых с диабетом 2 типа. Однако в DailyMed у конкретного NDC 0310-6524 указан конец маркетинга 30.11.2026; это не равнозначно отзыву NDA или отмене одобрения действующего вещества. Доступность конкретной упаковки и страны нужно проверять отдельно.', sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=53d03c03-ebf7-418d-88a8-533eabd2ee4f', sourceLabel:'DailyMed BYETTA label and NDC marketing record', sources:[{label:'DailyMed BYETTA current label',url:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=53d03c03-ebf7-418d-88a8-533eabd2ee4f'},{label:'DailyMed NDC marketing information',url:'https://dailymed.awsprod.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=53d03c03-ebf7-418d-88a8-533eabd2ee4f&type=display'}]},
 d25: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'ADLYXIN (lixisenatide) получил FDA approval в 2016 году для улучшения гликемического контроля у взрослых с диабетом 2 типа; в ноябре 2026 FDA CDER Discontinued Biologic Product List по-прежнему указывает все перечисленные prefilled-pen presentations как discontinued (добавлены 22.02.2023). Лейбл был обновлён в 2026 году, но это не означает текущую коммерческую доступность. Проверять статус конкретного рынка.', sourceUrl:'https://www.fda.gov/media/186099/download', sourceLabel:'FDA CDER Discontinued Biologic Product List, November 2026', sources:[{label:'FDA CDER Discontinued Biologic Product List (Adlyxin)',url:'https://www.fda.gov/media/186099/download'},{label:'FDA 2026 ADLYXIN label',url:'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf'}]},
 d74: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Nandrolone decanoate (Deca-Durabolin) исторически имел FDA-approved рецептурные формы; FDA в 2010 году определило, что конкретный Deca-Durabolin 200 mg/mL не был снят с рынка по причинам безопасности/эффективности, что позволило ANDA-разработку. При этом препараты перечислены в discontinued drug products/Orange Book; текущая коммерческая доступность в США не подтверждена. Регистрация и доступность в других странах различаются.', sourceUrl:'https://www.govinfo.gov/content/pkg/FR-2010-08-10/html/2010-19698.htm', sourceLabel:'Federal Register: FDA determination on Deca-Durabolin', sources:[{label:'Federal Register: Deca-Durabolin not withdrawn for safety/effectiveness',url:'https://www.govinfo.gov/content/pkg/FR-2010-08-10/html/2010-19698.htm'},{label:'FDA Orange Book: nandrolone decanoate discontinued products',url:'https://www.fda.gov/media/71474/download?attachment=#page=937'}]},
 d75: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Nandrolone phenylpropionate (Durabolin) имеет историческую FDA-историю одобрения в США как рецептурный анаболический андроген; в актуальном FDA Orange Book продукты перечислены в discontinued section. Текущая коммерческая доступность и регистрация зависят от страны; историческое одобрение не означает текущую доступность или разрешение спортивного применения.', sourceUrl:'https://www.fda.gov/media/71474/download?attachment=#page=937', sourceLabel:'FDA Orange Book: nandrolone phenylpropionate discontinued products', sources:[{label:'FDA Orange Book: nandrolone phenylpropionate discontinued products',url:'https://www.fda.gov/media/71474/download?attachment=#page=937'},{label:'IUPHAR: nandrolone approved-drug history',url:'https://www.guidetopharmacology.org/GRAC/LigandDisplayForward?ligandId=6949&tab=summary'}]},
 d87: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Oxandrolone (Oxandrin) исторически имел FDA approval для отдельных катаболических состояний. FDA определило, что Oxandrin и связанные ANDA были сняты с рынка по причинам безопасности или эффективности; последующее решение об отзыве одобрения не означает, что другие страны имеют идентичный статус. В США не считать препарат текущим одобренным вариантом.', sourceUrl:'https://www.govinfo.gov/content/pkg/FR-2026-10-07/html/2026-20503.htm', sourceLabel:'Federal Register: FDA determination on oxandrolone withdrawal', sources:[{label:'Federal Register: oxandrolone products withdrawn for safety/effectiveness',url:'https://www.govinfo.gov/content/pkg/FR-2026-10-07/html/2026-20503.htm'}]},
 d90: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Methyltestosterone имеет исторические и региональные рецептурные формы для узких андрогенных показаний; текущая регистрация и коммерческая доступность различаются по странам и продуктам. Не считать одобрение конкретной формы разрешением для спортивного применения.', sources:[{label:'PubMed: methyltestosterone medical history and clinical pharmacology',url:'https://pubmed.ncbi.nlm.nih.gov/?term=methyltestosterone+clinical+pharmacology'}]},
 d64: {catalogStatus:'approved', regulatoryStatus:'Icatibant (Firazyr) одобрен FDA для лечения острых приступов наследственного ангионевротического отёка у взрослых от 18 лет. Это узкое показание; не переносить на другие состояния или аналоги.', sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ed6657ca-ab68-477a-9968-e12dc928b540', sourceLabel:'DailyMed FIRAZYR label', sources:[{label:'DailyMed FIRAZYR official label',url:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ed6657ca-ab68-477a-9968-e12dc928b540'}]},
 d99: {catalogStatus:'approved', regulatoryStatus:'Somatropin имеет FDA-approved продукты для конкретных эндокринологических, педиатрических и иных указанных в каждой инструкции показаний. Не одобрен для спортивного улучшения, общего anti-aging или произвольного увеличения мышечной массы; показания и ограничения зависят от бренда.', sourceUrl:'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ffebf88b-d257-4542-9808-74d9b7167765', sourceLabel:'DailyMed Genotropin (somatropin) label'},
 d100: {catalogStatus:'approved', regulatoryStatus:'Mecasermin (Increlex) одобрен FDA для лечения задержки роста у детей от 2 лет с тяжёлым первичным дефицитом IGF-1 или делеции гена GH с нейтрализующими антителами к GH. Это не одобрение для взрослых, спортивного применения или IGF-1 LR3.', sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d5b2b0e1-c523-468d-9a0b-4ae4e4a8dbce', sourceLabel:'DailyMed INCRELEX current label, May 2026'}
};
const CATALOG_RECORDS_FOR_REGULATORY = DEFAULT_PEPTIDES.concat(DEFAULT_COMPOUNDS);
Object.entries(REGULATORY_STATUS_OVERRIDES).forEach(([id, fields]) => {
 const item = CATALOG_RECORDS_FOR_REGULATORY.find(record => record.id === id);
 if (item) Object.assign(item, fields);
});

global.PT_CATALOG = {
  DEFAULT_PEPTIDES,
  DEFAULT_COMPOUNDS,
  LEGACY_CATALOG_META,
  PK_VERIFIED_ON,
  ACTION_CLASSES,
  FOCUS_AREA_LABELS,
  FOCUS_LABELS,
  CATALOG_TYPE_LABELS,
  catalogTypeLabel,
  mergeCatalogDefaults,
  hasValidatedHumanPK
};
})(window);
