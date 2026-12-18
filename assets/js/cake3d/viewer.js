/* Sweet Atelier 3D — интерактивный просмотрщик торта.
   Модуль загружается динамически только по явному нажатию на эскиз.
   Three.js, WebGL-контекст и тяжёлая геометрия создаются здесь и только здесь. */

import * as THREE from '../../vendor/three/three.module.js';
import { createMaterialLibrary } from './materials.js';
import { createCakeModel } from './cake-builder.js';
import { buildStudioEnvironment, buildStudioLights } from './lighting.js';
import { createCamera, VIEW_PRESETS } from './camera.js';
import { createControls } from './controls.js';
import { getProfile, pickInitialQuality, createPerfMonitor, PROFILES } from './quality.js';
import { diffConfigs } from './configuration.js';
import { fromConstructorState, describeRows, describeConfig } from './adapters/constructor-adapter.js';
import { downloadBlob, renderHighResPng, svgToBlob } from './export.js';
import { buildFallbackHtml, detectWebGL } from './fallback.js';
import { createFocusTrap } from './accessibility.js';
import { createDiagnostics } from './diagnostics.js';

const BG = '#CDBBAE';
const GROUND_Y = -7.2;
const diag = createDiagnostics();
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  open: false,
  initializing: false,
  engineReady: false,
  rebuilding: false,
  exporting: false,
  running: false,
  raf: 0,
  needsRender: false,
  firstFrameDone: false,
  readyResolve: null,
  contextLost: false,
  fallbackActive: false,
  qualityName: null,
  profile: null,
  config: null,
  pendingConfig: null,
  rows: [],
  cut: false,
  svg: '',
  lastActiveAt: 0,
  readyTimer: 0,
  openedAt: 0
};

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let cameraCtl = null;
let model = null;
let materials = null;
let lights = null;
let ground = null;
let env = null;
let perf = null;
let fullTeardown = false;

const shell = {
  root: null,
  frame: null,
  loading: null,
  loadingText: null,
  fallback: null,
  facts: null,
  status: null,
  title: null,
  cutBtn: null,
  exportBtn: null,
  viewBtns: [],
  trap: null,
  resizeObs: null,
  built: false
};

const ICON_CLOSE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_DOWNLOAD = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/></svg>';

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

/* ---------- Разметка ---------- */

function ensureShell() {
  if (shell.built) return;
  fullTeardown = false;
  const el = document.createElement('div');
  el.className = 'cv';
  el.id = 'cakeViewer';
  el.hidden = true;
  el.innerHTML =
    '<div class="cv__bar">' +
      '<div class="cv__brand">' +
        '<span class="cv__brand-name">Sweet Atelier</span>' +
        '<span class="cv__brand-sub">Торт в объёме</span>' +
      '</div>' +
      '<button class="cv__close" type="button" data-cv-close aria-label="Закрыть 3D-просмотр">Закрыть ' + ICON_CLOSE + '</button>' +
    '</div>' +
    '<div class="cv__body">' +
      '<aside class="cv__panel" aria-label="Параметры торта">' +
        '<span class="label">Ваша конфигурация</span>' +
        '<h2 id="cvTitle">Ваш торт</h2>' +
        '<p class="cv__lead">Объёмный эскиз по выбранным параметрам. Поверните торт, чтобы рассмотреть декор со всех сторон, или включите разрез и загляните внутрь.</p>' +
        '<dl class="cv__facts" id="cvFacts"></dl>' +
        '<div class="cv__actions">' +
          '<button class="btn btn--line btn--sm cv__cut" type="button" data-cv-cut aria-pressed="false">' +
            '<span class="cv__cut-icon" aria-hidden="true"></span>Разрез' +
          '</button>' +
          '<button class="btn btn--ink btn--sm" type="button" data-cv-export>' + ICON_DOWNLOAD + 'Скачать PNG</button>' +
        '</div>' +
        '<p class="cv__status" id="cvStatus" role="status" aria-live="polite"></p>' +
        '<p class="cv__note">Эскиз предварительный: кондитер уточнит детали декора перед выпечкой.</p>' +
      '</aside>' +
      '<div class="cv__stage">' +
        '<div class="cv__frame" id="cvFrame">' +
          '<div class="cv__loading" id="cvLoading"><span id="cvLoadingText">Собираем ваш торт…</span></div>' +
          '<div class="cv__fallback" id="cvFallback" hidden></div>' +
        '</div>' +
        '<div class="cv__controls">' +
          '<div class="cv__views" role="group" aria-label="Ракурсы">' +
            '<button type="button" class="cv__view" data-cv-view="overview">Общий вид</button>' +
            '<button type="button" class="cv__view" data-cv-view="top">Сверху</button>' +
            '<button type="button" class="cv__view" data-cv-view="side">Сбоку</button>' +
            '<button type="button" class="cv__view" data-cv-view="close">Крупно</button>' +
          '</div>' +
          '<p class="cv__hint">Потяните, чтобы повернуть · колесо или щипок — приблизить</p>' +
        '</div>' +
      '</div>' +
    '</div>';

  document.body.appendChild(el);
  shell.root = el;
  shell.frame = el.querySelector('#cvFrame');
  shell.loading = el.querySelector('#cvLoading');
  shell.loadingText = el.querySelector('#cvLoadingText');
  shell.fallback = el.querySelector('#cvFallback');
  shell.facts = el.querySelector('#cvFacts');
  shell.status = el.querySelector('#cvStatus');
  shell.title = el.querySelector('#cvTitle');
  shell.cutBtn = el.querySelector('[data-cv-cut]');
  shell.exportBtn = el.querySelector('[data-cv-export]');
  shell.viewBtns = Array.from(el.querySelectorAll('[data-cv-view]'));

  el.addEventListener('click', onShellClick);

  shell.trap = createFocusTrap(el, function () { closeViewer(); });

  if (typeof ResizeObserver === 'function') {
    shell.resizeObs = new ResizeObserver(function () { handleResize(); });
    shell.resizeObs.observe(shell.frame);
  }
  window.addEventListener('resize', handleResize);
  shell.built = true;

  const initialQuality = resolveInitialQuality();
  state.qualityName = initialQuality;
  state.profile = getProfile(initialQuality);
}

function resolveInitialQuality() {
  let forced = null;
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('quality');
    if (q && PROFILES[q]) forced = q;
  } catch (e) { /* нет URLSearchParams — не страшно */ }
  if (forced) return forced;
  return pickInitialQuality({
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory,
    coarsePointer: window.matchMedia && window.matchMedia('(pointer: coarse)').matches,
    viewportWidth: window.innerWidth,
    reducedMotion: reducedMotion,
    saveData: navigator.connection && navigator.connection.saveData
  });
}

/* ---------- Действия интерфейса ---------- */

function onShellClick(e) {
  const closeBtn = e.target.closest('[data-cv-close]');
  if (closeBtn) { closeViewer(); return; }
  const cutBtn = e.target.closest('[data-cv-cut]');
  if (cutBtn) { toggleCut(); return; }
  const exportBtn = e.target.closest('[data-cv-export]');
  if (exportBtn) { exportImage(); return; }
  const viewBtn = e.target.closest('[data-cv-view]');
  if (viewBtn) { setView(viewBtn.getAttribute('data-cv-view')); return; }
  const retryBtn = e.target.closest('[data-cv-retry]');
  if (retryBtn) { retryEngine(); }
}

function setStatus(text) {
  if (shell.status) shell.status.textContent = text || '';
}

function setLoading(text) {
  if (!shell.loading) return;
  if (text) shell.loadingText.textContent = text;
  shell.loading.hidden = false;
}

function syncCutButton() {
  if (!shell.cutBtn) return;
  shell.cutBtn.classList.toggle('is-active', state.cut);
  shell.cutBtn.setAttribute('aria-pressed', state.cut ? 'true' : 'false');
  shell.cutBtn.lastChild.textContent = state.cut ? 'Целый торт' : 'Разрез';
}

function syncViewButtons() {
  const active = cameraCtl ? cameraCtl.activePreset : null;
  shell.viewBtns.forEach(function (btn) {
    const on = btn.getAttribute('data-cv-view') === active;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function toggleCut() {
  if (!model || state.fallbackActive) return;
  state.cut = !state.cut;
  model.setCut(state.cut);
  syncCutButton();
  setStatus(state.cut ? 'Показан разрез: видны бисквитные коржи и начинка.' : '');
  invalidate();
}

function setView(name) {
  if (!cameraCtl || !model || state.fallbackActive) return;
  if (!VIEW_PRESETS[name]) return;
  cameraCtl.setView(name);
  syncViewButtons();
  invalidate();
}

/* ---------- Движок ---------- */

function createRenderer() {
  const profile = state.profile;
  const canvas = document.createElement('canvas');
  canvas.className = 'cv__canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', describeConfig(state.config, window.SweetAtelier));

  let r;
  try {
    r = new THREE.WebGLRenderer({
      canvas,
      antialias: profile.antialias,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });
  } catch (err) {
    // Контекст не создан — холст не попадает в DOM и не копится при повторах.
    throw err;
  }
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);
  const frame = shell.frame;
  if (frame.firstChild) frame.insertBefore(canvas, frame.firstChild);
  else frame.appendChild(canvas);

  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true;
  r.shadowMap.type = shadowTypeFor(profile);
  r.setClearColor(BG, 1);
  return { renderer: r, canvas };
}

function shadowTypeFor(profile) {
  // В Three r187 PCFSoftShadowMap удалён; мягкость даёт радиус PCF-тени.
  if (profile.shadowType === 'basic') return THREE.BasicShadowMap;
  return THREE.PCFShadowMap;
}

function buildSceneParts(config) {
  const profile = state.profile;
  materials = createMaterialLibrary({
    quality: profile,
    maxAnisotropy: renderer.capabilities.getMaxAnisotropy()
  });

  env = buildStudioEnvironment(renderer, profile.envSize);
  scene.environment = env.texture;

  lights = buildStudioLights(profile);
  scene.add(lights.group);

  const groundGeo = new THREE.CircleGeometry(540, 96);
  groundGeo.rotateX(-Math.PI / 2);
  ground = new THREE.Mesh(groundGeo, materials.ground());
  ground.position.y = GROUND_Y;
  ground.receiveShadow = false;
  ground.name = 'studio-ground';
  scene.add(ground);

  model = createCakeModel({
    config: config,
    materials: materials,
    profile: profile,
    onUpdate: invalidate
  });
  scene.add(model.root);

  state.config = config;
  state.cut = false;
  if (shell.cutBtn) {
    shell.cutBtn.classList.remove('is-active');
    shell.cutBtn.setAttribute('aria-pressed', 'false');
    shell.cutBtn.lastChild.textContent = 'Разрез';
  }
}

function disposeSceneParts() {
  if (model && scene) {
    scene.remove(model.root);
    model.dispose();
  }
  model = null;
  if (lights && scene) {
    scene.remove(lights.group);
    lights.dispose();
  }
  lights = null;
  if (ground && scene) {
    scene.remove(ground);
    ground.geometry.dispose();
  }
  ground = null;
  if (materials) materials.dispose();
  materials = null;
  // Окружение строится под размер конкретного профиля качества, поэтому
  // при любой пересборке сцены старое окружение освобождается.
  if (env) {
    if (scene) scene.environment = null;
    if (env.target) env.target.dispose();
    if (env.texture) env.texture.dispose();
    env = null;
  }
}

function initEngine(config) {
  state.config = config;
  const created = createRenderer();
  renderer = created.renderer;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.environmentIntensity = 0.36;

  camera = new THREE.PerspectiveCamera(30, 1, 0.5, 420);

  buildSceneParts(config);

  controls = createControls({
    element: renderer.domElement,
    camera: camera,
    invalidate: invalidate,
    reducedMotion: reducedMotion,
    onInteract: function () {
      if (cameraCtl) cameraCtl.handleInteraction();
      syncViewButtons();
    }
  });

  cameraCtl = createCamera(camera, controls, { reducedMotion: reducedMotion });

  perf = createPerfMonitor({
    windowMs: state.profile.name === 'low' ? 2200 : 1500,
    minFrames: 24,
    cooldownMs: 5000
  });

  resizeRenderer(true);
  state.engineReady = true;
  state.firstFrameDone = false;
}

function resizeRenderer(immediate) {
  if (!renderer || !camera) return;
  const w = Math.max(2, shell.frame.clientWidth || 640);
  const h = Math.max(2, shell.frame.clientHeight || 480);
  renderer.setSize(w, h, false);
  const aspect = w / h;
  if (Math.abs(camera.aspect - aspect) > 1e-5) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  if (model && ground) ground.material.uniforms.rim.value = model.state.frameRadius;
  if (model && cameraCtl) cameraCtl.setFraming(model.state, aspect, Boolean(immediate));
  invalidate();
}

function handleResize() {
  if (!state.open || !state.engineReady || !shell.frame) return;
  resizeRenderer(false);
}

function applyConfig(nextConfig) {
  if (!model) return;
  const changes = diffConfigs(state.config, nextConfig);
  state.config = nextConfig;
  state.cut = false;
  if (model.state.cut) model.setCut(false);
  syncCutButton();
  if (changes.length) {
    model.update(nextConfig, changes);
  }
  // Габариты модели меняются вместе с декором (свечи, топпер) и размером,
  // поэтому кадрирование пересчитываем всегда — пользовательский зум сохраняется.
  resizeRenderer(false);
  const canvas = renderer && renderer.domElement;
  if (canvas) canvas.setAttribute('aria-label', describeConfig(nextConfig, window.SweetAtelier));
  invalidate();
}

function disposeEngine(full) {
  stopLoop();
  if (controls) {
    controls.dispose();
    controls = null;
  }
  cameraCtl = null;
  disposeSceneParts();
  if (scene) {
    scene.environment = null;
    scene = null;
  }
  if (renderer) {
    const canvas = renderer.domElement;
    canvas.removeEventListener('webglcontextlost', onContextLost, false);
    canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
    try { renderer.dispose(); } catch (e) { /* контекст уже потерян */ }
    if (full) {
      try {
        // На уже потерянном контексте forceContextLoss() пишет предупреждение в консоль
        // и ничего не освобождает — такой контекст браузер уже забрал.
        const gl = renderer.getContext();
        if (gl && !gl.isContextLost()) renderer.forceContextLoss();
      } catch (e) { /* необязательно */ }
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }
  renderer = null;
  camera = null;
  perf = null;
  state.engineReady = false;
}

/* ---------- Рендер-цикл ---------- */

function invalidate() {
  state.needsRender = true;
  if (state.open && !state.running && !state.contextLost && !state.fallbackActive && !state.rebuilding) {
    startLoop();
  }
}

function startLoop() {
  if (state.running || !state.open) return;
  if (document.hidden) return;
  state.running = true;
  state.raf = window.requestAnimationFrame(frame);
}

function stopLoop() {
  state.running = false;
  if (state.raf) window.cancelAnimationFrame(state.raf);
  state.raf = 0;
}

function frame(now) {
  if (!state.running) return;
  if (!state.open) {
    // Сюда попадаем, только если кадр был запланирован до закрытия: закрытый
    // просмотрщик не должен рендерить или крутить цикл.
    diag.data.framesWhileClosed += 1;
    state.raf = 0;
    state.running = false;
    return;
  }
  if (document.hidden) {
    state.raf = 0;
    state.running = false;
    return;
  }
  state.raf = window.requestAnimationFrame(frame);
  if (!state.engineReady || state.rebuilding || state.contextLost || state.fallbackActive) return;
  if (!renderer || !scene || !camera || !controls) return;

  const active = controls.update(now);
  if (active || state.needsRender) {
    renderer.render(scene, camera);
    state.needsRender = false;
    diag.data.framesTotal += 1;

    if (!state.firstFrameDone) {
      state.firstFrameDone = true;
      markReady(now);
    }

    if (active && perf) {
      if (!state.lastActiveAt || now - state.lastActiveAt > 160) perf.begin(now);
      state.lastActiveAt = now;
      const measured = perf.frame(now);
      if (measured) {
        const sample = Math.round(measured * 10) / 10;
        diag.data.fpsSamples.push(sample);
        if (diag.data.fpsSamples.length > 12) diag.data.fpsSamples.shift();
        const lower = perf.evaluate(now, state.qualityName);
        if (lower) scheduleQuality(lower);
      }
    } else if (!active) {
      state.lastActiveAt = 0;
    }
  }
}

function markReady(now) {
  if (state.readyTimer) { window.clearTimeout(state.readyTimer); state.readyTimer = 0; }
  if (shell.loading) shell.loading.hidden = true;
  setStatus('');
  const elapsed = Math.max(0, Math.round(performance.now() - state.openedAt));
  diag.data.firstFrameMs = elapsed;
  diag.data.openMs.push(elapsed);
  if (diag.data.openMs.length > 20) diag.data.openMs.shift();
  diag.data.quality = state.qualityName;
  const resolve = state.readyResolve;
  state.readyResolve = null;
  if (resolve) resolve(true);
}

function scheduleQuality(name) {
  if (state.rebuilding || !name || name === state.qualityName) return;
  state.rebuilding = true;
  diag.data.qualityChanges.push({ from: state.qualityName, to: name, at: Date.now() });
  window.setTimeout(function () {
    if (state.fallbackActive || state.contextLost || !renderer) { state.rebuilding = false; return; }
    try {
      applyQuality(name);
    } catch (err) {
      diag.recordError('quality', err);
    }
    state.rebuilding = false;
    state.lastActiveAt = 0;
    if (perf) perf.begin(performance.now());
    invalidate();
  }, 0);
}

function applyQuality(name) {
  if (!PROFILES[name] || !renderer) return false;
  state.qualityName = name;
  state.profile = getProfile(name);
  diag.data.quality = name;
  // Полная пересборка частей сцены: старые геометрии, материалы, теневые карты
  // и окружение освобождаются, модель собирается из того же конфига.
  disposeSceneParts();
  renderer.shadowMap.type = shadowTypeFor(state.profile);
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.profile.pixelRatio));
  buildSceneParts(state.config);
  state.cut = false;
  syncCutButton();
  syncViewButtons();
  resizeRenderer(true);
  return true;
}

function setQuality(name) {
  if (!state.open || state.fallbackActive || !state.engineReady || state.contextLost) return false;
  if (!PROFILES[name] || name === state.qualityName) return false;
  const ok = applyQuality(name);
  if (ok) invalidate();
  return ok;
}

function updateDiagnosticsCache() {
  diag.data.quality = state.qualityName;
  diag.data.viewerOpen = state.open;
  diag.data.running = state.running;
  diag.data.engineReady = state.engineReady;
  diag.data.contextLost = state.contextLost;
  diag.data.fallback = state.fallbackActive;
  diag.data.cut = state.cut;
  diag.data.fullTeardown = fullTeardown;
  diag.data.cache = {
    textures: materials ? materials.textureCount : 0,
    materials: materials ? materials.materialCount : 0,
    geometries: 0
  };
  if (renderer) {
    diag.data.renderer = {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio()
    };
  } else {
    diag.data.renderer = null;
  }
}

/* ---------- Контекст WebGL ---------- */

function onContextLost(e) {
  e.preventDefault();
  if (state.contextLost) return;
  state.contextLost = true;
  stopLoop();
  diag.data.contextLosses += 1;
  setStatus('Связь с графикой прервалась — восстанавливаем сцену.');
  setLoading('Восстанавливаем сцену…');
  // Старый контекст уже не вернуть: удаления на потерянном контексте безопасны,
  // поэтому сразу пересобираем сцену на новом холсте, не дожидаясь браузера.
  window.setTimeout(recoverEngine, 30);
}

function onContextRestored() {
  state.contextLost = false;
  if (!state.rebuilding) recoverEngine();
}

function recoverEngine() {
  if (state.rebuilding || !state.open) return;
  state.rebuilding = true;
  // Старый контекст освобождаем полностью: иначе после серии потерь
  // браузер упрётся в лимит одновременно живых WebGL-контекстов.
  disposeEngine(true);
  state.contextLost = false;
  window.setTimeout(function () {
    try {
      if (!state.open) {
        state.rebuilding = false;
        return;
      }
      if (!detectWebGL().ok) throw new Error('WebGL context is unavailable');
      initEngine(state.config || state.pendingConfig || fromConstructorState({}, window.SweetAtelier));
      diag.data.contextRestores += 1;
      state.rebuilding = false;
      setStatus('');
      syncCutButton();
      syncViewButtons();
      startLoop();
      invalidate();
    } catch (err) {
      state.rebuilding = false;
      diag.recordError('webgl-recover', err);
      showFallback('Не удалось восстановить 3D-сцену', 'Перезагрузите страницу или откройте эскиз ещё раз. Конструктор и стоимость сохранены.');
    }
  }, 60);
}

/* ---------- Fallback ---------- */

function showFallback(title, text, withRetry) {
  stopLoop();
  state.fallbackActive = true;
  if (shell.loading) shell.loading.hidden = true;
  shell.fallback.hidden = false;
  shell.fallback.innerHTML = buildFallbackHtml({
    svg: state.svg,
    title: title || '3D-эскиз сейчас недоступен',
    text: text || 'Показываем плоский эскиз вашего торта. Все параметры и стоимость сохранены — конструктор работает как обычно.',
    retry: withRetry !== false
  });
  if (shell.cutBtn) shell.cutBtn.disabled = true;
  syncCutButton();
  const resolve = state.readyResolve;
  state.readyResolve = null;
  if (resolve) resolve(false);
}

function hideFallback() {
  state.fallbackActive = false;
  if (shell.fallback) {
    shell.fallback.hidden = true;
    shell.fallback.innerHTML = '';
  }
  if (shell.cutBtn) shell.cutBtn.disabled = false;
}

function retryEngine() {
  if (!state.open) return;
  hideFallback();
  setLoading('Собираем ваш торт…');
  if (state.engineReady) {
    state.firstFrameDone = false;
    state.needsRender = true;
    startLoop();
    return;
  }
  window.setTimeout(function () {
    try {
      if (!detectWebGL().ok) throw new Error('no webgl');
      initEngine(state.config || state.pendingConfig);
      startLoop();
    } catch (err) {
      diag.recordError('retry', err);
      showFallback('3D-эскиз всё ещё недоступен', 'Попробуйте другое устройство или браузер. Плоский эскиз и все параметры остаются на месте.');
    }
  }, 40);
}

/* ---------- Открытие / закрытие ---------- */

function fillPanel(config) {
  const sa = window.SweetAtelier;
  const rows = describeRows(config, sa);
  state.rows = rows;
  shell.facts.innerHTML = rows.map(function (row) {
    return '<div class="cv__fact"><dt>' + esc(row.label) + '</dt><dd>' + esc(row.value) + '</dd></div>';
  }).join('');
  const tiers = config.tiers && config.tiers.length > 1 ? 'Двухъярусный торт' : 'Торт';
  shell.title.textContent = tiers + ' ' + sizeLabel(config, sa);
}

function sizeLabel(config, sa) {
  if (sa && typeof sa.getOption === 'function') {
    const option = sa.getOption('sizes', config.sizeId);
    if (option && option.label) return option.label.toLowerCase();
  }
  return config.sizeId + ' кг';
}

function paintNextFrame() {
  return new Promise(function (resolve) {
    window.requestAnimationFrame(function () {
      window.setTimeout(resolve, 0);
    });
  });
}

function snapshotSvg(trigger) {
  if (!trigger) return '';
  const svg = trigger.querySelector ? trigger.querySelector('svg') : null;
  return svg ? svg.outerHTML : '';
}

export async function openViewer(options) {
  const opts = options || {};
  ensureShell();
  state.openedAt = performance.now();
  diag.data.cycles += 1;
  diag.data.quality = state.qualityName;
  const sa = opts.sa || window.SweetAtelier;
  const config = fromConstructorState(opts.state || {}, sa);
  const svg = opts.svg != null ? opts.svg : snapshotSvg(opts.trigger);
  state.svg = svg || '';
  state.pendingConfig = config;
  state.open = true;
  state.rows = [];
  fillPanel(config);
  diag.data.viewerOpen = true;

  shell.root.hidden = false;
  document.body.classList.add('modal-open');
  shell.trap.activate(shell.root.querySelector('[data-cv-close]'));
  setStatus('');
  hideFallback();
  setLoading('Собираем ваш торт…');
  if (shell.loading) shell.loading.hidden = false;

  const ready = new Promise(function (resolve) { state.readyResolve = resolve; });
  state.readyTimer = window.setTimeout(function () {
    if (state.readyResolve) {
      const resolve = state.readyResolve;
      state.readyResolve = null;
      resolve(false);
    }
  }, 30000);

  await paintNextFrame();
  if (!state.open) return ready;

  try {
    if (!detectWebGL().ok) {
      showFallback(
        '3D-эскиз недоступен на этом устройстве',
        'Браузер не поддерживает WebGL или он отключён. Показываем плоский эскиз вашего торта — параметры и стоимость сохранены.'
      );
      return ready;
    }

    if (state.engineReady) {
      applyConfig(config);
    } else {
      initEngine(config);
    }
    state.pendingConfig = config;

    syncCutButton();
    syncViewButtons();

    // Пересчёт размеров после показа модального окна
    resizeRenderer(true);
    state.firstFrameDone = false;
    startLoop();
    invalidate();
  } catch (err) {
    state.initializing = false;
    diag.recordError('open', err);
    try { disposeEngine(false); } catch (e) { /* игнорируем */ }
    showFallback(
      'Не удалось собрать 3D-эскиз',
      'Показываем плоский эскиз вашего торта. Попробуйте открыть просмотр ещё раз или выберите другое устройство.'
    );
  }
  return ready;
}

export function closeViewer() {
  if (!state.open) return;
  state.open = false;
  stopLoop();
  diag.data.viewerOpen = false;
  if (state.readyTimer) { window.clearTimeout(state.readyTimer); state.readyTimer = 0; }
  if (state.readyResolve) {
    const resolve = state.readyResolve;
    state.readyResolve = null;
    resolve(false);
  }
  if (shell.root) shell.root.hidden = true;
  document.body.classList.remove('modal-open');
  if (shell.trap) shell.trap.deactivate();
  setStatus('');
  if (shell.loading) shell.loading.hidden = true;
  // открытие следующего раза всегда начинается с целого торта
  state.cut = false;
  if (model && model.state.cut) model.setCut(false);
  syncCutButton();
  updateDiagnosticsCache();
}

/* ---------- Экспорт ---------- */

function exportFilename(ext) {
  const cfg = state.config || state.pendingConfig || {};
  const size = String(cfg.sizeId || 'cake').replace('.', '-');
  const stamp = new Date().toISOString().slice(0, 10);
  return 'sweet-atelier-' + size + 'kg-' + stamp + '.' + ext;
}

async function exportImage() {
  if (state.exporting) return;
  if (state.fallbackActive || !renderer || !model) {
    // В fallback отдаём векторный эскиз
    try {
      if (state.svg) {
        const host = document.createElement('div');
        host.innerHTML = state.svg;
        const blob = svgToBlob(host.firstElementChild);
        if (blob) {
          downloadBlob(blob, exportFilename('svg'));
          setStatus('Эскиз сохранён в SVG.');
        }
      }
    } catch (err) {
      diag.recordError('export-svg', err);
      setStatus('Не удалось сохранить файл.');
    }
    diag.data.exports += 1;
    return;
  }
  if (state.contextLost) return;

  state.exporting = true;
  const wasRunning = state.running;
  stopLoop();
  shell.exportBtn.disabled = true;
  setStatus('Готовим изображение…');
  try {
    // Дожидаемся завершения отложенной надписи, если она ещё рисуется
    await new Promise(function (resolve) { window.setTimeout(resolve, 30); });
    const blob = await renderHighResPng(renderer, scene, camera, 1800);
    downloadBlob(blob, exportFilename('png'));
    diag.data.exports += 1;
    setStatus('PNG сохранён: 1800 px по длинной стороне.');
  } catch (err) {
    diag.recordError('export', err);
    setStatus('Не удалось сохранить PNG. Попробуйте ещё раз.');
  } finally {
    state.exporting = false;
    shell.exportBtn.disabled = false;
    // Возвращаем корректный размер после экспорта
    resizeRenderer(false);
    if (state.open && !state.contextLost && !state.fallbackActive) {
      state.needsRender = true;
      if (wasRunning || !state.running) startLoop();
    }
  }
}

/* ---------- Видимость и выгрузка ---------- */

function onVisibilityChange() {
  if (!state.open || state.fallbackActive || state.contextLost) return;
  if (document.hidden) {
    stopLoop();
  } else if (state.engineReady) {
    invalidate();
  }
  if (document.hidden) diag.data.framesWhileClosed = diag.data.framesWhileClosed || 0;
}

function teardownAll() {
  state.open = false;
  stopLoop();
  state.readyResolve = null;
  if (shell.trap) shell.trap.deactivate();
  if (shell.root && shell.root.parentNode) shell.root.parentNode.removeChild(shell.root);
  shell.root = null;
  shell.frame = null;
  shell.built = false;
  document.body.classList.remove('modal-open');
  if (shell.resizeObs) { shell.resizeObs.disconnect(); shell.resizeObs = null; }
  window.removeEventListener('resize', handleResize);
  fullTeardown = true;
  disposeEngine(true);
  diag.data.viewerOpen = false;
}

document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', function () {
  if (shell.built) teardownAll();
});

/* ---------- Публичный API и диагностика ---------- */

export function getDiagnostics() {
  updateDiagnosticsCache();
  return diag.snapshot({
    viewerOpen: state.open,
    quality: state.qualityName,
    running: state.running,
    engineReady: state.engineReady,
    contextLost: state.contextLost,
    fallback: state.fallbackActive,
    cut: state.cut,
    framesWhileClosed: diag.data.framesWhileClosed,
    staticFramesWhileOpen: state.needsRender ? 0 : 1,
    reducedMotion: reducedMotion,
    fullTeardown: fullTeardown
  });
}

export function getState() {
  return {
    open: state.open,
    cut: state.cut,
    quality: state.qualityName,
    camera: controls ? controls.spherical : null,
    model: model ? model.state : null,
    config: state.config
  };
}

export function disposeViewer() {
  teardownAll();
}

if (typeof window !== 'undefined') {
  window.SweetAtelier3D = {
    open: openViewer,
    close: closeViewer,
    diagnostics: getDiagnostics,
    getState: getState,
    dispose: disposeViewer,
    // Переключение профиля качества используется адаптивным монитором и тестами.
    setQuality: setQuality,
    // Доступ к сцене для автотестов и отладки; в интерфейсе не используется.
    getEngine() {
      return {
        get renderer() { return renderer; },
        get scene() { return scene; },
        get camera() { return camera; },
        get model() { return model; },
        get materials() { return materials; },
        get controls() { return controls; }
      };
    }
  };
}

void diag;
