/* Общие помощники e2e-тестов: локальный статический сервер, запуск Chromium
   с программным WebGL (SwiftShader), сбор ошибок страницы, ожидания и ввод. */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const ARTIFACTS = path.join(ROOT, 'tests', 'e2e', '.artifacts');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8'
};

/* Статический сервер репозитория на свободном порту (аналог GitHub Pages). */
export async function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(ROOT, '.' + rel);
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const stat = await fsp.stat(file).catch(() => null);
      if (!stat || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err && err.message || err));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  return {
    url: 'http://127.0.0.1:' + port,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

/* Ищет установленный Chromium: переменная окружения, путь Playwright, затем
   кэш браузеров (в этой среде ревизия Playwright может отличаться от скачанной). */
export function resolveChromiumExecutable() {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (envPath && fs.existsSync(envPath)) return envPath;
  const candidates = [];
  try {
    const defaultPath = chromium.executablePath();
    if (defaultPath) candidates.push(defaultPath);
  } catch (e) { /* путь может быть не определён */ }

  const caches = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'), path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright')]
    .filter(Boolean);
  for (const cache of caches) {
    let entries = [];
    try { entries = fs.readdirSync(cache); } catch (e) { continue; }
    const dirs = entries.filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10));
    for (const dir of dirs) {
      const base = path.join(cache, dir);
      candidates.push(
        path.join(base, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(base, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(base, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        path.join(base, 'chrome-linux64', 'chrome'),
        path.join(base, 'chrome-linux', 'chrome'),
        path.join(base, 'chrome-win64', 'chrome.exe'),
        path.join(base, 'chrome-win', 'chrome.exe')
      );
    }
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Не найден исполняемый файл Chromium. Установите браузер (`npx playwright install chromium`) ' +
    'или задайте PLAYWRIGHT_CHROMIUM_EXECUTABLE.');
}

export const WEBGL_ARGS = ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];

export async function launchBrowser(options = {}) {
  const args = options.args || WEBGL_ARGS;
  return chromium.launch({
    executablePath: resolveChromiumExecutable(),
    headless: options.headless !== false,
    args,
    timeout: 120000
  });
}

export async function ensureArtifactsDir() {
  await fsp.mkdir(ARTIFACTS, { recursive: true });
}

export async function saveShot(page, name, options = {}) {
  await ensureArtifactsDir();
  const file = path.join(ARTIFACTS, name + '.png');
  await page.screenshot({ path: file, ...options });
  return file;
}

/* Ошибки страницы: только console.error, необработанные исключения и упавшие
   запросы. Предупреждения драйвера SwiftShader (GPU stall из-за ReadPixels)
   не считаем ошибками приложения. */
export function collectErrors(page, options = {}) {
  const errors = [];
  const ignore = options.ignore || [];
  const push = (text) => { if (!ignore.some((re) => re.test(text))) errors.push(text); };
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    push('console.error: ' + text);
  });
  page.on('pageerror', (err) => {
    push('pageerror: ' + (err && (err.stack || err.message) || err));
  });
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    const text = (failure && failure.errorText) || '';
    if (/ERR_ABORTED/.test(text)) return;
    if (/\.(woff2?|ttf|otf)(\?|$)/.test(req.url()) && options.allowFontFailure) return;
    push('requestfailed: ' + req.url() + ' — ' + text);
  });
  return errors;
}

/* Ожидание готовности 3D-сцены: загрузчик скрыт, движок собрал сцену,
   отрисован хотя бы один кадр. */
export async function waitForViewerReady(page, timeout = 150000) {
  await page.waitForFunction(() => {
    const api = window.SweetAtelier3D;
    const root = document.getElementById('cakeViewer');
    if (!api || !root || root.hidden) return false;
    const d = api.diagnostics();
    if (d.fallback) return document.getElementById('cvFallback') && !document.getElementById('cvFallback').hidden;
    const loading = document.getElementById('cvLoading');
    return d.engineReady && d.framesTotal > 0 && loading && loading.hidden;
  }, null, { timeout });
  return page.evaluate(() => window.SweetAtelier3D.diagnostics());
}

export async function waitForFrameIncrease(page, previousFrames, extra = 1, timeout = 60000) {
  await page.waitForFunction(([prev, add]) => {
    const api = window.SweetAtelier3D;
    return api && api.diagnostics().framesTotal >= prev + add;
  }, [previousFrames, extra], { timeout });
}

export function wrapAngle(a) {
  let x = a % (Math.PI * 2);
  if (x > Math.PI) x -= Math.PI * 2;
  if (x < -Math.PI) x += Math.PI * 2;
  return x;
}

export function angleDiff(a, b) {
  return Math.abs(wrapAngle(a - b));
}

/* Ждём, пока камера перестанет двигаться (переход 700 мс + затухание).
   Держим окно покоя с запасом: на программном рендере кадры редкие. */
export async function waitForCameraSettled(page, epsilon = 0.015, timeout = 45000, stableMs = 900) {
  await page.waitForFunction(([eps, hold]) => {
    const api = window.SweetAtelier3D;
    if (!api) return false;
    const s = api.getState();
    if (!s.camera) return false;
    const w = window.__cameraSettle || (window.__cameraSettle = { theta: s.camera.theta, phi: s.camera.phi, radius: s.camera.radius, at: performance.now() });
    const moved = Math.abs(w.theta - s.camera.theta) > eps || Math.abs(w.phi - s.camera.phi) > eps ||
      Math.abs(w.radius - s.camera.radius) > Math.max(0.05, eps * 2);
    if (moved) {
      w.theta = s.camera.theta; w.phi = s.camera.phi; w.radius = s.camera.radius; w.at = performance.now();
      window.__cameraSettle = w;
      return false;
    }
    return performance.now() - w.at > hold;
  }, [epsilon, stableMs], { timeout, polling: 100 });
}

export async function resetCameraSettle(page) {
  await page.evaluate(() => { window.__cameraSettle = null; });
}

/* Ждём достижения конкретного положения камеры (для пресетов и клавиатуры). */
export async function waitForCameraNear(page, expected, options = {}) {
  const thetaTol = options.thetaTol == null ? 0.03 : options.thetaTol;
  const phiTol = options.phiTol == null ? 0.03 : options.phiTol;
  const radiusTol = options.radiusTol == null ? 1.5 : options.radiusTol;
  await page.waitForFunction(({ exp, tt, pt, rt }) => {
    const api = window.SweetAtelier3D;
    if (!api) return false;
    const s = api.getState();
    if (!s.camera) return false;
    const wrap = (a) => {
      let x = a % (Math.PI * 2);
      if (x > Math.PI) x -= Math.PI * 2;
      if (x < -Math.PI) x += Math.PI * 2;
      return x;
    };
    if (exp.theta != null && Math.abs(wrap(s.camera.theta - exp.theta)) > tt) return false;
    if (exp.phi != null && Math.abs(s.camera.phi - exp.phi) > pt) return false;
    if (exp.radius != null && Math.abs(s.camera.radius - exp.radius) > rt) return false;
    return true;
  }, { exp: expected, tt: thetaTol, pt: phiTol, rt: radiusTol }, { timeout: options.timeout || 45000, polling: 100 });
}

export async function chooseOption(page, group, id) {
  const loc = page.locator(`.option-card[data-select-group="${group}"][data-id="${id}"]`);
  await loc.click();
  await page.waitForFunction(([g, i]) => {
    const el = document.querySelector(`.option-card[data-select-group="${g}"][data-id="${i}"]`);
    return el && el.getAttribute('aria-checked') === 'true';
  }, [group, id], { timeout: 5000 });
}

export async function nextStep(page, expectedStep) {
  await page.locator('#navRight [data-action="next"]').click();
  await page.waitForFunction((step) => {
    const el = document.getElementById('progressStep');
    return el && el.textContent.indexOf('Шаг ' + step + ' из 7') !== -1;
  }, expectedStep, { timeout: 5000 });
}

/* Полный проход конструктора реальными кликами.
   selection: { sizeId, spongeId, fillingId, exteriorId, additions: [], inscriptionText } */
export async function completeConstructor(page, selection) {
  const sel = selection || {};
  await chooseOption(page, 'sizes', sel.sizeId || '1');
  await nextStep(page, 2);
  await chooseOption(page, 'sponges', sel.spongeId || 'vanilla');
  await nextStep(page, 3);
  await chooseOption(page, 'fillings', sel.fillingId || 'strawberry');
  await nextStep(page, 4);
  await chooseOption(page, 'exteriors', sel.exteriorId || 'minimal');
  await nextStep(page, 5);
  for (const id of (sel.additions || [])) {
    await chooseOption(page, 'additions', id);
  }
  if (sel.inscriptionText) {
    const input = page.locator('#inscriptionText');
    await input.waitFor({ state: 'visible', timeout: 5000 });
    await input.fill(sel.inscriptionText);
  }
  await nextStep(page, 6);
  await page.locator('#stepContent [data-quick-date]').first().click();
  await nextStep(page, 7);
  await page.locator('#stepContent .result-preview .cake-3d-trigger').waitFor({ state: 'visible', timeout: 5000 });
}

export async function canvasBox(page) {
  const box = await page.locator('#cakeViewer canvas.cv__canvas').boundingBox();
  if (!box || box.width < 50 || box.height < 50) throw new Error('Холст 3D не найден или слишком мал: ' + JSON.stringify(box));
  return box;
}

export async function mouseDrag(page, dx, dy, steps = 8) {
  const box = await canvasBox(page);
  const x0 = box.x + box.width * 0.5;
  const y0 = box.y + box.height * 0.5;
  await resetCameraSettle(page);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + (dx * i) / steps, y0 + (dy * i) / steps);
  }
  await page.mouse.up();
}

export async function mouseWheel(page, deltaY) {
  const box = await canvasBox(page);
  await resetCameraSettle(page);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.wheel(0, deltaY);
}

/* Настоящие touch-события через CDP (как на телефоне) */
export async function touchDrag(cdp, x0, y0, x1, y1, steps = 10) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, id: 1 }]
    });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function touchPinch(cdp, cx, cy, fromDist, toDist, steps = 10) {
  const p1 = { x: cx - fromDist / 2, y: cy, id: 1 };
  const p2 = { x: cx + fromDist / 2, y: cy, id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p1, p2] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const d = fromDist + (toDist - fromDist) * t;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }]
    });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function clickAndDownload(page, selector, timeout = 90000) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout }),
    page.locator(selector).click()
  ]);
  const suggested = download.suggestedFilename();
  const file = await download.path();
  const buffer = await fsp.readFile(file);
  return { suggested, file, buffer };
}

/* Размеры PNG из заголовка IHDR */
export function pngSize(buffer) {
  if (buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

export async function openViaApi(page, state, options = {}) {
  return page.evaluate(async ({ state: s, timeout }) => {
    const api = window.SweetAtelier3D;
    if (!api) return { ok: false, reason: 'no-api' };
    const svgEl = document.querySelector('#summaryPreview svg');
    const result = await Promise.race([
      api.open({ state: s, sa: window.SweetAtelier, svg: svgEl ? svgEl.outerHTML : '' }),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), timeout || 40000))
    ]);
    return { ok: result === true, result };
  }, { state, timeout: options.timeout || 40000 });
}
