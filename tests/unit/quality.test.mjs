import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PROFILES, QUALITY_ORDER, getProfile, pickInitialQuality, nextLowerQuality, createPerfMonitor
} from '../../assets/js/cake3d/quality.js';

test('профили качества упорядочены по детализации', () => {
  assert.deepEqual(QUALITY_ORDER, ['low', 'standard', 'high']);
  for (const name of QUALITY_ORDER) {
    const p = PROFILES[name];
    assert.equal(p.name, name);
    assert.ok(p.radialSegments > 0 && p.shadowMap > 0 && p.envSize > 0);
    assert.equal(typeof p.antialias, 'boolean');
  }
  assert.ok(PROFILES.low.radialSegments < PROFILES.standard.radialSegments);
  assert.ok(PROFILES.standard.radialSegments < PROFILES.high.radialSegments);
  assert.ok(PROFILES.low.shadowMap < PROFILES.standard.shadowMap);
  assert.ok(PROFILES.standard.shadowMap < PROFILES.high.shadowMap);
  assert.equal(PROFILES.low.seeds, false);
  assert.equal(PROFILES.low.shadowType, 'basic');
  assert.equal(PROFILES.standard.shadowType, 'pcfsoft');
  assert.equal(PROFILES.standard.antialias, true, 'стандартный профиль на десктопе сглаженный');
  assert.equal(getProfile('unknown'), PROFILES.standard);
});

test('nextLowerQuality понижает только вниз по лестнице', () => {
  assert.equal(nextLowerQuality('high'), 'standard');
  assert.equal(nextLowerQuality('standard'), 'low');
  assert.equal(nextLowerQuality('low'), null);
});

test('pickInitialQuality выбирает профиль под устройство', () => {
  const base = { hardwareConcurrency: 8, deviceMemory: 8, coarsePointer: false, viewportWidth: 1440 };
  assert.equal(pickInitialQuality(base), 'standard');
  assert.equal(pickInitialQuality({}), 'standard');
  assert.equal(pickInitialQuality(Object.assign({}, base, { hardwareConcurrency: 2 })), 'low');
  assert.equal(pickInitialQuality(Object.assign({}, base, { deviceMemory: 2 })), 'low');
  assert.equal(pickInitialQuality(Object.assign({}, base, { saveData: true })), 'low');
  assert.equal(pickInitialQuality(Object.assign({}, base, { coarsePointer: true, viewportWidth: 320 })), 'low');
  assert.equal(pickInitialQuality(Object.assign({}, base, { coarsePointer: true, viewportWidth: 390 })), 'standard');
  assert.equal(pickInitialQuality(Object.assign({}, base, { coarsePointer: true, viewportWidth: 390, reducedMotion: true })), 'low');
  assert.equal(pickInitialQuality(Object.assign({}, base, { reducedMotion: true })), 'standard');
});

/* Прогоняет ровно один полный интервал измерений с заданным шагом кадра */
function feed(perf, startMs, frameMs, minFrames) {
  perf.begin(startMs);
  let measured = null;
  let i = 0;
  while (i < 400) {
    i += 1;
    const m = perf.frame(startMs + i * frameMs);
    if (m !== null) { measured = m; break; }
  }
  assert.ok(measured !== null, 'замер должен состояться');
  return { measured, at: startMs + i * frameMs, frames: i, minFrames };
}

test('монитор производительности: медленные кадры понижают качество с учётом кулдауна', () => {
  const perf = createPerfMonitor({ windowMs: 1000, minFrames: 20, cooldownMs: 4000 });

  // 10 fps: до 20-го кадра замер не выдаётся
  perf.begin(0);
  for (let i = 1; i < 20; i++) assert.equal(perf.frame(i * 100), null, 'до minFrames замер не выдаётся');
  const measured = perf.frame(20 * 100);
  assert.ok(measured > 5 && measured < 15, 'измерено ' + measured);
  assert.equal(perf.evaluate(10000, 'standard'), 'low');

  // В течение кулдауна повторное понижение не происходит
  const second = feed(perf, 10100, 100, 20);
  assert.ok(second.measured > 5 && second.measured < 15);
  assert.equal(perf.evaluate(13000, 'standard'), null, 'кулдаун ещё не прошёл');
  assert.equal(perf.evaluate(15000, 'standard'), 'low', 'после кулдауна — понижение');

  // После понижения замер сбрасывается, пока не накопится новое окно
  assert.equal(perf.evaluate(30000, 'standard'), null);
});

test('монитор производительности: на нижней ступени замеры прекращаются', () => {
  const perf = createPerfMonitor({ windowMs: 1000, minFrames: 20, cooldownMs: 10 });
  const first = feed(perf, 0, 100, 20);
  assert.ok(first.measured > 5 && first.measured < 15);
  assert.equal(perf.evaluate(5000, 'low'), null, 'low не понижается');
  // После блокировки даже полное окно кадров не даёт замера
  perf.begin(6000);
  let any = null;
  for (let i = 1; i <= 40; i++) any = perf.frame(6000 + i * 100) || any;
  assert.equal(any, null);
});

test('монитор производительности: быстрые кадры не понижают качество', () => {
  const perf = createPerfMonitor({ windowMs: 1000, minFrames: 20, cooldownMs: 1000 });

  // ~60 fps достаточно и для standard, и для high
  const fast = feed(perf, 0, 16.7, 20);
  assert.ok(fast.measured > 50, 'измерено ' + fast.measured);
  assert.equal(perf.evaluate(fast.at + 500, 'standard'), null);
  assert.equal(perf.evaluate(fast.at + 500, 'high'), null);

  // 50 fps: выше нижнего порога даже для high (42 fps) — понижения нет
  const mid = feed(perf, 10000, 20, 20);
  assert.ok(mid.measured > 45 && mid.measured < 55, 'измерено ' + mid.measured);
  assert.equal(perf.evaluate(mid.at + 200, 'high'), null);
  assert.equal(perf.evaluate(mid.at + 21000, 'high'), null);

  // 40 fps: ниже порога high — понижение до standard
  const slowHigh = createPerfMonitor({ windowMs: 1000, minFrames: 20, cooldownMs: 1000 });
  const forty = feed(slowHigh, 0, 25, 20);
  assert.ok(forty.measured > 35 && forty.measured < 45, 'измерено ' + forty.measured);
  assert.equal(slowHigh.evaluate(forty.at + 100, 'high'), 'standard');

  // 30 fps: выше нижнего порога standard (24 fps) — понижения нет
  const thirty = feed(slowHigh, 20000, 33.4, 20);
  assert.ok(thirty.measured > 25 && thirty.measured < 35, 'измерено ' + thirty.measured);
  assert.equal(slowHigh.evaluate(thirty.at + 100, 'standard'), null);
  // А 15 fps — уже ниже порога standard
  const fifteen = feed(slowHigh, 40000, 66.7, 20);
  assert.ok(fifteen.measured > 10 && fifteen.measured < 20, 'измерено ' + fifteen.measured);
  assert.equal(slowHigh.evaluate(fifteen.at + 100, 'standard'), 'low');
});

test('монитор производительности: reset снимает блокировку', () => {
  const perf = createPerfMonitor({ windowMs: 1000, minFrames: 20, cooldownMs: 1000 });
  feed(perf, 0, 100, 20);
  perf.evaluate(5000, 'low');
  perf.begin(6000);
  let locked = null;
  for (let i = 1; i <= 30; i++) locked = perf.frame(6000 + i * 100) || locked;
  assert.equal(locked, null);
  perf.reset();
  const again = feed(perf, 10000, 100, 20);
  assert.ok(again.measured > 5);
});
