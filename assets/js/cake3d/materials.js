/* Sweet Atelier 3D — материалы и процедурные текстуры.
   Все карты генерируются детерминированно в canvas: внешних ассетов нет. */

import * as THREE from '../../vendor/three/three.module.js';

/* ---------- Детерминированный шум ---------- */

export function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

export function valueNoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const wrap = (v) => ((v % period) + period) % period;
  const x0 = wrap(xi), x1 = wrap(xi + 1), y0 = wrap(yi), y1 = wrap(yi + 1);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  const u = smooth(xf), v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, period, octaves, seed) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, y * freq, period * freq, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function mix(a, b, t) { return a + (b - a) * t; }
function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixRgb(a, b, t) {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function putPixels(ctx, size, fn) {
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const out = [0, 0, 0, 255];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      fn(x, y, out);
      const i = (y * size + x) * 4;
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function normalFromHeight(height, size, strength) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  putPixels(ctx, size, (x, y, out) => {
    const xm = (x - 1 + size) % size, xp = (x + 1) % size;
    const ym = (y - 1 + size) % size, yp = (y + 1) % size;
    const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
    const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
    const nx = -dx, ny = -dy, nz = 1;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    out[0] = Math.round((nx / len * 0.5 + 0.5) * 255);
    out[1] = Math.round((ny / len * 0.5 + 0.5) * 255);
    out[2] = Math.round((nz / len * 0.5 + 0.5) * 255);
  });
  return canvas;
}

/* ---------- Карты крема: поры, следы шпателя, мягкие перепады ---------- */

function buildCreamMaps(size, seed) {
  const n = size * size;
  const height = new Float32Array(n);
  const rough = makeCanvas(size);
  const color = makeCanvas(size);
  const rctx = rough.getContext('2d');
  const cctx = color.getContext('2d');
  const scale = size / 512;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      // Крупные мягкие волны — неровности ручного покрытия
      const broad = fbm(u * 3, v * 3, 3, 3, seed + 11) - 0.5;
      // Следы шпателя: вытянутые по окружности полосы с плавным изгибом
      const bend = fbm(u * 2, v * 2, 2, 2, seed + 23) * 0.12;
      const streak = (valueNoise((u * 4 + bend * 3), (v + bend) * 26, 26 * 2, seed + 31) - 0.5) * 0.6 +
                     (valueNoise(u * 6, v * 64, 64, seed + 37) - 0.5) * 0.25;
      // Мелкая зернистость крема
      const grain = (valueNoise(u * 96, v * 96, 96, seed + 41) - 0.5) * 0.55 +
                    (hash2(x, y, seed + 7) - 0.5) * 0.22;
      // Редкие маленькие пузырьки
      const bubble = valueNoise(u * 34, v * 34, 34, seed + 53);
      const pit = bubble > 0.9 ? -(bubble - 0.9) * 1.7 : 0;
      height[y * size + x] = broad * 0.95 * scale + streak * 0.3 * scale + grain * 0.14 * scale + pit * scale;
    }
  }
  const normalCanvas = normalFromHeight(height, size, 1.35 / Math.max(0.5, scale));
  putPixels(rctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const r = clamp01(0.62 + (fbm(u * 5, v * 5, 5, 3, seed + 61) - 0.5) * 0.26 + (valueNoise(u * 40, v * 40, 40, seed + 67) - 0.5) * 0.08);
    const g = Math.round(r * 255);
    out[0] = g; out[1] = g; out[2] = g;
  });
  putPixels(cctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const t = clamp01(0.955 + (fbm(u * 4, v * 4, 4, 3, seed + 71) - 0.5) * 0.09 + (valueNoise(u * 30, v * 30, 30, seed + 73) - 0.5) * 0.03);
    out[0] = Math.round(255 * t);
    out[1] = Math.round(249 * t);
    out[2] = Math.round(240 * t);
  });
  return { normalCanvas, roughCanvas: rough, colorCanvas: color };
}

/* ---------- Карты шоколада ---------- */

function buildChocolateMaps(size, seed) {
  const height = new Float32Array(size * size);
  const rough = makeCanvas(size);
  const rctx = rough.getContext('2d');
  const scale = size / 512;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wave = (fbm(u * 4, v * 2, 4, 2, seed + 5) - 0.5) * 0.85;
      const flow = (valueNoise(u * 5, v * 16, 16, seed + 9) - 0.5) * 0.35;
      const grain = (hash2(x, y, seed + 3) - 0.5) * 0.12;
      height[y * size + x] = (wave + flow + grain) * scale;
    }
  }
  const normalCanvas = normalFromHeight(height, size, 1.1 / Math.max(0.5, scale));
  putPixels(rctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const r = clamp01(0.24 + (fbm(u * 6, v * 6, 6, 3, seed + 13) - 0.5) * 0.14);
    const g = Math.round(r * 255);
    out[0] = g; out[1] = g; out[2] = g;
  });
  return { normalCanvas, roughCanvas: rough };
}

/* ---------- Бисквит: пористая структура ---------- */

const SPONGE_PALETTES = {
  vanilla: { base: '#E3BD86', light: '#F2D9AE', dark: '#B9864F', pore: '#8C5E33' },
  chocolate: { base: '#5B3627', light: '#774936', dark: '#3B2018', pore: '#22110C' },
  redvelvet: { base: '#9F3038', light: '#BD545A', dark: '#74202A', pore: '#4E121B' },
  pistachio: { base: '#B3BE85', light: '#CBD4A4', dark: '#8B985E', pore: '#69733F' }
};

function buildSpongeMaps(size, palette, seed) {
  const n = size * size;
  const height = new Float32Array(n);
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const base = hexRgb(palette.base), light = hexRgb(palette.light), dark = hexRgb(palette.dark), pore = hexRgb(palette.pore);
  const scale = size / 512;
  // Крупные воздушные полости
  const pockets = [];
  for (let i = 0; i < 46; i++) {
    pockets.push({
      x: hash2(i, 1, seed + 2) * size,
      y: hash2(i, 2, seed + 2) * size,
      r: (2 + hash2(i, 3, seed + 2) * 9) * scale
    });
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const crumb = fbm(u * 9, v * 9, 9, 4, seed + 17);
      const fine = valueNoise(u * 70, v * 70, 70, seed + 19);
      let pocket = 0;
      for (let p = 0; p < pockets.length; p++) {
        const pk = pockets[p];
        let dx = Math.abs(x - pk.x); dx = Math.min(dx, size - dx);
        let dy = Math.abs(y - pk.y); dy = Math.min(dy, size - dy);
        const d = Math.sqrt(dx * dx + dy * dy) / pk.r;
        if (d < 1) pocket = Math.max(pocket, (1 - d * d));
      }
      const hole = clamp01((fine - 0.7) * 3.2) * 0.55 + pocket * 1.15;
      height[y * size + x] = (crumb * 0.75 + fine * 0.22 - hole * 0.95) * scale;
    }
  }
  const normalCanvas = normalFromHeight(height, size, 2.6 / Math.max(0.5, scale));
  putPixels(ctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const crumb = fbm(u * 9, v * 9, 9, 4, seed + 17);
    const fine = valueNoise(u * 70, v * 70, 70, seed + 19);
    let pocket = 0;
    for (let p = 0; p < pockets.length; p++) {
      const pk = pockets[p];
      let dx = Math.abs(x - pk.x); dx = Math.min(dx, size - dx);
      let dy = Math.abs(y - pk.y); dy = Math.min(dy, size - dy);
      const d = Math.sqrt(dx * dx + dy * dy) / pk.r;
      if (d < 1) pocket = Math.max(pocket, 1 - d * d);
    }
    let c = mixRgb(dark, base, clamp01(crumb * 1.25));
    c = mixRgb(c, light, clamp01((fine - 0.55) * 2.2) * 0.55);
    const hole = clamp01((fine - 0.71) * 3.4) * 0.7 + clamp01(pocket * 1.5) * 0.9;
    c = mixRgb(c, pore, clamp01(hole));
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  });
  return { albedoCanvas: canvas, normalCanvas };
}

/* ---------- Начинки: кремовые прослойки с конфи и кусочками ---------- */

export const FILLING_PALETTES = {
  strawberry: { a: '#F3E1CE', b: '#BC3D4B', c: '#8E2333', speck: '#6A2A1E' },
  raspberry: { a: '#F2D6D8', b: '#B23A59', c: '#8A2745', speck: '#5C1C2E' },
  'chocolate-caramel': { a: '#C98B4C', b: '#4B2A1D', c: '#32190F', speck: '#E3B477' },
  snickers: { a: '#D8B78A', b: '#B2742D', c: '#5A3620', speck: '#EFDDB9' },
  mango: { a: '#F6E3B4', b: '#E79E2A', c: '#D07F1E', speck: '#7A5A2A' },
  'pistachio-raspberry': { a: '#C3CE9A', b: '#B3374E', c: '#8D2740', speck: '#EAD9A8' }
};

function buildFillingCanvas(size, palette, seed) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const A = hexRgb(palette.a), B = hexRgb(palette.b), C = hexRgb(palette.c), S = hexRgb(palette.speck);
  putPixels(ctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const warpU = fbm(u * 3, v * 3, 3, 3, seed + 3) * 0.32;
    const warpV = fbm(u * 3 + 5, v * 3 + 9, 3, 3, seed + 5) * 0.32;
    const swirl = fbm((u + warpU) * 4, (v + warpV) * 7, 7, 4, seed + 7);
    const ribbon = Math.abs(swirl - 0.5);
    let c = mixRgb(A, B, clamp01(1 - ribbon * 7.5));
    c = mixRgb(c, C, clamp01((fbm((u - warpV) * 6, (v + warpU) * 6, 6, 3, seed + 11) - 0.56) * 3.5));
    const fleck = valueNoise(u * 58, v * 58, 58, seed + 13);
    if (fleck > 0.84) c = mixRgb(c, S, 0.75);
    const cream = clamp01((fbm(u * 14, v * 14, 14, 2, seed + 17) - 0.45) * 2.0);
    c = mixRgb(c, A, cream * 0.35);
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  });
  return canvas;
}

/* Ткань для свечей: диагональные полосы */
function buildCandleCanvas(size, colorA, colorB, seed) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const A = hexRgb(colorA), B = hexRgb(colorB);
  putPixels(ctx, size, (x, y, out) => {
    const u = x / size, v = y / size;
    const stripe = Math.sin((u * 6 + v * 2.4) * Math.PI * 2);
    const t = clamp01(stripe * 3.5 + 0.5);
    const c = mixRgb(A, B, t);
    const grain = 0.96 + hash2(x, y, seed) * 0.05;
    out[0] = Math.min(255, c[0] * grain); out[1] = Math.min(255, c[1] * grain); out[2] = Math.min(255, c[2] * grain);
  });
  return canvas;
}

/* ---------- Библиотека материалов ---------- */

export function createMaterialLibrary(options) {
  const opts = options || {};
  const quality = opts.quality || {};
  const texSize = quality.name === 'low' ? 256 : 512;
  const anisotropy = Math.min(quality.anisotropy || 4, opts.maxAnisotropy || 4);
  const textures = new Map();
  const materials = new Set();
  let disposed = false;

  function texture(key, creator) {
    if (textures.has(key)) return textures.get(key);
    const canvas = creator();
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    tex.colorSpace = key.indexOf('color:') === 0 || key.indexOf('albedo:') === 0 || key.indexOf('candle:') === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    textures.set(key, tex);
    return tex;
  }

  let creamMaps = null, chocoMaps = null;
  function getCreamMaps() { return creamMaps || (creamMaps = buildCreamMaps(texSize, 701)); }
  function getChocoMaps() { return chocoMaps || (chocoMaps = buildChocolateMaps(texSize, 911)); }
  function creamNormal() {
    return texture('cream:normal:' + texSize, () => getCreamMaps().normalCanvas);
  }
  function creamRough() {
    return texture('cream:rough:' + texSize, () => getCreamMaps().roughCanvas);
  }
  function creamColor() {
    return texture('color:cream:' + texSize, () => getCreamMaps().colorCanvas);
  }
  function chocoNormal() {
    return texture('choco:normal:' + texSize, () => getChocoMaps().normalCanvas);
  }
  function chocoRough() {
    return texture('choco:rough:' + texSize, () => getChocoMaps().roughCanvas);
  }

  function register(material) {
    material.userData.sharedTextures = true;
    materials.add(material);
    return material;
  }

  function setRepeat(tex, x, y) {
    tex.repeat.set(x, y);
    return tex;
  }

  /* Клон базовой текстуры с собственным repeat. Клон живёт вместе с материалом
     и освобождается в disposeMaterial, чтобы карта текстур не росла при пересборках. */
  function cloneTexture(base, x, y, owned) {
    const t = base.clone();
    t.repeat.set(x, y);
    t.needsUpdate = true;
    if (owned) owned.push(t);
    return t;
  }

  function creamMaterial(color, opts2) {
    const o = opts2 || {};
    const owned = [];
    const normal = cloneTexture(creamNormal(), o.repeatU || 3, o.repeatV || 2, owned);
    const rough = cloneTexture(creamRough(), 2, 1.5, owned);
    const map = cloneTexture(creamColor(), 2, 1.5, owned);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      map,
      normalMap: normal,
      normalScale: new THREE.Vector2(o.normalStrength || 0.28, o.normalStrength || 0.28),
      roughnessMap: rough,
      roughness: 1,
      metalness: 0,
      sheen: 0.55,
      sheenColor: new THREE.Color('#FFF3E0'),
      sheenRoughness: 0.72,
      clearcoat: 0.04,
      clearcoatRoughness: 0.6,
      envMapIntensity: o.envMapIntensity || 0.9
    });
    mat.userData.isFrosting = true;
    mat.userData.ownedTextures = owned;
    return register(mat);
  }

  function creamPlainMaterial(color, opts2) {
    const o = opts2 || {};
    const owned = [];
    const normal = cloneTexture(creamNormal(), o.repeatU || 2, o.repeatV || 2, owned);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      normalMap: normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.56,
      metalness: 0,
      sheen: 0.5,
      sheenColor: new THREE.Color('#FFF2DF'),
      sheenRoughness: 0.7,
      clearcoat: 0.03,
      clearcoatRoughness: 0.65
    });
    mat.userData.ownedTextures = owned;
    return register(mat);
  }

  function chocolateMaterial(kind) {
    const presets = {
      dark: { color: '#381C13', roughness: 0.3, clearcoat: 0.5, ccRoughness: 0.32 },
      milk: { color: '#6A3D27', roughness: 0.34, clearcoat: 0.4, ccRoughness: 0.36 },
      white: { color: '#EFE1C8', roughness: 0.4, clearcoat: 0.3, ccRoughness: 0.4 },
      glaze: { color: '#49271B', roughness: 0.46, clearcoat: 0.18, ccRoughness: 0.45 },
      ganache: { color: '#4A271B', roughness: 0.24, clearcoat: 0.55, ccRoughness: 0.25 },
      truffle: { color: '#4B2D21', roughness: 0.82, clearcoat: 0.0, ccRoughness: 0.8 }
    };
    const p = presets[kind] || presets.dark;
    const owned = [];
    const normal = cloneTexture(chocoNormal(), kind === 'truffle' ? 2 : 2.5, kind === 'truffle' ? 2 : 2.5, owned);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(p.color),
      normalMap: normal,
      normalScale: new THREE.Vector2(kind === 'truffle' ? 0.85 : 0.35, kind === 'truffle' ? 0.85 : 0.35),
      roughness: p.roughness,
      metalness: 0,
      clearcoat: p.clearcoat,
      clearcoatRoughness: p.ccRoughness,
      envMapIntensity: 1.05
    });
    mat.userData.ownedTextures = owned;
    return register(mat);
  }

  function spongeMaterial(id) {
    const palette = SPONGE_PALETTES[id] || SPONGE_PALETTES.vanilla;
    const owned = [];
    const albedo = cloneTexture(
      texture('albedo:sponge:' + id + ':' + texSize, () => buildSpongeMaps(texSize, palette, 1301 + id.length * 7).albedoCanvas),
      1.6, 1.6, owned
    );
    const normal = cloneTexture(
      texture('normal:sponge:' + id + ':' + texSize, () => buildSpongeMaps(texSize, palette, 1301 + id.length * 7).normalCanvas),
      1.6, 1.6, owned
    );
    const mat = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.5
    });
    mat.userData.ownedTextures = owned;
    return register(mat);
  }

  function fillingMaterial(id) {
    const palette = FILLING_PALETTES[id] || FILLING_PALETTES.strawberry;
    const owned = [];
    const map = cloneTexture(
      texture('albedo:filling:' + id + ':' + texSize, () => buildFillingCanvas(texSize, palette, 1709 + id.length * 13)),
      1.2, 1.2, owned
    );
    const mat = new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.4,
      metalness: 0,
      sheen: 0.35,
      sheenColor: new THREE.Color('#FFF0E0'),
      sheenRoughness: 0.5,
      clearcoat: 0.12,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.7
    });
    mat.userData.ownedTextures = owned;
    return register(mat);
  }

  function ceramicMaterial() {
    return register(new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F2ECE2'),
      roughness: 0.24,
      metalness: 0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.8
    }));
  }

  function boardMaterial() {
    return register(new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#E7D8C2'),
      roughness: 0.52,
      metalness: 0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.6
    }));
  }

  const simple = {
    strawberry: () => register(new THREE.MeshPhysicalMaterial({ color: '#BE2530', roughness: 0.48, clearcoat: 0.08, clearcoatRoughness: 0.45, sheen: 0.35, sheenColor: new THREE.Color('#FF7E6B'), sheenRoughness: 0.4 })),
    strawberryDark: () => register(new THREE.MeshPhysicalMaterial({ color: '#9E1E2A', roughness: 0.49, clearcoat: 0.08, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color('#FF7E6B'), sheenRoughness: 0.4 })),
    seed: () => register(new THREE.MeshStandardMaterial({ color: '#E4C06C', roughness: 0.62 })),
    calyx: () => register(new THREE.MeshStandardMaterial({ color: '#58733F', roughness: 0.62, side: THREE.DoubleSide })),
    raspberry: () => register(new THREE.MeshPhysicalMaterial({ color: '#C33452', roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.6, sheen: 0.75, sheenColor: new THREE.Color('#FF8FA6'), sheenRoughness: 0.55 })),
    raspberryCore: () => register(new THREE.MeshStandardMaterial({ color: '#8C2038', roughness: 0.75 })),
    blueberry: () => register(new THREE.MeshPhysicalMaterial({ color: '#373860', roughness: 0.72, clearcoat: 0.03, clearcoatRoughness: 0.5, sheen: 0.35, sheenColor: new THREE.Color('#8E93C9'), sheenRoughness: 0.5 })),
    blueberryCrown: () => register(new THREE.MeshStandardMaterial({ color: '#23233F', roughness: 0.7 })),
    leaf: () => register(new THREE.MeshPhysicalMaterial({ color: '#587246', roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color('#A7C08B'), sheenRoughness: 0.5, side: THREE.DoubleSide })),
    macaronPistachio: () => register(new THREE.MeshPhysicalMaterial({ color: '#BCCF9F', roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color('#FFFFFF'), sheenRoughness: 0.6 })),
    macaronRaspberry: () => register(new THREE.MeshPhysicalMaterial({ color: '#E2A0AB', roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color('#FFFFFF'), sheenRoughness: 0.6 })),
    macaronFilling: () => register(new THREE.MeshPhysicalMaterial({ color: '#F1DDD2', roughness: 0.5 }))
  };

  function berry(kind) { return simple[kind](); }

  function candle(colorA, colorB, seed) {
    const map = texture('candle:' + colorA + colorB + ':' + seed + ':' + texSize, () => buildCandleCanvas(texSize, colorA, colorB, seed));
    const mat = register(new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0 }));
    return mat;
  }

  function lacquer(color) {
    return register(new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.26,
      metalness: 0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2
    }));
  }

  function gold() {
    return register(new THREE.MeshStandardMaterial({ color: '#C9A15B', metalness: 0.9, roughness: 0.28, envMapIntensity: 1.3 }));
  }

  function flame(inner) {
    return register(new THREE.MeshBasicMaterial({ color: inner ? '#FFF3D2' : '#FF9A32', transparent: !inner, opacity: inner ? 1 : 0.58, depthWrite: inner, toneMapped: false }));
  }

  function inscription(map) {
    return register(new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }));
  }

  // Бесшовная циклорама. Радиусы пятен задаются в сантиметрах относительно
  // ножки и тарелки. У края геометрии цвет совпадает с фоном сцены.
  function ground() {
    return register(new THREE.ShaderMaterial({
      uniforms: { rim: {value: 11}, paper: {value: new THREE.Color('#E6D8CA')},
        edge: {value: new THREE.Color('#CDBBAE')} },
      vertexShader: `
        varying vec2 floorPoint;
        void main() {
          floorPoint = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 floorPoint;
        uniform float rim;
        uniform vec3 paper, edge;
        void main() {
          vec2 p = floorPoint/rim;
          float d = length(p);
          float broad = length((p - vec2(.31,-.34))*vec2(.90,1.));
          float occlusion = .19 * exp(-1.32*broad*broad)
            + .28*(1.-smoothstep(.41,.66,d)) + .14*exp(-9.*d*d);
          vec3 tint = mix(paper,edge,smoothstep(.35,4.,d));
          gl_FragColor = vec4(tint*(1.-occlusion*vec3(.91,.99,1.06)),1.);
          #include <colorspace_fragment>
        }`,
      toneMapped: false
    }));
  }

  return {
    get textureCount() { return textures.size; },
    get materialCount() { return materials.size; },
    register,
    creamMaterial,
    creamPlainMaterial,
    chocolateMaterial,
    spongeMaterial,
    fillingMaterial,
    ceramicMaterial,
    boardMaterial,
    berry,
    candle,
    lacquer,
    gold,
    flame,
    inscription,
    ground,
    disposeMaterial(material) {
      if (!material) return;
      if (Array.isArray(material)) { material.forEach((m) => this.disposeMaterial(m)); return; }
      if (material.userData && material.userData.__saDisposed) return;
      if (material.userData) material.userData.__saDisposed = true;
      materials.delete(material);
      const owned = material.userData && material.userData.ownedTextures;
      if (Array.isArray(owned)) {
        owned.forEach((t) => { if (t) { textures.delete('clone:' + t.uuid); t.dispose(); } });
        material.userData.ownedTextures = [];
      }
      if (typeof material.dispose === 'function') material.dispose();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      Array.from(materials).forEach((m) => this.disposeMaterial(m));
      materials.clear();
      textures.forEach((t) => t.dispose());
      textures.clear();
    }
  };
}

export { buildCreamMaps, buildChocolateMaps, buildSpongeMaps, buildFillingCanvas, buildCandleCanvas, SPONGE_PALETTES };
