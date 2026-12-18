/* Безопасный фолбэк: если 3D недоступен, показываем увеличенный SVG-эскиз
   и понятное пояснение. Конструктор и заказ при этом работают как обычно. */

export function buildFallbackHtml(options) {
  const o = options || {};
  const svg = o.svg || '';
  const title = o.title || '3D-эскиз сейчас недоступен';
  const text = o.text || 'Показываем плоский эскиз вашего торта. Все параметры и стоимость сохранены — конструктор работает как обычно.';
  const retry = o.retry ? '<button class="btn btn--line btn--sm cv-fallback__retry" type="button" data-cv-retry>Попробовать снова</button>' : '';
  return (
    '<div class="cv-fallback" role="status">' +
      '<div class="cv-fallback__art" aria-hidden="true">' + svg + '</div>' +
      '<div class="cv-fallback__text">' +
        '<p class="cv-fallback__title">' + title + '</p>' +
        '<p class="cv-fallback__note">' + text + '</p>' +
        retry +
      '</div>' +
    '</div>'
  );
}

export function detectWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!ctx) return { ok: false, reason: 'no-context' };
    const lose = ctx.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'exception' };
  }
}
