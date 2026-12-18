/* Скриншоты всех основных конфигураций торта из нескольких ракурсов.
   Запуск: node tools/visual-review.mjs  (нужен локальный сервер и Chromium)
   Результат: visual-review/*.png (папка в .gitignore, для внешнего мультимодального ревьюера) */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, launchBrowser, collectErrors, waitForViewerReady, waitForCameraSettled, openViaApi } from '../tests/e2e/helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'visual-review');

const CONFIGS = [
  { name: '01-minimal', state: { sizeId: '1', spongeId: 'vanilla', fillingId: 'strawberry', exteriorId: 'minimal', additionIds: [] } },
  { name: '02-vintage', state: { sizeId: '1', spongeId: 'chocolate', fillingId: 'raspberry', exteriorId: 'vintage', additionIds: ['candles'] } },
  { name: '03-berries', state: { sizeId: '2', spongeId: 'vanilla', fillingId: 'strawberry', exteriorId: 'berries', additionIds: ['candles', 'decor', 'inscription'], inscriptionText: 'С днём рождения!' } },
  { name: '04-chocolate', state: { sizeId: '3', spongeId: 'chocolate', fillingId: 'snickers', exteriorId: 'chocolate', additionIds: ['topper', 'decor'], cut: true } },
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
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(120000);
    errors.push(...collectErrors(page));
    const shot = async (file) => { await page.screenshot({ path: path.join(OUT, file) }); };

    await page.goto(server.url + '/constructor.html?quality=high', { waitUntil: 'load' });
    await page.locator('#summaryPreview .cake-3d-trigger').click();
    await waitForViewerReady(page);
    await page.locator('[data-cv-close]').click();
    await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false);

    for (const cfg of CONFIGS) {
      const opened = await openViaApi(page, cfg.state);
      if (!opened.ok) { console.log('SKIP open', cfg.name, opened); continue; }
      await waitForViewerReady(page);

      if (cfg.cut) {
        await page.locator('[data-cv-cut]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === true);
        await waitForCameraSettled(page, 0.02, 45000, 500);
        await shot(cfg.name + '-cut-overview.png');
        await page.locator('[data-cv-cut]').click();
        await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().cut === false);
      }

      for (const view of VIEWS) {
        await page.locator(`[data-cv-view="${view.id}"]`).click();
        await waitForCameraSettled(page, 0.02, 45000, 500);
        await shot(cfg.name + '-' + view.id + '.png');
      }
      // вернуть общий вид
      await page.locator('[data-cv-view="overview"]').click();
      await waitForCameraSettled(page, 0.02, 45000, 500);

      await page.locator('[data-cv-close]').click();
      await page.waitForFunction(() => window.SweetAtelier3D.diagnostics().viewerOpen === false && document.getElementById('cakeViewer').hidden);
      console.log('shot:', cfg.name);
    }

    // Проверка ошибок после всех скриншотов
    const finalErrors = await page.evaluate(() => window.SweetAtelier3D.diagnostics().errors || []);
    if (finalErrors.length) errors.push(...finalErrors.map(String));
    console.log('page errors:', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
