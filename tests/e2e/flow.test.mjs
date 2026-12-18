/* Основной сценарий: конструктор → 3D-просмотрщик → управление → разрез →
   экспорт → закрытие/повторное открытие → потеря WebGL-контекста → качество. */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, launchBrowser, collectErrors, saveShot,
  waitForViewerReady, waitForFrameIncrease, waitForCameraSettled, waitForCameraNear, resetCameraSettle,
  angleDiff, completeConstructor, mouseDrag, mouseWheel, clickAndDownload, pngSize
} from './helpers.mjs';

const DEFAULT_THETA = 0.42;
const DEFAULT_PHI = 1.07;
const VIEWS = { top: 0.22, side: 1.44, close: 1.02, overview: 1.07 };

async function state(page) {
  return page.evaluate(() => window.SweetAtelier3D.getState());
}
async function diag(page) {
  return page.evaluate(() => window.SweetAtelier3D.diagnostics());
}

test('конструктор → 3D: полный пользовательский сценарий', async (t) => {
  const server = await startServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    const errors = collectErrors(page);
    const requests = [];
    page.on('request', (req) => requests.push(req.url()));

    await page.goto(server.url + '/constructor.html?quality=standard', { waitUntil: 'load' });

    await t.test('до клика 3D-движок не загружается', async () => {
      const info = await page.evaluate(() => ({
        api: typeof window.SweetAtelier3D,
        canvases: document.querySelectorAll('canvas').length,
        three: typeof window.THREE,
        svg: !!document.querySelector('#summaryPreview svg'),
        trigger: (document.querySelector('#summaryPreview .cake-3d-trigger') || {}).textContent || ''
      }));
      assert.equal(info.api, 'undefined');
      assert.equal(info.canvases, 0, 'на странице нет WebGL-холста до открытия');
      assert.equal(info.three, 'undefined');
      assert.equal(info.svg, true, 'лёгкий SVG-эскиз на месте');
      assert.match(info.trigger, /Смотреть в 3D/);
      assert.equal(requests.some((u) => /cake3d\/viewer\.js|vendor\/three/.test(u)), false, 'модули 3D не запрашивались');
    });

    await t.test('все 7 шагов конструктора проходятся реальными кликами', async () => {
      await completeConstructor(page, {
        sizeId: '3',
        spongeId: 'chocolate',
        fillingId: 'chocolate-caramel',
        exteriorId: 'berries',
        additions: ['candles', 'topper', 'decor', 'inscription'],
        inscriptionText: 'С днём рождения!'
      });
      const summary = await page.locator('#summaryList').innerText();
      assert.match(summary, /3 кг/);
      assert.match(summary, /Шоколад/);
      assert.match(summary, /Ягоды|С ягодами|berries/i);
      const resultText = await page.locator('#stepContent').innerText();
      assert.match(resultText, /С днём рождения!/);
      assert.match(resultText, /Свечи/);
      assert.match(resultText, /Топпер/);
      // До открытия просмотрщика 3D так и не загрузился
      assert.equal(await page.evaluate(() => typeof window.SweetAtelier3D), 'undefined');
      assert.equal(requests.some((u) => /cake3d\/viewer\.js|vendor\/three/.test(u)), false);
      assert.equal(await page.locator('#summaryPreview .cake-3d-trigger').count(), 1, 'эскиз в панели итога кликабелен');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      await saveShot(page, 'desktop-constructor');
    });

    await t.test('клик по эскизу открывает 3D-модель по выбранным параметрам', async () => {
      await page.locator('#stepContent .result-preview .cake-3d-trigger').click();
      const d = await waitForViewerReady(page);
      assert.equal(d.fallback, false);
      assert.equal(d.engineReady, true);
      assert.equal(d.viewerOpen, true);
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      assert.ok(d.firstFrameMs > 0);
      assert.ok(requests.some((u) => /cake3d\/viewer\.js/.test(u)), 'модуль просмотрщика загружен динамически');
      assert.ok(requests.some((u) => /vendor\/three/.test(u)));

      const s = await state(page);
      assert.equal(s.open, true);
      assert.equal(s.cut, false);
      assert.equal(s.config.sizeId, '3');
      assert.equal(s.config.exterior, 'berries');
      assert.equal(s.config.candles, true);
      assert.equal(s.config.inscription.enabled, true);
      assert.equal(s.config.inscription.text, 'С днём рождения!');
      assert.equal(s.model.tiers.length, 2, 'двухъярусная геометрия');
      assert.ok(s.model.tiers[0].radius > s.model.tiers[1].radius, 'нижний ярус шире верхнего');
      assert.ok(s.model.tiers[1].baseY > s.model.tiers[0].baseY + s.model.tiers[0].height, 'верхний ярус стоит над нижним');
      assert.ok(s.camera && Number.isFinite(s.camera.radius));

      assert.ok(d.renderer, 'renderer.info доступен');
      assert.ok(d.renderer.calls > 0, 'есть draw calls');
      assert.ok(d.renderer.triangles > 5000, 'реальная геометрия, треугольников: ' + d.renderer.triangles);
      assert.ok(d.renderer.geometries > 0 && d.renderer.textures > 0);
      assert.ok(d.cache.textures > 0 && d.cache.materials > 0);

      const dom = await page.evaluate(() => {
        const root = document.getElementById('cakeViewer');
        const canvas = root.querySelector('canvas.cv__canvas');
        const frame = document.getElementById('cvFrame');
        const engine = window.SweetAtelier3D.getEngine();
        const rootModel = engine.model.root;
        return {
          hidden: root.hidden,
          modal: document.body.classList.contains('modal-open'),
          canvases: root.querySelectorAll('canvas').length,
          canvasW: canvas ? canvas.clientWidth : 0,
          canvasH: canvas ? canvas.clientHeight : 0,
          frameW: frame.clientWidth,
          frameH: frame.clientHeight,
          title: document.getElementById('cvTitle').textContent,
          facts: document.getElementById('cvFacts').innerText,
          inscription: !!rootModel.getObjectByName('inscription'),
          cutCaps: rootModel.getObjectByName('cut-cap') ? true : rootModel.getObjectByName('cut-caps') ? true : undefined
        };
      });
      assert.equal(dom.hidden, false);
      assert.equal(dom.modal, true);
      assert.equal(dom.canvases, 1);
      assert.ok(Math.abs(dom.canvasW - dom.frameW) <= 1 && Math.abs(dom.canvasH - dom.frameH) <= 1, 'холст заполняет сцену');
      assert.ok(dom.canvasW > 300 && dom.canvasH > 300);
      assert.equal(dom.title, 'Двухъярусный торт 3 кг');
      assert.match(dom.facts, /С днём рождения!/);
      assert.match(dom.facts, /Свечи/);
      assert.match(dom.facts, /Топпер/);
      assert.equal(dom.inscription, true, 'объёмная надпись построена');

      await page.waitForFunction(() => document.activeElement === document.querySelector('#cakeViewer [data-cv-close]'), null, { timeout: 5000 });
      await waitForCameraSettled(page);
      await saveShot(page, 'desktop-viewer');
      await context.storageState();
    });

    await t.test('вращение мышью, колесо и сброс активного ракурса', async () => {
      const before = (await state(page)).camera;
      await mouseDrag(page, 110, 0, 10);
      await waitForCameraSettled(page);
      let s = await state(page);
      assert.ok(angleDiff(s.camera.theta, before.theta) > 0.3, 'горизонтальное перетаскивание вращает модель');
      assert.ok(Math.abs(s.camera.phi - before.phi) < 0.08, 'по вертикали камера не сдвинулась');
      assert.equal(await page.locator('.cv__view.is-active').count(), 0, 'ручное вращение снимает активный пресет');

      const beforeVertical = s.camera;
      await mouseDrag(page, 0, -70, 10);
      await waitForCameraSettled(page);
      s = await state(page);
      assert.ok(s.camera.phi - beforeVertical.phi > 0.15, 'вертикальное перетаскивание меняет наклон, ' + (s.camera.phi - beforeVertical.phi).toFixed(3));

      const beforeWheel = s.camera;
      await mouseWheel(page, -300);
      await waitForCameraSettled(page);
      s = await state(page);
      assert.ok(s.camera.radius < beforeWheel.radius * 0.88, 'колесо приближает: ' + s.camera.radius.toFixed(1) + ' → ' + s.camera.radius.toFixed(1));
      await mouseWheel(page, 500);
      await waitForCameraSettled(page);
      const afterOut = await state(page);
      assert.ok(afterOut.camera.radius > s.camera.radius, 'колесо отдаляет');
      assert.equal(await page.locator('.cv__view.is-active').count(), 0);
    });

    await t.test('пресеты ракурсов и клавиатура', async () => {
      const clickView = async (name, expected, radiusTol) => {
        await page.locator(`[data-cv-view="${name}"]`).click();
        try {
          await waitForCameraNear(page, expected, radiusTol == null ? {} : { radiusTol });
        } catch (err) {
          const s = await state(page);
          const d = await diag(page);
          throw new Error('ракурс "' + name + '" не достиг цели: ' + JSON.stringify({ expected, camera: s.camera, quality: d.quality, changes: d.qualityChanges, active: cameraActive() }));
        }
        return state(page);
      };
      const cameraActive = () => page.locator('.cv__view.is-active').getAttribute('data-cv-view').catch(() => null);

      let s = await clickView('overview', { theta: DEFAULT_THETA, phi: DEFAULT_PHI });
      const fit = s.camera.radius;
      assert.ok(angleDiff(s.camera.theta, DEFAULT_THETA) < 0.03, 'theta=' + s.camera.theta);
      assert.ok(Math.abs(s.camera.phi - DEFAULT_PHI) < 0.03, 'phi=' + s.camera.phi);
      assert.equal(await cameraActive(), 'overview');
      assert.equal(await page.locator('[data-cv-view="overview"]').getAttribute('aria-pressed'), 'true');

      s = await clickView('top', { theta: DEFAULT_THETA - 0.2, phi: VIEWS.top, radius: fit });
      assert.ok(angleDiff(s.camera.theta, DEFAULT_THETA - 0.2) < 0.03, 'сверху — взгляд чуть левее');
      assert.ok(Math.abs(s.camera.phi - VIEWS.top) < 0.03);
      assert.equal(await cameraActive(), 'top');

      s = await clickView('close', { theta: DEFAULT_THETA - 0.16, phi: VIEWS.close, radius: fit * 0.68 }, fit * 0.03);
      assert.ok(Math.abs(s.camera.phi - VIEWS.close) < 0.03);
      assert.ok(Math.abs(s.camera.radius - fit * 0.68) < fit * 0.04, 'крупный план приближает к 0.68 дистанции');
      assert.equal(await cameraActive(), 'close');

      s = await clickView('side', { theta: DEFAULT_THETA, phi: VIEWS.side, radius: fit });
      assert.ok(Math.abs(s.camera.phi - VIEWS.side) < 0.03);
      assert.equal(await cameraActive(), 'side');

      s = await clickView('overview', { theta: DEFAULT_THETA, phi: DEFAULT_PHI, radius: fit }, fit * 0.03);
      assert.ok(Math.abs(s.camera.radius - fit) < fit * 0.03, 'общий вид возвращает исходную дистанцию');

      // Клавиатура: фокус на холсте. Сначала дожидаемся полной остановки камеры,
      // чтобы шаги клавиш считались от точной цели пресета.
      await resetCameraSettle(page);
      await waitForCameraSettled(page, 0.008);
      await page.locator('#cakeViewer canvas.cv__canvas').focus();
      const beforeKey = (await state(page)).camera;
      await page.keyboard.press('ArrowLeft');
      await waitForCameraNear(page, { theta: beforeKey.theta - 0.14, phi: beforeKey.phi });
      s = await state(page);
      assert.ok(angleDiff(s.camera.theta, beforeKey.theta - 0.14) < 0.04, 'ArrowLeft поворачивает на 0.14 рад');
      assert.equal(await page.locator('.cv__view.is-active').count(), 0, 'клавиатура снимает активный пресет');
      const beforeZoom = s.camera;
      await page.keyboard.press('+');
      await waitForCameraNear(page, { theta: beforeZoom.theta, phi: beforeZoom.phi, radius: beforeZoom.radius * 0.9 }, { radiusTol: Math.max(1, beforeZoom.radius * 0.03) });
      s = await state(page);
      assert.ok(s.camera.radius < beforeZoom.radius * 0.94, '«+» приближает');
      const beforeUp = s.camera;
      await page.keyboard.press('ArrowUp');
      await waitForCameraNear(page, { theta: beforeUp.theta, phi: beforeUp.phi - 0.08, radius: beforeUp.radius });
      const afterUp = await state(page);
      assert.ok(afterUp.camera.phi < beforeUp.phi - 0.04, 'ArrowUp поднимает камеру');

      // Возвращаем общий вид для дальнейших проверок
      await clickView('overview', { theta: DEFAULT_THETA, phi: DEFAULT_PHI, radius: fit }, fit * 0.03);
    });

    await t.test('режим разреза показывает внутренние слои', async () => {
      const cutBtn = page.locator('[data-cv-cut]');
      assert.equal(await cutBtn.getAttribute('aria-pressed'), 'false');
      const beforeFrames = (await diag(page)).framesTotal;
      await cutBtn.click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === true, null, { timeout: 5000 });
      await waitForFrameIncrease(page, beforeFrames);
      assert.equal(await cutBtn.getAttribute('aria-pressed'), 'true');
      assert.match(await cutBtn.innerText(), /Целый торт/);
      assert.match(await page.locator('#cvStatus').innerText(), /разрез/i);
      const s = await state(page);
      assert.equal(s.cut, true);
      assert.equal(s.model.cut, true);
      const vis = await page.evaluate(() => {
        const root = window.SweetAtelier3D.getEngine().model.root;
        const effectiveVisible = (obj) => {
          let cur = obj;
          while (cur) { if (!cur.visible) return false; cur = cur.parent; }
          return true;
        };
        const interior = root.getObjectByName('tier-interior');
        const inscription = root.getObjectByName('inscription');
        let tiers = 0;
        root.traverse((o) => { if (o.name === 'tier-interior' && effectiveVisible(o)) tiers += 1; });
        return { interior: interior ? effectiveVisible(interior) : null, tiers, inscription: inscription ? effectiveVisible(inscription) : null };
      });
      assert.ok(vis.tiers >= 2, 'видны внутренности обоих ярусов, штук: ' + vis.tiers);
      assert.equal(vis.inscription, false, 'надпись скрыта в разрезе');
      assert.equal(vis.interior, true);
      await waitForCameraSettled(page);
      await saveShot(page, 'desktop-cut');

      await cutBtn.click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === false, null, { timeout: 5000 });
      assert.equal(await cutBtn.getAttribute('aria-pressed'), 'false');
      assert.match(await cutBtn.innerText(), /^Разрез$/);
      const s2 = await state(page);
      assert.equal(s2.cut, false);
      assert.equal(s2.model.cut, false);
    });

    await t.test('экспорт PNG в высоком разрешении', async () => {
      const dl = await clickAndDownload(page, '[data-cv-export]');
      assert.match(dl.suggested, /^sweet-atelier-3kg-\d{4}-\d{2}-\d{2}\.png$/);
      const size = pngSize(dl.buffer);
      assert.ok(size, 'файл является PNG');
      assert.equal(Math.max(size.width, size.height), 1800, 'длинная сторона 1800 px');
      assert.ok(Math.min(size.width, size.height) > 1000, 'короткая сторона соответствует пропорциям сцены');
      assert.ok(dl.buffer.length > 100000, 'изображение не пустое, байт: ' + dl.buffer.length);
      await page.waitForFunction(() => {
        const d = window.SweetAtelier3D.diagnostics();
        const btn = document.querySelector('[data-cv-export]');
        return d.exports === 1 && btn && !btn.disabled;
      }, null, { timeout: 60000 });
      const status = await page.locator('#cvStatus').innerText();
      assert.match(status, /PNG сохранён: 1800 px/);
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#cakeViewer canvas.cv__canvas');
        const frame = document.getElementById('cvFrame');
        return canvas && Math.abs(canvas.clientWidth - frame.clientWidth) <= 1;
      }, null, { timeout: 10000 });
      const d = await diag(page);
      assert.equal(d.exports, 1);
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
    });

    await t.test('закрытие останавливает рендер и возвращает фокус', async () => {
      const before = await diag(page);
      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => {
        const d = window.SweetAtelier3D.diagnostics();
        return !d.viewerOpen && document.getElementById('cakeViewer').hidden;
      }, null, { timeout: 10000 });
      assert.equal(await page.evaluate(() => document.body.classList.contains('modal-open')), false);
      await page.waitForFunction(() => {
        const el = document.activeElement;
        return el && el.classList && el.classList.contains('cake-3d-trigger');
      }, null, { timeout: 5000 });
      const activeTrigger = await page.evaluate(() => document.activeElement.closest('.result-preview') !== null);
      assert.equal(activeTrigger, true, 'фокус вернулся на кнопку эскиза');
      // Даём шанс выполниться любому запланированному кадру и убеждаемся, что рендер стоит
      await page.waitForTimeout(200);
      const closedAt = (await diag(page)).framesTotal;
      await page.waitForTimeout(700);
      const after = await diag(page);
      assert.equal(after.framesTotal, closedAt, 'в закрытом просмотрщике кадры не рисуются');
      assert.equal(after.framesWhileClosed, 0, 'кадры при закрытом просмотрщике не выполнялись');
      assert.equal(after.running, false);
      assert.equal(after.engineReady, true, 'движок остаётся собранным для быстрого повторного открытия');
    });

    await t.test('повторное открытие: 20 циклов закрытия/открытия без утечек', async () => {
      const trigger = page.locator('#stepContent .result-preview .cake-3d-trigger');
      await trigger.click();
      let d = await waitForViewerReady(page);
      assert.equal(d.cut, false, 'после повторного открытия торт снова целый');
      assert.match(await page.locator('[data-cv-cut]').innerText(), /^Разрез$/);
      const baseline = await diag(page);

      for (let i = 0; i < 20; i++) {
        await page.locator('[data-cv-close]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden, null, { timeout: 10000 });
        const framesClosed = await page.evaluate(() => window.SweetAtelier3D.diagnostics().framesTotal);
        await trigger.click();
        await page.waitForFunction((prev) => {
          const api = window.SweetAtelier3D;
          if (!api) return false;
          const dd = api.diagnostics();
          const loading = document.getElementById('cvLoading');
          return dd.viewerOpen && dd.engineReady && dd.framesTotal > prev && loading && loading.hidden;
        }, framesClosed, { timeout: 60000 });
      }
      d = await diag(page);
      assert.equal(d.cycles, baseline.cycles + 20);
      assert.equal(d.framesWhileClosed, 0, 'ни одного кадра при закрытом просмотрщике');
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      assert.equal(d.renderer.geometries, baseline.renderer.geometries, 'геометрии не накапливаются');
      assert.equal(d.renderer.textures, baseline.renderer.textures, 'текстуры рендерера не накапливаются');
      assert.equal(d.renderer.calls, baseline.renderer.calls, 'число draw calls стабильно');
      assert.equal(d.cache.textures, baseline.cache.textures, 'кэш текстур стабилен');
      assert.equal(d.cache.materials, baseline.cache.materials, 'кэш материалов стабилен');
      assert.equal(await page.locator('#cakeViewer canvas').count(), 1);
    });

    await t.test('восстановление после потери WebGL-контекста', async () => {
      const before = await diag(page);
      const lost = await page.evaluate(() => {
        const renderer = window.SweetAtelier3D.getEngine().renderer;
        const gl = renderer.getContext();
        const ext = gl.getExtension('WEBGL_lose_context');
        if (!ext) return false;
        ext.loseContext();
        return true;
      });
      assert.equal(lost, true, 'расширение WEBGL_lose_context доступно');
      await page.waitForFunction((framesBefore) => {
        const api = window.SweetAtelier3D;
        if (!api) return false;
        const d = api.diagnostics();
        const loading = document.getElementById('cvLoading');
        return d.contextLosses >= 1 && d.contextRestores >= 1 && d.engineReady && !d.contextLost &&
          d.viewerOpen && d.framesTotal > framesBefore && loading && loading.hidden &&
          document.getElementById('cvStatus').textContent.indexOf('Восстанавливаем') === -1;
      }, before.framesTotal, { timeout: 120000 });

      const d = await diag(page);
      assert.equal(d.contextLosses, 1);
      assert.equal(d.contextRestores, 1);
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      assert.equal(await page.locator('#cakeViewer canvas').count(), 1, 'старый холст заменён, а не накоплен');
      assert.equal(await page.locator('#cvFallback').isHidden(), true, 'fallback не показан — сцена восстановлена');
      assert.equal(await page.locator('[data-cv-cut]').isDisabled(), false);
      const s = await state(page);
      assert.equal(s.open, true);
      assert.equal(s.cut, false);
      assert.equal(s.model.tiers.length, 2);
      assert.ok(d.renderer.geometries <= before.renderer.geometries, 'после восстановления память не выросла');
      assert.ok(d.renderer.textures <= before.renderer.textures);
      await waitForCameraSettled(page, 0.02);
      await saveShot(page, 'desktop-after-recover');
    });

    await t.test('ручное переключение качества не копит ресурсы', async () => {
      const before = await diag(page);
      const q0 = (await state(page)).quality;
      if (q0 !== 'low') {
        const frames = before.framesTotal;
        const switched = await page.evaluate(() => window.SweetAtelier3D.setQuality('low'));
        assert.equal(switched, true, 'переключение на low доступно');
        await waitForFrameIncrease(page, frames);
        const dLow = await diag(page);
        assert.equal(dLow.quality, 'low');
        assert.equal((await state(page)).quality, 'low');
        assert.ok(dLow.renderer.triangles > 0);
        assert.equal(dLow.errors.length, 0, JSON.stringify(dLow.errors));
      }
      const frames = (await diag(page)).framesTotal;
      const switchedBack = await page.evaluate(() => window.SweetAtelier3D.setQuality('standard'));
      assert.equal(switchedBack, true);
      await waitForFrameIncrease(page, frames);
      const d = await diag(page);
      assert.equal(d.quality, 'standard');
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      assert.ok(d.renderer.geometries <= before.renderer.geometries + 2, 'геометрии в пределах базового уровня: ' + d.renderer.geometries + ' vs ' + before.renderer.geometries);
      assert.ok(d.renderer.textures <= before.renderer.textures + 4, 'текстуры в пределах базового уровня: ' + d.renderer.textures + ' vs ' + before.renderer.textures);
      assert.ok(d.cache.textures <= before.cache.textures + 2);
      assert.equal(await page.locator('#cakeViewer canvas').count(), 1);
      assert.notEqual(await page.locator('.result-preview .cake-3d-trigger').getAttribute('data-opening'), '1');
    });

    await t.test('итог: нет ошибок консоли, исключений и упавших запросов', async () => {
      const d = await diag(page);
      assert.deepEqual(d.errors, []);
      assert.deepEqual(errors, [], 'ошибки страницы: ' + errors.join('\n'));
      // Закрываем просмотрщик в конце
      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);
    });
  } finally {
    await browser.close();
    await server.close();
  }
});
