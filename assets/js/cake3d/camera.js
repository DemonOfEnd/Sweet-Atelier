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

export function computeFraming(modelState, aspect, preset = VIEW_PRESETS.overview) {
  const a = Math.max(0.35, aspect || 1);
  const data = framingPoints(modelState);
  const target = new THREE.Vector3(0, data.centerY, 0);
  const dir = directionFor(DEFAULT_THETA + preset.thetaOffset, preset.phi);
  const camera = new THREE.PerspectiveCamera(FOV, a, 0.5, 600);
  const v = new THREE.Vector3();
  const CAP_X = preset === VIEW_PRESETS.close ? 0.96 : 0.87, CAP_Y = preset === VIEW_PRESETS.close ? 0.94 : 0.85;
  const tanHalfV = Math.tan((FOV * DEG) / 2);
  let dist = 60;

  function place() {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  }

  // Радиус орбиты задан пресетом. Объектив подбираем по проекции при этом радиусе.
  const fixed = preset !== VIEW_PRESETS.overview;
  if (fixed) dist = computeFraming(modelState, aspect).fit * preset.zoom;
  for (let k = 0; k < 15; k++) {
    place();
    const m = measureExtents(camera, data.pts, v);
    const mid = (m.minY + m.maxY) / 2;
    const over = Math.max(m.maxAbsX / CAP_X, m.maxAbsY / CAP_Y, 0.05);
    if (Math.abs(mid) < 0.0005 && (fixed || Math.abs(over - 1) < 0.0005)) break;
    target.y += mid * dist * tanHalfV / Math.max(0.2, Math.sin(preset.phi));
    if (!fixed) dist *= over;
  }
  place();
  const bounds = measureExtents(camera, data.pts, v);
  const lens = fixed ? Math.min(CAP_X / bounds.maxAbsX, CAP_Y / bounds.maxAbsY) : 1;

  return {
    target,
    fit: dist, lens,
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
    if (activePreset && activePreset !== "overview") {
      setView(activePreset, immediate);
      return next;
    }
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
    const viewFrame = computeFraming(lastState, lastAspect, preset);
    controls.animateTo({
      theta: DEFAULT_THETA + preset.thetaOffset,
      phi: preset.phi,
      radius: viewFrame.fit, lens: viewFrame.lens,
      look: viewFrame.target,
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
