/* Камера и ракурсы: автоматическое кадрирование по реальным габаритам модели,
   плавные переходы, ограничения углов и приближения. */

import * as THREE from '../../vendor/three/three.module.js';

// Ракурс по умолчанию — чуть справа от фронта и заметно сверху: надпись и свечи
// остаются на переднем плане, а венок декора читается на дальней половине верха.
const DEFAULT_THETA = 0.42;
const DEFAULT_PHI = 1.07;
const DEG = Math.PI / 180;
const FOV = 30;

export const VIEW_PRESETS = {
  overview: { label: 'Общий вид', phi: DEFAULT_PHI, thetaOffset: 0, zoom: 1, lookLift: 0 },
  top: { label: 'Вид сверху', phi: 0.22, thetaOffset: -0.2, zoom: 1.0, lookLift: 0.04 },
  side: { label: 'Вид сбоку', phi: 1.44, thetaOffset: 0, zoom: 1.0, lookLift: -0.02 },
  close: { label: 'Крупный план', phi: 1.02, thetaOffset: -0.16, zoom: 0.68, lookLift: 0.1 }
};

function directionFor(theta, phi) {
  return new THREE.Vector3(
    Math.sin(phi) * Math.sin(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.cos(theta)
  );
}

/* Точки габарита: подставка, подложка, ярусы и верх декора.
   Кадрируем именно их, а не абстрактный параллелепипед. */
function framingPoints(modelState) {
  const baseRadius = modelState.baseRadius != null ? modelState.baseRadius : modelState.topRadius;
  const topRadius = modelState.topRadius;
  const topSurfaceY = modelState.topSurfaceY;
  const top = modelState.frameTop != null ? modelState.frameTop : topSurfaceY + 6.8;
  const bottom = modelState.frameBottom != null ? modelState.frameBottom : -7.2;
  const rim = modelState.frameRadius != null ? modelState.frameRadius : baseRadius + 3.0;
  const foot = Math.max(5.0, rim * 0.5);
  const pts = [];

  function ring(radius, y, count) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
    }
  }

  ring(rim, -0.1, 18);                        // внешний борт тарелки
  ring(rim * 0.94, -1.1, 12);                 // скругление под бортом
  ring(foot, bottom, 12);                     // ножка подставки
  ring(baseRadius, 0.62, 18);                 // нижний ярус у подложки
  (modelState.tiers || []).forEach((tier) => {
    const tierTop = (tier.baseY || 0.58) + (tier.height || 0);
    ring(tier.radius || baseRadius, tierTop, 14);
  });
  ring(topRadius, topSurfaceY, 12);           // верх последнего яруса
  ring(Math.max(2.0, topRadius * 0.7), top, 10); // верх свечей / топпера
  return { pts, centerY: (top + bottom) / 2, topY: topSurfaceY };
}

function measureExtents(camera, points, out) {
  let maxAbsX = 0, maxAbsY = 0, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    out.copy(points[i]).project(camera);
    const ax = Math.abs(out.x), ay = Math.abs(out.y);
    if (ax > maxAbsX) maxAbsX = ax;
    if (ay > maxAbsY) maxAbsY = ay;
    if (out.y < minY) minY = out.y;
    if (out.y > maxY) maxY = out.y;
  }
  return { maxAbsX, maxAbsY, minY, maxY };
}

export function computeFraming(modelState, aspect) {
  const a = Math.max(0.35, aspect || 1);
  const data = framingPoints(modelState);
  const target = new THREE.Vector3(0, data.centerY, 0);
  const dir = directionFor(DEFAULT_THETA, DEFAULT_PHI);
  const camera = new THREE.PerspectiveCamera(FOV, a, 0.5, 600);
  const v = new THREE.Vector3();
  const CAP_X = 0.87, CAP_Y = 0.85;
  const tanHalfV = Math.tan((FOV * DEG) / 2);
  let dist = 60;

  function place() {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  }

  // Дистанция: итеративно подгоняем проекцию всех опорных точек под поля кадра.
  for (let i = 0; i < 8; i++) {
    place();
    const m = measureExtents(camera, data.pts, v);
    const over = Math.max(m.maxAbsX / CAP_X, m.maxAbsY / CAP_Y, 0.05);
    dist *= over;
    if (Math.abs(over - 1) < 0.003) break;
  }

  // Центрирование по вертикали: середина проекции должна совпадать с центром кадра.
  for (let k = 0; k < 4; k++) {
    place();
    const m = measureExtents(camera, data.pts, v);
    const mid = (m.minY + m.maxY) / 2;
    if (Math.abs(mid) < 0.004) break;
    target.y += mid * dist * tanHalfV;
  }
  for (let i = 0; i < 5; i++) {
    place();
    const m = measureExtents(camera, data.pts, v);
    const over = Math.max(Math.max(m.maxY, -m.minY) / CAP_Y, m.maxAbsX / CAP_X, 0.05);
    dist *= over;
    if (Math.abs(over - 1) < 0.003) break;
  }

  return {
    target,
    fit: dist,
    topY: data.topY,
    minRadius: dist * 0.42,
    maxRadius: dist * 1.9
  };
}

export function createCamera(camera, controls, options) {
  const opts = options || {};
  const reducedMotion = Boolean(opts.reducedMotion);
  let framing = null;
  let lastAspect = 0.8;
  let lastState = null;
  let activePreset = 'overview';
  let initialized = false;

  function setFraming(modelState, aspect, immediate) {
    lastState = modelState;
    lastAspect = aspect;
    const next = computeFraming(modelState, aspect);
    if (!initialized) {
      framing = next;
      controls.setLimits({ minRadius: next.minRadius, maxRadius: next.maxRadius });
      controls.snapTo({ theta: DEFAULT_THETA, phi: DEFAULT_PHI, radius: next.fit, look: next.target });
      initialized = true;
      return next;
    }
    const prevFit = framing.fit;
    framing = next;
    controls.setLimits({ minRadius: next.minRadius, maxRadius: next.maxRadius });
    // Сохраняем выбранный пользователем зум относительно нового кадрирования
    controls.setFraming({
      look: next.target,
      radiusScale: next.fit / prevFit,
      clampFit: next.fit,
      immediate: Boolean(immediate)
    });
    return next;
  }

  function setView(name, immediateOpt) {
    const preset = VIEW_PRESETS[name];
    if (!preset || !framing) return null;
    activePreset = name;
    const lookY = framing.target.y + framing.topY * preset.lookLift;
    controls.animateTo({
      theta: DEFAULT_THETA + preset.thetaOffset,
      phi: preset.phi,
      radius: framing.fit * preset.zoom,
      look: new THREE.Vector3(0, lookY, 0),
      duration: (immediateOpt || reducedMotion) ? 0 : 700
    });
    return preset;
  }

  function resetView() {
    setView('overview');
  }

  function handleInteraction() {
    activePreset = null;
  }

  return {
    setFraming,
    setView,
    resetView,
    handleInteraction,
    get activePreset() { return activePreset; },
    get framing() { return framing; },
    get state() { return lastState; },
    get aspect() { return lastAspect; }
  };
}

export { DEFAULT_THETA, DEFAULT_PHI };
