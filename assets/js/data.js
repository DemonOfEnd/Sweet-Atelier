/* Sweet Atelier — общие данные и утилиты */
(function () {
  'use strict';

  const CAKES = [
    {
      id: 'strawberry-cloud',
      name: 'Strawberry Cloud',
      category: 'berry',
      categoryLabel: 'Ягодные',
      badge: 'Хит',
      desc: 'Клубничный торт с нежным сливочным кремом.',
      long: 'Воздушный ванильный бисквит, сливочный крем на натуральных сливках и много свежей клубники. Лёгкий, сочный и очень нежный — тот самый торт, который исчезает первым.',
      composition: 'Ванильный бисквит · сливочный крем · свежая клубника · клубничное конфи',
      price: 2500,
      weight: '1,2 кг',
      servings: '8–10 порций',
      img: 'assets/images/strawberry-cloud.jpg',
      popular: true
    },
    {
      id: 'chocolate-dream',
      name: 'Chocolate Dream',
      category: 'chocolate',
      categoryLabel: 'Шоколадные',
      badge: 'Хит',
      desc: 'Шоколадные коржи, шоколадный крем и ганаш.',
      long: 'Насыщенные шоколадные коржи на бельгийском какао, крем на тёмном шоколаде и зеркальный ганаш. Для тех, кто любит глубокий вкус без лишней сладости.',
      composition: 'Шоколадный бисквит · крем на тёмном шоколаде · ганаш · шоколадная крошка',
      price: 2800,
      weight: '1,3 кг',
      servings: '8–10 порций',
      img: 'assets/images/chocolate-dream.jpg',
      popular: true
    },
    {
      id: 'vintage-love',
      name: 'Vintage Love',
      category: 'author',
      categoryLabel: 'Авторские',
      badge: 'Хит',
      desc: 'Винтажный торт с декором из крема.',
      long: 'Нежный бисквит с ягодным конфи, кремовые рюши, жемчужины и безе. Украшаем в вашей палитре — от пудрово-розовой до оливковой.',
      composition: 'Ванильный бисквит · крем-чиз · малиновое конфи · меренги · макарон',
      price: 3200,
      weight: '1,5 кг',
      servings: '10–12 порций',
      img: 'assets/images/vintage-love.jpg',
      popular: true
    },
    {
      id: 'pistachio-berry',
      name: 'Pistachio Berry',
      category: 'berry',
      categoryLabel: 'Ягодные',
      badge: 'Выбор кондитера',
      desc: 'Фисташковый бисквит, малиновая начинка.',
      long: 'Фисташковый бисквит на натуральной пасте, лёгкий крем и яркое малиновое конфи. Баланс ореховой мягкости и ягодной кислинки.',
      composition: 'Фисташковый бисквит · крем на маскарпоне · малиновое конфи · свежая малина · фисташка',
      price: 3000,
      weight: '1,2 кг',
      servings: '8–10 порций',
      img: 'assets/images/pistachio-berry.jpg',
      popular: true
    },
    {
      id: 'mango-passion',
      name: 'Mango Passion',
      category: 'author',
      categoryLabel: 'Авторские',
      badge: 'Новинка',
      desc: 'Муссовый торт с манго, маракуйей и кокосовым кремом.',
      long: 'Лёгкий муссовый торт с тропическим конфи, хрустящим слоем и кокосовым дакуазом. Сочный, освежающий и не слишком сладкий.',
      composition: 'Миндальный бисквит · мусс манго-маракуйя · кокосовый крем · тропическое конфи',
      price: 3400,
      weight: '1,4 кг',
      servings: '10–12 порций',
      img: 'assets/images/mango-passion.jpg',
      popular: false
    },
    {
      id: 'red-velvet',
      name: 'Red Velvet',
      category: 'author',
      categoryLabel: 'Авторские',
      badge: '',
      desc: 'Классический бархатный бисквит с кремом из сливочного сыра.',
      long: 'Тот самый Red Velvet: бархатистые красные коржи с какао и нежный крем-чиз. Сдержанный, элегантный и всегда узнаваемый вкус.',
      composition: 'Бисквит «Красный бархат» · крем-чиз · ваниль · сливочное масло',
      price: 2900,
      weight: '1,2 кг',
      servings: '8–10 порций',
      img: 'assets/images/red-velvet.jpg',
      popular: false
    },
    {
      id: 'cherry-chocolate',
      name: 'Cherry Chocolate',
      category: 'chocolate',
      categoryLabel: 'Шоколадные',
      badge: '',
      desc: 'Шоколадный бисквит, вишнёвое конфи и шоколадный мусс.',
      long: 'Три шоколадных коржа, вишнёвое конфи с целой ягодой и лёгкий мусс на тёмном шоколаде. Выразительный десерт для особого повода.',
      composition: 'Шоколадный бисквит · вишнёвое конфи · шоколадный мусс · свежая вишня · ганаш',
      price: 3300,
      weight: '1,5 кг',
      servings: '10–12 порций',
      img: 'assets/images/cherry-chocolate.jpg',
      popular: false
    },
    {
      id: 'vanilla-drip',
      name: 'Vanilla Drip',
      category: 'chocolate',
      categoryLabel: 'Шоколадные',
      badge: '',
      desc: 'Ванильный бисквит, крем на белом шоколаде и шоколадный дрип.',
      long: 'Светлый ванильный бисквит, крем на белом шоколаде и эффектные потёки из тёмного шоколада. Праздничный торт, который нравится и детям, и взрослым.',
      composition: 'Ванильный бисквит · крем на белом шоколаде · тёмный шоколад · карамельная крошка',
      price: 3100,
      weight: '1,3 кг',
      servings: '8–10 порций',
      img: 'assets/images/vanilla-drip.jpg',
      popular: false
    }
  ];

  const CONSTRUCTOR = {
    sizes: [
      { id: '1', label: '1 кг', portions: '6–8 порций', desc: 'Небольшой торт для семьи или уютного праздника', price: 2500 },
      { id: '1.5', label: '1,5 кг', portions: '8–12 порций', desc: 'Оптимальный размер для встречи с друзьями', price: 3600 },
      { id: '2', label: '2 кг', portions: '12–16 порций', desc: 'Для большого праздника и дружной компании', price: 4700 },
      { id: '3', label: '3 кг', portions: '18–24 порции', desc: 'Двухъярусный торт для торжества', price: 6800 }
    ],
    sponges: [
      { id: 'vanilla', label: 'Ванильный', desc: 'Классический нежный бисквит с ванилью', price: 0 },
      { id: 'chocolate', label: 'Шоколадный', desc: 'Насыщенный вкус бельгийского какао', price: 0 },
      { id: 'redvelvet', label: 'Красный бархат', desc: 'Бархатистый бисквит с лёгкой ноткой какао', price: 300 },
      { id: 'pistachio', label: 'Фисташковый', desc: 'С натуральной фисташковой пастой', price: 500 }
    ],
    fillings: [
      { id: 'strawberry', label: 'Клубника-сливки', desc: 'Свежая клубника и воздушный сливочный крем', price: 0 },
      { id: 'raspberry', label: 'Малина-йогурт', desc: 'Ягодная кислинка и лёгкий йогуртовый крем', price: 0 },
      { id: 'chocolate-caramel', label: 'Шоколад-карамель', desc: 'Ганаш и солёная карамель', price: 200 },
      { id: 'snickers', label: 'Сникерс', desc: 'Арахис, карамель и молочный шоколад', price: 400 },
      { id: 'mango', label: 'Манго-маракуйя', desc: 'Тропическое конфи с лёгкой кислинкой', price: 300 },
      { id: 'pistachio-raspberry', label: 'Фисташка-малина', desc: 'Фисташковый крем и малиновое конфи', price: 500 }
    ],
    exteriors: [
      { id: 'minimal', label: 'Минимализм', desc: 'Гладкий крем, чистые линии, минимум декора', price: 0 },
      { id: 'vintage', label: 'Винтажный', desc: 'Кремовые рюши, жемчужины и розы', price: 400 },
      { id: 'berries', label: 'С ягодами', desc: 'Свежие сезонные ягоды и съедобные цветы', price: 600 },
      { id: 'chocolate', label: 'С шоколадным декором', desc: 'Шоколадный дрип, потёки и трюфели', price: 400 },
      { id: 'custom', label: 'Индивидуальный дизайн', desc: 'Эскиз под вашу идею и палитру', price: 900 }
    ],
    additions: [
      { id: 'inscription', label: 'Надпись на торте', desc: 'Шоколадная или кремовая надпись', price: 250 },
      { id: 'candles', label: 'Свечи', desc: 'Набор праздничных свечей', price: 150 },
      { id: 'topper', label: 'Топпер', desc: 'Декоративный топпер с пожеланием', price: 250 },
      { id: 'decor', label: 'Дополнительный декор', desc: 'Ягоды, цветы или фигурки на выбор', price: 450 }
    ]
  };

  const REVIEWS = [
    {
      id: 1, name: 'Анна К.', cake: 'Strawberry Cloud', date: '12 ноября 2026', rating: 5, color: '#a44752',
      text: 'Заказывали на день рождения дочери. Торт был именно таким, как на фото: лёгкий, не приторный, с огромным количеством свежей клубники. Гости просили добавки!'
    },
    {
      id: 2, name: 'Михаил и Ольга', cake: 'Vintage Love', date: '3 ноября 2026', rating: 5, color: '#7f9274',
      text: 'Собирали торт в конструкторе — это было настоящее удовольствие. Прислали эскиз, всё поправили и испекли точно в срок. Получилось невероятно красиво.'
    },
    {
      id: 3, name: 'Екатерина С.', cake: 'Pistachio Berry', date: '27 октября 2026', rating: 5, color: '#b98048',
      text: 'Фисташка и малина — идеальное сочетание. Крем воздушный, бисквит влажный. В следующий раз закажем двухкилограммовый, чтобы хватило всем!'
    },
    {
      id: 4, name: 'Дмитрий А.', cake: 'Chocolate Dream', date: '18 октября 2026', rating: 5, color: '#5b3d32',
      text: 'Лучший шоколадный торт, который я пробовал. Насыщенный вкус, но совсем не тяжело. Доставили ровно ко времени, упаковка — отдельное эстетическое удовольствие.'
    },
    {
      id: 5, name: 'Марина В.', cake: 'Mango Passion', date: '9 октября 2026', rating: 5, color: '#c28a2e',
      text: 'Хотелось чего-то необычного — и мы нашли его. Тропический, свежий, с тонкой кислинкой маракуйи. Очень красиво смотрелся на праздничном столе.'
    },
    {
      id: 6, name: 'Сергей П.', cake: 'Cherry Chocolate', date: '1 октября 2026', rating: 5, color: '#8a4b57',
      text: 'Заказывал торт на годовщину. Вишня внутри — это восторг! Кондитер помог выбрать размер и подобрал надпись. Всё на высшем уровне.'
    },
    {
      id: 7, name: 'Ирина Л.', cake: 'Strawberry Cloud', date: '22 сентября 2026', rating: 5, color: '#a86168',
      text: 'Заказывали торт на корпоратив. Доставили точно в офис, всё аккуратно и красиво. Коллеги до сих пор вспоминают и спрашивают контакты.'
    },
    {
      id: 8, name: 'Наталья Р.', cake: 'Vanilla Drip', date: '14 сентября 2026', rating: 5, color: '#77896f',
      text: 'Очень довольна! Учли пожелание по декору, торт был даже красивее, чем я представляла. Спасибо Sweet Atelier за праздник и внимательное отношение.'
    }
  ];

  const MONTHS = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  function formatPrice(value) {
    return String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function toISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function parseISO(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const parts = iso.split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return isNaN(date.getTime()) ? null : date;
  }

  function getMinDate(daysAhead) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + (daysAhead == null ? 1 : daysAhead));
    return toISO(d);
  }

  function formatDate(iso, withYear) {
    const date = parseISO(iso);
    if (!date) return '—';
    const base = date.getDate() + ' ' + MONTHS[date.getMonth()];
    return withYear === false ? base : base + ' ' + date.getFullYear();
  }

  function getCake(id) {
    return CAKES.find(function (cake) { return cake.id === id; }) || null;
  }

  function getOption(group, id) {
    const list = CONSTRUCTOR[group] || [];
    return list.find(function (item) { return item.id === id; }) || null;
  }

  /* Предварительная стоимость индивидуального торта */
  function calculateTotal(config) {
    if (!config) return 0;
    let total = 0;
    const size = getOption('sizes', config.sizeId);
    const sponge = getOption('sponges', config.spongeId);
    const filling = getOption('fillings', config.fillingId);
    const exterior = getOption('exteriors', config.exteriorId);
    total += size ? size.price : 0;
    total += sponge ? sponge.price : 0;
    total += filling ? filling.price : 0;
    total += exterior ? exterior.price : 0;
    (config.additionIds || []).forEach(function (id) {
      const add = getOption('additions', id);
      if (add) total += add.price;
    });
    return total;
  }

  /* Готовый заказ из каталога */
  function buildCatalogOrder(id) {
    const cake = getCake(id);
    if (!cake) return null;
    return {
      type: 'catalog',
      cakeId: cake.id,
      title: cake.name,
      subtitle: cake.desc,
      img: cake.img,
      price: cake.price,
      total: cake.price,
      createdAt: new Date().toISOString()
    };
  }

  /* Заказ из конструктора */
  function buildCustomOrder(config) {
    const size = getOption('sizes', config.sizeId);
    const sponge = getOption('sponges', config.spongeId);
    const filling = getOption('fillings', config.fillingId);
    const exterior = getOption('exteriors', config.exteriorId);
    const additions = (config.additionIds || []).map(function (id) { return getOption('additions', id); }).filter(Boolean);
    return {
      type: 'custom',
      title: 'Ваш индивидуальный торт',
      subtitle: 'Конфигурация, собранная в конструкторе',
      img: '',
      date: config.date || '',
      inscriptionText: (config.inscriptionText || '').trim(),
      sizeId: config.sizeId,
      spongeId: config.spongeId,
      fillingId: config.fillingId,
      exteriorId: config.exteriorId,
      additionIds: (config.additionIds || []).slice(),
      size: size,
      sponge: sponge,
      filling: filling,
      exterior: exterior,
      additions: additions,
      price: calculateTotal(config),
      total: calculateTotal(config),
      createdAt: new Date().toISOString()
    };
  }

  /* Описание позиций заказа для страницы оформления */
  function getOrderLines(order) {
    if (!order) return { rows: [], total: 0 };
    if (order.type === 'catalog') {
      const cake = getCake(order.cakeId);
      const rows = [
        { label: 'Торт', value: order.title + ' · ' + (cake ? cake.weight : '1,2 кг') },
        { label: 'Порции', value: cake ? cake.servings : '8–10 порций' },
        { label: 'Состав', value: cake ? cake.composition : '' },
        { label: 'Цена', value: formatPrice(order.price) }
      ];
      return { rows: rows, total: order.price, showAdditions: false };
    }
    const rows = [
      { label: 'Размер', value: order.size ? order.size.label + ' · ' + order.size.portions : '—', price: order.size ? order.size.price : 0 },
      { label: 'Бисквит', value: order.sponge ? order.sponge.label : '—', price: order.sponge ? order.sponge.price : 0 },
      { label: 'Начинка', value: order.filling ? order.filling.label : '—', price: order.filling ? order.filling.price : 0 },
      { label: 'Оформление', value: order.exterior ? order.exterior.label : '—', price: order.exterior ? order.exterior.price : 0 }
    ];
    (order.additions || []).forEach(function (add) {
      let value = add.label;
      if (add.id === 'inscription' && order.inscriptionText) value += ': «' + order.inscriptionText + '»';
      rows.push({ label: 'Дополнение', value: value, price: add.price });
    });
    rows.push({ label: 'Дата получения', value: formatDate(order.date), price: null });
    return { rows: rows, total: order.total, showAdditions: true, additionsCount: (order.additions || []).length };
  }

  /* Краткая строка конфигурации для карточек/заказа */
  function getShortConfig(order) {
    if (!order || order.type === 'catalog') return '';
    return [
      order.size ? order.size.label : '',
      order.sponge ? order.sponge.label : '',
      order.filling ? order.filling.label : '',
      order.exterior ? order.exterior.label : ''
    ].filter(Boolean).join(' · ');
  }

  /* Декоративная SVG-иллюстрация торта по выбранным параметрам */
  function renderCakePreview(config, uid) {
    const c = config || {};
    const suffix = uid || 'a';
    const extId = c.exteriorId || c.exterior && c.exterior.id || 'minimal';
    const spongeId = c.spongeId || c.sponge && c.sponge.id || 'vanilla';
    const addIds = c.additionIds || [];
    const hasCandles = addIds.indexOf('candles') !== -1;
    const hasTopper = addIds.indexOf('topper') !== -1;
    const hasDecor = addIds.indexOf('decor') !== -1;

    const spongeColors = { vanilla: '#f0d9b5', chocolate: '#6f4836', redvelvet: '#b04246', pistachio: '#b5c79b' };
    const exteriors = {
      minimal: { body: '#f8f1e7', shade: '#eadcc9', name: 'minimal' },
      vintage: { body: '#efc9cb', shade: '#dfaeb2', name: 'vintage' },
      berries: { body: '#f9efe4', shade: '#ead8c6', name: 'berries' },
      chocolate: { body: '#f4e8da', shade: '#e5d3bf', name: 'chocolate' },
      custom: { body: '#e8d5bd', shade: '#d6bea0', name: 'custom' }
    };
    const ext = exteriors[extId] || exteriors.minimal;
    const sponge = spongeColors[spongeId] || spongeColors.vanilla;

    let decorations = '';

    /* Шоколадный дрип */
    if (ext.name === 'chocolate') {
      const drips = [
        { x: 65, w: 16, y: 142 }, { x: 88, w: 13, y: 158 }, { x: 108, w: 17, y: 148 },
        { x: 132, w: 12, y: 166 }, { x: 151, w: 15, y: 150 }, { x: 171, w: 14, y: 160 },
        { x: 194, w: 17, y: 138 }
      ];
      decorations += '<path d="M58 100 Q58 86 76 86 H204 Q222 86 222 100 V112 Q222 120 214 120 H66 Q58 120 58 112 Z" fill="#4b2c21"/>';
      drips.forEach(function (d) {
        decorations += '<rect x="' + d.x + '" y="108" width="' + d.w + '" height="' + (d.y - 100) + '" rx="' + (d.w / 2) + '" fill="#4b2c21"/>';
      });
    }

    /* Рюши и жемчужины для винтажного оформления */
    if (ext.name === 'vintage') {
      for (let x = 66; x <= 214; x += 18.5) {
        decorations += '<circle cx="' + x + '" cy="102" r="9" fill="#f9e8e4" stroke="#d9a6ab" stroke-width="1.2"/>';
      }
      for (let x = 66; x <= 214; x += 18.5) {
        decorations += '<circle cx="' + x + '" cy="167" r="7" fill="#f9e8e4" stroke="#d9a6ab" stroke-width="1.2"/>';
      }
      decorations += '<circle cx="140" cy="100" r="13" fill="#f7dedc" stroke="#d9a6ab" stroke-width="1.4"/><path d="M140 91c5 4 5 9 0 13-5-4-5-9 0-13z" fill="#c76a76"/>';
    }

    /* Свежие ягоды */
    if (ext.name === 'berries') {
      const berries = [
        { x: 100, y: 92, r: 10, c: '#b63d4b' }, { x: 122, y: 84, r: 11, c: '#8f3f5a' },
        { x: 146, y: 88, r: 10, c: '#b63d4b' }, { x: 168, y: 84, r: 11, c: '#4e3a5c' },
        { x: 186, y: 94, r: 9, c: '#b63d4b' }, { x: 136, y: 79, r: 8, c: '#c4585f' }
      ];
      berries.forEach(function (b) {
        decorations += '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + b.r + '" fill="' + b.c + '"/><circle cx="' + (b.x - b.r / 3) + '" cy="' + (b.y - b.r / 3) + '" r="' + (b.r / 4) + '" fill="rgba(255,255,255,.35)"/>';
      });
      decorations += '<path d="M128 72c8-9 18-9 24 0-8 4-17 4-24 0z" fill="#7f9274"/><path d="M152 76c6-8 15-9 21-2-6 5-14 5-21 2z" fill="#93a688"/>';
    }

    /* Авторский декор */
    if (ext.name === 'custom') {
      decorations += '<circle cx="104" cy="92" r="11" fill="#f6e6d2" stroke="#c39356" stroke-width="1.5"/><circle cx="104" cy="92" r="4" fill="#c39356"/>';
      decorations += '<circle cx="140" cy="83" r="13" fill="#a44752"/><circle cx="140" cy="83" r="5" fill="#f6e6d2"/>';
      decorations += '<circle cx="176" cy="92" r="11" fill="#8fa283" stroke="#f6e6d2" stroke-width="1.5"/><circle cx="176" cy="92" r="4" fill="#f6e6d2"/>';
      decorations += '<path d="M60 158h160" stroke="#c39356" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>';
    }

    /* Минимализм */
    if (ext.name === 'minimal') {
      decorations += '<path d="M140 73v18" stroke="#7f9274" stroke-width="2.4" stroke-linecap="round"/>';
      decorations += '<path d="M140 80c-9-7-17-5-21 2 8 4 16 3 21-2z" fill="#8fa283"/><path d="M140 86c9-7 17-5 21 2-8 4-16 3-21-2z" fill="#a6b59b"/>';
      decorations += '<circle cx="140" cy="97" r="4" fill="#c39356"/>';
    }

    /* Дополнения */
    if (hasDecor) {
      decorations += '<circle cx="78" cy="88" r="7" fill="#b63d4b"/><circle cx="200" cy="90" r="7" fill="#8f3f5a"/><circle cx="88" cy="78" r="5" fill="#c39356"/>';
    }
    if (hasTopper) {
      decorations += '<path d="M172 82V52" stroke="#b08a5b" stroke-width="2.2" stroke-linecap="round"/><path d="M172 52c-6-8-17-5-17 3 0 7 10 11 17 16 7-5 17-9 17-16 0-8-11-11-17-3z" fill="#a44752" transform="translate(0,-6) scale(.86) translate(28,8)"/>';
    }
    if (hasCandles) {
      decorations += '<rect x="105" y="58" width="6" height="28" rx="3" fill="#d9a5a9"/><rect x="120" y="50" width="6" height="36" rx="3" fill="#c39356"/><rect x="135" y="60" width="6" height="26" rx="3" fill="#8fa283"/>';
      decorations += '<path d="M108 50c4 5 4 8 0 11-4-3-4-6 0-11z" fill="#e6a23c"/><path d="M123 42c4 5 4 8 0 11-4-3-4-6 0-11z" fill="#e6a23c"/><path d="M138 52c4 5 4 8 0 11-4-3-4-6 0-11z" fill="#e6a23c"/>';
    }

    return (
      '<svg class="cake-preview" viewBox="0 0 280 224" role="img" aria-label="Предпросмотр торта" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse cx="140" cy="198" rx="94" ry="9" fill="#2A211C" opacity=".08"/>' +
        '<ellipse cx="140" cy="190" rx="102" ry="15" fill="#fffaf3" stroke="#e3d5c2" stroke-width="1.5"/>' +
        '<rect x="72" y="174" width="136" height="12" rx="4" fill="#f3e7d9" stroke="#e1d0bd" stroke-width="1.2"/>' +
        '<rect x="58" y="96" width="164" height="86" rx="8" fill="' + ext.body + '"/>' +
        '<rect x="58" y="96" width="164" height="86" rx="8" fill="none" stroke="rgba(80,50,35,.26)"/>' +
        '<ellipse cx="140" cy="96" rx="82" ry="17" fill="' + ext.shade + '"/>' +
        '<ellipse cx="140" cy="95" rx="64" ry="11.5" fill="' + sponge + '" opacity=".92"/>' +
        '<ellipse cx="140" cy="94" rx="64" ry="11.5" fill="none" stroke="rgba(80,50,35,.12)"/>' +
        decorations +
      '</svg>'
    );
  }

  window.SweetAtelier = {
    CAKES: CAKES,
    CONSTRUCTOR: CONSTRUCTOR,
    REVIEWS: REVIEWS,
    formatPrice: formatPrice,
    escapeHtml: escapeHtml,
    toISO: toISO,
    parseISO: parseISO,
    getMinDate: getMinDate,
    formatDate: formatDate,
    getCake: getCake,
    getOption: getOption,
    calculateTotal: calculateTotal,
    buildCatalogOrder: buildCatalogOrder,
    buildCustomOrder: buildCustomOrder,
    getOrderLines: getOrderLines,
    getShortConfig: getShortConfig,
    renderCakePreview: renderCakePreview
  };
})();
