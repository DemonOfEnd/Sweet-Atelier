/* Надпись на торте: раскладка текста, отрисовка в canvas и текстура-плоскость.
   Пользовательский текст никогда не вставляется в DOM как HTML. */

import * as THREE from '../../vendor/three/three.module.js';

export const INSCRIPTION_FONT = 'Literata, "Times New Roman", Georgia, serif';

/* Разбивает текст на 1–2 сбалансированные строки */
export function layoutInscription(text, maxCharsPerLine) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chars = Array.from(clean);
  const oneLineLimit = maxCharsPerLine || 14;
  if (chars.length <= oneLineLimit) return [clean];
  const words = clean.split(' ');
  if (words.length > 1) {
    // Ищем разрыв, ближайший к середине
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const diff = Math.abs(Array.from(a).length - Array.from(b).length);
      const longest = Math.max(Array.from(a).length, Array.from(b).length);
      const score = diff + (longest > 20 ? 100 : 0);
      if (!best || score < best.score) best = { lines: [a, b], score };
    }
    if (best) return best.lines;
  }
  // Одно длинное слово — делим по символам
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

/* Загружает Literata для canvas (с таймаутом и безопасным фолбэком) */
let fontPromise = null;
export function ensureInscriptionFont(sampleText) {
  if (fontPromise) return fontPromise;
  const sample = sampleText || 'С днём рождения, Мама! Съешь ещё этих мягких булок';
  if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) {
    fontPromise = Promise.resolve(false);
    return fontPromise;
  }
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 1200));
  const load = Promise.all([
    document.fonts.load('600 120px Literata', sample),
    document.fonts.load('500 120px Literata', sample)
  ]).then((res) => res.some((r) => r && r.length > 0)).catch(() => false);
  fontPromise = Promise.race([load, timeout]);
  return fontPromise;
}

/* Рисует надпись на прозрачном холсте. Возвращает canvas и его пропорции. */
export function drawInscriptionCanvas(lines, color) {
  const width = 1024;
  const baseFont = 150;
  const padX = 48;
  const padY = 34;
  const lineGap = 14;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSpec = (size) => '600 ' + size + 'px ' + INSCRIPTION_FONT;

  // Подбираем размер шрифта под ширину и число строк
  let maxSize = lines.length === 1 ? baseFont : 132;
  const maxW = width - padX * 2;
  let size = maxSize;
  ctx.font = fontSpec(size);
  let widest = 0;
  lines.forEach((line) => { widest = Math.max(widest, ctx.measureText(line).width); });
  if (widest > maxW) {
    size = Math.max(54, Math.floor(size * (maxW / widest)));
  }
  // Для двух строк чуть уменьшаем, чтобы надпись дышала
  if (lines.length > 1) size = Math.min(size, 118);

  const lineHeight = Math.round(size * 1.16);
  const height = padY * 2 + lineHeight * lines.length + lineGap * (lines.length - 1);
  canvas.width = width;
  canvas.height = height;

  ctx.clearRect(0, 0, width, height);
  ctx.font = fontSpec(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#4A2319';
  ctx.imageSmoothingEnabled = true;
  lines.forEach((line, i) => {
    const y = padY + lineHeight * (i + 0.5) + i * lineGap;
    ctx.fillText(line, width / 2, y, maxW + 2);
  });
  return { canvas, width, height, aspect: width / height };
}

export function createInscriptionTexture(lines, color, anisotropy) {
  const drawn = drawInscriptionCanvas(lines, color);
  const texture = new THREE.CanvasTexture(drawn.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy || 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return { texture, aspect: drawn.aspect };
}
