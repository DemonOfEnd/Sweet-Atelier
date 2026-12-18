/* Проверки деградации без WebGL и регрессии остальных страниц сайта. */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, launchBrowser, collectErrors, saveShot, clickAndDownload
} from './helpers.mjs';

test('WebGL отключён: плоский SVG-эскиз, экспорт SVG, повтор и закрытие', async (t) => {
  const server = await startServer();
  const browser = await launchBrowser({ args: ['--disable-webgl', '--disable-webgl2'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1100, height: 780 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    const errors = collectErrors(page);
    await page.goto(server.url + '/constructor.html?quality=standard', { waitUntil: 'load' });

    const webgl = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    });
    assert.equal(webgl, false, 'WebGL действительно отключён в тестовом браузере');

    await page.locator('#summaryPreview .cake-3d-trigger').click();
    await page.waitForFunction(() => {
      const d = window.SweetAtelier3D && window.SweetAtelier3D.diagnostics();
      const fb = document.getElementById('cvFallback');
      return d && d.fallback && fb && !fb.hidden && document.getElementById('cvLoading').hidden;
    }, null, { timeout: 30000 });

    const fallback = await page.evaluate(() => {
      const api = window.SweetAtelier3D;
      const d = api.diagnostics();
      const fb = document.getElementById('cvFallback');
      const cut = document.querySelector('[data-cv-cut]');
      return {
        d,
        text: fb.innerText,
        hasSvg: !!fb.querySelector('svg'),
        retry: !!fb.querySelector('[data-cv-retry]'),
        cutDisabled: cut.disabled,
        canvases: document.querySelectorAll('#cakeViewer canvas').length,
        modal: document.body.classList.contains('modal-open'),
        status: document.getElementById('cvStatus').textContent,
        opening: document.querySelector('#summaryPreview .cake-3d-trigger').getAttribute('data-opening')
      };
    });
    assert.equal(fallback.d.fallback, true);
    assert.equal(fallback.d.viewerOpen, true);
    assert.equal(fallback.d.engineReady, false);
    assert.equal(fallback.d.running, false);
    assert.equal(fallback.d.renderer, null);
    assert.equal(fallback.d.errors.length, 0, JSON.stringify(fallback.d.errors));
    assert.match(fallback.text, /3D-эскиз недоступен на этом устройстве/);
    assert.match(fallback.text, /Показываем плоский эскиз/);
    assert.equal(fallback.hasSvg, true, 'показан лёгкий SVG-эскиз торта');
    assert.equal(fallback.retry, true, 'есть кнопка повтора');
    assert.equal(fallback.cutDisabled, true, 'разрез недоступен без 3D');
    assert.equal(fallback.canvases, 0, 'WebGL-холст не создавался');
    assert.equal(fallback.modal, true);
    assert.equal(fallback.d.cycles, 1);
    assert.notEqual(fallback.opening, '1', 'кнопка эскиза снова доступна после fallback');
    await saveShot(page, 'desktop-fallback');

    // Экспорт в fallback отдаёт векторный SVG
    const dl = await clickAndDownload(page, '[data-cv-export]', 30000);
    assert.match(dl.suggested, /^sweet-atelier-1kg-\d{4}-\d{2}-\d{2}\.svg$/);
    const svgText = dl.buffer.toString('utf8');
    assert.match(svgText, /^\s*<svg[\s>]/);
    assert.ok(dl.buffer.length > 500, 'эскиз не пустой');
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().exports === 1, null, { timeout: 10000 });
    assert.match(await page.locator('#cvStatus').innerText(), /SVG/);

    // Повтор пытается снова собрать движок и снова показывает fallback
    await page.locator('[data-cv-retry]').click();
    await page.waitForFunction(() => {
      const fb = document.getElementById('cvFallback');
      return fb && !fb.hidden && /всё ещё недоступен/.test(fb.innerText);
    }, null, { timeout: 30000 });
    const afterRetry = await page.evaluate(() => {
      const d = window.SweetAtelier3D.diagnostics();
      return {
        fallback: d.fallback,
        errors: d.errors,
        retry: !!document.querySelector('#cvFallback [data-cv-retry]'),
        cutDisabled: document.querySelector('[data-cv-cut]').disabled,
        canvases: document.querySelectorAll('#cakeViewer canvas').length
      };
    });
    assert.equal(afterRetry.fallback, true);
    assert.ok(afterRetry.errors.some((e) => e.scope === 'retry'), 'неудачный повтор зафиксирован в диагностике');
    assert.equal(afterRetry.retry, true);
    assert.equal(afterRetry.cutDisabled, true);
    assert.equal(afterRetry.canvases, 0);

    // Закрытие и повторное открытие не оставляют мусора
    await page.locator('[data-cv-close]').click();
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
    assert.equal(await page.evaluate(() => document.body.classList.contains('modal-open')), false);
    await page.locator('#summaryPreview .cake-3d-trigger').click();
    await page.waitForFunction(() => {
      const d = window.SweetAtelier3D.diagnostics();
      const fb = document.getElementById('cvFallback');
      return d.viewerOpen && d.fallback && fb && !fb.hidden;
    }, null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => window.SweetAtelier3D.diagnostics().cycles), 2);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#cakeViewer canvas').length), 0);
    await page.locator('[data-cv-close]').click();
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);
    assert.deepEqual(errors, [], errors.join('\n'));
  } finally {
    await browser.close();
    await server.close();
  }
});

const PAGES = ['index.html', 'catalog.html', 'about.html', 'contacts.html', 'reviews.html', 'order.html'];

test('остальные страницы не сломаны и не грузят 3D-движок', async (t) => {
  const server = await startServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = collectErrors(page);
    const requests = [];
    page.on('request', (req) => requests.push(req.url()));

    for (const path of PAGES) {
      await t.test(path, async () => {
        const before = requests.length;
        const response = await page.goto(server.url + '/' + path, { waitUntil: 'load' });
        assert.equal(response.status(), 200, path + ' отвечает 200');
        const info = await page.evaluate(() => ({
          title: document.title,
          textLength: (document.body.innerText || '').length,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          api: typeof window.SweetAtelier3D,
          canvases: document.querySelectorAll('canvas').length,
          h1: !!document.querySelector('h1'),
          brokenImages: Array.from(document.images).filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.currentSrc || img.src)
        }));
        assert.ok(info.title.length > 5, path + ': есть заголовок страницы');
        assert.ok(info.textLength > 300, path + ': страница содержит контент');
        assert.ok(info.overflow <= 1, path + ': нет горизонтального переполнения (' + info.overflow + 'px)');
        assert.equal(info.api, 'undefined', path + ': 3D API не инициализирован');
        assert.equal(info.canvases, 0, path + ': нет WebGL-холстов');
        assert.equal(info.h1, true, path + ': есть главный заголовок');
        assert.deepEqual(info.brokenImages, [], path + ': все картинки загрузились');
        const pageRequests = requests.slice(before);
        assert.equal(pageRequests.some((u) => /cake3d\/viewer\.js|vendor\/three|cake3d\/cake-builder/.test(u)), false,
          path + ': модули 3D не запрашивались');
      });
    }

    await t.test('мобильная ширина основных страниц', async () => {
      const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const mp = await mobile.newPage();
      const mobileErrors = collectErrors(mp);
      for (const path of ['index.html', 'catalog.html', 'order.html']) {
        await mp.goto(server.url + '/' + path, { waitUntil: 'load' });
        const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 1, path + ' на 390px: переполнение ' + overflow + 'px');
        const textLength = await mp.evaluate(() => (document.body.innerText || '').length);
        assert.ok(textLength > 300);
      }
      if (process.env.E2E_SCREENSHOTS === '1') await saveShot(mp, 'mobile-index', { fullPage: true });
      assert.deepEqual(mobileErrors, [], mobileErrors.join('\n'));
      await mobile.close();
    });

    assert.deepEqual(errors, [], errors.join('\n'));
  } finally {
    await browser.close();
    await server.close();
  }
});
