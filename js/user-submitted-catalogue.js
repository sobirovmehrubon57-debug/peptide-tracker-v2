(function (global) {
  'use strict';

  const catalogue = global.PT_CATALOG;
  if (!catalogue || !Array.isArray(catalogue.DEFAULT_COMPOUNDS)) {
    throw new Error('PT_CATALOG must load before user-submitted catalogue');
  }

  const FOCUS_LABELS = catalogue.FOCUS_LABELS;
  if (!FOCUS_LABELS) throw new Error('Shared focus labels are missing from PT_CATALOG');

  function makeRecord(id, name, type, focusAreas, aliases, note) {
    const labels = focusAreas.map(key => FOCUS_LABELS[key]).filter(Boolean);
    return {
      id: 'user_' + id,
      name,
      catalogType: type,
      catalogStatus: 'research',
      regulatoryStatus: 'Не проверен. Запись перенесена из пользовательского перечня; регистрация и показания зависят от страны, формы и конкретного продукта.',
      aliases: [...new Set([...(aliases || [])])],
      target: labels.length
        ? 'Группировка из пользовательского списка: ' + labels.join(', ')
        : 'Назначение / область интереса не установлены',
      mechanism: 'Не подтверждён для этой записи. Категории используются только для навигации, а не как доказательство эффективности.',
      route: 'unknown',
      unit: 'ед.',
      halfLifeHours: null,
      pkEvidence: 'unverified',
      pkDetails: {
        human: {
          status: 'not_established',
          halfLifeText: 'Не установлено. Значения из исходного списка не проверены как человеческий терминальный период полувыведения.',
          route: 'Путь введения / форма не подтверждены',
          graphEligible: false,
          note: 'Не использовать время действия, Tmax или доклинические оценки вместо человеческого t½.'
        },
        nonclinical: []
      },
      actionClass: 'uncertain_cellular',
      actionClassLabel: 'Механизм не подтверждён',
      focusAreas: focusAreas.slice(),
      trackable: false,
      doseDefault: false,
      recordOrigin: 'user_submitted',
      lastVerified: 'Не проверено',
      catalogNote: note || 'Добавлено для поиска и справочной навигации. Не связано с расписанием или журналом введения до проверки идентичности, формы и пути применения.'
    };
  }

  const imported = [
    makeRecord('5_amino_1mq', '5-Amino-1MQ', 'small_molecule', ['weight_loss', 'recovery'],
      ['5-amino-1MQ', '5-amino-1-methylquinolinium', '5 Amino 1MQ']),
    makeRecord('ace_031', 'ACE-031', 'peptide', ['muscle_growth'],
      ['ACE 031', 'ActRIIB-Fc']),
    makeRecord('adamax', 'Adamax', 'other', ['neuro'],
      ['ADAMAX'],
      'Название из исходного списка; точная молекулярная идентичность и состав не установлены.'),
    makeRecord('adipotide', 'Adipotide', 'peptide', ['weight_loss'],
      ['FTP-III', 'prohibitin-targeting peptide'],
      'В исходном списке есть арифметическое расхождение в единицах дозы; дозы намеренно не импортированы.'),
    makeRecord('aicar', 'AICAR', 'small_molecule', ['weight_loss', 'muscle_growth'],
      ['Acadesine', '5-aminoimidazole-4-carboxamide ribonucleotide']),
    makeRecord('ahk_cu', 'AHK-Cu', 'peptide', ['recovery', 'antiaging', 'immunity', 'skin'],
      ['AHK Cu', 'Copper tripeptide AHK-Cu']),
    makeRecord('bam15', 'BAM15', 'small_molecule', ['weight_loss'],
      ['BAM-15']),
    makeRecord('cartalax', 'Cartalax', 'peptide', ['recovery'],
      ['Картахакс', 'Cartalax peptide']),
    makeRecord('cerebrolysin', 'Cerebrolysin', 'blend', ['neuro'],
      ['Церебролизин'],
      'Смесь пептидов и аминокислот; продуктовую форму нельзя приравнивать к одной молекуле.'),
    makeRecord('cortagen', 'Cortagen', 'peptide', ['neuro', 'recovery'],
      ['Кортagen', 'Cortagen peptide']),
    makeRecord('cortexin', 'Cortexin', 'blend', ['neuro'],
      ['Кортексин'],
      'Смесь полипептидных фракций; не отдельная молекула с единым PK-профилем.'),
    makeRecord('des_1_3_igf1', 'DES(1-3) IGF-1', 'peptide', ['muscle_growth', 'recovery'],
      ['DES IGF-1', 'IGF-1 DES', 'Des(1-3) IGF-I']),
    makeRecord('dihexa', 'Dihexa', 'small_molecule', ['neuro'],
      ['PNB-0408']),
    makeRecord('dsip', 'DSIP', 'peptide', ['neuro'],
      ['Delta sleep-inducing peptide', 'Дельта-сон-индуцирующий пептид']),
    makeRecord('foxo4_dri', 'FOXO4-DRI', 'peptide', ['recovery', 'antiaging'],
      ['FOXO4 DRI', 'Foxo4-DRI']),
    makeRecord('glutathione', 'Glutathione', 'small_molecule', ['antiaging', 'immunity', 'skin'],
      ['Глутатион', 'GSH']),
    makeRecord('gonadorelin', 'Gonadorelin', 'hormone', ['libido'],
      ['Гонадорелин', 'GnRH']),
    makeRecord('hep_1', 'HEP-1', 'other', ['recovery', 'immunity', 'skin'],
      ['HEP1'],
      'Сокращение из исходного списка; точная идентичность, состав и лекарственная форма требуют уточнения.'),
    makeRecord('hhb', 'HHB', 'blend', ['skin'],
      ['HHB complex'],
      'Обозначение продукта без подтверждённого состава; не считать самостоятельной молекулой.'),
    makeRecord('lc526', 'LC526', 'blend', ['weight_loss'],
      ['LC-526'],
      'Код продукта из исходного списка; состав и производитель не указаны.'),
    makeRecord('lemon_bottle', 'Lemon Bottle', 'blend', ['weight_loss', 'skin'],
      ['LemonBottle'],
      'Торговое обозначение смеси. Состав, регистрация и качество конкретного продукта требуют проверки.'),
    makeRecord('l_carnitine', 'L-Carnitine (liquid)', 'small_molecule', ['weight_loss', 'muscle_growth'],
      ['Liquid L-carnitine', 'Левокарнитин', 'L-carnitine']),
    makeRecord('matrixyl', 'Matrixyl', 'peptide', ['antiaging', 'skin'],
      ['Palmitoyl pentapeptide-4', 'Matrixyl 3000'],
      'Торговое семейство косметических пептидных формул; конкретный состав зависит от продукта.'),
    makeRecord('melanotan_1', 'Melanotan I', 'peptide', ['skin'],
      ['MT1', 'Afamelanotide-like research peptide'],
      'Не объединять с зарегистрированным afamelanotide: идентичность и статус конкретного продукта должны быть проверены.'),
    makeRecord('nad_plus', 'NAD+', 'small_molecule', ['antiaging'],
      ['Nicotinamide adenine dinucleotide', 'НАД+']),
    makeRecord('oxytocin', 'Oxytocin', 'hormone', ['libido', 'neuro'],
      ['Окситоцин']),
    makeRecord('p21', 'P21', 'peptide', ['neuro', 'recovery'],
      ['P-21 peptide', 'P21 peptide']),
    makeRecord('pe_22_28', 'PE-22-28', 'peptide', ['neuro'],
      ['PE 22-28', 'PE22-28']),
    makeRecord('pinealon', 'Pinealon', 'peptide', ['neuro', 'antiaging'],
      ['Пинеалон']),
    makeRecord('shb', 'SHB', 'blend', ['antiaging', 'muscle_growth'],
      ['SHB complex'],
      'Состав из исходного списка не подтверждён независимым источником; запись оставлена как смесь.'),
    makeRecord('slu_pp_332', 'SLU-PP-332', 'small_molecule', ['weight_loss', 'muscle_growth'],
      ['SLU PP 332', 'SLU-PP332']),
    makeRecord('snap_8', 'Snap-8', 'peptide', ['antiaging', 'skin'],
      ['SNAP8', 'Acetyl octapeptide-3'],
      'Косметический ингредиент; данные наружного применения не переносить на инъекционные формы.'),
    makeRecord('tesofensine', 'Tesofensine', 'small_molecule', ['weight_loss'],
      ['Tesofensina']),
    makeRecord('thymalin', 'Thymalin', 'peptide', ['immunity'],
      ['Тималин']),
    makeRecord('vesugen', 'Vesugen', 'peptide', ['antiaging'],
      ['Везуген']),
    makeRecord('vip', 'VIP', 'peptide', ['immunity', 'neuro'],
      ['Vasoactive intestinal peptide', 'Вазоактивный интестинальный пептид']),
    makeRecord('glow', 'GLOW', 'blend', ['recovery', 'antiaging', 'immunity'],
      ['GLOW 40', 'GLOW 70'],
      'Название комплекса из исходного списка; точный состав вариантов 40/70 не установлен.'),
    makeRecord('klow', 'KLOW', 'blend', ['recovery', 'antiaging', 'skin'],
      ['KLOW complex'],
      'В исходном списке заявлены KPV, BPC-157, TB-500 и GHK-Cu; состав конкретного продукта не подтверждён.'),
    makeRecord('gk_ambiguous', 'GK (обозначение не уточнено)', 'other', ['recovery', 'antiaging', 'immunity'],
      ['GK'],
      'В исходном списке указано только «GK». Не сопоставлять автоматически с GHK-Cu или другим веществом.'),
    makeRecord('bpc_tb500_combo', 'BPC-157 + TB-500', 'blend', ['recovery'],
      ['BPC-157/TB-500', 'BPC157 TB500 combination'],
      'Комбинация двух отдельных записей; не имеет автоматически переносимого PK-профиля.'),
    makeRecord('cjc_ipamorelin_combo', 'CJC-1295 + Ipamorelin', 'blend', ['muscle_growth', 'recovery'],
      ['CJC-1295/Ipa', 'CJC-1295 + Ipa'],
      'Комбинация двух отдельных записей; PK и безопасность комбинации не выводятся из профилей компонентов.'),
    makeRecord('glp_gip_unspecified', 'GLP/GIP dual agonist (identity unspecified)', 'other', ['weight_loss'],
      ['GLP+GIP', 'GLP GIP'],
      'В исходном списке не указано конкретное действующее вещество; не подменять автоматически карточкой tirzepatide.'),

    makeRecord('afamelanotide', 'Afamelanotide (Scenesse)', 'peptide', ['skin'],
      ['Scenesse', 'NDP-MSH', 'Melanotan I approved formulation'],
      'Зарегистрированный afamelanotide в виде SC implant; не объединять с исследовательским Melanotan I или Melanotan II.'),
    makeRecord('deltaran', 'Deltaran', 'peptide', ['neuro'],
      ['Дельтаран'],
      'Отдельный зарегистрированный интраназальный нонапептид Trp-Ala-Gly-Gly-Asp-Ala-Ser-Gly-Glu; не DSIP/emideltide.'),
    makeRecord('oxytocin_in', 'Oxytocin (intranasal)', 'hormone', ['neuro', 'libido'],
      ['Intranasal oxytocin', 'OXT IN', 'окситоцин интраназально'],
      'Отдельная маршрут-специфичная карточка: системная плазменная кинетика IN не приравнивается к IV.')
  ];

  // Avoid duplicate identifiers or names if this module is included twice.
  const existingIds = new Set(catalogue.DEFAULT_PEPTIDES.concat(catalogue.DEFAULT_COMPOUNDS).map(item => item.id));
  imported.forEach(record => {
    if (!existingIds.has(record.id)) {
      catalogue.DEFAULT_COMPOUNDS.push(record);
      existingIds.add(record.id);
    }
  });

  // Navigation tags are applied to already-catalogued entries too.
  const focusById = Object.freeze({
    'd1': ['recovery'],
    'd2': ['recovery', 'muscle_growth'],
    'd3': ['muscle_growth', 'antiaging', 'recovery'],
    'd4': ['muscle_growth', 'recovery'],
    'd5': ['muscle_growth', 'recovery'],
    'd6': ['muscle_growth', 'recovery'],
    'd7': ['neuro'],
    'd8': ['neuro'],
    'd9': ['skin'],
    'd10': ['libido'],
    'd11': ['recovery', 'antiaging', 'skin'],
    'd12': ['antiaging', 'immunity'],
    'd13': ['immunity'],
    'd14': ['weight_loss', 'muscle_growth'],
    'd15': ['muscle_growth', 'antiaging'],
    'd16': ['muscle_growth'],
    'd17': ['muscle_growth'],
    'd18': ['weight_loss'],
    'd19': ['weight_loss'],
    'd20': ['weight_loss'],
    'd39': ['weight_loss'],
    'd40': ['immunity', 'skin'],
    'd41': ['weight_loss'],
    'd42': ['recovery', 'immunity', 'skin'],
    'd43': ['muscle_growth'],
    'd44': ['muscle_growth', 'recovery'],
    'd48': ['antiaging'],
    'd49': ['muscle_growth', 'antiaging', 'recovery'],
    'd50': ['antiaging'],
    'd51': ['libido'],
    'd52': ['recovery', 'neuro'],
    'd54': ['weight_loss'],
    'd55': ['weight_loss'],
    'd56': ['weight_loss']
  });
  catalogue.FOCUS_AREAS_BY_ID = focusById;
  const allRecords = catalogue.DEFAULT_PEPTIDES.concat(catalogue.DEFAULT_COMPOUNDS);
  allRecords.forEach(item => {
    const areas = focusById[item.id];
    if (areas) item.focusAreas = areas.slice();
  });

  // Common spelling variants from the submitted list resolve to the existing card.
  const addAliases = (name, aliases) => {
    const item = allRecords.find(entry => entry.name === name);
    if (!item) return;
    item.aliases = [...new Set([...(item.aliases || []), ...aliases])];
  };
  addAliases('Epitalon', ['Epithalon']);
  addAliases('AOD-9604', ['AOD9604']);
  addAliases('Cibinetide (ARA-290)', ['ARA-290']);
  addAliases('CJC-1295 (с DAC)', ['CJC-1295 DAC']);
  addAliases('CJC-1295 (без DAC)', ['CJC-1295 no DAC']);
  addAliases('Kisspeptin-10', ['Kisspeptin 10']);
  addAliases('Elamipretide (SS-31)', ['SS31']);
  addAliases('PT-141', ['Bremelanotide', 'Vyleesi']);
  addAliases('Thymosin Alpha-1', ['Thymalfasin', 'Zadaxin']);
  addAliases('Hexarelin', ['Examorelin']);
  addAliases('Afamelanotide (Scenesse)', ['Afamelanotide', 'Scenesse']);


  // Source-reviewed catalogue layer. User-reported times remain in their separate,
  // always-unverified registry and are never promoted by this metadata.
  const curatedAt = '2026-12-05';
  const curateRecord = (id, fields) => {
    const item = allRecords.find(entry => entry.id === id);
    if (!item) throw new Error('Missing catalogue record for curation: ' + id);
    Object.assign(item, fields);
    if (fields.halfLifeRangeHours === null) delete item.halfLifeRangeHours;
    item.doseDefault = false;
    item.catalogCuration = {
      status: 'curated',
      lastVerified: curatedAt,
      sourceReview: fields.curationNote || 'Поля пересмотрены по приложенному мастер-листу; неизвестные значения оставлены null.'
    };
    delete item.curationNote;
  };
  const pk = (status, halfLifeText, route, note, extra) => Object.assign({
    status,
    halfLifeText,
    route,
    graphEligible: false,
    note
  }, extra || {});
  const nonclinical = (species, route, halfLifeText, sourceUrl, sourceLabel) => ({
    species, route, halfLifeText,
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(sourceLabel ? { sourceLabel } : {})
  });

  // Block A: source-backed human PK and route/formulation-specific records.
  curateRecord('d4', {
    catalogStatus: 'research', target: 'GHS-R1a',
    mechanism: 'Пептидный секретагог гормона роста; агонист рецептора GHS-R1a.',
    route: 'IV (человеческая PK изучена для внутривенного введения; SC PK не установлена)',
    halfLifeHours: 2, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/10496658/',
    sourceLabel: 'Gobburu et al., Pharmacological Research, 1999, PMID 10496658',
    pkDetails: { human: pk('reported', '~2 ч после IV-инфузии; это не оценка SC t½.', 'IV infusion', 'Исследование у здоровых мужчин; опубликованная человеческая PK относится только к IV. Tmax GH-ответа ~0.67 ч не является t½.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/10496658/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: '40 здоровых мужчин', graphEligible: false
    }), nonclinical: [] },
    curationNote: 'Human t½ сохранён только как отчётное IV-значение; SC PK и график не экстраполируются.'
  });
  curateRecord('d5', {
    catalogStatus: 'research', target: 'GHS-R1a',
    mechanism: 'Пептидный секретагог гормона роста; агонист GHS-R1a.',
    route: 'SC/IV (исследовательские маршруты; надёжная route-specific human PK не установлена)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Около 30 мин встречается как слабая клиническая оценка; прямой подтверждённый человеческий терминальный t½ с подходящим первоисточником не внесён.', 'SC/IV (маршрут в оценках не унифицирован)', 'Tmax и длительность GH-ответа не подменяют плазменную элиминацию.', { confidenceLabel: 'Слабая оценка; не числовое значение каталога' }), nonclinical: [] },
    curationNote: 'Слабое значение оставлено только текстом; numeric PK и график запрещены.'
  });
  curateRecord('d6', {
    catalogStatus: 'research', target: 'GHS-R1a',
    mechanism: 'Пептидный секретагог гормона роста; агонист GHS-R1a.',
    route: 'IV (PK измерена после однократного внутривенного болюса)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/23099431/',
    sourceLabel: 'Cabrales et al., Eur J Pharm Sci, 2013, PMID 23099431',
    pkDetails: { human: pk('reported', 'Двухфазная PK: распределение 7.6 ± 1.9 мин; терминальная элиминация 2.5 ± 1.1 ч.', 'IV bolus', '9 здоровых мужчин; плазменное измерение специфическим LC-MS. Vendor-значения 15–30 мин описывают не терминальную фазу.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/23099431/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: '9 здоровых мужчин', graphEligible: false
    }), nonclinical: [] },
    curationNote: 'Терминальная фаза 2.5 ± 1.1 ч сохранена как отчётное человеческое IV-значение; из-за двухэкспоненциальной диспозиции однокамерный график отключён.'
  });
  curateRecord('d7', {
    catalogType: 'peptide', catalogStatus: 'jurisdiction_dependent',
    regulatoryStatus: 'Семакс имеет действующую регистрацию в РФ как конкретная интраназальная лекарственная форма; это не FDA/EMA approval. В США Semax free base включён в Appendix A политики HHS от 30.10.2026 для ограниченного 503A enforcement discretion только для intranasal use и при выполнении всех условий. Это не одобрение FDA и не разрешение других солей, путей введения или продуктов.',
    target: 'Специфическая рецепторная мишень не установлена',
    mechanism: 'Синтетический ACTH(4–10)-производный нейроактивный пептид; не приписывать конкретный рецептор без отдельного источника.',
    route: 'intranasal', halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_established', 'Человеческая плазменная PK не опубликована; короткие vendor-значения не подтверждены.', 'intranasal', 'Маршрут отражает зарегистрированную форму; t½ остаётся null.'), nonclinical: [] },
    curationNote: 'Старое числовое значение 0.3 ч снято; route установлен по юрисдикционной регистрации, PK null.'
  });
  curateRecord('d8', {
    catalogType: 'peptide', catalogStatus: 'jurisdiction_dependent',
    regulatoryStatus: 'Зарегистрированное лекарственное средство в РФ; статус за пределами РФ не переносится автоматически.',
    target: 'Валидированная рецепторная мишень не установлена',
    mechanism: 'Синтетический пептидный аналог туфтсина; описывается как нейроактивный/анксиолитический, но молекулярную мишень не считать установленной.',
    route: 'intranasal', halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_established', 'Человеческая плазменная PK не опубликована; сторонние оценки не подтверждены.', 'intranasal', 'Маршрут отражает зарегистрированную форму; t½ остаётся null.'), nonclinical: [] },
    curationNote: 'Старое числовое значение 0.3 ч снято; route установлен по регистрации, PK null.'
  });
  curateRecord('d9', {
    catalogStatus: 'research', target: 'MC1R/MC3R/MC4R и другие меланокортиновые рецепторы',
    mechanism: 'Синтетический агонист меланокортиновых рецепторов широкого профиля.',
    route: 'subcutaneous (исследовательские/неунифицированные продукты)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Человеческая элиминационная PK не установлена. Небольшие исследования 1996–2000 не дают надёжной плазменной t½; значения длительности эффекта не являются PK.', 'subcutaneous (маршрут не подтверждает наличие human PK)', 'Не переносить значения bremelanotide, Melanotan I или афамеланотида.'), nonclinical: [] },
    curationNote: 'Прежние 2 ч удалены: человеческая элиминационная PK для MT-II не установлена.'
  });
  curateRecord('d10', {
    regulatoryStatus: 'FDA-approved Vyleesi для конкретного показания HSDD у определённой популяции; не обобщать одобрение на все продукты PT-141.',
    target: 'MC4R (меланокортиновые рецепторы)',
    mechanism: 'Агонист меланокортиновых рецепторов; зарегистрированная форма bremelanotide.',
    route: 'subcutaneous; VYLEESI-specific PK',
    halfLifeHours: 2.7, halfLifeRangeHours: [1.9, 4.0],
    pkEvidence: 'label',
    sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf',
    sourceLabel: 'FDA VYLEESI label, revised 2026-10, section 12.3',
    pkDetails: { human: pk('reported_range', 'Терминальный t½ около 2.7 ч; диапазон 1.9–4.0 ч.', 'SC, VYLEESI', 'Параметры относятся к зарегистрированной SC-форме VYLEESI; не переносить их на другие меланокортиновые пептиды или исследовательские PT-141 продукты. Экспозиция растёт менее чем пропорционально дозе.', {
      sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf',
      sourceLabel: 'FDA VYLEESI label, revised 2026-10, section 12.3',
      tmax: '~1 ч (0.5–1 ч)', bioavailability: '~100%',
      volumeDistribution: '25.0 ± 5.8 л', proteinBinding: '21%',
      clearance: '6.5 ± 1.0 л/ч',
      excretion: '64.8% радиоактивности в моче; 22.8% в кале',
      confidence: 'high', confidenceLabel: 'Высокий: актуальная официальная инструкция',
      graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Числа и источник обновлены по FDA VYLEESI label, revised 2026-10. Данные не переносятся на неутверждённые продукты PT-141 и другие молекулы.'
  });
  curateRecord('d11', {
    target: 'Молекулярная мишень для системного применения не подтверждена',
    mechanism: 'Медный трипептид; в косметических продуктах заявляется как матриксный/коллагеновый сигналинг, но системную фармакологию не выводить из topical claims.',
    route: 'topical; SC формы не имеют опубликованной человеческой плазменной PK',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_applicable', 'Человеческая плазменная PK не опубликована; противоречивые vendor-оценки не используются.', 'topical / SC products vary', 'Не переносить числа между косметической и инъекционной формами.'), nonclinical: [] },
    curationNote: 'Старое 0.2 ч удалено; форма и путь не дают права выводить системный t½.'
  });
  curateRecord('d13', {
    regulatoryStatus: 'Регуляторный статус thymalfasin зависит от страны и конкретного продукта; актуальный официальный перечень национальных регистраций в этой карточке не подтверждён, поэтому утверждение о «35+ странах» не используется. Одобрение FDA/EMA не установлено. В 2024 году FDA PCAC проголосовал против включения thymosin alpha-1 free base и acetate в 503A Bulks List; это решение о компаундировании, а не маркетинговое одобрение.',
    target: 'Иммунная регуляция; взаимодействие с дендритными клетками и T-клеточным звеном',
    mechanism: 'Иммуномодулирующий пептид thymalfasin (Thymosin Alpha-1).',
    route: 'subcutaneous',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/10027483/',
    sourceLabel: 'Human pharmacokinetic study of thymosin alpha-1, PMID 10027483',
    pkDetails: { human: pk('reported', 'В небольшой человеческой SC PK-серии сообщено t½ <3 ч; точное числовое значение в доступном источнике не задано, поэтому scalar t½ не внесён.', 'SC', '9 здоровых добровольцев; три формуляции, включая Zadaxin. Tmax 1–2 ч — это время пика, не t½.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/10027483/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: небольшое опубликованное исследование у людей',
      population: '9 здоровых добровольцев', graphEligible: false
    }), nonclinical: [] },
    curationNote: 'Точное «~2 ч» из мастер-листа заменено на source-faithful «<3 ч»; не выдумывается точное значение.'
  });
  curateRecord('d14', {
    catalogStatus: 'approved', target: 'GHRHR',
    mechanism: 'Аналог GHRH; стимулирует секрецию гормона роста гипофизом.',
    route: 'subcutaneous',
    halfLifeHours: 11 / 60, halfLifeRangeHours: null, pkEvidence: 'label',
    sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75',
    sourceLabel: 'DailyMed EGRIFTA WR label',
    pkDetails: { human: pk('reported', 'EGRIFTA WR (11.6 mg/vial formulation): mean t½ ~11 мин. Старая EGRIFTA SV (2 mg/vial) — 26–38 мин; это другая формуляция, не усреднять.', 'SC; formulation-specific', 'В графике представлена только EGRIFTA WR. Старую формуляцию нельзя переносить на WR.', {
      sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75',
      confidence: 'high', confidenceLabel: 'Высокий: официальная инструкция', graphEligible: true,
      halfLifeType: 'terminal', population: 'HIV-associated lipodystrophy label population'
    }), nonclinical: [] },
    curationNote: 'Значение 11 мин привязано к Egrifta WR; 26–38 мин старой формуляции оставлено как отдельная оговорка.'
  });
  curateRecord('d16', {
    target: 'GHS-R1a', mechanism: 'Пептидный секретагог гормона роста; агонист GHS-R1a.',
    route: 'Human plasma PK not established; IV dog/rat studies are nonclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/7957536/',
    sourceLabel: 'Human GH-response study (PD, not PK), PMID 7957536',
    pkDetails: { human: pk('not_established', 'Человеческий плазменный t½ самого Hexarelin не установлен по доступным концентрационно-временным данным.', 'Human plasma concentration PK not established', 'Около 55 мин в исследовании у мужчин — спад GH-ответа после IV Hexarelin, а не элиминация самого пептида. Значения 120 мин у собак и 75.9 ± 9.3 мин у крыс остаются доклиническими.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/7957536/',
      confidenceLabel: 'Человеческая концентрационная PK не установлена'
    }), nonclinical: [
      nonclinical('Dog', 'IV bolus', 'Terminal t½ 120 мин; clearance 4.28 мл/мин/кг; Vss 387.7 мл/кг', 'https://pubmed.ncbi.nlm.nih.gov/8545255/', 'Hexarelin dog PK study, PMID 8545255'),
      nonclinical('Rat', 'IV bolus; SC dose cohorts', 'IV t½ 75.9 ± 9.3 мин; SC F 64%; CL/F 12–15 мл/мин/кг; Vz/F 1.208–1.222 л/кг', 'https://pubmed.ncbi.nlm.nih.gov/10611139/', 'Hexarelin rat disposition study, PMID 10611139')
    ] },
    curationNote: 'Человеческий показатель ~55 мин относится к GH-ответу (PD), 120 мин — к собакам, 75.9 ± 9.3 мин — к крысам. Ни один из этих показателей не является человеческим плазменным t½ Hexarelin.'
  });
  curateRecord('d17', {
    name: 'Mod GRF 1-29 (CJC-1295 without DAC)', catalogStatus: 'research',
    target: 'GHRHR', mechanism: 'Короткий GHRH-аналог без DAC; не эквивалентен CJC-1295 с DAC.',
    route: 'subcutaneous (reported research route)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Прямой крупной человеческой PK для Mod GRF 1-29 не установлено. Значение около 30 мин — слабая оценка; 10–20 мин для GRF(1-29) не переносить как точно измеренный t½ этой молекулы.', 'subcutaneous', 'Sermorelin и CJC-1295 DAC — другие молекулы; их числа не переносить.'), nonclinical: [] },
    curationNote: 'Старое число 0.5 ч не считается валидированной human PK; только текстовая оговорка.'
  });
  curateRecord('d1', {
    catalogStatus: 'preclinical', target: 'Валидированная молекулярная мишень не установлена',
    mechanism: 'Исследовательский пептид; опубликованные эффекты преимущественно доклинические. Human PK и клиническая эффективность не установлены.',
    route: 'unknown',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Человеческая PK отсутствует; значения 4–6 ч из vendor-материалов не подтверждены и не переносятся в каталог.', 'unknown', 'Животные данные при наличии показываются отдельно и не могут стать human PK.'), nonclinical: [] },
    curationNote: 'Старые 4 ч сняты; нет человеческой PK.'
  });
  curateRecord('d2', {
    catalogStatus: 'research', target: 'Actin/cytoskeletal signalling (предполагаемый контекст; не установленная клиническая мишень)',
    mechanism: 'Коммерческое обозначение фрагмента/варианта thymosin β4; не приравнивать к полноразмерному Tβ4 или его human PK.',
    route: 'product-dependent / unknown',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_established', 'Человеческая плазменная PK для TB-500 не установлена. Исследование полноразмерного thymosin β4 (NL005) относится к другой молекуле и не переносится.', 'Product identity and route vary', 'Не присваивать TB-500 0.5–2.08 ч из исследования полноразмерного Tβ4.'), nonclinical: [] },
    curationNote: 'Старые 20 ч удалены; parent-protein comparator не выдаётся за PK TB-500.'
  });

  // Route- and formulation-specific status corrections for recently added records.
  curateRecord('d48', {
    catalogStatus: 'approved',
    regulatoryStatus: 'Forzinity (elamipretide) получил одобрение FDA для улучшения мышечной силы при синдроме Барта у пациентов ≥30 кг; это не одобрение любых SS-31 продуктов и показаний.',
    target: 'Кардиолипин внутренней мембраны митохондрий',
    mechanism: 'Тетрапептид, связывающий кардиолипин внутренней митохондриальной мембраны.',
    route: 'subcutaneous; Forzinity formulation',
    halfLifeHours: 2.8, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=146bf34c-76f2-48db-ac07-fb29cce2cd75',
    sourceLabel: 'DailyMed FORZINITY label (approval/formulation)',
    pkDetails: { human: pk('reported', '2.8 ± 0.3 ч at steady state (n=5) in FDA NDA Integrated Review; the short product label does not list terminal t½.', 'SC; Forzinity 40 mg formulation', 'Value comes from FDA NDA Integrated Review, Table 7 (multiple 40 mg SC doses for 7 days), not from the label. Small PK sample; do not generalize to other formulations or IV SS-31.', {
      sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/nda/2025/215244Orig1s000IntegratedR.pdf',
      sourceLabel: 'FDA Integrated Review, NDA 215244, Table 7',
      confidence: 'moderate', confidenceLabel: 'Умеренный: human PK dataset reported in FDA NDA review',
      population: '40 mg SC daily for 7 days; n=5', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Важное уточнение к мастер-листу: t½ 2.8 ± 0.3 ч найден в FDA Integrated Review, хотя отсутствует в краткой инструкции; классифицирован moderate, не label-high.'
  });
  curateRecord('d54', {
    catalogStatus: 'clinical', target: 'AMY1R/AMY2R/AMY3R and calcitonin receptor complexes',
    mechanism: 'Длительно действующий аналог амилина; агонист рецепторов амилина/кальцитонина.',
    route: 'subcutaneous',
    halfLifeHours: null, halfLifeRangeHours: [159, 195], pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/33894838/',
    sourceLabel: 'Enebo et al., Lancet Diabetes Endocrinol, 2021, PMID 33894838',
    pkDetails: { human: pk('reported_range', '159–195 ч в single-dose SC cohorts.', 'SC', 'Диапазон опубликован для дозовых когорт; сохранять диапазон, не сворачивать в точку.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/33894838/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: 'Phase 1b; single-dose SC cohorts', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Первичный источник Enebo et al. заменяет более поздний вторичный review как источник диапазона.'
  });
  curateRecord('d55', {
    catalogStatus: 'clinical', target: 'GLP-1R and glucagon receptor (GCGR)',
    mechanism: 'Двойной агонист GLP-1R/GCGR.',
    route: 'subcutaneous',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/43074490/',
    sourceLabel: 'Qian et al., Diabetes Obes Metab, first published 23 Nov 2026, PMID 43074490',
    pkDetails: { human: pk('reported_but_t12_not_quantified', 'Первичное исследование Phase 1 (2026) измеряет PK exposure (AUC/Cmax), но PubMed-аннотация не сообщает терминальную t½. Вторичные оценки около 5–7 суток расходятся; числовая t½ не назначена.', 'SC', 'Не считать AUC window 0–168 ч или недельный исследовательский интервал периодом полувыведения. Значение 125 ч не поддержано доступной аннотацией первичного источника.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/43074490/',
      sourceLabel: 'Qian et al., 2026, PMID 43074490',
      graphEligible: false, population: 'Phase 1; 30 Chinese adults with overweight/obesity'
    }), nonclinical: [] },
    curationNote: 'Удалено неподтверждённое числовое 125 ч; новый первичный Phase 1 источник подтверждает PK study, но доступная аннотация не сообщает t½.'
  });
  curateRecord('d56', {
    catalogStatus: 'jurisdiction_dependent',
    regulatoryStatus: 'Mazdutide получил NMPA approval в Китае в июне 2025 для контроля массы тела; позднее получил китайское показание для диабета 2 типа. FDA/EMA approval не установлено. Китайская регистрация не переносится на другие страны.',
    target: 'GLP-1R and glucagon receptor (GCGR)',
    mechanism: 'Двойной агонист GLP-1R/GCGR.',
    route: 'subcutaneous',
    halfLifeHours: 192, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/',
    sourceLabel: 'High-dose Phase 1 human study, 2025',
    pkDetails: { human: pk('reported', '~192 ч (~8 суток) в Phase 1 исследовании 16 mg SC; label-derived 196.3 ч не подменяется этим значением.', 'SC', 'Число относится к исследованной дозовой когорте/форме Phase 1. Китайская регистрация относится только к конкретному продукту и показаниям; FDA/EMA approval не установлено.', {
      sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: 'Phase 1; 32 participants, PK analysis in 21', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Статус изменён на jurisdiction_dependent: китайская регистрация не переносится на другие страны; число 192 ч остаётся привязано к первичному Phase 1, не выдаётся за label.'
  });

  // ACE-031: discontinued clinical candidate, but direct human SC PK is published.
  curateRecord('user_ace_031', {
    catalogType: 'peptide', catalogStatus: 'research',
    regulatoryStatus: 'Clinical development was discontinued; the source study is human Phase 1, not an approval.',
    target: 'ActRIIB / activin receptor type IIB ligand binding',
    mechanism: 'Soluble ActRIIB-Fc ligand trap that binds myostatin/activin-family ligands; not a receptor agonist.',
    route: 'subcutaneous',
    halfLifeHours: null, halfLifeRangeHours: [240, 360], pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/23169607/',
    sourceLabel: 'Attie et al., Muscle & Nerve, 2013, PMID 23169607',
    pkDetails: { human: pk('reported_range', 'Terminal t½ approximately 10–15 days after SC administration in the clinical study; preserve the range, not a midpoint.', 'SC', 'Human Phase 1, 48 healthy postmenopausal women. Development discontinued; clinical PK evidence does not imply approval.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/23169607/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: '48 healthy postmenopausal women', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Человеческая SC PK добавлена по первичному Phase 1; статус остаётся not approved / development discontinued.'
  });

  // Block B: registered complex medicines; route kept separate from PK, which remains null.
  curateRecord('user_cortexin', {
    catalogType: 'blend', catalogStatus: 'complex', regulatoryStatus: 'Зарегистрированный комплексный препарат РФ.',
    target: 'Рецепторная мишень не установлена; тканеспецифические пептидные фракции',
    mechanism: 'Комплекс водорастворимых полипептидных фракций; единую молекулярную мишень и PK модели назначать нельзя.',
    route: 'IM; IV only in the adult-stroke context described by the product instruction; SC is not an allowed route.',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Комплекс полипептидных фракций; точные индивидуальные компоненты не представлены как отдельные ID.',
    sourceUrl: 'https://www.vidal.ru/drugs/cortexin__2477', sourceLabel: 'Vidal / registered Cortexin instruction',
    pkDetails: { human: pk('not_applicable', 'null — инструкция указывает, что состав не позволяет провести обычный фармакокинетический анализ.', 'IM; ограниченное IV indication context; not SC', 'Маршрут не означает системную PK; состав комплексный.'), nonclinical: [] },
    curationNote: 'PK null по инструкции; запрет SC сохранён.'
  });
  curateRecord('user_cerebrolysin', {
    catalogType: 'blend', catalogStatus: 'complex',
    target: 'Комплекс пептидов и аминокислот; отдельная рецепторная мишень не установлена',
    mechanism: 'Комплекс низкомолекулярных пептидов и аминокислот животного происхождения; продукт, не одиночная молекула.',
    route: 'IM/IV (registered product routes)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Сложный гидролизат; не разлагать на воображаемые компоненты.',
    pkDetails: { human: pk('not_applicable', 'null — комплексный состав; единую человеческую t½ не вычислять.', 'IM/IV', 'PK complex is not reducible to one molecular t½.'), nonclinical: [] },
    curationNote: 'PK null навсегда для комплексного продукта.'
  });
  curateRecord('user_thymalin', {
    catalogType: 'blend', catalogStatus: 'complex',
    target: 'Иммунная регуляция; отдельная рецепторная мишень не установлена',
    mechanism: 'Комплекс тимусных пептидных фракций/биорегулятор; не одна охарактеризованная молекула.',
    route: 'IM (product instruction-specific)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Комплексный состав; PK null.',
    pkDetails: { human: pk('not_applicable', 'null — официальная инструкция не публикует PK; краткие сторонние оценки не подтверждены.', 'IM', 'Не использовать внешние короткие t½ как PK комплекса.'), nonclinical: [] },
    curationNote: 'Комплексный биорегулятор: путь по инструкции, человеческая PK null.'
  });
  curateRecord('user_cortagen', {
    catalogType: 'blend', catalogStatus: 'complex', target: 'Отдельная молекулярная мишень не установлена',
    mechanism: 'Биорегуляторный пептидный продукт; точный состав/PK как единой молекулы не подтверждены.',
    route: 'product-specific; verify registered instruction',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Неизвестный/комплексный состав; не приравнивать к одиночной молекуле.',
    pkDetails: { human: pk('not_applicable', 'null — человеческая PK не опубликована и в инструкции не приведена.', 'product-specific', 'Не переносить vendor t½.'), nonclinical: [] },
    curationNote: 'Комплексный продукт: PK null.'
  });
  curateRecord('user_cartalax', {
    catalogType: 'blend', catalogStatus: 'complex', target: 'Отдельная валидированная мишень не установлена',
    mechanism: 'Биорегуляторный пептидный продукт; нельзя присваивать единый профиль без подтверждённого состава.',
    route: 'product-specific; verify registered instruction',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Продуктовый состав; отдельные молекулы не подтверждены.',
    pkDetails: { human: pk('not_applicable', 'null — human PK не опубликована.', 'product-specific', 'Внешние числовые оценки не являются доказательством PK.'), nonclinical: [] },
    curationNote: 'Комплексный продукт: PK null.'
  });
  curateRecord('user_vesugen', {
    catalogType: 'blend', catalogStatus: 'complex', target: 'Отдельная валидированная мишень не установлена',
    mechanism: 'Биорегуляторный пептидный продукт; единая молекулярная PK не установлена.',
    route: 'product-specific; verify registered instruction',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Комплексный/биорегуляторный продукт.',
    pkDetails: { human: pk('not_applicable', 'null — зарегистрированные инструкции не публикуют человеческую PK.', 'product-specific', 'Не переносить неподтверждённое 30 мин.'), nonclinical: [] },
    curationNote: 'Комплексный продукт: PK null.'
  });
  curateRecord('user_pinealon', {
    catalogType: 'blend', catalogStatus: 'complex', target: 'Отдельная валидированная мишень не установлена',
    mechanism: 'Биорегуляторный пептидный продукт; идентичность и PK зависят от продукта.',
    route: 'product-specific; verify registered instruction',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'Продуктовый/биорегуляторный состав; human PK null.',
    pkDetails: { human: pk('not_applicable', 'null — первичной человеческой PK нет.', 'product-specific', 'Не переносить краткие vendor-оценки.'), nonclinical: [] },
    curationNote: 'Комплексный продукт: PK null.'
  });
  curateRecord('user_deltaran', {
    catalogType: 'blend', catalogStatus: 'complex', target: 'DSIP-containing registered product; no single receptor target established',
    mechanism: 'Отдельный зарегистрированный продукт на основе DSIP; не эквивалент чистому DSIP и не одна PK-молекула.',
    route: 'product-specific; verify current registered instruction',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used', mixture: true, componentIds: [],
    compositionNote: 'DSIP-содержащий лекарственный продукт; точный продуктовый состав не превращать в PK чистого DSIP.',
    pkDetails: { human: pk('not_applicable', 'null — продуктовый/комплексный состав; численную t½ не переносить с чистого DSIP.', 'product-specific', 'Отдельная карточка от DSIP (emideltide).'), nonclinical: [] },
    curationNote: 'Добавлена отдельная карточка Deltaran; PK null как для продукта, а не чистой молекулы.'
  });
  curateRecord('user_oxytocin', {
    catalogType: 'hormone', catalogStatus: 'approved',
    target: 'Oxytocin receptor (OXTR)', mechanism: 'Эндогенный пептидный гормон; агонист OXTR.',
    route: 'IV (obstetric registered route); intranasal route has a separate card',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/',
    sourceLabel: 'Shafer et al., Br J Anaesth, 2025, human IV/IN LC-MS PK',
    pkDetails: { human: pk('reported', 'IV: в литературе обычно указывается плазменная t½ 1–6 мин; эта запись не переносит число на IN. Человеческая LC-MS модель 2025 изучала оба маршрута, но доступная статья не даёт единого IN terminal t½.', 'IV only for the conventional 1–6 min estimate', 'Route-specific profiles are not averaged. Intranasal bioavailability in the 2025 study was 0.66% with high variability.', {
      sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное человеческое route-specific PK исследование',
      population: 'IV model: nonpregnant adults; separate intranasal cohort', graphEligible: false
    }), nonclinical: [] },
    curationNote: 'IV и IN явно разделены: IN t½ не выводится из IV и не заменяется временем обнаружения в CSF.'
  });
  curateRecord('user_oxytocin_in', {
    catalogType: 'hormone', catalogStatus: 'research',
    target: 'Oxytocin receptor (OXTR)', mechanism: 'Эндогенный пептидный гормон; intranasal exposure is a distinct route-specific PK model.',
    route: 'intranasal',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/',
    sourceLabel: 'Shafer et al., Br J Anaesth, 2025, PMID 40121179',
    pkDetails: { human: pk('route_specific_no_scalar_t12', 'Человеческая IN PK: absolute bioavailability ~0.66%, plasma concentrations highly variable and generally 1–2 orders lower than IV; no reliable scalar IN t½ assigned.', 'intranasal', 'The study modelled IN absorption separately. Do not substitute Tmax, CSF detection time, or IV t½.', {
      sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованная человеческая PK-модель',
      population: 'Nonpregnant adults; intranasal 100 μg study arm', graphEligible: false
    }), nonclinical: [] },
    curationNote: 'Отдельная маршрут-специфичная запись для IN; числовая t½ оставлена null.'
  });
  curateRecord('user_gonadorelin', {
    catalogType: 'hormone', catalogStatus: 'approved',
    target: 'Рецептор гонадотропин-рилизинг-гормона (GnRHR/GNRHR) на гонадотрофах гипофиза', mechanism: 'Эндогенный GnRH; агонист рецептора гонадотропин-рилизинг-гормона, регулирующий секрецию LH и FSH.',
    route: 'IV/SC; intranasal pump only where a specific registered product supports it',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Secondary sources describe distribution 2–10 min and terminal 10–40 min, but the supplied source is not a primary human PK report; no numeric value admitted.', 'IV/SC; formulation-specific', 'Не использовать Wikipedia как первоисточник для числовой human PK.'), nonclinical: [] },
    curationNote: 'Status and route are documented separately; Wikipedia-derived numerical t½ not promoted.'
  });
  curateRecord('user_glutathione', {
    catalogType: 'peptide', catalogStatus: 'jurisdiction_dependent',
    regulatoryStatus: 'Статус глутатионовых лекарственных форм зависит от страны; FDA-approved injectable product in the US is not established by this record.',
    target: 'Субстрат антиоксидантного метаболизма; не рецепторный агонист',
    mechanism: 'Эндогенный трипептид glutathione; внеклеточное расщепление в том числе через γ-glutamyl transferase.',
    route: 'IV (human PK source); oral exposure is not equivalent to intact systemic peptide.',
    halfLifeHours: 14.1 / 60, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/1907548/',
    sourceLabel: 'Aebi et al., Eur J Clin Invest, 1991, PMID 1907548',
    pkDetails: { human: pk('reported', '14.1 ± 9.2 мин после IV infusion 2 g/m²; эндогенный плазменный GSH — отдельный пул и не заменяет экзогенную PK.', 'IV infusion', '10 healthy volunteers. Не переносить это значение на oral/IM/SC; пероральный GSH преимущественно подвергается кишечному расщеплению.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/1907548/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное исследование у людей',
      population: '10 healthy volunteers', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Число оставлено только для IV; эндогенный плазменный пул не усредняется с введённым GSH.'
  });
  curateRecord('user_vip', {
    catalogType: 'peptide', catalogStatus: 'research',
    target: 'VPAC1/VPAC2', mechanism: 'Эндогенный вазоактивный интестинальный пептид; агонист VPAC1/VPAC2.',
    route: 'IV infusion',
    halfLifeHours: 1 / 60, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1412244/',
    sourceLabel: 'Domschke et al., 1978, human VIP clearance study',
    pkDetails: { human: pk('reported', '~1 мин после окончания IV infusion; исследование очень малое (n=4).', 'IV infusion', 'Не переносить на SC/IN routes; n=4 и historical method require explicit caveat.', {
      sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1412244/',
      confidence: 'moderate', confidenceLabel: 'Умеренный: опубликованное человеческое исследование, малая выборка',
      population: '4 healthy volunteers', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Число IV-only; малая выборка явно отмечена.'
  });
  curateRecord('user_l_carnitine', {
    catalogType: 'small_molecule', catalogStatus: 'approved',
    regulatoryStatus: 'Levocarnitine имеет зарегистрированные лекарственные формы; route/formulation/status проверять по конкретному продукту и стране.',
    target: 'Система транспорта длинноцепочечных жирных кислот в митохондрии',
    mechanism: 'Аминокислотное производное и переносчик ацильных групп; НЕ пептид.',
    route: 'IV (source label); oral is a separate exposure route',
    halfLifeHours: 17.4, halfLifeRangeHours: null, pkEvidence: 'label',
    sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/anda/2001/75-567_Levocarnitine_prntlbl.pdf',
    sourceLabel: 'FDA-approved levocarnitine injection label',
    pkDetails: { human: pk('reported', 'Two-compartment IV profile: distribution t½ 0.585 ч; terminal elimination t½ 17.4 ч after a single IV dose. Oral bioavailability ~15%; oral Tmax ~3.3 ч is not t½.', 'IV bolus (20 mg/kg); oral PK is separate', '76% of administered IV dose excreted in urine over 0–24 h. Do not apply terminal IV t½ to an oral product.', {
      sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/anda/2001/75-567_Levocarnitine_prntlbl.pdf',
      confidence: 'high', confidenceLabel: 'Высокий: официальная FDA-approved инструкция',
      population: 'Human IV levocarnitine label PK', graphEligible: true, halfLifeType: 'terminal'
    }), nonclinical: [] },
    curationNote: 'Пик около 3.3 ч остаётся Tmax oral; terminal t½ — 17.4 ч только после IV.'
  });

  // Weak estimates are preserved only as text. No scalar is used by the PK graph.
  curateRecord('user_melanotan_1', {
    catalogType: 'peptide', catalogStatus: 'research',
    target: 'Меланокортиновый рецептор 1 (MC1R) меланоцитов', mechanism: 'Исследовательский аналог α-MSH; отдельно от afamelanotide (Scenesse) и MT-II.',
    route: 'SC (small early human PK series)',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('weak_estimate', '0.8–1.7 ч сообщалось в очень маленькой серии (n=3); оставить только текстом, не числом для графика.', 'SC', 'Данные слишком малочисленны для high/moderate numeric catalog tier; не переносить t½ afamelanotide.', { graphEligible: false }), nonclinical: [] },
    curationNote: 'Слабая оценка из n=3 остаётся текстом; афамеланотид создан как отдельная зарегистрированная запись.'
  });
  curateRecord('d40', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'Валидированная receptor target not established',
    mechanism: 'Противовоспалительный фрагмент α-MSH (Lys-Pro-Val); PepT1-mediated uptake описан в доклинических исследованиях.',
    route: 'route-specific clinical product not established',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Измеренная плазменная t½ не найдена ни у человека, ни в животных источниках, проверенных для этого мастер-листа. Community estimate не является измерением.', 'route not established', 'Не присваивать 1–2 ч по догадке из семейства α-MSH.'), nonclinical: [] },
    curationNote: 'Оставлено null; 1–2 ч из пользовательского списка не подтверждены.'
  });
  curateRecord('d41', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'hGH fragment 176–191 / experimental metabolic signalling',
    mechanism: 'Фрагмент hGH 176–191; клинически валидированная липолитическая эффективность не установлена.',
    route: 'human route not established',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'FDA review did not identify human PK studies; no human t½. Animal estimates are nonclinical only.', 'human route not established', 'Не переносить свиную IV estimate ~3 мин на человека; число 3 ч не поддержано.'), nonclinical: [] },
    curationNote: 'Human null; animal data are not promoted to the human field.'
  });
  curateRecord('d42', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'Микробные мембраны и врождённая иммунная сигнализация',
    mechanism: 'Эндогенный кателицидиновый антимикробный пептид.',
    route: 'human systemic route not established',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Человеческой плазменной PK нет; rat estimates ~1–2 ч могут быть указаны только в nonclinical section.', 'human route not established', 'Не использовать неподтверждённое «<10 мин». Animal → nonclinical only.'), nonclinical: [nonclinical('Rat', 'systemic animal study', '~1–2 ч (animal estimate; not human)', 'https://www.peptideprotocolwiki.com/peptides/ll-37/molecule')] },
    curationNote: 'Human null; животное значение остаётся строго в nonclinical.'
  });
  curateRecord('d39', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'AMPK-related metabolic signalling (preclinical)',
    mechanism: 'Митохондриально-кодируемый экспериментальный пептид; клиническая эффективность не установлена.',
    route: 'preclinical administration only; no established human route',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK не установлена; значение ~1 ч не подтверждено первичными измерениями.', 'no established human route', 'Не переносить животные и vendor estimates в human field.'), nonclinical: [] },
    curationNote: 'Человеческий t½ null; не использовать community estimate.'
  });
  curateRecord('d50', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'Митохондриальный цитопротективный signalling (exact receptor not established)',
    mechanism: 'Митохондриально-производный пептид Humanin; human PK не установлена.',
    route: 'no established human route',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human t½ не установлен; сообщения по HNG analog и animal models не переносятся на native Humanin.', 'no established human route', 'Native Humanin, HNG analogue and species-specific animal studies are distinct records.'), nonclinical: [
      nonclinical('Mouse; HNG analogue (not native humanin)', 'IP', '~30 мин (animal analogue; not human)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3776863/'),
      nonclinical('Rat; HNG analogue (not native humanin)', 'IP', '>4 ч (animal analogue; not human)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3776863/')
    ] },
    curationNote: 'Animal results retained separately and explicitly labelled as analogue/species data.'
  });
  curateRecord('user_5_amino_1mq', {
    catalogType: 'small_molecule', catalogStatus: 'preclinical',
    target: 'NNMT; навигационные категории: снижение веса и восстановление (это метки поиска, не дополнительные биологические мишени)', mechanism: 'Экспериментальный ингибитор nicotinamide N-methyltransferase; human clinical PK not established.',
    route: 'preclinical models only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; клеточные и мышиные результаты не переносятся на человека.', 'preclinical only', 'Не называть пептидом; это малая молекула.'), nonclinical: [] },
    curationNote: 'Классификация как small molecule; human null.'
  });
  curateRecord('user_slu_pp_332', {
    catalogType: 'small_molecule', catalogStatus: 'preclinical',
    target: 'ERRα/ERRβ/ERRγ', mechanism: 'Экспериментальный агонист estrogen-related receptors; exercise-mimetic concept in mouse models.',
    route: 'preclinical animal models only; no established human route',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    sourceUrl: 'https://nplus1.ru/news/2023/09/27/exercise-pill', sourceLabel: 'Preclinical coverage of SLU-PP-332',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; присланные 1.5–2 ч не являются human measurements.', 'preclinical only', 'All described efficacy/PK evidence in the supplied review is nonclinical.'), nonclinical: [] },
    curationNote: 'Малая молекула, мышиные данные не переводятся в human PK.'
  });
  curateRecord('user_dihexa', {
    catalogType: 'small_molecule', catalogStatus: 'preclinical',
    target: 'HGF/c-Met',
    mechanism: 'Экспериментальный аналог angiotensin IV, изучаемый как HGF/c-Met signalling modulator.',
    route: 'preclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; 7–10 дней не подтверждено.', 'preclinical only', 'Не переносить animal results на человека.'), nonclinical: [] },
    curationNote: 'Доклинический класс; human null.'
  });
  curateRecord('user_foxo4_dri', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'p53–FOXO4 interaction', mechanism: 'Экспериментальный сенолитический пептид, нарушающий взаимодействие p53–FOXO4 в доклинических моделях.',
    route: 'preclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; 6–8 ч не подтверждено.', 'preclinical only', 'Animal/cell findings remain nonclinical.'), nonclinical: [] },
    curationNote: 'Доклинический пептид; human null.'
  });
  curateRecord('user_p21', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'gp130 / CNTF-related signalling (reported preclinical context)',
    mechanism: 'CNTF-derived experimental peptide; clinical target engagement is not established.',
    route: 'preclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует.', 'preclinical only', 'Do not infer a 21 h or other user-reported interval.'), nonclinical: [] },
    curationNote: 'Human null.'
  });
  curateRecord('user_pe_22_28', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    target: 'Spinophilin / PP1 (experimental)',
    mechanism: 'Экспериментальный короткий пептид; proposed spinophilin/PP1 interaction is preclinical.',
    route: 'preclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; 21–23 ч не подтверждено.', 'preclinical only', 'Не переносить animal/cell estimates в human.'), nonclinical: [] },
    curationNote: 'Human null.'
  });
  curateRecord('user_bam15', {
    catalogType: 'small_molecule', catalogStatus: 'preclinical',
    target: 'Митохондриальное окислительное фосфорилирование; точная молекулярная мишень не должна считаться установленной',
    mechanism: 'Экспериментальный mitochondrial uncoupler.',
    route: 'preclinical only',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    pkDetails: { human: pk('not_established', 'Human PK отсутствует; 1.7 ч не подтверждено.', 'preclinical only', 'Не является пептидом.'), nonclinical: [] },
    curationNote: 'Малая молекула; human null.'
  });

  // Block D: topical/cosmetic entries. Systemic human plasma t½ is not applicable.
  curateRecord('user_matrixyl', {
    catalogType: 'peptide', catalogStatus: 'topical',
    target: 'Коллагеновый матрикс/фибробластный ответ (косметический claim context)',
    mechanism: 'Palmitoyl pentapeptide-4; topical cosmetic peptide marketed for collagen-support signalling.',
    route: 'topical',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_applicable', 'Systemic human plasma t½ is not applicable to this topical cosmetic ingredient; no number assigned.', 'topical', 'Do not convert local skin retention or product shelf-life into plasma t½.'), nonclinical: [] },
    curationNote: 'Topical class; PK null.'
  });
  curateRecord('user_snap_8', {
    catalogType: 'peptide', catalogStatus: 'topical',
    target: 'SNAP-25-related SNARE signalling (cosmetic topical mechanism claim)',
    mechanism: 'Acetyl octapeptide-3 (Snap-8), topical cosmetic peptide marketed as a SNAP-25 mimic.',
    route: 'topical',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_applicable', 'Systemic human plasma t½ is not applicable to topical cosmetic use; 12–24 h claims are not a plasma t½.', 'topical', 'Local cosmetic effect duration must not be conflated with plasma elimination.'), nonclinical: [] },
    curationNote: 'Topical class; PK null.'
  });
  curateRecord('user_ahk_cu', {
    catalogType: 'peptide', catalogStatus: 'topical',
    target: 'Не установлена валидированная системная мишень',
    mechanism: 'Copper tripeptide AHK-Cu; topical cosmetic ingredient, with no established human plasma PK for topical or SC use.',
    route: 'topical; SC human PK not established',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_applicable', 'Человеческая плазменная PK не опубликована; repeated 80 h statement is a copy/paste artefact, not a measurement.', 'topical / SC', 'Do not infer human systemic half-life from cosmetic claims.'), nonclinical: [] },
    curationNote: '80 ч убраны как копипаст артефакт; PK null.'
  });
  curateRecord('d11', {
    catalogType: 'peptide', catalogStatus: 'topical',
    target: 'Не установлена валидированная системная мишень',
    mechanism: 'GHK-Cu (copper tripeptide); topical cosmetic ingredient; systemic human plasma PK is not established.',
    route: 'topical; SC human PK not established',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
    pkDetails: { human: pk('not_applicable', 'Человеческая плазменная PK не опубликована; vendor claims 30 min, 1.5–2 h and 6–8 h conflict and are not measurements.', 'topical / SC', 'Do not assign numerical plasma t½ from product claims.'), nonclinical: [] },
    curationNote: 'Старое 0.2 ч удалено; 6–8 ч не подтверждено.'
  });

  // Block E: mixtures/products are explicitly not molecules and never receive a composite t½.
  const markMixture = (id, type, status, note, componentIds) => {
    curateRecord(id, {
      catalogType: type || 'blend', catalogStatus: status || 'product',
      target: componentIds && componentIds.length
        ? 'Разные молекулярные мишени отдельных компонентов: ' + componentIds.map(componentId => {
            const component = allRecords.find(entry => entry.id === componentId);
            return component ? component.target : componentId;
          }).filter(Boolean).join('; ') + '. Единой мишени смеси не установлено.'
        : 'Молекулярная мишень не установлена: точный состав продукта не подтверждён.',
      mechanism: componentIds && componentIds.length
        ? 'Комбинированный продукт с несколькими компонентами. Ниже отдельно описаны предполагаемые/изученные механизмы каждого указанного компонента; объединённый механизм, синергия и клинический эффект именно смеси не исследованы.'
        : 'Механизм нельзя надёжно определить без подтверждённого состава и идентичности активных компонентов. Рекламное название и заявленная область применения сами по себе не доказывают биологическую мишень или эффект.',
      route: 'product-specific; verify exact registered/product instruction',
      halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'not_used',
      mixture: true, componentIds: componentIds || [], compositionNote: note,
      pkDetails: { human: pk('not_applicable', 'null permanently for the mixture/product; component half-lives are not averaged or transferred.', 'product-specific', 'Exact formulation, concentration and product identity may vary; no single human PK t½.'), nonclinical: [] },
      curationNote: 'Product-level entry; PK null permanently.'
    });
  };
  markMixture('user_glow', 'blend', 'product', 'GLOW composition from supplied list: BPC-157, TB-500, GHK-Cu. Component IDs refer to the distinct catalogue cards.', ['d1','d2','d11']);
  markMixture('user_klow', 'blend', 'product', 'KLOW composition from supplied list: KPV, BPC-157, TB-500, GHK-Cu. Component IDs refer to the distinct catalogue cards.', ['d40','d1','d2','d11']);
  markMixture('user_hhb', 'blend', 'product', 'Composition not established in the supplied source list; do not invent components.', []);
  markMixture('user_lc526', 'blend', 'product', 'Composition not established in the supplied source list; do not invent components.', []);
  markMixture('user_lemon_bottle', 'blend', 'product', 'Deoxycholate-based lipolytic product mixture; exact composition depends on specific product and must be confirmed from its own label.', []);
  markMixture('user_shb', 'blend', 'product', 'Composition not established in the supplied source list; do not invent components.', []);
  markMixture('user_hep_1', 'blend', 'product', 'HEP-1 identity/composition not established; keep as a product label only.', []);
  markMixture('user_adamax', 'other', 'product', 'Exact molecular identity and components are not established in the supplied list.', []);
  markMixture('user_gk_ambiguous', 'other', 'product', 'Only “GK / GHK-family + copper” is supplied; exact molecular component IDs are not established.', []);
  markMixture('user_bpc_tb500_combo', 'blend', 'product', 'BPC-157 + TB-500; PK of the combination has not been measured. Component records remain independent.', ['d1','d2']);
  markMixture('user_cjc_ipamorelin_combo', 'blend', 'product', 'CJC-1295 without DAC + Ipamorelin; combination PK is unknown and is not inferred from component PK.', ['d3','d4']);
  markMixture('user_glp_gip_unspecified', 'other', 'product', 'GLP/GIP combination is unspecified; do not substitute a known dual agonist such as tirzepatide.', []);
  curateRecord('user_nad_plus', {
    catalogType: 'small_molecule', catalogStatus: 'research',
    target: 'NAD-dependent enzymes and metabolic cofactor pathways (not a receptor agonist)',
    mechanism: 'Nicotinamide adenine dinucleotide (NAD+); nucleotide/coenzyme, not a peptide. Plasma intact NAD+ and intracellular NAD pool are distinct compartments.',
    route: 'IV infusion products are not an FDA-approved standard practice; oral precursors are separate compounds.',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Do not average compartments: reports distinguish rapid extracellular/plasma breakdown (minutes) from intracellular NAD pool turnover (hours). The ~1 h single number in the submitted list is not a plasma t½.', 'IV infusion context vs intracellular pool', 'NAD+ is not a peptide. The cited human NAD metabolism literature does not justify one universal injectable plasma t½.', {
      sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/27511844/',
      graphEligible: false
    }), nonclinical: [] },
    curationNote: 'The ~1 h value is removed; plasma and intracellular pools are explicitly separated without a synthetic average.'
  });
  curateRecord('user_tesofensine', {
    catalogType: 'small_molecule', catalogStatus: 'research',
    target: 'NET/SERT/DAT', mechanism: 'Small-molecule phenyl tropane reuptake inhibitor; NOT a peptide.',
    route: 'oral',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    pkDetails: { human: pk('not_established', 'Secondary sources mention ~220 h (metabolite NS2360 ~374 h), but the supplied source is not a primary human PK paper; no numeric t½ is promoted.', 'oral', 'CYP3A4 metabolism is reported; Wikipedia is not an acceptable primary PK source for the numeric catalogue value.'), nonclinical: [] },
    curationNote: 'Число ~220 ч оставлено только в тексте как secondary claim; tesofensine is not a peptide.'
  });
  curateRecord('user_oxytocin_in', {
    catalogType: 'hormone', catalogStatus: 'research',
    target: 'Oxytocin receptor (OXTR)', mechanism: 'Endogenous peptide hormone; route-specific intranasal exposure profile.',
    route: 'intranasal',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/',
    sourceLabel: 'Shafer et al., Br J Anaesth, 2025, PMID 40121179',
    mixture: false, componentIds: [],
    compositionNote: 'Single active hormone; separate card prevents IV/IN PK conflation.',
    pkDetails: { human: pk('route_specific_no_scalar_t12', 'IN bioavailability ~0.66% in the human LC-MS study; high variability; no numeric intranasal terminal t½ assigned.', 'intranasal', 'Do not transfer IV half-life or CNS detection time to intranasal plasma kinetics.', { sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12106900/', confidence: 'moderate', confidenceLabel: 'Умеренный: human PK model', graphEligible: false }), nonclinical: [] },
    curationNote: 'Separate IN route record; no scalar t½ assigned.'
  });
  // A separate afamelanotide card is distinct from Melanotan I and II.
  curateRecord('user_afamelanotide', {
    catalogType: 'peptide', catalogStatus: 'approved',
    regulatoryStatus: 'Scenesse is FDA/EMA-authorised for erythropoietic protoporphyria, in a controlled-release SC implant.',
    target: 'Melanocortin-1 receptor (MC1R) on melanocytes', mechanism: 'Long-acting α-MSH analogue; melanocortin-1 receptor agonist.',
    route: 'subcutaneous implant',
    halfLifeHours: 15, halfLifeRangeHours: null, pkEvidence: 'label',
    sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=94f53286-11dd-7fbb-e053-2a95a90a7c48',
    sourceLabel: 'DailyMed SCENESSE label',
    pkDetails: { human: pk('reported', '~15 ч for the controlled-release SC implant. This is formulation-specific; hydrolysis of the peptide chain (~30 min) is a different descriptor and not the implant t½.', 'SC implant; Scenesse formulation', 'Do not transfer the implant release/elimination profile to Melanotan I or MT-II.', {
      sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=94f53286-11dd-7fbb-e053-2a95a90a7c48',
      confidence: 'high', confidenceLabel: 'Высокий: официальная инструкция',
      graphEligible: true, halfLifeType: 'depot_release'
    }), nonclinical: [] },
    curationNote: 'Создан отдельный record для афамеланотид-импланта; не объединён с MT-I/MT-II.'
  });



  // Complete the four remaining identifiable records that were imported as
  // navigation-only entries. Human PK stays unknown unless a primary source supports it.
  curateRecord('user_adipotide', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    regulatoryStatus: 'Исследовательский пептидомиметик; одобренного лекарственного показания и подтверждённого применения у людей нет.',
    target: 'Prohibitin on white-adipose-tissue vascular endothelium (preclinical targeting motif)',
    mechanism: 'Пептидомиметик CKGGRAKDC-GG-D(KLAKLAK)2: мотив CKGGRAKDC связывает prohibitin на сосудистом эндотелии белой жировой ткани, а D-KLA домен после клеточного захвата нарушает митохондриальные мембраны и запускает апоптоз эндотелиальных клеток. Это экспериментальная адресная цитотоксическая стратегия, а не селективное «сжигание жира» без риска для других тканей.',
    route: 'Preclinical systemic administration; no validated human route',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3666164/',
    sourceLabel: 'A peptidomimetic targeting white fat, 2011',
    pkDetails: { human: pk('not_established', 'Human PK не установлена: опубликованные данные относятся к клеткам, животным и нечеловеческим приматам.', 'No validated human route', 'Не переносить primate exposure или предполагаемую продолжительность биологического эффекта в человеческий t½.'), nonclinical: [] },
    curationNote: 'Добавлена точная peptidomimetic identity и prohibitin-targeting mechanism; человеческая эффективность/PK не заявляется.'
  });
  curateRecord('user_aicar', {
    catalogType: 'small_molecule', catalogStatus: 'clinical',
    regulatoryStatus: 'AICAR/acadesine изучался в клинических исследованиях, в том числе в кардиохирургии и метаболической физиологии; это не одобренное средство для спортивного или самостоятельного применения.',
    target: 'AMPK γ-subunit nucleotide-sensing domains (after intracellular conversion to ZMP); adenosine transport/metabolism also contribute',
    mechanism: 'Аденозиновый аналог AICAR (acadesine/riboside), который проникает в клетки через нуклеозидные транспортёры и фосфорилируется до ZMP — AMP-миметика. ZMP связывается с регуляторным γ-субъединичным доменом AMPK и может усиливать AMPK-сигнализацию. У AICAR также описаны AMPK-независимые и аденозиновые эффекты, поэтому его нельзя считать специфическим «чистым активатором AMPK».',
    route: 'Human studies included IV exposure; research formulations/indications differ',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'human_study',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/17513706/',
    sourceLabel: 'Human skeletal-muscle glucose uptake study, 2007',
    pkDetails: { human: pk('not_established', 'Человеческое фармакологическое исследование есть, но единое валидированное значение терминального t½ для всех AICAR/acadesine formulations здесь не устанавливается.', 'IV research exposure; formulation-specific', 'Не смешивать AICAR riboside, intracellular ZMP exposure и клиническую формуляцию acadesine.'), nonclinical: [] },
    curationNote: 'Добавлена молекулярная идентичность AICAR/ZMP и оговорка о AMPK-independent effects; human t½ не придуман.'
  });
  curateRecord('user_des_1_3_igf1', {
    catalogType: 'peptide', catalogStatus: 'preclinical',
    regulatoryStatus: 'Экспериментальный укороченный аналог IGF-1; одобренного лекарственного показания и валидированной клинической эффективности нет.',
    target: 'IGF-1 receptor (IGF1R); reduced binding to IGF-binding proteins (IGFBPs)',
    mechanism: 'Укороченный вариант IGF-1 без N-концевого трипептида Gly-Pro-Glu (Des(1-3)). Сохраняет сродство к IGF1R, но заметно слабее связывается с IGF-binding proteins, поэтому в экспериментальных системах может оставаться большая доля свободного биологически активного IGF-пептида. Далее активируются IGF1R-сигналы PI3K–AKT и MAPK; повышенная активность в клетках и животных не равна доказанному лечебному эффекту у человека.',
    route: 'Preclinical / experimental; no validated human route',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'preclinical',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/8930132/',
    sourceLabel: 'Des(1-3)IGF-I review and molecular comparison, 1996',
    pkDetails: { human: pk('not_established', 'Human PK для отдельного Des(1-3)IGF-I лекарственного продукта не установлена.', 'No validated human route', 'Не подменять данными native IGF-1 или mecasermin.'), nonclinical: [] },
    curationNote: 'Добавлено различие native IGF-1 vs Des(1-3) analogue и механизм сниженного связывания IGFBP.'
  });
  curateRecord('user_dsip', {
    catalogType: 'peptide', catalogStatus: 'research',
    regulatoryStatus: 'Исследовательский нейропептид; зарегистрированного международного лекарственного показания для лечения бессонницы не установлено.',
    target: 'Валидированный молекулярный рецептор не установлен; исторически обсуждалась модуляция адренергической/нейроэндокринной передачи.',
    mechanism: 'Delta-sleep-inducing peptide (DSIP), эндогенно описываемый нейропептид. Несмотря на название, его рецептор и единый механизм сна не установлены. В старой литературе обсуждались циркадно-зависимая регуляция сна, автономные и эндокринные эффекты и возможная модуляция адренергической передачи; это гипотезы, а не подтверждённый рецепторный механизм.',
    route: 'Historical human research included IV infusion; commercial formulations are not interchangeable with study material',
    halfLifeHours: null, halfLifeRangeHours: null, pkEvidence: 'unverified',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/6895513/',
    sourceLabel: 'Controlled human sleep study, 1981',
    pkDetails: { human: pk('not_established', 'Небольшие старые исследования у людей оценивали физиологические эффекты; валидированное плазменное терминальное t½ для конкретной современной формуляции не установлено.', 'Historical IV research only', 'Время изменения сна/EEG не является периодом полувыведения пептида.'), nonclinical: [] },
    curationNote: 'Добавлены известные человеческие исследования сна и существенная оговорка: механизм DSIP остаётся нерешённым, результаты противоречивы.'
  });

  // Replace generic navigation-only action badges with a useful mechanism class.
  // This remains a broad navigation label, not a medical efficacy grade.
  const importedActionClassById = Object.freeze({
    user_5_amino_1mq:'other_research', user_ace_031:'myostatin_activin',
    user_adamax:'other_research', user_adipotide:'other_research', user_aicar:'mitochondrial',
    user_ahk_cu:'copper_signalling', user_bam15:'mitochondrial', user_cartalax:'tissue_repair',
    user_cerebrolysin:'neuroactive_peptides', user_cortagen:'neuroactive_peptides',
    user_cortexin:'neuroactive_peptides', user_des_1_3_igf1:'igf_growth',
    user_dihexa:'neuroactive_peptides', user_dsip:'neuroactive_peptides',
    user_foxo4_dri:'uncertain_cellular', user_glutathione:'other_research',
    user_gonadorelin:'reproductive', user_hep_1:'other_research', user_hhb:'other_research',
    user_lc526:'other_research', user_lemon_bottle:'other_research', user_l_carnitine:'mitochondrial',
    user_matrixyl:'copper_signalling', user_melanotan_1:'melanocortin', user_nad_plus:'mitochondrial',
    user_oxytocin:'reproductive', user_p21:'neuroactive_peptides', user_pe_22_28:'neuroactive_peptides',
    user_pinealon:'neuroactive_peptides', user_shb:'other_research', user_slu_pp_332:'mitochondrial',
    user_snap_8:'other_research', user_tesofensine:'other_research', user_thymalin:'immunomodulatory',
    user_vesugen:'other_research', user_vip:'neuroactive_peptides', user_glow:'other_research',
    user_klow:'other_research', user_gk_ambiguous:'other_research',
    user_bpc_tb500_combo:'tissue_repair', user_cjc_ipamorelin_combo:'growth_hormone_axis',
    user_glp_gip_unspecified:'incretin_metabolic', user_afamelanotide:'melanocortin',
    user_deltaran:'neuroactive_peptides', user_oxytocin_in:'reproductive'
  });
  allRecords.filter(item => item.recordOrigin === 'user_submitted').forEach(item => {
    const actionClass = importedActionClassById[item.id] || 'other_research';
    item.actionClass = actionClass;
    item.actionClassLabel = catalogue.ACTION_CLASSES[actionClass] || catalogue.ACTION_CLASSES.other_research;
  });
  const mixtureMechanismNotes = {
    user_glow: 'В исходном перечне заявлены BPC-157, TB-500 и GHK-Cu. Их отдельные гипотезы и доклинические механизмы описаны в индивидуальных карточках; механизм, эффективность, совместимость и клинические исходы всей смеси не изучены.',
    user_klow: 'В исходном перечне заявлены KPV, BPC-157, TB-500 и GHK-Cu. Ни один результат по отдельному компоненту не доказывает эффект комбинации; проверенная формула/партия не представлена.',
    user_bpc_tb500_combo: 'Комбинация BPC-157 + TB-500. Отдельные эффекты компонентов не подтверждают синергию; фармакология, совместимость и клинические исходы смеси не установлены.',
    user_cjc_ipamorelin_combo: 'Комбинация GHRH-аналога CJC-1295 без DAC и агониста GHS-R1a ipamorelin. Возможное совместное влияние на ось GH теоретически предполагается, но безопасность и результат комбинации у людей не установлены.',
    user_glp_gip_unspecified: 'Маркетинговое описание GLP/GIP не идентифицирует конкретную молекулу, последовательность, лекарственную форму или продукт. Нельзя автоматически приравнять его к tirzepatide, mazdutide или другой известной молекуле.'
  };
  Object.entries(mixtureMechanismNotes).forEach(([id, mechanism]) => {
    const item = allRecords.find(entry => entry.id === id);
    if (item) item.mechanism = mechanism;
  });

  // Compound-specific regulatory review. Registration of a named product is never
  // generalized to another route, formulation, indication, or country.
  const REGULATORY_REVIEW = {
    user_ace_031: {catalogStatus:'research', regulatoryStatus:'Исследовательский fusion protein; клиническая программа остановлена после сигнала эпистаксиса и телеангиэктазий. Одобренного лекарственного продукта для рынка США/ЕС не установлено.', curationNote:'Clinical trial status separated from marketing authorization.'},
    user_cortexin: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Зарегистрированный комплексный препарат в РФ (регистрационная запись ЛП-№(000620)-(РГ-RU)); это не означает одобрение FDA/EMA и не подтверждает эффективность по всем заявленным применениям.', sourceUrl:'https://grls.pharm-portal.ru/grls/142fbc5b-7562-467c-97ed-e48c12457f5a', sourceLabel:'GRLS-linked Russian registration record for Cortexin', curationNote:'Russian registration is kept jurisdiction-specific.'},
    user_cerebrolysin: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Комплексный препарат зарегистрирован в отдельных странах; одобрение FDA/EMA для Cerebrolysin в США/ЕС не установлено. Проверять действующую регистрацию конкретной страны и формы.', curationNote:'Country-specific status; no global approval claim.'},
    user_thymalin: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Тималин (экстракт тимуса) имеет действующую регистрацию в РФ; это комплексный экстракт, а не одна химически определённая молекула. Регистрация не равна подтверждению всех anti-aging/иммунных обещаний.', sourceUrl:'https://grls.pharm-portal.ru/grls/601f68b0-fb39-4844-b215-8eff4dab1e26', sourceLabel:'GRLS-linked Russian registration record for Thymalin', curationNote:'Registered Russian thymus-extract medicine; efficacy claims remain indication-specific.'},
    user_cortagen: {catalogType:'peptide', catalogStatus:'research', mixture:false, componentIds:[], compositionNote:'Tetrapeptide alanyl-glutamyl-aspartyl-proline (AEDP) in the cited rat nerve-regeneration study; commercial identity still requires batch-level verification.', regulatoryStatus:'Одобрение FDA/EMA для Cortagen не установлено; опубликованные исследования не заменяют регистрацию конкретного продукта в национальном реестре.', curationNote:'Single tetrapeptide in the primary rat study; no FDA/EMA marketing authorisation identified.'},
    user_cartalax: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA для Cartalax не установлено; соответствие коммерческого названия последовательности Ala-Glu-Asp и регистрация конкретного продукта требуют отдельного подтверждения.', curationNote:'Identity and product registration remain separate questions.'},
    user_vesugen: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA для Vesugen не установлено; национальная регистрация конкретного продукта и точный состав требуют проверки.', curationNote:'No FDA/EMA marketing authorisation identified.'},
    user_pinealon: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA для Pinealon не установлено; публикации и региональные сообщения не являются регистрацией лекарственного препарата.', curationNote:'No FDA/EMA marketing authorisation identified.'},
    user_deltaran: {catalogType:'peptide', catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Дельтаран — отдельный интраназальный нонапептид Trp-Ala-Gly-Gly-Asp-Ala-Ser-Gly-Glu с регистрацией в РФ (обновлённая запись ЛП-№(016126)-(РГ-RU), 31.07.2026). Это не DSIP/emideltide; регистрация относится только к конкретному продукту, форме и показаниям в российской инструкции.', target:'Молекулярная мишень не установлена; не приписывать рецептор DSIP', mechanism:'Синтетический нонапептид; последовательность Trp-Ala-Gly-Gly-Asp-Ala-Ser-Gly-Glu. Отличается от DSIP/emideltide.', route:'intranasal registered product', halfLifeHours:null, halfLifeRangeHours:null, pkEvidence:'not_used', mixture:false, componentIds:[], compositionNote:'Одна определённая нонапептидная последовательность; не смесь и не DSIP.', sourceUrl:'https://grls.pharm-portal.ru/grls/5bb6de7a-4654-4e9e-8a61-fb213a4432ef?page=39&sort%5Breg_date%5D=desc&sort%5Btrade_name%5D=', sourceLabel:'Current GRLS-linked registration record for Deltaran', pkDetails:{human:pk('not_established','В найденной инструкции не приведена надёжная человеческая плазменная t½ или количественная биодоступность; не строить концентрационную кривую.', 'intranasal', 'Не использовать PK чистого DSIP: это другая последовательность.'),nonclinical:[]}, curationNote:'Исправлена ошибочная идентификация как DSIP; добавлена актуальная российская регистрация и точная последовательность.'},
    user_oxytocin: {catalogStatus:'approved', regulatoryStatus:'Окситоцин зарегистрирован как лекарственный препарат для конкретных акушерских показаний и путей введения. Это не одобрение для когнитивных, социальных или wellness-целей; intranasal route рассматривается отдельно.', curationNote:'Approval is indication- and route-specific.'},
    user_oxytocin_in: {catalogStatus:'research', regulatoryStatus:'Человеческие PK-исследования интраназального пути существуют, но одобрение FDA/EMA для применения интраназального окситоцина с когнитивными, социальными или wellness-целями не установлено.', curationNote:'Human PK study does not equal route-specific marketing authorization.'},
    user_gonadorelin: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Статус зависит от страны и конкретного продукта. Актуальная американская инструкция FACTREL относится к ветеринарному препарату для крупного рогатого скота; её нельзя считать одобрением человеческого применения.', sourceUrl:'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=1451663c-b85a-4b45-8b27-6d572d0032f9', sourceLabel:'DailyMed FACTREL animal drug label', pkEvidence:'unverified', halfLifeHours:null, halfLifeRangeHours:null, curationNote:'Corrected generic human approval assumption; veterinary label is explicitly separated.'},
    user_glutathione: {catalogStatus:'jurisdiction_dependent', regulatoryStatus:'Регуляторный статус зависит от формы и страны. FDA не подтверждает одобрение глутатиона как инъекционного средства для косметического или wellness-применения; FDA отдельно предупреждало о рисках контаминации инъекционных смесей.', sourceUrl:'https://www.fda.gov/drugs/human-drug-compounding/fda-reminds-compounders-not-use-dietary-supplement-grade-glutathione-injectables', sourceLabel:'FDA 2026 injectable glutathione safety alert', curationNote:'Molecule status and injectable product quality are distinguished.'},
    user_vip: {catalogStatus:'research', regulatoryStatus:'Человеческие фармакологические исследования VIP существуют, но одобрение универсального инъекционного VIP-препарата для wellness/anti-aging целей не установлено; отдельные разработки и показания требуют отдельной проверки.', curationNote:'Human pharmacology is not marketing authorization.'},
    user_l_carnitine: {catalogStatus:'approved', regulatoryStatus:'Левокарнитин имеет зарегистрированные лекарственные формы для отдельных состояний дефицита карнитина; это не одобрение для спортивного улучшения или лечения без установленного показания.', sourceUrl:'https://dailymed.awsprod.nlm.nih.gov/dailymed/drugInfo.cfm?setid=1f38ab0d-ef89-4e92-990f-9da190057e17', sourceLabel:'DailyMed levocarnitine injection label', curationNote:'Approval is specific to levocarnitine formulations and indications.'},
    user_melanotan_1: {catalogStatus:'research', regulatoryStatus:'Melanotan I как продукт для загара не имеет подтверждённого FDA/EMA marketing authorisation. Не путать с afamelanotide (Scenesse), который одобрен для узкого показания при EPP.', curationNote:'Melanotan I and afamelanotide are kept distinct.'},
    user_5_amino_1mq: {catalogStatus:'preclinical', regulatoryStatus:'Не выявлено одобренного лекарственного продукта FDA/EMA; опубликованные данные относятся к доклиническим исследованиям NNMT inhibitor.', curationNote:'Preclinical compound; no marketing authorisation identified.'},
    user_slu_pp_332: {catalogStatus:'preclinical', regulatoryStatus:'Исследовательская малая молекула ERR agonist; одобренного лекарственного продукта FDA/EMA не выявлено.', curationNote:'Preclinical research compound.'},
    user_dihexa: {catalogStatus:'preclinical', regulatoryStatus:'Одобренного лекарственного продукта FDA/EMA не выявлено. FDA указывало на отсутствие выявленных данных о человеческом применении лекарственных продуктов с Dihexa acetate; ключевую работу по HGF/c-Met отозвали в 2025 году.', sourceUrl:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks', sourceLabel:'FDA compounding safety information', curationNote:'Retraction and lack of human exposure are reflected.'},
    user_foxo4_dri: {catalogStatus:'preclinical', regulatoryStatus:'Исследовательский сенолитический пептид; одобренного лекарственного продукта или клинического показания FDA/EMA не выявлено.', curationNote:'Preclinical only.'},
    user_p21: {catalogStatus:'preclinical', regulatoryStatus:'Исследовательское обозначение CNTF-derived peptide; одобренного лекарственного продукта FDA/EMA не выявлено.', curationNote:'Exact product and clinical authorisation not established.'},
    user_pe_22_28: {catalogStatus:'preclinical', regulatoryStatus:'Исследовательский аналог spadin/TREK-1 blocker; одобренного лекарственного продукта FDA/EMA не выявлено.', curationNote:'Preclinical only.'},
    user_bam15: {catalogStatus:'preclinical', regulatoryStatus:'Экспериментальный митохондриальный разобщитель; одобренного лекарственного продукта FDA/EMA не выявлено.', curationNote:'Preclinical only.'},
    user_matrixyl: {catalogStatus:'topical', regulatoryStatus:'Косметическое сырьё/торговое обозначение; не является одобренным лекарственным препаратом. Регулирование относится к конкретному готовому косметическому продукту и рынку; инъекционное применение не подтверждено.', curationNote:'Cosmetic ingredient status is not medicinal approval.'},
    user_snap_8: {catalogStatus:'topical', regulatoryStatus:'Косметический пептидный ингредиент; не является одобренным лекарственным препаратом. Данные поставщика ингредиента не равны регуляторному одобрению или независимому клиническому доказательству.', curationNote:'Cosmetic ingredient only; no medicinal approval identified.'},
    user_ahk_cu: {catalogStatus:'topical', regulatoryStatus:'Косметический/исследовательский медный пептид; одобренного лекарственного продукта FDA/EMA не выявлено. Данные GHK-Cu не переносятся на AHK-Cu.', curationNote:'Compound-specific status and evidence kept separate from GHK-Cu.'},
    user_glow: {catalogStatus:'research', regulatoryStatus:'Для комбинации GLOW как единого лекарственного продукта регистрация FDA/EMA не установлена. Состав зависит от производителя и партии; регистрация/статус отдельных компонентов не распространяется на смесь. опубликованная 30.10.2026 политика HHS по 503A — non-binding interim enforcement discretion; она допускает только один API на продукт и строго определённые формы/пути, поэтому смесь GLOW под неё не подпадает.', curationNote:'No product-level authorisation for the blend.'},
    user_klow: {catalogStatus:'research', regulatoryStatus:'Для комбинации KLOW как единого лекарственного продукта регистрация FDA/EMA не установлена. Состав конкретного продукта и партии требует подтверждения; статусы отдельных компонентов не переносятся на смесь. опубликованная 30.10.2026 политика HHS по 503A — non-binding interim enforcement discretion; она допускает только один API на продукт и строго определённые формы/пути, поэтому смесь KLOW под неё не подпадает.', curationNote:'No product-level authorisation for the blend.'},
    user_hhb: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA не установлено; аббревиатура HHB не идентифицирует однозначный активный ингредиент или зарегистрированный продукт.', curationNote:'Identity unresolved; no product authorisation identified.'},
    user_lc526: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA не установлено; обозначение LC526 не позволяет идентифицировать молекулу или зарегистрированный продукт.', curationNote:'Identity unresolved.'},
    user_lemon_bottle: {catalogStatus:'research', regulatoryStatus:'Инъекционный продукт Lemon Bottle не имеет разрешения Swissmedic в Швейцарии; финские Fimea/Tukes предупреждали о ненадёжности состава. Косметическая маркировка для наружного применения не разрешает инъекции.', sourceUrl:'https://tukes.fi/en/-/fimea-and-tukes-warn-against-the-lemon-bottle-product-intended-for-dissolving-fat', sourceLabel:'Fimea/Tukes official warning citing Swissmedic laboratory findings', curationNote:'Regulatory warning applies to injectable product, not every external cosmetic with a similar name.'},
    user_shb: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA не установлено; аббревиатура SHB не идентифицирует однозначную молекулу или зарегистрированный продукт.', curationNote:'Identity unresolved.'},
    user_hep_1: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA не установлено; точная молекулярная идентичность HEP-1 в карточке не подтверждена.', curationNote:'Identity unresolved.'},
    user_adamax: {catalogStatus:'research', regulatoryStatus:'Одобрение FDA/EMA не установлено; Adamax не является достаточной идентификацией действующего вещества без состава и производителя.', curationNote:'Trade name is not molecular identity.'},
    user_gk_ambiguous: {catalogStatus:'research', regulatoryStatus:'Регуляторный статус определить нельзя: обозначение GK/GHK-family не устанавливает, идёт ли речь о GHK-Cu, AHK-Cu или иной молекуле.', curationNote:'Ambiguous identity prevents regulatory attribution.'},
    user_bpc_tb500_combo: {catalogStatus:'research', regulatoryStatus:'Регистрация комбинации BPC-157 + TB-500 как единого лекарственного продукта не установлена. Регуляторные записи и предупреждения по компонентам не означают одобрение смеси. опубликованная 30.10.2026 политика HHS по 503A — non-binding interim enforcement discretion; она допускает только один API на продукт и строго определённые формы/пути; комбинация из двух активных компонентов не подпадает под эту политику.', sourceUrl:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks', sourceLabel:'FDA compounding safety information', curationNote:'Component status does not transfer to combination.'},
    user_cjc_ipamorelin_combo: {catalogStatus:'research', regulatoryStatus:'Регистрация комбинации CJC-1295 + ipamorelin как единого лекарственного продукта не установлена. FDA compounding safety information for components is not approval of this mixture.', sourceUrl:'https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks', sourceLabel:'FDA compounding safety information', curationNote:'Component status does not transfer to combination.'},
    user_glp_gip_unspecified: {catalogStatus:'research', regulatoryStatus:'Регуляторный статус определить нельзя без точного INN, последовательности, состава и формы. Нельзя автоматически приравнять к зарегистрированным GLP-1/GIP-препаратам.', curationNote:'No identity, no transferable approval.'},
    user_nad_plus: {catalogStatus:'research', regulatoryStatus:'NAD+ является эндогенным коферментом; одобрение FDA/EMA IV NAD+ для wellness, anti-aging или повышения энергии не установлено.', curationNote:'Molecule identity does not equal an approved wellness indication.'},
    user_tesofensine: {catalogStatus:'research', regulatoryStatus:'Tesofensine исследовался в клинических испытаниях, включая фазу II и зарегистрированное исследование фазы III; маркетинговое разрешение FDA/EMA для лечения ожирения не установлено.', curationNote:'Clinical development is not marketing authorisation.'},
    user_afamelanotide: {catalogStatus:'approved', regulatoryStatus:'Scenesse (afamelanotide) одобрен FDA и EMA для узкого показания — увеличения безболезненной световой экспозиции у взрослых с эритропоэтической протопорфирией. Не одобрен для косметического загара.', halfLifeHours:0.5, halfLifeRangeHours:null, pkEvidence:'label', pkDetails:{human:pk('reported','EMA product information reports plasma half-life about 30 minutes. This is separate from controlled release: >90% of implant content is released by day 5. A single first-order SC concentration curve is not supported by this label summary.','subcutaneous controlled-release implant','Do not use the former ~15 h depot-release estimate as plasma elimination half-life; graph is not eligible.',{sourceUrl:'https://ec.europa.eu/health/documents/community-register/2026/20260423169242/anx_169242_en.pdf',confidence:'high',confidenceLabel:'Высокий: EMA product information',graphEligible:false,halfLifeType:'terminal'}),nonclinical:[]}, sourceUrl:'https://www.ema.europa.eu/en/medicines/human/EPAR/scenesse', sourceLabel:'EMA EPAR Scenesse', curationNote:'Corrected plasma half-life vs implant release; no misleading single-exponential graph.'},
    user_adipotide: {catalogStatus:'preclinical', regulatoryStatus:'Экспериментальный пептидомиметик; одобренного лекарственного продукта FDA/EMA или клинического показания у людей не выявлено.', curationNote:'Preclinical only.'},
    user_aicar: {catalogStatus:'clinical', regulatoryStatus:'AICAR/acadesine изучался в исследованиях у людей, но одобрение для спортивного улучшения, похудения или самостоятельного применения не установлено.', curationNote:'Human experimental pharmacology is not approval for performance use.'},
    user_des_1_3_igf1: {catalogStatus:'preclinical', regulatoryStatus:'Экспериментальный укороченный аналог IGF-1; одобренного лекарственного продукта или показания FDA/EMA не выявлено. Не эквивалентен mecasermin.', curationNote:'Distinct from approved mecasermin.'},
    user_dsip: {catalogStatus:'research', regulatoryStatus:'DSIP/emideltide как самостоятельное средство для лечения бессонницы не имеет подтверждённого FDA/EMA marketing authorisation. Не путать с Дельтараном: это отдельный зарегистрированный в РФ нонапептид с другой последовательностью.', curationNote:'DSIP and Deltaran are distinct substances.'}
  };
  Object.entries(REGULATORY_REVIEW).forEach(([id, fields]) => curateRecord(id, fields));

  // Classify imported records only where the compound identity supports a meaningful
  // mechanistic/navigation subgroup. Unresolved trade names and blends remain explicit.
  const USER_ACTION_CLASS_BY_ID = Object.freeze({
    user_5_amino_1mq: 'metabolic_enzyme',
    user_ace_031: 'myostatin_activin',
    user_adamax: 'uncertain_cellular',
    user_adipotide: 'vascular_targeting',
    user_aicar: 'metabolic_enzyme',
    user_ahk_cu: 'copper_signalling',
    user_bam15: 'mitochondrial',
    user_cartalax: 'uncertain_cellular',
    user_cerebrolysin: 'neuroactive_peptides',
    user_cortagen: 'tissue_repair',
    user_cortexin: 'neuroactive_peptides',
    user_des_1_3_igf1: 'igf_growth',
    user_dihexa: 'neuroactive_peptides',
    user_dsip: 'neuroactive_peptides',
    user_foxo4_dri: 'cellular_senescence',
    user_glutathione: 'redox_metabolism',
    user_gonadorelin: 'reproductive',
    user_hep_1: 'uncertain_cellular',
    user_hhb: 'combinations',
    user_lc526: 'combinations',
    user_lemon_bottle: 'combinations',
    user_l_carnitine: 'mitochondrial',
    user_matrixyl: 'extracellular_matrix',
    user_melanotan_1: 'melanocortin',
    user_nad_plus: 'redox_metabolism',
    user_oxytocin: 'reproductive',
    user_p21: 'uncertain_cellular',
    user_pe_22_28: 'neuroactive_peptides',
    user_pinealon: 'neuroactive_peptides',
    user_shb: 'combinations',
    user_slu_pp_332: 'nuclear_receptor_metabolism',
    user_snap_8: 'neurotransmitter_release',
    user_tesofensine: 'monoamine_transport',
    user_thymalin: 'immunomodulatory',
    user_vesugen: 'vascular_targeting',
    user_vip: 'neuroactive_peptides',
    user_glow: 'combinations',
    user_klow: 'combinations',
    user_gk_ambiguous: 'uncertain_cellular',
    user_bpc_tb500_combo: 'combinations',
    user_cjc_ipamorelin_combo: 'growth_hormone_axis',
    user_glp_gip_unspecified: 'uncertain_cellular',
    user_afamelanotide: 'melanocortin',
    user_deltaran: 'neuroactive_peptides',
    user_oxytocin_in: 'reproductive'
  });
  Object.entries(USER_ACTION_CLASS_BY_ID).forEach(([id, actionClass]) => {
    const item = allRecords.find(entry => entry.id === id);
    const label = catalogue.ACTION_CLASSES && catalogue.ACTION_CLASSES[actionClass];
    if (!item || !label) throw new Error('Missing catalogue subgroup metadata for ' + id);
    item.actionClass = actionClass;
    item.actionClassLabel = label;
  });

})(window);
