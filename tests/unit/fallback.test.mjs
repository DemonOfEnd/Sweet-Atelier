import test from 'node:test';
import assert from 'node:assert/strict';

import { buildFallbackHtml, detectWebGL } from '../../assets/js/cake3d/fallback.js';

const SVG = '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

test('buildFallbackHtml: показывает эскиз, заголовок, пояснение и кнопку повтора', () => {
  const html = buildFallbackHtml({ svg: SVG, title: 'Заголовок', text: 'Пояснение', retry: true });
  assert.ok(html.includes(SVG), 'эскиз вставлен как есть');
  assert.ok(html.includes('cv-fallback__art'));
  assert.ok(html.includes('Заголовок'));
  assert.ok(html.includes('Пояснение'));
  assert.ok(html.includes('data-cv-retry'));
  assert.ok(html.includes('role="status"'));
  assert.equal((html.match(/data-cv-retry/g) || []).length, 1);
});

test('buildFallbackHtml: разумные значения по умолчанию и отключённый повтор', () => {
  const html = buildFallbackHtml({ svg: SVG, retry: false });
  assert.ok(html.includes('3D-эскиз сейчас недоступен'));
  assert.ok(html.includes('Показываем плоский эскиз вашего торта'));
  assert.ok(!html.includes('data-cv-retry'));
  const noSvg = buildFallbackHtml();
  assert.ok(noSvg.includes('cv-fallback'));
  assert.ok(!noSvg.includes('<svg'));
});

test('detectWebGL без DOM сообщает об отсутствии поддержки, не бросая исключение', () => {
  assert.equal(typeof document, 'undefined');
  const res = detectWebGL();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'exception');
});
