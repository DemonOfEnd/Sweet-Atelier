import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeConfig, validateConfig, sanitizeInscription, hashString, configHash,
  diffConfigs, getTiers, tierCount, stableStringify,
  SIZE_TABLE, ADDITION_IDS, MAX_INSCRIPTION_LENGTH, INSCRIPTION_COLOR, INSCRIPTION_COLOR_ON_DARK
} from '../../assets/js/cake3d/configuration.js';
import {
  fromConstructorState, describeRows, describeConfig
} from '../../assets/js/cake3d/adapters/constructor-adapter.js';

const full = (over) => Object.assign({
  sizeId: '2',
  spongeId: 'chocolate',
  fillingId: 'chocolate-caramel',
  exteriorId: 'berries',
  additionIds: ['candles', 'topper', 'decor', 'inscription'],
  inscriptionText: 'С днём рождения!'
}, over || {});

test('normalizeConfig: значения по умолчанию', () => {
  const cfg = normalizeConfig();
  assert.equal(cfg.schemaVersion, 1);
  assert.equal(cfg.sizeId, '1');
  assert.equal(cfg.sponge, 'vanilla');
  assert.equal(cfg.filling, 'strawberry');
  assert.equal(cfg.exterior, 'minimal');
  assert.equal(cfg.shape, 'round');
  assert.deepEqual(cfg.tiers, [], 'в таблице размеров ярусы заданы только для многоярусных');
  assert.equal(getTiers(cfg).length, 1);
  assert.deepEqual(getTiers(cfg)[0], { diameterMm: 160, heightMm: 95, weightKg: 1 });
  assert.deepEqual(cfg.decorations, []);
  assert.equal(cfg.candles, false);
  assert.equal(cfg.inscription.enabled, false);
  assert.equal(cfg.inscription.text, '');
  assert.equal(cfg.inscription.color, INSCRIPTION_COLOR);
  assert.deepEqual(cfg.issues, []);
  assert.equal(typeof cfg.seed, 'number');
  assert.ok(cfg.seed >= 0 && cfg.seed <= 0xffffffff);
  assert.deepEqual(cfg.size, { weightKg: 1, diameterMm: 160, heightMm: 95 });
});

test('normalizeConfig: двухъярусный торт 3 кг', () => {
  const cfg = normalizeConfig({ sizeId: '3' });
  assert.equal(cfg.tiers.length, 2);
  assert.equal(tierCount(cfg), 2);
  assert.deepEqual(cfg.tiers[0], { weightKg: 1.9, diameterMm: 250, heightMm: 124 });
  assert.deepEqual(cfg.tiers[1], { weightKg: 1.1, diameterMm: 165, heightMm: 104 });
  assert.equal(cfg.size.weightKg, SIZE_TABLE['3'].weightKg);
  const tiers = getTiers(cfg);
  assert.equal(tiers.length, 2);
  assert.deepEqual(Object.keys(tiers[0]).sort(), ['diameterMm', 'heightMm', 'weightKg']);
});

test('normalizeConfig: дополнения нормализуются в каноническом порядке', () => {
  const a = normalizeConfig({ additionIds: ['decor', 'candles', 'inscription', 'candles', 'nope'] });
  assert.deepEqual(a.decorations, ['decor']);
  assert.equal(a.candles, true);
  assert.equal(a.inscription.enabled, false, 'одной буквы недостаточно для надписи');
  assert.ok(a.issues.some((i) => i.field === 'additionIds' && i.code === 'unknown-value'));
  assert.deepEqual(ADDITION_IDS, ['inscription', 'candles', 'topper', 'decor']);

  const b = normalizeConfig({ additionIds: ['decor', 'candles'] });
  const c = normalizeConfig({ additionIds: ['candles', 'decor'] });
  assert.equal(b.seed, c.seed, 'порядок необязательных опций не меняет модель');
});

test('normalizeConfig: неизвестные значения заменяются безопасными', () => {
  const cfg = normalizeConfig({
    sizeId: '99', spongeId: 'poison', fillingId: '<script>', exteriorId: 'neon',
    additionIds: 'all'
  });
  assert.equal(cfg.sizeId, '1');
  assert.equal(cfg.sponge, 'vanilla');
  assert.equal(cfg.filling, 'strawberry');
  assert.equal(cfg.exterior, 'minimal');
  assert.deepEqual(cfg.decorations, []);
  assert.equal(cfg.candles, false);
  const fields = new Set(cfg.issues.map((i) => i.field));
  for (const f of ['sizeId', 'spongeId', 'fillingId', 'exteriorId', 'additionIds']) {
    assert.ok(fields.has(f), 'должно быть замечание для ' + f);
  }
});

test('validateConfig: числовой sizeId приводится к строке', () => {
  const cfg = normalizeConfig({ sizeId: 2 });
  assert.equal(cfg.sizeId, '2');
});

test('sanitizeInscription: очистка, схлопывание пробелов и лимит длины', () => {
  assert.equal(sanitizeInscription('  С   днём\n рождения!  '), 'С днём рождения!');
  assert.equal(sanitizeInscription('<b>Маме</b> {любовь}'), 'bМаме/b любовь');
  assert.equal(sanitizeInscription('a\u0000\u0007b\u007f'), 'ab');
  assert.equal(sanitizeInscription(null), '');
  assert.equal(sanitizeInscription(42), '');
  const long = 'я'.repeat(60);
  const cut = sanitizeInscription(long);
  assert.equal(Array.from(cut).length, MAX_INSCRIPTION_LENGTH);
  assert.equal(MAX_INSCRIPTION_LENGTH, 40);
  // Суррогатные пары (эмодзи) не разрезаются посередине
  const emoji = '🎂'.repeat(50);
  const emojiCut = sanitizeInscription(emoji);
  assert.equal(Array.from(emojiCut).length, 40);
  assert.equal(emojiCut, '🎂'.repeat(40));
});

test('надпись: включение, текст и цвет на шоколадном оформлении', () => {
  const off = normalizeConfig({ inscriptionText: 'Маме' });
  assert.equal(off.inscription.enabled, false, 'без выбранного дополнения надпись выключена');
  assert.equal(off.inscription.text, 'Маме', 'текст сохраняется, даже пока надпись выключена');
  const tooShort = normalizeConfig({ additionIds: ['inscription'], inscriptionText: 'М' });
  assert.equal(tooShort.inscription.enabled, false, 'одной буквы недостаточно');

  const on = normalizeConfig({ additionIds: ['inscription'], inscriptionText: '  Маме  ' });
  assert.equal(on.inscription.enabled, true);
  assert.equal(on.inscription.text, 'Маме');
  assert.equal(on.inscription.color, INSCRIPTION_COLOR);

  const cocoa = normalizeConfig(full({ exteriorId: 'chocolate' }));
  assert.equal(cocoa.inscription.color, INSCRIPTION_COLOR_ON_DARK);
  assert.equal(cocoa.inscription.enabled, true);

  const tooLong = normalizeConfig({ additionIds: ['inscription'], inscriptionText: 'а'.repeat(50) });
  assert.equal(Array.from(tooLong.inscription.text).length, 40);
  assert.ok(tooLong.issues.some((i) => i.code === 'truncated'));
});

test('seed: детерминирован, зависит от визуальных полей, но не от даты и порядка ключей', () => {
  const base = normalizeConfig(full());
  const again = normalizeConfig(full());
  assert.equal(base.seed, again.seed);
  assert.equal(configHash(base), configHash(again));

  const variants = [
    full({ sizeId: '3' }),
    full({ spongeId: 'vanilla' }),
    full({ fillingId: 'mango' }),
    full({ exteriorId: 'vintage' }),
    full({ additionIds: ['candles', 'topper', 'inscription'] }),
    full({ inscriptionText: 'С днём рождения, мама!' })
  ];
  for (const v of variants) {
    assert.notEqual(normalizeConfig(v).seed, base.seed);
  }

  // «Дата» и служебные поля не входят в seed
  const withExtras = normalizeConfig(Object.assign(full(), { date: '2026-12-25', step: 5, price: 9999 }));
  assert.equal(withExtras.seed, base.seed);

  // Разный порядок ключей вызывает тот же seed
  const reordered = normalizeConfig({
    inscriptionText: 'С днём рождения!', additionIds: ['inscription', 'decor', 'topper', 'candles'],
    exteriorId: 'berries', fillingId: 'chocolate-caramel', spongeId: 'chocolate', sizeId: '2'
  });
  assert.equal(reordered.seed, base.seed);
});

test('hashString и stableStringify стабильны', () => {
  assert.equal(hashString('Sweet Atelier'), hashString('Sweet Atelier'));
  assert.notEqual(hashString('Sweet Atelier'), hashString('Sweet Atelier 3D'));
  assert.match(hashString('x'), /^[0-9a-f]{8}$/);
  assert.equal(stableStringify({ b: 1, a: [2, { y: 1, x: 2 }] }), stableStringify({ a: [2, { x: 2, y: 1 }], b: 1 }));
  const cfg = normalizeConfig(full());
  assert.equal(configHash(cfg), hashString(stableStringify({
    schemaVersion: cfg.schemaVersion, sizeId: cfg.sizeId, size: cfg.size, tiers: cfg.tiers,
    shape: cfg.shape, sponge: cfg.sponge, filling: cfg.filling, exterior: cfg.exterior,
    frosting: cfg.frosting, decorations: cfg.decorations, candles: cfg.candles,
    inscription: cfg.inscription, seed: cfg.seed
  })));
});

test('diffConfigs: перестраиваются только затронутые части', () => {
  const base = normalizeConfig(full());
  assert.deepEqual(diffConfigs(base, normalizeConfig(full())), []);
  assert.deepEqual(diffConfigs(null, base), ['all']);
  assert.deepEqual(diffConfigs(base, null), ['all']);

  const diff = (over) => diffConfigs(base, normalizeConfig(full(over)));
  assert.ok(diff({ sizeId: '3' }).includes('size'));
  assert.deepEqual(diff({ spongeId: 'vanilla' }), ['base']);
  assert.deepEqual(diff({ fillingId: 'mango' }), ['base']);
  assert.deepEqual(diff({ exteriorId: 'vintage' }), ['exterior']);
  assert.deepEqual(diff({ additionIds: ['topper', 'decor', 'inscription'] }), ['additions']);
  assert.deepEqual(diff({ additionIds: ['candles', 'topper', 'inscription'] }), ['additions']);
  assert.deepEqual(diff({ inscriptionText: 'Другой текст' }), ['inscription']);
  assert.deepEqual(diff({ additionIds: ['candles', 'topper', 'decor'] }), ['inscription']);

  const exteriorAndInscription = diff({ exteriorId: 'chocolate' });
  assert.ok(exteriorAndInscription.includes('exterior'));
  assert.ok(exteriorAndInscription.includes('inscription'), 'цвет надписи зависит от оформления');
});

test('адаптер: сырое состояние конструктора превращается в конфигурацию', () => {
  const raw = { sizeId: '3', spongeId: 'redvelvet', fillingId: 'mango', exteriorId: 'vintage', additionIds: ['inscription', 'topper'], inscriptionText: 'Маме' };
  const viaAdapter = fromConstructorState(raw);
  const direct = normalizeConfig(raw);
  assert.deepEqual(viaAdapter, direct);
  assert.equal(fromConstructorState(null).sizeId, '1');
});

test('адаптер: строки панели и текстовое описание для скринридера', () => {
  const labels = {
    sizes: { '3': '3 кг' },
    sponges: { chocolate: 'Шоколадный' },
    fillings: { 'chocolate-caramel': 'Шоколад-карамель' },
    exteriors: { berries: 'С ягодами' },
    additions: { candles: 'Свечи', topper: 'Топпер', decor: 'Дополнительный декор', inscription: 'Надпись на торте' }
  };
  const sa = { getOption: (group, id) => labels[group] && labels[group][id] ? { id, label: labels[group][id] } : undefined };
  const cfg = normalizeConfig(full({ sizeId: '3' }));
  const rows = describeRows(cfg, sa);
  assert.deepEqual(rows.map((r) => r.label), ['Размер', 'Бисквит', 'Начинка', 'Оформление', 'Дополнения']);
  assert.equal(rows[0].value, '3 кг · два яруса');
  assert.equal(rows[1].value, 'Шоколадный');
  assert.equal(rows[2].value, 'Шоколад-карамель');
  assert.equal(rows[3].value, 'С ягодами');
  assert.equal(rows[4].value, 'Свечи, Топпер, Дополнительный декор, Надпись: «С днём рождения!»');

  const empty = describeRows(normalizeConfig({ sizeId: '1' }), sa);
  assert.equal(empty[0].value, '1 кг');
  assert.equal(empty[4].value, 'Без дополнений');

  const label = describeConfig(normalizeConfig({ exteriorId: 'chocolate', additionIds: ['candles'] }), sa);
  assert.match(label, /^Трёхмерный эскиз торта: /);
  assert.match(label, /Внутри — шоколадные коржи и кремовые прослойки\.$/);
  // Без словаря адаптер не падает и использует запасные подписи
  const fallbackRows = describeRows(cfg, null);
  assert.equal(fallbackRows[1].value, 'Шоколадный');
  assert.equal(fallbackRows[0].value, '3 кг · два яруса');
});
