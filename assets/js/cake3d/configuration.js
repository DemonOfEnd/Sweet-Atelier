/* Sweet Atelier 3D — нормализованная конфигурация торта.
   Модуль не зависит от Three.js и DOM: его можно проверять в Node. */

export const SCHEMA_VERSION = 1;

export const SIZE_TABLE = {
  '1': {
    weightKg: 1,
    diameterMm: 160,
    heightMm: 95,
    tiers: []
  },
  '1.5': {
    weightKg: 1.5,
    diameterMm: 190,
    heightMm: 110,
    tiers: []
  },
  '2': {
    weightKg: 2,
    diameterMm: 215,
    heightMm: 120,
    tiers: []
  },
  '3': {
    weightKg: 3,
    diameterMm: 250,
    heightMm: 228,
    tiers: [
      { weightKg: 1.9, diameterMm: 250, heightMm: 124 },
      { weightKg: 1.1, diameterMm: 165, heightMm: 104 }
    ]
  }
};

export const SPONGE_IDS = ['vanilla', 'chocolate', 'redvelvet', 'pistachio'];
export const FILLING_IDS = ['strawberry', 'raspberry', 'chocolate-caramel', 'snickers', 'mango', 'pistachio-raspberry'];
export const EXTERIOR_IDS = ['minimal', 'vintage', 'berries', 'chocolate', 'custom'];
export const ADDITION_IDS = ['inscription', 'candles', 'topper', 'decor'];

export const FROSTING = {
  minimal: { type: 'buttercream', color: '#F1E3CF', finish: 'hand-smoothed' },
  vintage: { type: 'buttercream', color: '#E8BDBF', finish: 'piped' },
  berries: { type: 'buttercream', color: '#F6EDE0', finish: 'hand-smoothed' },
  chocolate: { type: 'buttercream', color: '#EFDFC9', finish: 'hand-smoothed' },
  custom: { type: 'buttercream', color: '#E1C9AB', finish: 'hand-smoothed' }
};

export const INSCRIPTION_COLOR = '#4A2319';
export const INSCRIPTION_COLOR_ON_DARK = '#F7ECDD';
export const MAX_INSCRIPTION_LENGTH = 40;

const DEFAULT_INPUT = {
  sizeId: '1',
  spongeId: 'vanilla',
  fillingId: 'strawberry',
  exteriorId: 'minimal',
  additionIds: [],
  inscriptionText: ''
};

/* FNV-1a: короткий стабильный хеш для seed и сравнения конфигураций */
export function hashString(text) {
  let h = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function sanitizeInscription(value) {
  if (typeof value !== 'string') return '';
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code < 32 || code === 127) continue; // управляющие символы
    if (ch === '<' || ch === '>' || ch === '{' || ch === '}') continue;
    out += ch;
  }
  out = out.replace(/\s+/g, ' ').trim();
  return Array.from(out).slice(0, MAX_INSCRIPTION_LENGTH).join('').trim();
}

function normalizeTier(tier, fallbackWeight) {
  const diameterMm = Number(tier && tier.diameterMm);
  const heightMm = Number(tier && tier.heightMm);
  return {
    weightKg: Number(tier && tier.weightKg) > 0 ? Number(tier.weightKg) : fallbackWeight,
    diameterMm: Number.isFinite(diameterMm) && diameterMm > 0 ? diameterMm : 160,
    heightMm: Number.isFinite(heightMm) && heightMm > 0 ? heightMm : 95
  };
}

/* Приводит любой ввод к схеме v1. Неизвестные идентификаторы заменяются
   безопасными значениями, а список замечаний возвращается отдельно. */
export function validateConfig(input) {
  const src = input && typeof input === 'object' ? input : {};
  const issues = [];
  const pick = (value, list, fallback, field) => {
    if (typeof value === 'string' && list.indexOf(value) !== -1) return value;
    if (value !== undefined && value !== null && value !== '') issues.push({ field, code: 'unknown-value' });
    return fallback;
  };

  const sizeId = (() => {
    const raw = src.sizeId !== undefined ? src.sizeId : src.size;
    if (typeof raw === 'string' && SIZE_TABLE[raw]) return raw;
    if (typeof raw === 'number' && SIZE_TABLE[String(raw)]) return String(raw);
    if (raw !== undefined && raw !== null && raw !== '') issues.push({ field: 'sizeId', code: 'unknown-value' });
    return DEFAULT_INPUT.sizeId;
  })();

  const spongeId = pick(src.spongeId, SPONGE_IDS, DEFAULT_INPUT.spongeId, 'spongeId');
  const fillingId = pick(src.fillingId, FILLING_IDS, DEFAULT_INPUT.fillingId, 'fillingId');
  const exteriorId = pick(src.exteriorId, EXTERIOR_IDS, DEFAULT_INPUT.exteriorId, 'exteriorId');

  let additionIds = [];
  if (Array.isArray(src.additionIds)) {
    for (const id of src.additionIds) {
      if (ADDITION_IDS.indexOf(id) === -1) {
        issues.push({ field: 'additionIds', code: 'unknown-value' });
        continue;
      }
      if (additionIds.indexOf(id) === -1) additionIds.push(id);
    }
  } else if (src.additionIds !== undefined) {
    issues.push({ field: 'additionIds', code: 'invalid-type' });
  }
  additionIds = ADDITION_IDS.filter((id) => additionIds.indexOf(id) !== -1);

  const rawText = typeof src.inscriptionText === 'string' ? src.inscriptionText : '';
  const inscriptionText = sanitizeInscription(rawText);
  if (rawText && rawText.length > MAX_INSCRIPTION_LENGTH) {
    issues.push({ field: 'inscriptionText', code: 'truncated' });
  }

  return { sizeId, spongeId, fillingId, exteriorId, additionIds, inscriptionText, issues };
}

export function normalizeConfig(input) {
  const checked = validateConfig(input);
  const size = SIZE_TABLE[checked.sizeId];
  const tiers = size.tiers.map((tier) => normalizeTier(tier, size.weightKg / size.tiers.length));
  const frostingSource = FROSTING[checked.exteriorId];

  // Дата, цена и служебные поля намеренно не входят в визуальный seed:
  // смена даты не должна менять модель и вызывать перестроение.
  const seedSource = [
    checked.sizeId,
    checked.spongeId,
    checked.fillingId,
    checked.exteriorId,
    checked.additionIds.join(','),
    checked.inscriptionText
  ].join('|');

  return {
    schemaVersion: SCHEMA_VERSION,
    sizeId: checked.sizeId,
    size: {
      weightKg: size.weightKg,
      diameterMm: size.diameterMm,
      heightMm: size.heightMm
    },
    shape: 'round',
    tiers,
    sponge: checked.spongeId,
    filling: checked.fillingId,
    exterior: checked.exteriorId,
    frosting: {
      type: frostingSource.type,
      color: frostingSource.color,
      finish: frostingSource.finish
    },
    decorations: checked.additionIds.filter((id) => id === 'topper' || id === 'decor'),
    candles: checked.additionIds.indexOf('candles') !== -1,
    inscription: {
      enabled: checked.additionIds.indexOf('inscription') !== -1 && inscriptionTextLength(checked.inscriptionText) >= 2,
      text: checked.inscriptionText,
      color: checked.exteriorId === 'chocolate' ? INSCRIPTION_COLOR_ON_DARK : INSCRIPTION_COLOR
    },
    seed: parseInt(hashString(seedSource), 16) >>> 0,
    issues: checked.issues
  };
}

function inscriptionTextLength(text) {
  return Array.from(String(text || '').trim()).length;
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((key) => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
}

/* Хеш только визуально значимых полей: issues и служебные данные не влияют */
export function configHash(config) {
  const c = config || {};
  const visual = {
    schemaVersion: c.schemaVersion,
    sizeId: c.sizeId,
    size: c.size,
    tiers: c.tiers,
    shape: c.shape,
    sponge: c.sponge,
    filling: c.filling,
    exterior: c.exterior,
    frosting: c.frosting,
    decorations: c.decorations,
    candles: c.candles,
    inscription: c.inscription,
    seed: c.seed
  };
  return hashString(stableStringify(visual));
}

/* Что именно изменилось — чтобы обновлять только затронутые части модели */
export function diffConfigs(prev, next) {
  const changes = [];
  if (!prev || !next) return ['all'];
  if (configHash(prev) === configHash(next)) return changes;
  if (stableStringify(prev.sizeId) !== stableStringify(next.sizeId) ||
      stableStringify(prev.tiers) !== stableStringify(next.tiers)) changes.push('size');
  if (prev.sponge !== next.sponge || prev.filling !== next.filling) changes.push('base');
  if (prev.exterior !== next.exterior ||
      stableStringify(prev.frosting) !== stableStringify(next.frosting)) changes.push('exterior');
  if (prev.candles !== next.candles ||
      stableStringify(prev.decorations) !== stableStringify(next.decorations)) changes.push('additions');
  if (stableStringify(prev.inscription) !== stableStringify(next.inscription)) changes.push('inscription');
  if (!changes.length) changes.push('seed');
  return changes;
}

export function getTiers(config) {
  const tiers = Array.isArray(config.tiers) && config.tiers.length
    ? config.tiers
    : [{ weightKg: config.size.weightKg, diameterMm: config.size.diameterMm, heightMm: config.size.heightMm }];
  return tiers.map((tier) => ({
    diameterMm: tier.diameterMm,
    heightMm: tier.heightMm,
    weightKg: tier.weightKg
  }));
}

export function tierCount(config) {
  return getTiers(config).length;
}
