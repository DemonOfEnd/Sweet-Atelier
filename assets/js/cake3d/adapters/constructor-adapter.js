/* Адаптер между существующим конструктором Sweet Atelier и 3D-подсистемой.
   Конструктор остаётся источником истины и единственным местом расчёта цены. */

import { normalizeConfig } from '../configuration.js';

const FALLBACK_LABELS = {
  sizes: { '1': '1 кг', '1.5': '1,5 кг', '2': '2 кг', '3': '3 кг' },
  sponges: { vanilla: 'Ванильный', chocolate: 'Шоколадный', redvelvet: 'Красный бархат', pistachio: 'Фисташковый' },
  fillings: {
    strawberry: 'Клубника-сливки',
    raspberry: 'Малина-йогурт',
    'chocolate-caramel': 'Шоколад-карамель',
    snickers: 'Сникерс',
    mango: 'Манго-маракуйя',
    'pistachio-raspberry': 'Фисташка-малина'
  },
  exteriors: {
    minimal: 'Минимализм',
    vintage: 'Винтажный',
    berries: 'С ягодами',
    chocolate: 'С шоколадным декором',
    custom: 'Индивидуальный дизайн'
  },
  additions: { inscription: 'Надпись на торте', candles: 'Свечи', topper: 'Топпер', decor: 'Дополнительный декор' }
};

function labelFor(sa, group, id) {
  if (sa && typeof sa.getOption === 'function') {
    const option = sa.getOption(group, id);
    if (option && option.label) return option.label;
  }
  return (FALLBACK_LABELS[group] && FALLBACK_LABELS[group][id]) || id;
}

function sizeLabelFor(sa, id) {
  return labelFor(sa, 'sizes', id);
}

/* Сырое состояние конструктора -> нормализованная конфигурация для 3D */
export function fromConstructorState(raw, sa) {
  const state = raw && typeof raw === 'object' ? raw : {};
  return normalizeConfig({
    sizeId: state.sizeId,
    spongeId: state.spongeId,
    fillingId: state.fillingId,
    exteriorId: state.exteriorId,
    additionIds: Array.isArray(state.additionIds) ? state.additionIds : [],
    inscriptionText: state.inscriptionText
  });
}

/* Строки для панели просмотрщика (они же текстовое описание для скринридера) */
export function describeRows(config, sa) {
  const size = config.sizeId + (config.tiers && config.tiers.length > 1 ? ' · два яруса' : '');
  const label = sizeLabelFor(sa, config.sizeId);
  const rows = [
    { label: 'Размер', value: label + (config.tiers && config.tiers.length > 1 ? ' · два яруса' : '') },
    { label: 'Бисквит', value: labelFor(sa, 'sponges', config.sponge) },
    { label: 'Начинка', value: labelFor(sa, 'fillings', config.filling) },
    { label: 'Оформление', value: labelFor(sa, 'exteriors', config.exterior) }
  ];
  const extras = [];
  if (config.candles) extras.push(labelFor(sa, 'additions', 'candles'));
  if (config.decorations && config.decorations.indexOf('topper') !== -1) extras.push(labelFor(sa, 'additions', 'topper'));
  if (config.decorations && config.decorations.indexOf('decor') !== -1) extras.push(labelFor(sa, 'additions', 'decor'));
  if (config.inscription && config.inscription.enabled) {
    extras.push('Надпись: «' + config.inscription.text + '»');
  }
  rows.push({ label: 'Дополнения', value: extras.length ? extras.join(', ') : 'Без дополнений' });
  return rows;
}

/* Одна строка для aria-label холста */
export function describeConfig(config, sa) {
  const rows = describeRows(config, sa);
  let text = 'Трёхмерный эскиз торта: ' + rows.map((row) => row.label.toLowerCase() + ' — ' + row.value).join('; ') + '.';
  if (config.exterior === 'chocolate') text += ' Внутри — шоколадные коржи и кремовые прослойки.';
  return text;
}

export { sizeLabelFor };
