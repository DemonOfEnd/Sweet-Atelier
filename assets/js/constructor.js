/* Sweet Atelier — интерактивный конструктор торта */
(function () {
  'use strict';

  const SA = window.SweetAtelier;
  if (!SA) return;

  const root = document.getElementById('constructorApp');
  if (!root) return;

  const O = SA.CONSTRUCTOR;
  const esc = SA.escapeHtml;
  const DRAFT_KEY = 'sweetAtelierDraft';
  const ORDER_KEY = 'sweetAtelierOrder';
  const TOTAL_STEPS = 7;

  const STEPS = [
    {
      label: 'Размер',
      eyebrow: 'Шаг 1 из 7 · Размер',
      title: 'Какой размер торта вам нужен?',
      text: 'Выберите вес — от него зависит количество порций и базовая стоимость торта.'
    },
    {
      label: 'Бисквит',
      eyebrow: 'Шаг 2 из 7 · Бисквит',
      title: 'Выберите основу торта',
      text: 'Классические коржи или что-то поинтереснее — вкус бисквита задаёт характер всего десерта.'
    },
    {
      label: 'Начинка',
      eyebrow: 'Шаг 3 из 7 · Начинка',
      title: 'Что будет внутри?',
      text: 'Сочные ягоды, шоколад или орехи. Все начинки готовим сами — без готовых смесей.'
    },
    {
      label: 'Оформление',
      eyebrow: 'Шаг 4 из 7 · Оформление',
      title: 'Каким будет внешний вид?',
      text: 'От лаконичного крема до авторского декора. Выберите настроение — детали обсудим перед выпечкой.'
    },
    {
      label: 'Дополнения',
      eyebrow: 'Шаг 5 из 7 · Дополнения',
      title: 'Добавим детали?',
      text: 'Можно выбрать несколько пунктов или пропустить шаг. Надпись и декор согласуем перед изготовлением.'
    },
    {
      label: 'Дата',
      eyebrow: 'Шаг 6 из 7 · Дата',
      title: 'Когда вам нужен торт?',
      text: 'Выберите желаемую дату получения. Принимаем заказы минимум за 24 часа.'
    },
    {
      label: 'Итог',
      eyebrow: 'Шаг 7 из 7 · Итог',
      title: 'Ваш торт готов к заказу',
      text: 'Проверьте конфигурацию. Стоимость предварительная — кондитер подтвердит её после обсуждения деталей.'
    }
  ];

  const GROUPS = [
    { key: 'sizes', stateKey: 'sizeId', multi: false },
    { key: 'sponges', stateKey: 'spongeId', multi: false },
    { key: 'fillings', stateKey: 'fillingId', multi: false },
    { key: 'exteriors', stateKey: 'exteriorId', multi: false },
    { key: 'additions', stateKey: 'additionIds', multi: true }
  ];

  const QUICK_DAYS = [
    { days: 1, label: 'Завтра' },
    { days: 3, label: 'Через 3 дня' },
    { days: 5, label: 'Через 5 дней' },
    { days: 7, label: 'Через неделю' }
  ];

  const SHORT_MONTHS = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];

  const state = {
    step: 0,
    maxVisited: 0,
    sizeId: '1',
    spongeId: null,
    fillingId: null,
    exteriorId: null,
    additionIds: [],
    inscriptionText: '',
    date: ''
  };

  function minDate() {
    return SA.getMinDate(1);
  }

  /* ---------- Черновик ---------- */
  function loadDraft() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
      if (!draft || typeof draft !== 'object') return;
      if (SA.getOption('sizes', draft.sizeId)) state.sizeId = draft.sizeId;
      if (SA.getOption('sponges', draft.spongeId)) state.spongeId = draft.spongeId;
      if (SA.getOption('fillings', draft.fillingId)) state.fillingId = draft.fillingId;
      if (SA.getOption('exteriors', draft.exteriorId)) state.exteriorId = draft.exteriorId;
      if (Array.isArray(draft.additionIds)) {
        state.additionIds = draft.additionIds.filter(function (id) { return SA.getOption('additions', id); });
      }
      if (typeof draft.inscriptionText === 'string') state.inscriptionText = draft.inscriptionText.slice(0, 40);
      if (typeof draft.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && draft.date >= minDate()) {
        state.date = draft.date;
      }
      if (Number.isInteger(draft.step) && draft.step >= 0 && draft.step < TOTAL_STEPS) state.step = draft.step;
      if (Number.isInteger(draft.maxVisited)) state.maxVisited = Math.min(Math.max(draft.maxVisited, draft.step || 0), TOTAL_STEPS - 1);
    } catch (e) { /* игнорируем повреждённый черновик */ }
  }

  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state));
    } catch (e) { /* приватный режим — просто продолжаем без сохранения */ }
  }

  /* ---------- Разметка ---------- */
  root.innerHTML =
    '<div class="constructor-layout">' +
      '<section class="builder" id="quizCard" aria-label="Конструктор торта">' +
        '<div class="builder__meta">' +
          '<span id="progressStep">Шаг 1 из 7 · Размер</span>' +
          '<span class="builder__live">Итого: <strong id="liveTotal">2 500 ₽</strong></span>' +
        '</div>' +
        '<div class="stepper" id="stepper" role="tablist" aria-label="Шаги конструктора"></div>' +
        '<div id="stepContent"></div>' +
        '<div class="builder__nav" id="quizNav">' +
          '<button class="link-btn" type="button" data-action="prev" id="prevBtn">' +
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>' +
            'Назад' +
          '</button>' +
          '<div id="navRight"></div>' +
        '</div>' +
      '</section>' +
      '<aside class="ticket" aria-label="Ваша конфигурация">' +
        '<div class="ticket__head"><h2>Ваш торт</h2><span>Предварительно</span></div>' +
        '<div class="ticket__preview" id="summaryPreview"></div>' +
        '<div class="ticket__list" id="summaryList"></div>' +
        '<div class="ticket__total"><span>Стоимость</span><strong id="summaryTotal">2 500 ₽</strong></div>' +
        '<p class="ticket__note">Стоимость пересчитывается автоматически при изменении параметров. Оплата — после подтверждения заказа кондитером.</p>' +
      '</aside>' +
    '</div>';

  const stepperEl = document.getElementById('stepper');
  const stepContent = document.getElementById('stepContent');
  const progressStep = document.getElementById('progressStep');
  const liveTotal = document.getElementById('liveTotal');
  const quizNav = document.getElementById('quizNav');
  const prevBtn = document.getElementById('prevBtn');
  const navRight = document.getElementById('navRight');
  const summaryPreview = document.getElementById('summaryPreview');
  const summaryList = document.getElementById('summaryList');
  const summaryTotal = document.getElementById('summaryTotal');
  const quizCard = document.getElementById('quizCard');

  /* ---------- Вспомогательные ---------- */
  function shortDate(iso) {
    const d = SA.parseISO(iso);
    if (!d) return '';
    return d.getDate() + ' ' + SHORT_MONTHS[d.getMonth()];
  }

  function arrowSvg() {
    return '<svg class="arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  }

  function infoSvg() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
  }

  function calendarSvg() {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>';
  }

  /* ---------- Шаги ---------- */
  function renderStepper() {
    let html = '';
    STEPS.forEach(function (s, i) {
      const cls = i === state.step ? 'is-current' : (i < state.step ? 'is-done' : '');
      const disabled = i > state.maxVisited;
      const num = (i + 1 < 10 ? '0' : '') + (i + 1);
      html +=
        '<button class="step ' + cls + '" type="button" role="tab" aria-selected="' + (i === state.step ? 'true' : 'false') + '" aria-label="Шаг ' + (i + 1) + ': ' + esc(s.label) + '" data-step-to="' + i + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="step__num" aria-hidden="true">' + num + '</span>' +
          '<span class="step__label">' + esc(s.label) + '</span>' +
        '</button>';
    });
    stepperEl.innerHTML = html;

    progressStep.textContent = 'Шаг ' + (state.step + 1) + ' из ' + TOTAL_STEPS;
  }

  function optionPriceHtml(price, isSize) {
    if (isSize) return '<span class="option-price">' + SA.formatPrice(price) + '</span>';
    if (price > 0) return '<span class="option-price">+ ' + SA.formatPrice(price) + '</span>';
    return '<span class="option-price is-included">включено</span>';
  }

  function optionCard(item, group) {
    const isMulti = group.multi;
    const selected = isMulti
      ? state.additionIds.indexOf(item.id) !== -1
      : state[group.stateKey] === item.id;
    const desc = item.portions ? item.portions + '. ' + item.desc : item.desc;
    return (
      '<button class="option-card' + (isMulti ? ' option-card--multi' : '') + (selected ? ' is-selected' : '') + '" type="button" role="' + (isMulti ? 'checkbox' : 'radio') + '" aria-checked="' + (selected ? 'true' : 'false') + '" data-select-group="' + group.key + '" data-id="' + esc(item.id) + '">' +
        '<span class="option-indicator" aria-hidden="true"></span>' +
        '<span class="option-body">' +
          '<span class="option-head">' +
            '<span class="option-title">' + esc(item.label) + '</span>' +
            optionPriceHtml(item.price, group.key === 'sizes') +
          '</span>' +
          '<span class="option-desc">' + esc(desc) + '</span>' +
        '</span>' +
      '</button>'
    );
  }

  function renderOptionsStep(index) {
    const group = GROUPS[index];
    const items = O[group.key];
    const isMulti = group.multi;
    let body =
      '<div class="options-grid" role="' + (isMulti ? 'group' : 'radiogroup') + '" aria-label="' + esc(STEPS[index].label) + '">' +
        items.map(function (item) { return optionCard(item, group); }).join('') +
      '</div>';

    if (index === 4) {
      const inscriptionOn = state.additionIds.indexOf('inscription') !== -1;
      body +=
        '<div class="inscription-box" id="inscriptionBox"' + (inscriptionOn ? '' : ' hidden') + '>' +
          '<div class="field">' +
            '<label for="inscriptionText">Текст надписи <span class="req">*</span></label>' +
            '<input class="field-control" type="text" id="inscriptionText" maxlength="40" placeholder="Например: С днём рождения, Мама!" value="' + esc(state.inscriptionText) + '" autocomplete="off">' +
          '</div>' +
        '</div>' +
        '<div class="step-note">' + infoSvg() + '<span>Дополнения необязательны: если ничего не выбрать, торт будет без декора сверху. Надпись и топпер согласуем с вами перед выпечкой.</span></div>';
    } else {
      body += '<div class="step-note">' + infoSvg() + '<span>' + (index === 0
        ? 'Точный вес может немного отличаться — всё зависит от декора. После оформления кондитер поможет всё уточнить.'
        : 'Можно выбрать только один вариант на этом шаге. Вернуться и изменить выбор вы сможете в любой момент.') + '</span></div>';
    }
    return body;
  }

  function renderDateStep() {
    const min = minDate();
    let chips = '';
    QUICK_DAYS.forEach(function (q) {
      const iso = SA.getMinDate(q.days);
      const active = state.date === iso;
      chips += '<button class="date-chip' + (active ? ' is-active' : '') + '" type="button" data-quick-date="' + iso + '">' + esc(q.label) + ' · ' + shortDate(iso) + '</button>';
    });
    return (
      '<div class="date-layout">' +
        '<div class="field date-field">' +
          '<label for="orderDate">Желаемая дата получения <span class="req">*</span></label>' +
          '<input class="field-control" type="date" id="orderDate" min="' + min + '" value="' + esc(state.date) + '">' +
        '</div>' +
        '<div class="date-quick"><span>Быстрый выбор:</span>' + chips + '</div>' +
        '<div class="date-info">' + calendarSvg() + '<span>Торты готовим под заказ. Если вам нужен торт уже завтра — позвоните нам: постараемся найти окно в расписании. Доставка по Москве рассчитывается отдельно.</span></div>' +
      '</div>'
    );
  }

  function resultRows() {
    const size = SA.getOption('sizes', state.sizeId);
    const sponge = SA.getOption('sponges', state.spongeId);
    const filling = SA.getOption('fillings', state.fillingId);
    const exterior = SA.getOption('exteriors', state.exteriorId);
    const rows = [];
    if (size) rows.push({ label: 'Размер', value: size.label + ' · ' + size.portions, price: SA.formatPrice(size.price) });
    if (sponge) rows.push({ label: 'Бисквит', value: sponge.label, price: sponge.price > 0 ? '+ ' + SA.formatPrice(sponge.price) : 'включено' });
    if (filling) rows.push({ label: 'Начинка', value: filling.label, price: filling.price > 0 ? '+ ' + SA.formatPrice(filling.price) : 'включено' });
    if (exterior) rows.push({ label: 'Оформление', value: exterior.label, price: exterior.price > 0 ? '+ ' + SA.formatPrice(exterior.price) : 'включено' });
    state.additionIds.forEach(function (id) {
      const add = SA.getOption('additions', id);
      if (!add) return;
      let value = add.label;
      if (id === 'inscription' && state.inscriptionText.trim()) value += ': «' + state.inscriptionText.trim() + '»';
      rows.push({ label: 'Дополнение', value: value, price: '+ ' + SA.formatPrice(add.price) });
    });
    if (!state.additionIds.length) rows.push({ label: 'Дополнения', value: 'Без дополнений', price: '—' });
    rows.push({ label: 'Дата получения', value: SA.formatDate(state.date), price: '—' });
    return rows;
  }

  function previewTrigger(uid) {
    return (
      '<button class="cake-3d-trigger" type="button" data-open-3d aria-label="Открыть 3D-модель вашего торта">' +
        SA.renderCakePreview(state, uid) +
        '<span class="cake-3d-trigger__label">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/></svg>' +
          'Смотреть в 3D' +
        '</span>' +
      '</button>'
    );
  }

  function renderResultStep() {
    const rows = resultRows();
    const total = SA.calculateTotal(state);
    return (
      '<div class="result-hero">' +
        '<div class="result-preview">' + previewTrigger('result') + '</div>' +
        '<div>' +
          '<h3>Ваш индивидуальный торт</h3>' +
          '<p>Мы передадим кондитеру все выбранные параметры. Он свяжется с вами, чтобы подтвердить детали, эскиз и итоговую стоимость.</p>' +
        '</div>' +
      '</div>' +
      '<div class="result-lines">' +
        rows.map(function (r) {
          return '<div class="result-line"><span class="rl-label">' + esc(r.label) + '</span><span class="rl-value">' + esc(r.value) + '</span><span class="rl-price">' + esc(r.price) + '</span></div>';
        }).join('') +
      '</div>' +
      '<div class="result-total"><span>Предварительная стоимость</span><strong>' + SA.formatPrice(total) + '</strong></div>' +
      '<p class="result-note">Это предварительная стоимость. Она может измениться, если вы решите поменять декор или состав после обсуждения с кондитером. Оплата — после подтверждения заказа.</p>'
    );
  }

  function renderStepContent() {
    const meta = STEPS[state.step];
    let body = '';
    if (state.step <= 4) body = renderOptionsStep(state.step);
    else if (state.step === 5) body = renderDateStep();
    else body = renderResultStep();

    stepContent.innerHTML =
      '<div class="quiz-step-head">' +
        '<span class="label">' + esc(meta.label) + '</span>' +
        '<h2>' + esc(meta.title) + '</h2>' +
        '<p>' + esc(meta.text) + '</p>' +
      '</div>' +
      body +
      '<div class="quiz-error" id="stepError" role="alert" hidden></div>';

    renderNav();
  }

  function renderNav() {
    prevBtn.disabled = state.step === 0;
    if (state.step === 6) {
      navRight.innerHTML = '<button class="btn btn--berry" type="button" data-action="submit">Оформить заказ ' + arrowSvg() + '</button>';
    } else {
      const label = state.step === 4 ? 'К выбору даты' : (state.step === 5 ? 'К итогу' : 'Далее');
      navRight.innerHTML = '<button class="btn btn--ink" type="button" data-action="next">' + label + ' ' + arrowSvg() + '</button>';
    }
  }

  function renderSummary() {
    summaryPreview.innerHTML = previewTrigger('summary');

    const size = SA.getOption('sizes', state.sizeId);
    const sponge = SA.getOption('sponges', state.spongeId);
    const filling = SA.getOption('fillings', state.fillingId);
    const exterior = SA.getOption('exteriors', state.exteriorId);
    const additions = state.additionIds.map(function (id) { return SA.getOption('additions', id); }).filter(Boolean);

    let additionsText = '—';
    if (additions.length) {
      additionsText = additions.map(function (a) { return a.id === 'inscription' ? 'Надпись' : a.label; }).join(', ');
    }

    const rows = [
      { label: 'Размер', value: size ? size.label + ' · ' + size.portions : null },
      { label: 'Бисквит', value: sponge ? sponge.label : null },
      { label: 'Начинка', value: filling ? filling.label : null },
      { label: 'Оформление', value: exterior ? exterior.label : null },
      { label: 'Дополнения', value: additions.length ? additionsText : null, emptyText: 'Без дополнений' },
      { label: 'Дата', value: state.date ? SA.formatDate(state.date) : null }
    ];

    summaryList.innerHTML = rows.map(function (r) {
      const text = r.value || r.emptyText || 'Не выбрано';
      const empty = !r.value;
      return '<div class="ticket-row"><span>' + esc(r.label) + '</span><span' + (empty ? ' class="is-empty"' : '') + '>' + esc(text) + '</span></div>';
    }).join('');

    const totalText = SA.formatPrice(SA.calculateTotal(state));
    summaryTotal.textContent = totalText;
    if (liveTotal) liveTotal.textContent = totalText;
  }

  function renderAll() {
    renderStepper();
    renderStepContent();
    renderSummary();
    saveDraft();
  }

  /* ---------- Ошибки ---------- */
  function showError(message, focusEl) {
    const errorEl = document.getElementById('stepError');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
    if (focusEl) {
      focusEl.classList.add('is-invalid');
      focusEl.setAttribute('aria-invalid', 'true');
      focusEl.focus();
    }
  }

  function clearError() {
    const errorEl = document.getElementById('stepError');
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
    const invalid = stepContent.querySelector('.is-invalid');
    if (invalid) {
      invalid.classList.remove('is-invalid');
      invalid.setAttribute('aria-invalid', 'false');
    }
  }

  function validateStep(index) {
    clearError();
    if (index === 0 && !state.sizeId) {
      showError('Пожалуйста, выберите размер торта.');
      return false;
    }
    if (index === 1 && !state.spongeId) {
      showError('Пожалуйста, выберите бисквит.');
      return false;
    }
    if (index === 2 && !state.fillingId) {
      showError('Пожалуйста, выберите начинку.');
      return false;
    }
    if (index === 3 && !state.exteriorId) {
      showError('Пожалуйста, выберите оформление торта.');
      return false;
    }
    if (index === 4) {
      const inscriptionOn = state.additionIds.indexOf('inscription') !== -1;
      if (inscriptionOn && state.inscriptionText.trim().length < 2) {
        const input = document.getElementById('inscriptionText');
        showError('Напишите текст надписи — хотя бы 2 символа, или уберите это дополнение.', input);
        return false;
      }
    }
    if (index === 5) {
      const input = document.getElementById('orderDate');
      if (!state.date || !SA.parseISO(state.date)) {
        showError('Выберите желаемую дату получения торта.', input);
        return false;
      }
      if (state.date < minDate()) {
        showError('Выберите дату не раньше завтрашнего дня — торты готовим под заказ.', input);
        return false;
      }
    }
    return true;
  }

  /* ---------- Переходы ---------- */
  function scrollToQuiz() {
    if (!quizCard) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    quizCard.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  function goToStep(target, withScroll) {
    if (target < 0 || target > state.maxVisited) return;
    state.step = target;
    renderAll();
    if (withScroll) scrollToQuiz();
  }

  function goNext() {
    if (!validateStep(state.step)) return;
    if (state.step < TOTAL_STEPS - 1) {
      state.step += 1;
      state.maxVisited = Math.max(state.maxVisited, state.step);
      renderAll();
      if (state.step === 6) {
        scrollToQuiz();
      } else {
        scrollToQuiz();
      }
    }
  }

  function goPrev() {
    if (state.step === 0) return;
    state.step -= 1;
    renderAll();
    scrollToQuiz();
  }

  function submitOrder() {
    if (!validateStep(state.step)) return;
    // На всякий случай проверяем все предыдущие шаги
    for (let i = 0; i < 6; i++) {
      if (i === 4) continue;
      if (i === 0 && !state.sizeId) { state.step = 0; renderAll(); showError('Пожалуйста, выберите размер торта.'); return; }
      if (i === 1 && !state.spongeId) { state.step = 1; renderAll(); showError('Пожалуйста, выберите бисквит.'); return; }
      if (i === 2 && !state.fillingId) { state.step = 2; renderAll(); showError('Пожалуйста, выберите начинку.'); return; }
      if (i === 3 && !state.exteriorId) { state.step = 3; renderAll(); showError('Пожалуйста, выберите оформление торта.'); return; }
    }
    const order = SA.buildCustomOrder(state);
    try {
      sessionStorage.setItem(ORDER_KEY, JSON.stringify(order));
    } catch (e) { /* ignore */ }
    window.location.href = 'order.html?type=custom';
  }

  /* ---------- События ---------- */
  stepperEl.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-step-to]');
    if (!btn || btn.disabled) return;
    const target = parseInt(btn.getAttribute('data-step-to'), 10);
    if (target < state.step) {
      goToStep(target, true);
    } else if (target > state.step) {
      if (validateStep(state.step)) goToStep(target, true);
    }
  });

  stepContent.addEventListener('click', function (e) {
    const option = e.target.closest('[data-select-group]');
    if (option) {
      const groupKey = option.getAttribute('data-select-group');
      const id = option.getAttribute('data-id');
      const group = GROUPS.find(function (g) { return g.key === groupKey; });
      if (!group) return;

      if (group.multi) {
        const idx = state.additionIds.indexOf(id);
        if (idx === -1) state.additionIds.push(id);
        else state.additionIds.splice(idx, 1);

        const selected = state.additionIds.indexOf(id) !== -1;
        option.classList.toggle('is-selected', selected);
        option.setAttribute('aria-checked', selected ? 'true' : 'false');

        const box = document.getElementById('inscriptionBox');
        if (box) {
          const inscriptionOn = state.additionIds.indexOf('inscription') !== -1;
          box.hidden = !inscriptionOn;
          if (inscriptionOn) {
            const input = document.getElementById('inscriptionText');
            if (input) input.focus();
          }
        }
      } else {
        state[group.stateKey] = id;
        stepContent.querySelectorAll('[data-select-group="' + groupKey + '"]').forEach(function (btn) {
          const isSelected = btn.getAttribute('data-id') === id;
          btn.classList.toggle('is-selected', isSelected);
          btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        });
      }
      clearError();
      renderSummary();
      saveDraft();
      return;
    }

    const quick = e.target.closest('[data-quick-date]');
    if (quick) {
      state.date = quick.getAttribute('data-quick-date');
      const input = document.getElementById('orderDate');
      if (input) input.value = state.date;
      stepContent.querySelectorAll('[data-quick-date]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn === quick);
      });
      clearError();
      renderSummary();
      saveDraft();
    }
  });

  stepContent.addEventListener('input', function (e) {
    const target = e.target;
    if (target.id === 'inscriptionText') {
      state.inscriptionText = target.value.slice(0, 40);
      clearError();
      saveDraft();
    }
    if (target.id === 'orderDate') {
      state.date = target.value;
      stepContent.querySelectorAll('[data-quick-date]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-quick-date') === state.date);
      });
      clearError();
      renderSummary();
      saveDraft();
    }
  });

  stepContent.addEventListener('change', function (e) {
    if (e.target.id === 'orderDate') {
      state.date = e.target.value;
      stepContent.querySelectorAll('[data-quick-date]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-quick-date') === state.date);
      });
      clearError();
      renderSummary();
      saveDraft();
    }
  });

  quizNav.addEventListener('click', function (e) {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');
    if (action === 'prev') goPrev();
    else if (action === 'next') goNext();
    else if (action === 'submit') submitOrder();
  });

  /* ---------- 3D-просмотрщик (ленивая загрузка по нажатию) ---------- */
  let viewerModulePromise = null;

  function loadViewer() {
    if (!viewerModulePromise) viewerModulePromise = import('./cake3d/viewer.js');
    return viewerModulePromise;
  }

  function showImportFallback(svg) {
    const old = document.getElementById('cakeViewerFallback');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 'cakeViewerFallback';
    overlay.className = 'cv';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '3D-эскиз недоступен');
    overlay.innerHTML =
      '<div class="cv__bar"><div class="cv__brand"><span class="cv__brand-name">Sweet Atelier</span><span class="cv__brand-sub">Торт в объёме</span></div>' +
        '<button class="cv__close" type="button" data-fallback-close>Закрыть <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="cv__body"><div class="cv__panel"><span class="label">3D-эскиз</span><h2>Не удалось загрузить просмотрщик</h2>' +
        '<p class="cv__lead">Проверьте соединение и попробуйте ещё раз. Плоский эскиз и все параметры вашего торта сохранены в конструкторе.</p></div>' +
      '<div class="cv__stage"><div class="cv__fallback cv__fallback--import">' + (svg || '') + '</div></div></div>';
    document.body.appendChild(overlay);
    document.body.classList.add('modal-open');
    const close = function () {
      overlay.remove();
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKey);
    };
    const onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', function (e) {
      if (e.target.closest('[data-fallback-close]') || e.target === overlay) close();
    });
    const btn = overlay.querySelector('[data-fallback-close]');
    if (btn) btn.focus();
  }

  function open3D(trigger) {
    if (!trigger || trigger.dataset.opening === '1') return;
    trigger.dataset.opening = '1';
    trigger.classList.add('is-opening');
    const svg = trigger.querySelector('svg');
    const svgMarkup = svg ? svg.outerHTML : '';
    const snapshot = {
      sizeId: state.sizeId,
      spongeId: state.spongeId,
      fillingId: state.fillingId,
      exteriorId: state.exteriorId,
      additionIds: state.additionIds.slice(),
      inscriptionText: state.inscriptionText
    };
    loadViewer().then(function (mod) {
      return mod.openViewer({ state: snapshot, sa: SA, svg: svgMarkup, trigger: trigger });
    }).catch(function (err) {
      if (window.console && console.warn) console.warn('Sweet Atelier 3D:', err);
      showImportFallback(svgMarkup);
    }).then(function () {
      trigger.dataset.opening = '';
      trigger.classList.remove('is-opening');
    });
  }

  root.addEventListener('click', function (e) {
    const trigger = e.target.closest('[data-open-3d]');
    if (trigger) open3D(trigger);
  });

  /* ---------- Старт ---------- */
  loadDraft();
  renderAll();
})();
