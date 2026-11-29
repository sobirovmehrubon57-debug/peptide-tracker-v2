(function (global) {
  'use strict';

  const catalogue = global.PT_CATALOG;
  if (!catalogue || !Array.isArray(catalogue.DEFAULT_COMPOUNDS)) {
    throw new Error('PT_CATALOG must load before user-submitted catalogue');
  }

  const FOCUS_LABELS = Object.freeze({
    weight_loss: 'Снижение веса',
    recovery: 'Восстановление',
    muscle_growth: 'Мышцы / ГР',
    neuro: 'Нейро',
    antiaging: 'Антивозраст',
    immunity: 'Иммунитет',
    skin: 'Кожа',
    libido: 'Либидо'
  });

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
      'В исходном списке не указано конкретное действующее вещество; не подменять автоматически карточкой tirzepatide.')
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
  const focusByName = {
    'BPC-157': ['recovery'],
    'TB-500': ['recovery', 'muscle_growth'],
    'CJC-1295 (без DAC)': ['muscle_growth', 'antiaging', 'recovery'],
    'CJC-1295 (с DAC)': ['muscle_growth', 'antiaging', 'recovery'],
    'Ipamorelin': ['muscle_growth', 'recovery'],
    'GHRP-2': ['muscle_growth', 'recovery'],
    'GHRP-6': ['muscle_growth', 'recovery'],
    'Semax': ['neuro'],
    'Selank': ['neuro'],
    'Melanotan II': ['skin'],
    'PT-141': ['libido'],
    'GHK-Cu': ['recovery', 'antiaging', 'skin'],
    'Epitalon': ['antiaging', 'immunity'],
    'Thymosin Alpha-1': ['immunity'],
    'Tesamorelin': ['weight_loss', 'muscle_growth'],
    'Sermorelin': ['muscle_growth', 'antiaging'],
    'Hexarelin': ['muscle_growth'],
    'Mod GRF 1-29': ['muscle_growth'],
    'Tirzepatide': ['weight_loss'],
    'Retatrutide': ['weight_loss'],
    'Semaglutide': ['weight_loss'],
    'MOTS-c': ['weight_loss'],
    'KPV': ['immunity', 'skin'],
    'AOD-9604': ['weight_loss'],
    'LL-37': ['recovery', 'immunity', 'skin'],
    'Follistatin-344': ['muscle_growth'],
    'IGF-1 LR3': ['muscle_growth', 'recovery'],
    'Elamipretide (SS-31)': ['antiaging'],
    'Humanin': ['antiaging'],
    'Kisspeptin-10': ['libido'],
    'Cibinetide (ARA-290)': ['recovery', 'neuro'],
    'Cagrilintide': ['weight_loss'],
    'Survodutide': ['weight_loss'],
    'Mazdutide': ['weight_loss']
  };
  const allRecords = catalogue.DEFAULT_PEPTIDES.concat(catalogue.DEFAULT_COMPOUNDS);
  allRecords.forEach(item => {
    const areas = focusByName[item.name];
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
  addAliases('CJC-1295 (без DAC)', ['CJC-1295 no DAC', 'Mod GRF 1-29']);
  addAliases('Kisspeptin-10', ['Kisspeptin 10']);
  addAliases('Elamipretide (SS-31)', ['SS31']);
})(window);
