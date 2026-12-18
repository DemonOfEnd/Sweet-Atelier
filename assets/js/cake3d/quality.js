/* Профили качества и адаптивное понижение по измеренному FPS. */

export const QUALITY_ORDER = ['low', 'standard', 'high'];

export const PROFILES = {
  low: {
    name: 'low',
    label: 'Низкое',
    radialSegments: 64,
    profileSteps: 18,
    curveSegments: 22,
    rosetteSteps: 26,
    rosetteLobes: 12,
    seeds: false,
    shadowMap: 512,
    shadowType: 'basic',
    pixelRatio: 1,
    envSize: 128,
    anisotropy: 2,
    antialias: true,
    targetFps: 30,
    flameLight: false
  },
  standard: {
    name: 'standard',
    label: 'Стандартное',
    radialSegments: 112,
    profileSteps: 30,
    curveSegments: 40,
    rosetteSteps: 44,
    rosetteLobes: 16,
    seeds: true,
    shadowMap: 1024,
    shadowType: 'pcfsoft',
    pixelRatio: 2,
    envSize: 256,
    anisotropy: 4,
    antialias: true,
    targetFps: 50,
    flameLight: true
  },
  high: {
    name: 'high',
    label: 'Высокое',
    radialSegments: 160,
    profileSteps: 42,
    curveSegments: 56,
    rosetteSteps: 62,
    rosetteLobes: 20,
    seeds: true,
    shadowMap: 2048,
    shadowType: 'pcfsoft',
    pixelRatio: 2.5,
    envSize: 384,
    anisotropy: 8,
    antialias: true,
    targetFps: 58,
    flameLight: true
  }
};

export function getProfile(name) {
  return PROFILES[name] || PROFILES.standard;
}

/* Начальный профиль по доступным характеристикам устройства.
   Итоговое решение всё равно корректируется по измеренному времени кадра. */
export function pickInitialQuality(env) {
  const e = env || {};
  if (e.saveData) return 'low';
  if (typeof e.hardwareConcurrency === 'number' && e.hardwareConcurrency <= 2) return 'low';
  if (typeof e.deviceMemory === 'number' && e.deviceMemory <= 2) return 'low';
  const coarse = Boolean(e.coarsePointer);
  const width = Number(e.viewportWidth) || 1280;
  if (coarse && width <= 360) return 'low';
  if (e.reducedMotion && coarse) return 'low';
  return 'standard';
}

export function nextLowerQuality(name) {
  const i = QUALITY_ORDER.indexOf(name);
  return i > 0 ? QUALITY_ORDER[i - 1] : null;
}

/* Гистерезис: понижаем качество, только если средний FPS ниже цели
   на протяжении окна измерений и с прошлого изменения прошло достаточно времени. */
export function createPerfMonitor(options) {
  const opts = options || {};
  const windowMs = opts.windowMs || 1200;
  const minFrames = opts.minFrames || 30;
  const cooldownMs = opts.cooldownMs || 3500;
  let startedAt = 0;
  let frames = 0;
  let lastChangeAt = -Infinity;
  let locked = false;
  let fps = 0;

  return {
    begin(now) {
      startedAt = now;
      frames = 0;
    },
    frame(now) {
      if (locked) return null;
      if (!startedAt) startedAt = now;
      frames += 1;
      const elapsed = now - startedAt;
      if (frames < minFrames || elapsed < windowMs) return null;
      const measured = (frames * 1000) / elapsed;
      fps = measured;
      frames = 0;
      startedAt = now;
      return measured;
    },
    evaluate(now, profileName) {
      if (locked) return null;
      if (now - lastChangeAt < cooldownMs) return null;
      const profile = getProfile(profileName);
      if (!fps) return null;
      if (profileName === 'low') { locked = true; return null; }
      const floor = profile.name === 'high' ? 42 : 24;
      if (fps < floor) {
        lastChangeAt = now;
        fps = 0;
        const lower = nextLowerQuality(profileName);
        if (lower) return lower;
        locked = true;
      }
      return null;
    },
    lock() { locked = true; },
    reset() { startedAt = 0; frames = 0; fps = 0; lastChangeAt = -Infinity; locked = false; }
  };
}
