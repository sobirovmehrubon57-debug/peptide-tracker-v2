(function (global) {
  'use strict';

  const catalogue = global.PT_CATALOG;
  if (!catalogue) throw new Error('PT_CATALOG must load before user-reported time data');
  const records = catalogue.DEFAULT_PEPTIDES.concat(catalogue.DEFAULT_COMPOUNDS);

  // Values are transcribed from the user's list, not promoted to validated human t½.
  // minHours/maxHours are solely for a separate, clearly unverified reference strip.
  const entry = (raw, min, max, unit, kind, component) => {
    const factor = unit === 'min' ? 1 / 60 : unit === 'day' ? 24 : 1;
    return {
      raw,
      minHours: Number(min) * factor,
      maxHours: Number(max) * factor,
      kind: kind || 'unspecified_time',
      component: component || null,
      verified: false
    };
  };
  const timeData = [
    {name:'5-Amino-1MQ', entries:[entry('4–7 часов',4,7,'h')]},
    {name:'ACE-031', entries:[entry('10–15 дней',10,15,'day')]},
    {name:'Adamax', entries:[entry('6 часов',6,6,'h')]},
    {name:'Adipotide', entries:[entry('20–40 минут',20,40,'min')]},
    {name:'AICAR', entries:[entry('1,5 часа',1.5,1.5,'h')]},
    {name:'AHK-Cu', entries:[entry('80 часов (около 3,5 суток)',80,80,'h')]},
    {name:'AOD-9604', entries:[entry('около 3 часов',3,3,'h')]},
    {name:'Cibinetide (ARA-290)', entries:[entry('около 20 минут',20,20,'min')]},
    {name:'BAM15', entries:[entry('1,7 часа',1.7,1.7,'h')]},
    {name:'BPC-157', entries:[entry('обычно 4–6 часов',4,6,'h')]},
    {name:'BPC-157 + TB-500', entries:[
      entry('обычно 4–6 часов','4','6','h','unspecified_time','BPC-157'),
      entry('обычно 2–3 дня',2,3,'day','unspecified_time','TB-500')
    ], note:'В списке приведены отдельные интервалы компонентов; это не единый период полувыведения комбинации.'},
    {name:'Cagrilintide', entries:[entry('159–195 часов',159,195,'h')]},
    {name:'Cartalax', entries:[entry('около 2 часов',2,2,'h')]},
    {name:'Cerebrolysin', entries:[entry('около 70 часов',70,70,'h')]},
    {name:'CJC-1295 (без DAC)', entries:[entry('около 30 минут',30,30,'min')]},
    {name:'CJC-1295 (с DAC)', entries:[entry('около 6–8 дней',6,8,'day')]},
    {name:'CJC-1295 + Ipamorelin', entries:[
      entry('около 30 минут',30,30,'min','unspecified_time','CJC-1295 без DAC'),
      entry('около 2 часов',2,2,'h','unspecified_time','Ipamorelin')
    ], note:'Компоненты показаны отдельно; совместная фармакокинетика не рассчитана.'},
    {name:'Cortagen', entries:[entry('около 15 минут',15,15,'min')]},
    {name:'Cortexin', entries:[entry('около 20 минут',20,20,'min')]},
    {name:'DES(1-3) IGF-1', entries:[entry('примерно 20–30 минут',20,30,'min')]},
    {name:'Dihexa', entries:[entry('7–10 дней',7,10,'day')]},
    {name:'DSIP', entries:[entry('около 15 минут',15,15,'min')]},
    {name:'Epitalon', entries:[], note:'Численное время в присланном списке не указано.'},
    {name:'FOXO4-DRI', entries:[entry('6–8 часов',6,8,'h')]},
    {name:'GK (обозначение не уточнено)', entries:[entry('80 часов (около 3,5 суток)',80,80,'h')], note:'GK оставлен отдельной неоднозначной записью; не сопоставлять с GHK-Cu.'},
    {name:'GHK-Cu', entries:[entry('6–8 часов',6,8,'h')]},
    {name:'GHRP-2', entries:[], note:'В присланном списке численное время не указано; упомянуто только повышение аппетита.'},
    {name:'GHRP-6', entries:[entry('около 2,5 часов',2.5,2.5,'h')], note:'В списке также отмечено повышение аппетита.'},
    {name:'GLP/GIP dual agonist (identity unspecified)', entries:[entry('около 5 дней',5,5,'day')], note:'Название вещества не определено; значение не переносится на tirzepatide или другую конкретную молекулу.'},
    {name:'GLOW', entries:[entry('80 часов (около 3,5 суток)',80,80,'h')], note:'Состав комплекса GLOW не подтверждён; интервал не является PK-параметром смеси.'},
    {name:'Glutathione', entries:[entry('около 10 минут',10,10,'min')]},
    {name:'Gonadorelin', entries:[], note:'Численное время в присланном списке не указано.'},
    {name:'HEP-1', entries:[], note:'Численное время в присланном списке не указано; идентичность записи требует уточнения.'},
    {name:'Hexarelin', entries:[entry('примерно 55–70 минут',55,70,'min')]},
    {name:'HHB', entries:[], note:'Численное время в присланном списке не указано; состав продукта требует уточнения.'},
    {name:'Humanin', entries:[entry('около 30 минут',30,30,'min')]},
    {name:'IGF-1 LR3', entries:[entry('около 30 часов',30,30,'h')]},
    {name:'Ipamorelin', entries:[entry('около 2 часов',2,2,'h')]},
    {name:'Kisspeptin-10', entries:[entry('около 4 минут',4,4,'min')]},
    {name:'KLOW', entries:[
      entry('примерно 1–2 часа',1,2,'h','unspecified_time','KPV'),
      entry('обычно 4–6 часов',4,6,'h','unspecified_time','BPC-157'),
      entry('обычно 2–3 дня',2,3,'day','unspecified_time','TB-500'),
      entry('обычно 6–8 часов',6,8,'h','unspecified_time','GHK-Cu')
    ], note:'Компонентные интервалы из списка; это не единый период полувыведения комплекса.'},
    {name:'KPV', entries:[entry('примерно 1–2 часа',1,2,'h')]},
    {name:'LC526', entries:[entry('3–12 часов',3,12,'h')], note:'Состав конкретного продукта не подтверждён.'},
    {name:'Lemon Bottle', entries:[entry('около 1 часа',1,1,'h')], note:'Для смеси/торгового продукта интервал не следует считать установленным человеческим t½.'},
    {name:'L-Carnitine (liquid)', entries:[
      entry('Tmax: обычно 3–4 часа (диапазон 2–5 часов)',2,5,'h','tmax','Пероральная форма'),
      entry('Терапевтическая концентрация в плазме: примерно 9 часов',9,9,'h','plasma_duration','Пероральная форма')
    ], note:'В исходном списке указаны Tmax и длительность терапевтической концентрации, а не период полувыведения.'},
    {name:'LL-37', entries:[entry('менее 10 минут',0,10,'min')]},
    {name:'Matrixyl', entries:[entry('около 1 часа',1,1,'h','effect_duration')], note:'Косметическое действие/время не является системным человеческим t½.'},
    {name:'Mazdutide', entries:[entry('168–216 часов',168,216,'h')]},
    {name:'Melanotan I', entries:[entry('примерно 30 минут',30,30,'min')]},
    {name:'Melanotan II', entries:[entry('примерно 1–2 часа',1,2,'h')]},
    {name:'MOTS-c', entries:[entry('примерно 1 час',1,1,'h')]},
    {name:'NAD+', entries:[entry('примерно 1 час',1,1,'h')]},
    {name:'Oxytocin', entries:[entry('от 1 до 6 минут',1,6,'min')]},
    {name:'P21', entries:[], note:'Численное время в присланном списке не указано; отмечена назальная форма.'},
    {name:'PE-22-28', entries:[entry('21–23 часа',21,23,'h')], note:'Тип этого временного показателя в присланном списке не уточнён.'},
    {name:'Pinealon', entries:[entry('10–15 минут',10,15,'min')]},
    {name:'PT-141', entries:[entry('около 2,5 часов',2.5,2.5,'h')]},
    {name:'Retatrutide', entries:[entry('около 144 часов',144,144,'h')]},
    {name:'Selank', entries:[entry('до 6 минут',0,6,'min')]},
    {name:'Semax', entries:[entry('20–30 минут',20,30,'min')]},
    {name:'SHB', entries:[entry('обычно 6–12 часов',6,12,'h')], note:'Состав комплекса в присланном списке указан как смесь компонентов.'},
    {name:'SLU-PP-332', entries:[entry('1,5–2 часа',1.5,2,'h')]},
    {name:'Snap-8', entries:[entry('12–24 часа',12,24,'h','effect_duration')], note:'Время косметического действия не является системным человеческим t½.'},
    {name:'Elamipretide (SS-31)', entries:[entry('до 2 часов',0,2,'h')], note:'Значение перенесено как непроверенная верхняя граница из списка.'},
    {name:'Survodutide', entries:[entry('109–115 часов',109,115,'h')]},
    {name:'TB-500', entries:[entry('обычно 2–3 дня',2,3,'day')]},
    {name:'Tesamorelin', entries:[entry('26–38 минут',26,38,'min')]},
    {name:'Tesofensine', entries:[], note:'Численное время в присланном списке не указано.'},
    {name:'Thymalin', entries:[entry('до 25 минут',0,25,'min')]},
    {name:'Thymosin Alpha-1', entries:[entry('1,5–2,5 часа',1.5,2.5,'h')]},
    {name:'Tirzepatide', entries:[entry('около 116–120 часов',116,120,'h')]},
    {name:'Vesugen', entries:[entry('около 30 минут',30,30,'min')]},
    {name:'VIP', entries:[entry('около 1 минуты',1,1,'min')]}
  ];

  const kindLabels = {
    unspecified_time: 'Тип времени не уточнён — не подтверждено как t½',
    tmax: 'Tmax — время достижения максимальной концентрации',
    plasma_duration: 'Длительность терапевтической концентрации (не t½)',
    effect_duration: 'Заявленное время действия (не t½)'
  };

  let missing = [];
  timeData.forEach(record => {
    const item = records.find(candidate => candidate.name === record.name);
    if (!item) {
      missing.push(record.name);
      return;
    }
    record.id = item.id;
    item.userReportedTime = {
      entries: record.entries.map(value => Object.assign({}, value, {
        kindLabel: kindLabels[value.kind] || kindLabels.unspecified_time
      })),
      note: record.note || '',
      source: 'user_supplied_list',
      verified: false
    };
  });

  global.PT_USER_REPORTED_TIME = Object.freeze({
    entries: timeData,
    missingRecords: missing,
    kindLabels
  });
  if (missing.length && global.console && typeof global.console.warn === 'function') {
    global.console.warn('User-reported time entries without matching catalogue records:', missing);
  }
})(window);
