import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../assets/vendor/three/three.module.js';

import {
  computeFraming, createCamera, DEFAULT_THETA, DEFAULT_PHI, VIEW_PRESETS
} from '../../assets/js/cake3d/camera.js';
import { hash2, valueNoise, fbm } from '../../assets/js/cake3d/materials.js';

const SINGLE = {
  baseRadius: 8, topRadius: 8, topSurfaceY: 10.08, frameTop: 11.58, frameBottom: -7.2, frameRadius: 11,
  tiers: [{ radius: 8, height: 9.5, baseY: 0.58 }]
};
const TWO_TIER = {
  baseRadius: 12.5, topRadius: 8.25, topSurfaceY: 23.2, frameTop: 24.7, frameBottom: -7.2, frameRadius: 15.5,
  tiers: [{ radius: 12.5, height: 12.4, baseY: 0.58 }, { radius: 8.25, height: 10.4, baseY: 13.26 }]
};
const WITH_CANDLES = Object.assign({}, SINGLE, { frameTop: 16.88 });

/* Опорные точки габарита — те же, что использует кадрирование */
function samplePoints(state) {
  const pts = [];
  const ring = (r, y) => {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
  };
  ring(state.frameRadius, -0.1);
  ring(Math.max(5, state.frameRadius * 0.5), state.frameBottom);
  ring(state.baseRadius, 0.62);
  for (const t of state.tiers) ring(t.radius, t.baseY + t.height);
  ring(state.topRadius, state.topSurfaceY);
  ring(Math.max(2, state.topRadius * 0.7), state.frameTop);
  return pts;
}

function projectAll(framing, state, aspect) {
  const cam = new THREE.PerspectiveCamera(30, aspect, 0.5, 600);
  const dir = new THREE.Vector3(
    Math.sin(DEFAULT_PHI) * Math.sin(DEFAULT_THETA),
    Math.cos(DEFAULT_PHI),
    Math.sin(DEFAULT_PHI) * Math.cos(DEFAULT_THETA)
  );
  cam.position.copy(framing.target).addScaledVector(dir, framing.fit);
  cam.lookAt(framing.target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of samplePoints(state)) {
    const v = p.clone().project(cam);
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
  }
  return { minX, maxX, minY, maxY };
}

test('ракурс по умолчанию и пресеты определены', () => {
  assert.ok(DEFAULT_THETA > 0.2 && DEFAULT_THETA < 0.7, 'фронтальный ракурс чуть справа');
  assert.ok(DEFAULT_PHI > 0.9 && DEFAULT_PHI < 1.25, 'взгляд немного сверху');
  assert.deepEqual(Object.keys(VIEW_PRESETS).sort(), ['close', 'overview', 'side', 'top']);
  assert.equal(VIEW_PRESETS.overview.label, 'Общий вид');
  assert.ok(VIEW_PRESETS.top.phi < VIEW_PRESETS.overview.phi);
  assert.ok(VIEW_PRESETS.side.phi > VIEW_PRESETS.overview.phi);
  assert.ok(VIEW_PRESETS.close.zoom < 1, 'крупный план приближает');
});

test('computeFraming: модель целиком в кадре с ровными полями и по центру', () => {
  for (const aspect of [1.395, 1.777, 3.2, 0.62, 1.0]) {
    for (const state of [SINGLE, TWO_TIER, WITH_CANDLES]) {
      const fr = computeFraming(state, aspect);
      assert.ok(fr.fit > 10 && fr.fit < 400, 'дистанция разумная: ' + fr.fit);
      assert.ok(fr.minRadius < fr.fit && fr.fit < fr.maxRadius, 'кадрирование внутри лимитов зума');
      const e = projectAll(fr, state, aspect);
      assert.ok(Math.max(Math.abs(e.minX), Math.abs(e.maxX)) <= 0.875, 'по ширине в пределах кадра: ' + JSON.stringify(e) + ' aspect ' + aspect);
      assert.ok(Math.max(Math.abs(e.minY), Math.abs(e.maxY)) <= 0.856, 'по высоте в пределах кадра: ' + JSON.stringify(e) + ' aspect ' + aspect);
      // Кадр заполнен плотно, без огромных пустых полей
      const fill = Math.max(
        (Math.max(Math.abs(e.minX), Math.abs(e.maxX))) / 0.87,
        (Math.max(Math.abs(e.minY), Math.abs(e.maxY))) / 0.85
      );
      assert.ok(fill > 0.9, 'модель занимает кадр: fill=' + fill.toFixed(3) + ' aspect ' + aspect);
      // Центрирование по вертикали (допуск в NDC)
      const midY = (e.minY + e.maxY) / 2;
      assert.ok(Math.abs(midY) < 0.02, 'вертикальный центр: ' + midY.toFixed(4) + ' aspect ' + aspect);
    }
  }
});

test('computeFraming: двухъярусный и декор со свечами требуют большей дистанции', () => {
  const aspect = 1.395;
  const single = computeFraming(SINGLE, aspect);
  const candles = computeFraming(WITH_CANDLES, aspect);
  const two = computeFraming(TWO_TIER, aspect);
  assert.ok(candles.fit > single.fit, 'свечи выше — камера дальше');
  assert.ok(two.fit > single.fit, 'два яруса — камера дальше');
  // Синхронно с габаритами меняется и цель камеры по высоте
  assert.ok(two.target.y > single.target.y);
  assert.ok(candles.target.y > single.target.y);
  // В широком окне дистанция не растёт (1.395 уже ограничен по высоте)
  const wide = computeFraming(SINGLE, 2.2);
  assert.ok(wide.fit <= single.fit + 1e-6, 'широкое окно не отдаляет камеру');
  // Узкий портретный кадр — дальше
  const narrow = computeFraming(SINGLE, 0.62);
  assert.ok(narrow.fit > single.fit, 'узкое окно отдаляет камеру: ' + narrow.fit.toFixed(2) + ' vs ' + single.fit.toFixed(2));
});

/* Управляемая заглушка контроллов для проверки логики камеры */
function fakeControls() {
  const log = { limits: [], snaps: [], framings: [], anims: [] };
  return {
    log,
    setLimits(l) { log.limits.push(l); },
    snapTo(v) { log.snaps.push(v); },
    setFraming(v) { log.framings.push(v); },
    animateTo(v) { log.anims.push(v); },
    spherical: { theta: 0, phi: 0, radius: 0 }
  };
}

test('createCamera: первое кадрирование фиксирует ракурс, повторное сохраняет зум', () => {
  const ctl = fakeControls();
  const cam = new THREE.PerspectiveCamera(30, 1.395, 0.5, 600);
  const cc = createCamera(cam, ctl, {});
  const fr1 = cc.setFraming(SINGLE, 1.395, false);
  assert.equal(ctl.log.snaps.length, 1);
  assert.equal(ctl.log.snaps[0].theta, DEFAULT_THETA);
  assert.equal(ctl.log.snaps[0].phi, DEFAULT_PHI);
  assert.equal(ctl.log.snaps[0].radius, fr1.fit);
  assert.equal(ctl.log.framings.length, 0, 'первичная установка не вызывает плавный переход');
  assert.equal(cc.framing, fr1);
  assert.equal(cc.aspect, 1.395);

  const fr2 = cc.setFraming(TWO_TIER, 1.395, false);
  assert.equal(ctl.log.framings.length, 1);
  const f = ctl.log.framings[0];
  assert.ok(Math.abs(f.radiusScale - fr2.fit / fr1.fit) < 1e-9, 'зум масштабируется вместе с кадром');
  assert.equal(f.clampFit, fr2.fit);
  assert.equal(f.immediate, false);
  assert.equal(+f.look.y.toFixed(6), +fr2.target.y.toFixed(6));
  assert.ok(ctl.log.limits.length === 2);

  cc.setFraming(TWO_TIER, 1.0, true);
  assert.equal(ctl.log.framings[1].immediate, true);
  assert.equal(ctl.log.framings[1].theta, undefined);
});

test('createCamera: пресеты ракурсов и отмена активного пресета при перетаскивании', () => {
  const ctl = fakeControls();
  const cam = new THREE.PerspectiveCamera(30, 1.395, 0.5, 600);
  const cc = createCamera(cam, ctl, {});
  const fr = cc.setFraming(SINGLE, 1.395, false);
  assert.equal(cc.activePreset, 'overview');

  const top = cc.setView('top');
  assert.equal(top, VIEW_PRESETS.top);
  assert.equal(cc.activePreset, 'top');
  const a = ctl.log.anims[0];
  assert.equal(a.theta, DEFAULT_THETA + VIEW_PRESETS.top.thetaOffset);
  assert.equal(a.phi, VIEW_PRESETS.top.phi);
  assert.ok(Math.abs(a.radius - computeFraming(SINGLE, 1.395, VIEW_PRESETS.top).fit) < 1e-9);
  assert.ok(a.look.distanceTo(computeFraming(SINGLE, 1.395, VIEW_PRESETS.top).target) < 1e-9);
  assert.equal(a.duration, 700);
  assert.equal(cc.setView('nope'), null);

  cc.handleInteraction();
  assert.equal(cc.activePreset, null);

  // При reducedMotion переходы мгновенные
  const ctl2 = fakeControls();
  const cc2 = createCamera(new THREE.PerspectiveCamera(30, 1.395, 0.5, 600), ctl2, { reducedMotion: true });
  cc2.setFraming(SINGLE, 1.395, false);
  cc2.setView('close');
  assert.equal(ctl2.log.anims[0].duration, 0);
  assert.equal(ctl2.log.anims[0].phi, VIEW_PRESETS.close.phi);
  assert.ok(Math.abs(ctl2.log.anims[0].radius - computeFraming(SINGLE, 1.395, VIEW_PRESETS.close).fit) < 1e-9);

  // resetView возвращает общий вид
  cc.resetView();
  assert.equal(cc.activePreset, 'overview');
  assert.equal(ctl.log.anims[ctl.log.anims.length - 1].phi, VIEW_PRESETS.overview.phi);
});

test('шум материалов: детерминизм, диапазон и периодичность', () => {
  assert.equal(hash2(3, 7, 11), hash2(3, 7, 11));
  assert.notEqual(hash2(3, 7, 11), hash2(4, 7, 11));
  for (let i = 0; i < 100; i++) {
    const h = hash2(i, i * 3 + 1, 42);
    assert.ok(h >= 0 && h < 1);
  }
  const period = 8;
  for (const [x, y] of [[0.3, 1.7], [2.9, 5.4], [-1.2, 3.3]]) {
    const v = valueNoise(x, y, period, 5);
    assert.ok(v >= 0 && v <= 1);
    assert.ok(Math.abs(valueNoise(x + period, y, period, 5) - v) < 1e-9, 'периодичность по X');
    assert.ok(Math.abs(valueNoise(x, y + period, period, 5) - v) < 1e-9, 'периодичность по Y');
    assert.ok(Math.abs(valueNoise(x + period * 2, y - period, period, 5) - v) < 1e-9);
  }
  assert.notEqual(valueNoise(1.3, 2.2, period, 5), valueNoise(1.3, 2.2, period, 6));
  // Фрактальный шум остаётся в диапазоне и детерминирован
  for (const [x, y] of [[0.1, 0.2], [3.7, 4.9], [12.5, 0.4]]) {
    const f1 = fbm(x, y, 4, 4, 17);
    const f2 = fbm(x, y, 4, 4, 17);
    assert.equal(f1, f2);
    assert.ok(f1 >= 0 && f1 <= 1, 'fbm в [0,1]: ' + f1);
  }
  assert.notEqual(fbm(1.1, 2.2, 4, 4, 17), fbm(1.1, 2.2, 4, 4, 18));
});

 test('all presets keep sampled cake bounds within safe margins', () => {
  for (const aspect of [0.62, 1, 1.395, 3.2]) for (const state of [SINGLE, TWO_TIER, WITH_CANDLES]) for (const preset of Object.values(VIEW_PRESETS)) {
    const fr = computeFraming(state, aspect, preset);
    const cam = new THREE.PerspectiveCamera(30, aspect, 0.5, 600);
    const fit = computeFraming(state, aspect).fit;
    assert.ok(Math.abs(fr.fit - fit * (preset === VIEW_PRESETS.close ? 0.68 : 1)) < 1e-8);
    cam.zoom = fr.lens;
    cam.updateProjectionMatrix();
    const theta = DEFAULT_THETA + preset.thetaOffset;
    cam.position.copy(fr.target).addScaledVector(new THREE.Vector3(Math.sin(preset.phi)*Math.sin(theta), Math.cos(preset.phi), Math.sin(preset.phi)*Math.cos(theta)), fr.fit);
    cam.lookAt(fr.target); cam.updateMatrixWorld(true);
    for (const point of samplePoints(state)) { const v = point.clone().project(cam); assert.ok(Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98); }
  }
});
