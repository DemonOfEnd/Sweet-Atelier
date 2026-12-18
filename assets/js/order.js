/* Sweet Atelier — страница оформления заказа */
(function () {
  'use strict';

  const SA = window.SweetAtelier;
  if (!SA) return;

  const orderLayout = document.getElementById('orderLayout');
  const summaryEl = document.getElementById('orderSummary');
  const form = document.getElementById('orderForm');
  const successScreen = document.getElementById('successScreen');
  const successMeta = document.getElementById('successMeta');
  if (!orderLayout || !summaryEl || !form) return;

  const ORDER_KEY = 'sweetAtelierOrder';
  const esc = SA.escapeHtml;

  /* ---------- Получаем заказ ---------- */
  function fallbackCustom() {
    return SA.buildCustomOrder({
      sizeId: '1',
      spongeId: 'vanilla',
      fillingId: 'strawberry',
      exteriorId: 'minimal',
      additionIds: [],
      inscriptionText: '',
      date: SA.getMinDate(2)
    });
  }

  function normalizeCustom(raw) {
    if (!raw || raw.type !== 'custom') return null;
    const size = SA.getOption('sizes', raw.sizeId);
    const sponge = SA.getOption('sponges', raw.spongeId);
    const filling = SA.getOption('fillings', raw.fillingId);
    const exterior = SA.getOption('exteriors', raw.exteriorId);
    if (!size || !sponge || !filling || !exterior) return null;
    if (!raw.date || !SA.parseISO(raw.date)) return null;
    return SA.buildCustomOrder({
      sizeId: raw.sizeId,
      spongeId: raw.spongeId,
      fillingId: raw.fillingId,
      exteriorId: raw.exteriorId,
      additionIds: Array.isArray(raw.additionIds) ? raw.additionIds.filter(function (id) { return SA.getOption('additions', id); }) : [],
      inscriptionText: typeof raw.inscriptionText === 'string' ? raw.inscriptionText : '',
      date: raw.date
    });
  }

  function resolveOrder() {
    const params = new URLSearchParams(window.location.search);
    const cakeId = params.get('cake');
    if (cakeId) {
      const catalogOrder = SA.buildCatalogOrder(cakeId);
      if (catalogOrder) return catalogOrder;
    }
    if (params.get('type') === 'custom') {
      try {
        const saved = JSON.parse(sessionStorage.getItem(ORDER_KEY) || 'null');
        const custom = normalizeCustom(saved);
        if (custom) return custom;
      } catch (e) { /* ignore */ }
    }
    return fallbackCustom();
  }

  const order = resolveOrder();

  /* ---------- Сводка заказа ---------- */
  function summaryHtml() {
    const isCatalog = order.type === 'catalog';
    const cake = isCatalog ? SA.getCake(order.cakeId) : null;
    const lines = SA.getOrderLines(order);
    let rowsHtml = '';

    if (isCatalog) {
      const rows = [
        { label: 'Торт', value: order.title + ' · ' + (cake ? cake.weight : '') },
        { label: 'Порции', value: cake ? cake.servings : '' },
        { label: 'Состав', value: cake ? cake.composition : '' }
      ];
      rowsHtml = rows.map(function (r) {
        return '<div class="order-line order-line--stack"><span class="ol-label">' + esc(r.label) + '</span><span class="ol-value">' + esc(r.value) + '</span></div>';
      }).join('');
    } else {
      rowsHtml = lines.rows.map(function (r) {
        let price = '';
        if (r.price !== null && r.price !== undefined) {
          if (r.price > 0) {
            price = (r.label === 'Размер' ? '' : '+ ') + SA.formatPrice(r.price);
          } else {
            price = 'включено';
          }
        }
        return '<div class="order-line"><span class="ol-label">' + esc(r.label) + '</span><span class="ol-value">' + esc(r.value) + '</span><span class="ol-price">' + esc(price) + '</span></div>';
      }).join('');
    }

    const media = isCatalog
      ? '<div class="order-cake__media"><img src="' + esc(order.img) + '" alt="Торт «' + esc(order.title) + '»" width="96" height="96"></div>'
      : '<div class="order-cake__media order-cake__media--svg">' + SA.renderCakePreview(order, 'order') + '</div>';

    const subtitle = isCatalog
      ? (cake ? cake.categoryLabel + ' · ' + cake.weight : 'Готовый торт из каталога')
      : 'Индивидуальный заказ из конструктора';

    return (
      '<div class="order-summary__head">' +
        '<h2>Ваш заказ</h2>' +
        '<span class="order-kind">' + (isCatalog ? 'Из каталога' : 'Ваш дизайн') + '</span>' +
      '</div>' +
      '<div class="order-cake">' +
        media +
        '<div><h3>' + esc(order.title) + '</h3><p>' + esc(subtitle) + '</p></div>' +
      '</div>' +
      '<div class="order-lines">' + rowsHtml + '</div>' +
      '<div class="order-total"><span>' + (isCatalog ? 'Стоимость торта' : 'Предварительная стоимость') + '</span><strong>' + SA.formatPrice(order.total) + '</strong></div>' +
      '<p class="order-prelim-note">' + (isCatalog
        ? 'Точную дату, время и способ получения кондитер согласует с вами по телефону. Оплата — после подтверждения заказа.'
        : 'Стоимость предварительная. Кондитер свяжется с вами, чтобы подтвердить детали, дату и итоговую цену.') + '</p>'
    );
  }

  summaryEl.innerHTML = summaryHtml();

  /* ---------- Маска телефона ---------- */
  const phoneInput = form.querySelector('#orderPhone');
  const nameInput = form.querySelector('#orderName');
  const commentInput = form.querySelector('#orderComment');

  function formatPhone(raw) {
    let digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) !== '7') digits = '7' + digits;
    if (digits.length > 1 && digits.charAt(1) === '8') digits = '7' + digits.slice(2);
    digits = digits.slice(0, 11);
    let result = '+7';
    if (digits.length > 1) result += ' (' + digits.slice(1, 4);
    if (digits.length >= 5) result += ') ' + digits.slice(4, 7);
    if (digits.length >= 8) result += '-' + digits.slice(7, 9);
    if (digits.length >= 10) result += '-' + digits.slice(9, 11);
    return result;
  }

  if (phoneInput) {
    phoneInput.addEventListener('input', function () {
      phoneInput.value = formatPhone(phoneInput.value);
    });
    phoneInput.addEventListener('focus', function () {
      if (!phoneInput.value) phoneInput.value = '+7 (';
      requestAnimationFrame(function () {
        if (phoneInput.value === '+7 (') phoneInput.setSelectionRange(phoneInput.value.length, phoneInput.value.length);
      });
    });
    phoneInput.addEventListener('blur', function () {
      if (phoneInput.value === '+7 (' || phoneInput.value === '+7') phoneInput.value = '';
    });
  }

  /* ---------- Валидация ---------- */
  function setFieldError(field, message) {
    if (!field) return;
    const errorEl = form.querySelector('[data-error-for="' + field.name + '"]');
    field.classList.toggle('is-invalid', !!message);
    field.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (errorEl) errorEl.textContent = message || '';
  }

  function validate() {
    let firstInvalid = null;
    const nameValue = nameInput.value.trim();
    let nameError = '';
    if (!nameValue) nameError = 'Пожалуйста, укажите имя.';
    else if (nameValue.length < 2) nameError = 'Имя должно содержать хотя бы 2 символа.';
    setFieldError(nameInput, nameError);
    if (nameError) firstInvalid = nameInput;

    const digits = phoneInput.value.replace(/\D/g, '');
    let phoneError = '';
    if (!digits || digits === '7') phoneError = 'Пожалуйста, укажите номер телефона.';
    else if (!/^7\d{10}$/.test(digits)) phoneError = 'Введите номер полностью: +7 (999) 123-45-67.';
    setFieldError(phoneInput, phoneError);
    if (phoneError && !firstInvalid) firstInvalid = phoneInput;

    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  [nameInput, phoneInput, commentInput].forEach(function (field) {
    if (!field) return;
    field.addEventListener('input', function () {
      if (field.classList.contains('is-invalid')) setFieldError(field, '');
    });
  });

  /* ---------- Отправка ---------- */
  const submitBtn = form.querySelector('#submitBtn');
  let sending = false;

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    if (!validate()) return;

    sending = true;
    const originalHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = 'Отправляем заказ…';

    window.setTimeout(function () {
      const number = 'SA-' + String(Math.floor(1000 + Math.random() * 9000));
      const parts = ['<span>Номер заказа: <strong>' + esc(number) + '</strong></span>'];
      parts.push('<span>Торт: <strong>' + esc(order.title) + '</strong></span>');
      if (order.type === 'custom' && order.date) {
        parts.push('<span>Дата получения: <strong>' + esc(SA.formatDate(order.date)) + '</strong></span>');
      }
      parts.push('<span>Сумма: <strong>' + SA.formatPrice(order.total) + '</strong></span>');
      if (successMeta) successMeta.innerHTML = parts.join('');

      orderLayout.hidden = true;
      if (successScreen) {
        successScreen.hidden = false;
        successScreen.classList.add('is-visible');
        successScreen.focus({ preventScroll: true });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });

      sending = false;
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }, 650);
  });
})();
