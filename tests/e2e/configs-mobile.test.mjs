/* Разные конфигурации торта (одно- и двухъярусные, все оформления, разрез,
   надписи, декор) и мобильный сценарий с настоящими touch-событиями. */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, launchBrowser, collectErrors, saveShot, waitForViewerReady,
  waitForFrameIncrease, waitForCameraSettled, openViaApi, angleDiff, canvasBox,
  touchDrag, touchPinch
} from './helpers.mjs';

const CONFIGS = [
  {
    name: 'vintage',
    state: { sizeId: '1', spongeId: 'pistachio', fillingId: 'raspberry', exteriorId: 'vintage', additionIds: ['candles'] },
    expect: (s) => {
      assert.equal(s.config.exterior, 'vintage');
      assert.equal(s.config.candles, true);
      assert.equal(s.model.tiers.length, 1);
      assert.equal(s.model.cut, false);
    }
  },
  {
    name: 'chocolate',
    state: { sizeId: '2', spongeId: 'chocolate', fillingId: 'snickers', exteriorId: 'chocolate', additionIds: ['topper', 'decor'] },
    cut: true,
    expect: (s) => {
      assert.equal(s.config.exterior, 'chocolate');
      assert.equal(s.model.tiers.length, 1);
      assert.equal(s.config.candles, false);
    }
  },
  {
    name: 'custom-two-tier',
    state: {
      sizeId: '3', spongeId: 'redvelvet', fillingId: 'mango', exteriorId: 'custom',
      additionIds: ['decor', 'inscription', 'topper'], inscriptionText: 'Маме с любовью'
    },
    expect: (s) => {
      assert.equal(s.config.sizeId, '3');
      assert.equal(s.model.tiers.length, 2);
      assert.equal(s.config.inscription.enabled, true);
      assert.equal(s.config.inscription.text, 'Маме с любовью');
      assert.deepEqual(s.config.decorations.sort(), ['decor', 'topper']);
    }
  },
  {
    name: 'berries-full',
    state: {
      sizeId: '1', spongeId: 'vanilla', fillingId: 'strawberry', exteriorId: 'berries',
      additionIds: ['candles', 'topper', 'decor', 'inscription'], inscriptionText: 'С днём рождения!'
    },
    expect: (s) => {
      assert.equal(s.config.exterior, 'berries');
      assert.equal(s.model.tiers.length, 1);
      assert.equal(s.config.candles, true);
      assert.equal(s.config.inscription.enabled, true);
    }
  }
];

test('конфигурации торта: геометрия, разрез, надписи и декор', async (t) => {
  const server = await startServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(120000);
    const errors = collectErrors(page);
    await page.goto(server.url + '/constructor.html?quality=standard', { waitUntil: 'load' });

    // Первое открытие — настоящим кликом по лёгкому SVG-эскизу в панели
    await page.locator('#summaryPreview .cake-3d-trigger').click();
    let d = await waitForViewerReady(page);
    assert.equal(d.fallback, false);
    let s = await page.evaluate(() => window.SweetAtelier3D.getState());
    assert.equal(s.config.sizeId, '1');
    assert.equal(s.model.tiers.length, 1);
    assert.equal(await page.evaluate(() => !!window.SweetAtelier3D.getEngine().model.root.getObjectByName('inscription')), false);
    await saveShot(page, 'desktop-minimal');
    await page.locator('[data-cv-close]').click();
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);

    for (const cfg of CONFIGS) {
      await t.test('конфигурация ' + cfg.name, async () => {
        const opened = await openViaApi(page, cfg.state);
        assert.equal(opened.ok, true, 'просмотрщик открылся: ' + JSON.stringify(opened));
        d = await waitForViewerReady(page);
        assert.equal(d.fallback, false);
        assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
        s = await page.evaluate(() => window.SweetAtelier3D.getState());
        cfg.expect(s);
        assert.ok(d.renderer && d.renderer.calls > 0);
        assert.ok(d.renderer.triangles > 3000, 'треугольников: ' + (d.renderer && d.renderer.triangles));
        assert.ok(d.renderer.geometries > 0 && d.renderer.textures > 0);

        const inscriptionOn = Boolean(s.config.inscription.enabled);
        if (inscriptionOn) {
          await page.waitForFunction(() => {
            const root = window.SweetAtelier3D.getEngine().model.root;
            return !!root.getObjectByName('inscription');
          }, null, { timeout: 40000 });
          // Надпись строится после загрузки шрифта: цикл сам перерисует сцену,
          // а в простое рендер по требованию останавливается (это нормально).
          await page.waitForTimeout(250);
        } else {
          assert.equal(await page.evaluate(() => {
            const root = window.SweetAtelier3D.getEngine().model.root;
            return !!root.getObjectByName('inscription');
          }), false, 'старая надпись удалена');
        }

        await waitForCameraSettled(page, 0.02);
        await saveShot(page, 'desktop-' + cfg.name);

        if (cfg.cut) {
          const frames = await page.evaluate(() => window.SweetAtelier3D.diagnostics().framesTotal);
          await page.locator('[data-cv-cut]').click();
          await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === true);
          await waitForFrameIncrease(page, frames);
          const cutState = await page.evaluate(() => {
            const root = window.SweetAtelier3D.getEngine().model.root;
            const visible = (obj) => {
              let cur = obj;
              while (cur) { if (!cur.visible) return false; cur = cur.parent; }
              return true;
            };
            let interiors = 0;
            root.traverse((o) => { if (o.name === 'tier-interior' && visible(o)) interiors += 1; });
            return { interiors, cut: window.SweetAtelier3D.getState().cut };
          });
          assert.equal(cutState.cut, true);
          assert.ok(cutState.interiors >= 1, 'внутренние слои видны');
          await saveShot(page, 'desktop-' + cfg.name + '-cut');
          await page.locator('[data-cv-cut]').click();
          await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === false);
        }

        await page.locator('[data-cv-close]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      });
    }

    await t.test('после серии конфигураций ресурсы остаются в разумных пределах', async () => {
      // Прогрев: открываем все конфигурации по очереди, чтобы кэш текстура/геометрия/материалы
      // наполнился однократно и не рос при дальнейшем использовании.
      for (const cfg of CONFIGS) {
        const opened = await openViaApi(page, cfg.state);
        assert.equal(opened.ok, true);
        await waitForViewerReady(page);
        await page.locator('[data-cv-close]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      }

      // Базовый уровень после прогрева: фиксируем ресурсы именно для конфигурации A (vintage),
      // потому что дальше сравниваем повторное открытие той же конфигурации A.
      const aCfg = CONFIGS[0].state;
      const openedA = await openViaApi(page, aCfg);
      assert.equal(openedA.ok, true);
      await waitForViewerReady(page);
      const baseline = await page.evaluate(() => window.SweetAtelier3D.diagnostics());
      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);

      const bCfg = CONFIGS[CONFIGS.length - 1].state;

      // 100 циклов A → B → A: счётчики читаем для A каждом цикле (движок не пересоздаётся
      // при закрытии, поэтому повторное открытие — это applyConfig, а не initEngine).
      // Абсолютный лимит не является тестом на утечку — проверяем только стабильность
      // счётчиков одной и той же конфигурации A относительно базового уровня.
      const recordKey = (d) => ({
        geo: d.renderer.geometries,
        tex: d.renderer.textures,
        calls: d.renderer.calls,
        cacheTex: d.cache.textures,
        cacheMat: d.cache.materials
      });
      const b0 = recordKey(baseline);
      let maxGeo = b0.geo, maxTex = b0.tex, maxCalls = b0.calls, maxCacheTex = b0.cacheTex, maxCacheMat = b0.cacheMat;
      for (let i = 0; i < 100; i++) {
        const oa = await openViaApi(page, aCfg);
        assert.equal(oa.ok, true);
        await waitForViewerReady(page);
        const da = recordKey(await page.evaluate(() => window.SweetAtelier3D.diagnostics()));
        maxGeo = Math.max(maxGeo, da.geo);
        maxTex = Math.max(maxTex, da.tex);
        maxCalls = Math.max(maxCalls, da.calls);
        maxCacheTex = Math.max(maxCacheTex, da.cacheTex);
        maxCacheMat = Math.max(maxCacheMat, da.cacheMat);
        await page.locator('[data-cv-close]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);

        const ob = await openViaApi(page, bCfg);
        assert.equal(ob.ok, true);
        await waitForViewerReady(page);
        await page.locator('[data-cv-close]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      }

      // Финальное открытие A — ресурсы должны совпасть с базовым уровнем
      const finalA = await openViaApi(page, aCfg);
      assert.equal(finalA.ok, true);
      const dFinal = await waitForViewerReady(page);
      assert.equal(dFinal.errors.length, 0, JSON.stringify(dFinal.errors));
      const finalRes = recordKey(dFinal);
      assert.equal(finalRes.geo, b0.geo, 'геометрии A после 100 циклов совпадают с базой');
      assert.equal(finalRes.tex, b0.tex, 'текстуры A после 100 циклов совпадают с базой');
      assert.equal(finalRes.calls, b0.calls, 'draw calls A после 100 циклов совпадают с базой');
      assert.equal(finalRes.cacheTex, b0.cacheTex, 'кэш текстур A после 100 циклов совпадает с базой');
      assert.equal(finalRes.cacheMat, b0.cacheMat, 'кэш материалов A после 100 циклов совпадает с базой');
      assert.ok(maxGeo <= b0.geo, 'геометрии A никогда не росли: ' + maxGeo + ' vs ' + b0.geo);
      assert.ok(maxTex <= b0.tex, 'текстуры A никогда не росли: ' + maxTex + ' vs ' + b0.tex);
      assert.ok(maxCalls <= b0.calls, 'draw calls A никогда не росли: ' + maxCalls + ' vs ' + b0.calls);
      assert.ok(maxCacheTex <= b0.cacheTex, 'кэш текстур A никогда не рос');
      assert.ok(maxCacheMat <= b0.cacheMat, 'кэш материалов A никогда не рос');
      assert.equal(await page.locator('#cakeViewer canvas').count(), 1);

      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);
      assert.deepEqual(errors, [], errors.join('\n'));
    });
  } finally {
    await browser.close();
    await server.close();
  }
});

test('мобильный сценарий: конструктор, touch-вращение, щипок и разрез', async (t) => {
  const server = await startServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();
    page.setDefaultTimeout(120000);
    const errors = collectErrors(page);
    await page.goto(server.url + '/constructor.html?quality=standard', { waitUntil: 'load' });

    await t.test('конструктор на телефоне без горизонтального скролла', async () => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, 'горизонтальное переполнение: ' + overflow);
      assert.equal(await page.locator('#summaryPreview .cake-3d-trigger').count(), 1);
      await saveShot(page, 'mobile-constructor', { fullPage: true });

      // Проходим шаги реальными касаниями
      await page.locator('.option-card[data-select-group="sizes"][data-id="1"]').tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 2 из 7') !== -1);
      await page.locator('.option-card[data-select-group="sponges"][data-id="vanilla"]').tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 3 из 7') !== -1);
      await page.locator('.option-card[data-select-group="fillings"][data-id="strawberry"]').tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 4 из 7') !== -1);
      await page.locator('.option-card[data-select-group="exteriors"][data-id="berries"]').tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 5 из 7') !== -1);
      await page.locator('.option-card[data-select-group="additions"][data-id="candles"]').tap();
      await page.locator('.option-card[data-select-group="additions"][data-id="decor"]').tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 6 из 7') !== -1);
      await page.locator('#stepContent [data-quick-date]').first().tap();
      await page.locator('#navRight [data-action="next"]').tap();
      await page.waitForFunction(() => document.getElementById('progressStep').textContent.indexOf('Шаг 7 из 7') !== -1);
      const trigger = page.locator('#stepContent .result-preview .cake-3d-trigger');
      await trigger.waitFor({ state: 'visible' });
      await saveShot(page, 'mobile-result', { fullPage: true });
      await trigger.tap();
      const d = await waitForViewerReady(page);
      assert.equal(d.fallback, false);
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      const s = await page.evaluate(() => window.SweetAtelier3D.getState());
      assert.equal(s.config.exterior, 'berries');
      assert.equal(s.config.candles, true);
      assert.equal(s.model.tiers.length, 1);
      const overflowViewer = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflowViewer <= 1, 'просмотрщик без горизонтального скролла: ' + overflowViewer);
      await waitForCameraSettled(page, 0.02);
      await saveShot(page, 'mobile-viewer');
    });

    await t.test('touch: вращение одним пальцем и щипок для приближения', async () => {
      const cdp = await context.newCDPSession(page);
      const box = await canvasBox(page);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const before = (await page.evaluate(() => window.SweetAtelier3D.getState())).camera;
      await page.evaluate(() => { window.__cameraSettle = null; });
      await touchDrag(cdp, cx, cy, cx - 90, cy - 10, 12);
      await waitForCameraSettled(page);
      let s = await page.evaluate(() => window.SweetAtelier3D.getState());
      assert.ok(angleDiff(s.camera.theta, before.theta) > 0.25, 'touch-вращение меняет азимут');
      assert.ok(Math.abs(s.camera.phi - before.phi) > 0.01, 'и небольшой наклон');
      assert.equal(await page.locator('.cv__view.is-active').count(), 0);

      const beforePinch = s.camera;
      await page.evaluate(() => { window.__cameraSettle = null; });
      await touchPinch(cdp, cx, cy, 56, 140, 12);
      await waitForCameraSettled(page);
      s = await page.evaluate(() => window.SweetAtelier3D.getState());
      assert.ok(s.camera.radius < beforePinch.radius * 0.7, 'щипок приближает: ' + beforePinch.radius.toFixed(1) + ' → ' + s.camera.radius.toFixed(1));
      // Жест не должен привести к ошибкам или падению цикла
      const d = await page.evaluate(() => window.SweetAtelier3D.diagnostics());
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      assert.equal(d.running, true);
    });

    await t.test('разрез на телефоне и закрытие', async () => {
      const frames = await page.evaluate(() => window.SweetAtelier3D.diagnostics().framesTotal);
      const cut = page.locator('[data-cv-cut]');
      await cut.scrollIntoViewIfNeeded();
      await cut.tap();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === true);
      await waitForFrameIncrease(page, frames);
      assert.match(await cut.innerText(), /Целый торт/);
      assert.equal(await cut.getAttribute('aria-pressed'), 'true');
      // Прокручиваем панель наверх для аккуратного кадра
      await page.locator('.cv__panel').evaluate((el) => { el.scrollTop = 0; });
      await saveShot(page, 'mobile-cut');
      const d = await page.evaluate(() => window.SweetAtelier3D.diagnostics());
      assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
      await page.locator('[data-cv-close]').tap();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      assert.equal(await page.evaluate(() => document.body.classList.contains('modal-open')), false);
      await saveShot(page, 'mobile-constructor-closed');
      assert.deepEqual(errors, [], errors.join('\n'));
    });
  } finally {
    await browser.close();
    await server.close();
  }
});

test('профиль качества и pixelRatio в обычном и HiDPI окружении', async (t) => {
  const DPI_ENVS = [
    { name: 'обычный DPI', dsf: 1 },
    { name: 'HiDPI', dsf: 2 }
  ];

  for (const env of DPI_ENVS) {
    await t.test(env.name, async () => {
      const server = await startServer();
      const browser = await launchBrowser();
      try {
        const context = await browser.newContext({
          viewport: { width: 1024, height: 720 },
          deviceScaleFactor: env.dsf
        });
        const page = await context.newPage();
        page.setDefaultTimeout(180000);
        const errors = collectErrors(page);

        for (const quality of ['low', 'high']) {
          await page.goto(server.url + '/constructor.html?quality=' + quality, { waitUntil: 'load' });
          await page.locator('#summaryPreview .cake-3d-trigger').click();
          let d = await waitForViewerReady(page);
          assert.equal(d.quality, quality);
          assert.equal(d.fallback, false);
          assert.equal(d.errors.length, 0, JSON.stringify(d.errors));
          const pr = d.renderer.pixelRatio;

          // Проверяем соответствие pixelRatio политике профиля с учётом deviceScaleFactor
          const expectedMax = env.dsf === 2 ? 2 : 1;
          assert.ok(pr >= 1 && pr <= expectedMax,
            `pixelRatio=${pr} вне диапазона [1, ${expectedMax}] для dsf=${env.dsf}, quality=${quality}`);

          if (quality === 'high') {
            assert.ok(d.renderer.triangles > 1000, 'High качество: достаточно геометрии');
          }
          await page.locator('[data-cv-close]').click();
          await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);
        }
        assert.deepEqual(errors, [], errors.join('\n'));
      } finally {
        await browser.close();
        await server.close();
      }
    });
  }
});
