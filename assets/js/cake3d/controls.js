/* Орбитальное управление: мышь, один палец, pinch-to-zoom, колесо, инерция.
   Камера не может уйти под поверхность или внутрь торта. */

import * as THREE from '../../vendor/three/three.module.js';
import { DEFAULT_THETA, DEFAULT_PHI } from './camera.js';

const MIN_PHI = 0.1;
const MAX_PHI = 1.48;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

export function createControls(options) {
  const { element, camera, invalidate, reducedMotion, onInteract } = options;
  const state = {
    theta: DEFAULT_THETA, phi: DEFAULT_PHI, radius: 60,
    tTheta: DEFAULT_THETA, tPhi: DEFAULT_PHI, tRadius: 60
  };
  const look = new THREE.Vector3(0, 6, 0);
  const tLook = new THREE.Vector3(0, 6, 0);
  let limits = { minRadius: 20, maxRadius: 120 };
  let fitRadius = 60;
  let tween = null;
  let targetLens = 1;
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let velocity = { theta: 0, phi: 0 };
  let lastMoveTime = 0;
  let interacting = false;

  const reduced = Boolean(reducedMotion);

  function clampTargets() {
    state.tPhi = clamp(state.tPhi, MIN_PHI, MAX_PHI);
    state.tRadius = clamp(state.tRadius, limits.minRadius, limits.maxRadius);
  }

  function clampCurrent() {
    state.phi = clamp(state.phi, MIN_PHI, MAX_PHI);
    state.radius = clamp(state.radius, limits.minRadius, limits.maxRadius);
  }

  function applyCamera() {
    const { theta, phi, radius } = state;
    const sp = Math.sin(phi);
    camera.position.set(look.x + radius * sp * Math.sin(theta), look.y + radius * Math.cos(phi), look.z + radius * sp * Math.cos(theta));
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  function notifyInteract() {
    if (typeof onInteract === 'function') onInteract();
  }

  /* ---------- Указатель и касания ---------- */

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    tween = null;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { element.setPointerCapture(e.pointerId); } catch (err) { /* необязательно */ }
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, t: performance.now() };
      velocity.theta = 0; velocity.phi = 0;
      element.classList.add('is-dragging');
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        radius: state.tRadius
      };
      drag = null;
    }
    interacting = true;
    notifyInteract();
    if (typeof invalidate === 'function') invalidate();
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      state.tRadius = clamp(pinch.radius * (pinch.dist / dist), limits.minRadius, limits.maxRadius);
      if (typeof invalidate === 'function') invalidate();
      return;
    }
    if (pointers.size === 1 && drag) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      state.tTheta -= dx * 0.0068;
      state.tPhi = clamp(state.tPhi - dy * 0.0056, MIN_PHI, MAX_PHI);
      const now = performance.now();
      const dt = Math.max(8, now - drag.t);
      velocity.theta = (-dx * 0.0068) / dt * 16;
      velocity.phi = (-dy * 0.0056) / dt * 16;
      drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
      lastMoveTime = now;
      if (typeof invalidate === 'function') invalidate();
    }
  }

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { element.releasePointerCapture(e.pointerId); } catch (err) { /* уже отпущен */ }
    if (pointers.size === 0) {
      if (drag && !reduced) {
        velocity.theta = clamp(velocity.theta, -0.09, 0.09);
        velocity.phi = clamp(velocity.phi, -0.05, 0.05);
        if (performance.now() - lastMoveTime > 90) { velocity.theta = 0; velocity.phi = 0; }
      } else {
        velocity.theta = 0; velocity.phi = 0;
      }
      drag = null; pinch = null; interacting = false;
      element.classList.remove('is-dragging');
      if (typeof invalidate === 'function') invalidate();
    } else if (pointers.size === 1) {
      pinch = null;
      const only = Array.from(pointers.values())[0];
      drag = { x: only.x, y: only.y, t: performance.now() };
    }
  }

  function onWheel(e) {
    e.preventDefault();
    tween = null;
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const factor = Math.exp(clamp(delta, -240, 240) * 0.0014);
    state.tRadius = clamp(state.tRadius * factor, limits.minRadius, limits.maxRadius);
    notifyInteract();
    if (typeof invalidate === 'function') invalidate();
  }

  function onKeyDown(e) {
    let handled = true;
    if (e.key === 'ArrowLeft') state.tTheta -= 0.14;
    else if (e.key === 'ArrowRight') state.tTheta += 0.14;
    else if (e.key === 'ArrowUp') state.tPhi = clamp(state.tPhi - 0.08, MIN_PHI, MAX_PHI);
    else if (e.key === 'ArrowDown') state.tPhi = clamp(state.tPhi + 0.08, MIN_PHI, MAX_PHI);
    else if (e.key === '+' || e.key === '=') state.tRadius = clamp(state.tRadius * 0.9, limits.minRadius, limits.maxRadius);
    else if (e.key === '-' || e.key === '_') state.tRadius = clamp(state.tRadius * 1.1, limits.minRadius, limits.maxRadius);
    else handled = false;
    if (handled) {
      e.preventDefault();
      tween = null;
      notifyInteract();
      if (typeof invalidate === 'function') invalidate();
    }
  }

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerup', endPointer);
  element.addEventListener('pointercancel', endPointer);
  element.addEventListener('lostpointercapture', endPointer);
  element.addEventListener('wheel', onWheel, { passive: false });
  element.addEventListener('keydown', onKeyDown);
  element.addEventListener('contextmenu', (e) => { if (pointers.size) e.preventDefault(); });

  /* ---------- Обновление и анимация ---------- */

  let lastTime = 0;
  function update(now) {
    const dt = Math.min(64, Math.max(4, lastTime ? now - lastTime : 16));
    lastTime = now;
    let active = false;

    if (tween) {
      const t = clamp((now - tween.start) / tween.duration, 0, 1);
      const k = tween.ease(t);
      state.tTheta = tween.from.theta + (tween.to.theta - tween.from.theta) * k;
      state.tPhi = tween.from.phi + (tween.to.phi - tween.from.phi) * k;
      state.tRadius = tween.from.radius + (tween.to.radius - tween.from.radius) * k;
      targetLens = tween.from.lens + (tween.to.lens - tween.from.lens) * k;
      tLook.lerpVectors(tween.from.look, tween.to.look, k);
      if (t >= 1) tween = null;
      active = true;
    } else if (!interacting) {
      if (Math.abs(velocity.theta) > 0.0002 || Math.abs(velocity.phi) > 0.0002) {
        state.tTheta += velocity.theta;
        state.tPhi = clamp(state.tPhi + velocity.phi, MIN_PHI, MAX_PHI);
        const decay = Math.pow(0.92, dt / 16);
        velocity.theta *= decay; velocity.phi *= decay;
        active = true;
      }
    }

    // Экспоненциальное сглаживание, не зависящее от частоты кадров
    const k = 1 - Math.exp(-dt / 70);
    const dTheta = state.tTheta - state.theta;
    const dPhi = state.tPhi - state.phi;
    const dRadius = state.tRadius - state.radius;
    state.theta += (Math.abs(dTheta) > 1e-4 ? dTheta * k : dTheta);
    state.phi += (Math.abs(dPhi) > 1e-4 ? dPhi * k : dPhi);
    state.radius += (Math.abs(dRadius) > 1e-3 ? dRadius * k : dRadius);
    if (camera.zoom !== targetLens) {
      const delta = targetLens - camera.zoom;
      camera.zoom = Math.abs(delta) < 1e-5 ? targetLens : camera.zoom + delta * k;
      camera.updateProjectionMatrix();
      active = true;
    }
    look.lerp(tLook, 1 - Math.exp(-dt / 110));
    if (Math.abs(dTheta) > 1e-4 || Math.abs(dPhi) > 1e-4 || Math.abs(dRadius) > 1e-3 ||
        look.distanceToSquared(tLook) > 1e-4) active = true;
    clampCurrent();
    applyCamera();
    if (!active) lastTime = 0;
    return active;
  }

  function snapTo({ theta, phi, radius, look: lookTarget }) {
    state.theta = state.tTheta = theta;
    state.phi = state.tPhi = phi;
    state.radius = state.tRadius = clamp(radius, limits.minRadius, limits.maxRadius);
    if (lookTarget) { look.copy(lookTarget); tLook.copy(lookTarget); }
    clampTargets();
    applyCamera();
  }

  function animateTo({ theta, phi, radius, look: lookTarget, lens = 1, duration }) {
    velocity.theta = velocity.phi = 0;
    const to = { lens,
      theta: state.tTheta + shortestAngle(state.tTheta, theta),
      phi: clamp(phi, MIN_PHI, MAX_PHI),
      radius: clamp(radius, limits.minRadius, limits.maxRadius),
      look: lookTarget ? lookTarget.clone() : tLook.clone()
    };
    if (!duration || reduced) {
      velocity.theta = 0; velocity.phi = 0;
      state.tTheta = to.theta; state.tPhi = to.phi; state.tRadius = to.radius;
      tween = null;
      camera.zoom = targetLens = lens;
      camera.updateProjectionMatrix();
      snapTo(to);
      tLook.copy(to.look);
    } else {
      tween = {
        start: performance.now(), duration,
        from: { lens: camera.zoom, theta: state.theta, phi: state.phi, radius: state.radius, look: look.clone() },
        to,
        ease: easeInOutCubic
      };
      state.tTheta = to.theta; state.tPhi = to.phi; state.tRadius = to.radius;
    }
    if (typeof invalidate === 'function') invalidate();
  }

  function shortestAngle(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  return {
    update,
    snapTo,
    animateTo,
    setLimits(next) {
      limits = { minRadius: next.minRadius, maxRadius: next.maxRadius };
      clampTargets();
      state.radius = clamp(state.radius, limits.minRadius, limits.maxRadius);
    },
    setFraming({ look: lookTarget, radiusScale, clampFit, immediate }) {
      if (clampFit != null) fitRadius = clampFit;
      if (typeof radiusScale === 'number' && isFinite(radiusScale) && radiusScale > 0) {
        state.tRadius = clamp(state.tRadius * radiusScale, limits.minRadius, limits.maxRadius);
        if (immediate) state.radius = state.tRadius;
      }
      if (lookTarget) {
        tLook.copy(lookTarget);
        if (immediate) look.copy(lookTarget);
      }
      if (typeof invalidate === 'function') invalidate();
    },
    get fitRadius() { return fitRadius; },
    get spherical() { return { theta: state.theta, phi: state.phi, radius: state.radius }; },
    get isDragging() { return interacting; },
    dispose() {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', endPointer);
      element.removeEventListener('pointercancel', endPointer);
      element.removeEventListener('lostpointercapture', endPointer);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('keydown', onKeyDown);
    }
  };
}
