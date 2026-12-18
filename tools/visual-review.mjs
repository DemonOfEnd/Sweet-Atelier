/* Скриншоты всех основных конфигураций торта из нескольких ракурсов.
   Запуск: node tools/visual-review.mjs  (нужен Chromium, сервер запускается автоматически)
   Результат: visual-review/*.png (папка в .gitignore, для внешнего мультимодального ревьюера) */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, launchBrowser, collectErrors, waitForViewerReady, waitForFrameIncrease, openViaApi } from '../tests/e2e/helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'visual-review');

const CONFIGS = [
  { name: '01-minimal', state: { sizeId: '1', spongeId: 'vanilla', fillingId: 'strawberry', exteriorId: 'minimal', additionIds: [] } },
  { name: '02-vintage', state: { sizeId: '1', spongeId: 'chocolate', fillingId: 'raspberry', exteriorId: 'vintage', additionIds: ['candles'] } },
  { name: '03-berries', state: { sizeId: '2', spongeId: 'vanilla', fillingId: 'strawberry', exteriorId: 'berries', additionIds: ['candles', 'decor', 'inscription'], inscriptionText: 'С днём рождения!' } },
  { name: '04-chocolate', state: { sizeId: '3', spongeId: 'chocolate', fillingId: 'snickers', exteriorId: 'chocolate', additionIds: ['topper', 'decor'] }, cut: true },
  { name: '05-custom', state: { sizeId: '2', spongeId: 'redvelvet', fillingId: 'mango', exteriorId: 'custom', additionIds: ['topper', 'inscription', 'candles'], inscriptionText: 'С днём рождения!' } },
  { name: '06-two-tier', state: { sizeId: '3', spongeId: 'redvelvet', fillingId: 'mango', exteriorId: 'berries', additionIds: ['candles', 'topper', 'decor'], inscriptionText: 'С днём рождения!' } }
];

const VIEWS = [
  { id: 'overview', label: 'Общий вид' },
  { id: 'top', label: 'Сверху' },
  { id: 'side', label: 'Бок' },
  { id: 'close', label: 'Крупный план' }
];

async function main() {
  const server = await startServer();
  const browser = await launchBrowser();
  const files = new Set();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.setDefaultTimeout(120000);
    const errors = collectErrors(page);
    const shot = async (file) => { await page.screenshot({ path: path.join(OUT, file) });
      files.add(file); };

    await page.goto(server.url + '/constructor.html?quality=high', { waitUntil: 'load' });
    await page.locator('#summaryPreview .cake-3d-trigger').click();
    await waitForViewerReady(page);
    await page.locator('[data-cv-close]').click();
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);

    for (const cfg of CONFIGS) {
      const opened = await openViaApi(page, cfg.state);
      if (!opened.ok) throw Error(cfg.name + JSON.stringify(opened));
      await waitForViewerReady(page);

      await page.waitForFunction(() => {
        const api = window.SweetAtelier3D;
        const d = api.diagnostics();
        return !d.fallback && d.quality === 'high' &&
          (!api.getState().config.inscription.enabled || !!api.getEngine().model.root.getObjectByName('inscription'));
      });
      const click = async selector => {
        const frames = await page.evaluate(() => window.SweetAtelier3D.diagnostics().framesTotal);
        await page.locator(selector).click();
        await waitForFrameIncrease(page, frames);
      };
      for (const view of VIEWS) {
        await click(`[data-cv-view="${view.id}"]`);
        await page.waitForFunction(id => {
          const api = window.SweetAtelier3D;
          const goal = {overview:1.07, top:0.22, side:1.44, close:1.02}[id];
          return Math.abs(api.getState().camera.phi - goal) < 0.001 && api.diagnostics().quality === 'high';
        }, view.id);
        await shot(cfg.name + '-' + view.id + '.png');
        if (cfg.cut && view.id === 'overview') {
          await click('[data-cv-cut]');
          if (!await page.evaluate(() => window.SweetAtelier3D.diagnostics().cut)) throw Error('Разрез не открылся');
          await shot(cfg.name + '-cut-overview.png');
          await click('[data-cv-cut]');
        }
      }
      await click('[data-cv-view="overview"]');

      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      console.log('shot:', cfg.name);
    }

    // Проверка ошибок после всех скриншотов
    const finalErrors = await page.evaluate(() => window.SweetAtelier3D.diagnostics().errors || []);
    if (finalErrors.length) errors.push(...finalErrors.map(String));
    if (files.size !== 25) throw Error('PNG: ' + files.size);
    console.log('page errors:', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
