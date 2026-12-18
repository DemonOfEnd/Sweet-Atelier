/* Sweet Atelier — общая логика страниц */
(function () {
  'use strict';

  const SA = window.SweetAtelier;
  if (!SA) return;

  const body = document.body;
  const page = body.getAttribute('data-page') || '';
  const esc = SA.escapeHtml;

  /* ---------- Год в подвале ---------- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* ---------- Активный пункт меню ---------- */
  if (page) {
    document.querySelectorAll('[data-nav]').forEach(function (link) {
      if (link.getAttribute('data-nav') === page) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
    });
  }

  /* ---------- Мобильное меню ---------- */
  const navToggle = document.getElementById('navToggle');
  const mainNav = document.getElementById('mainNav');
  const navBackdrop = document.getElementById('navBackdrop');

  function closeNav() {
    body.classList.remove('nav-open');
    if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
  }

  if (navToggle && mainNav) {
    navToggle.addEventListener('click', function () {
      const open = body.classList.toggle('nav-open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mainNav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeNav);
    });
    if (navBackdrop) navBackdrop.addEventListener('click', closeNav);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeNav();
    });
  }

  /* ---------- Карточки тортов ---------- */
  function cakeCard(cake) {
    return (
      '<article class="cake" data-category="' + esc(cake.category) + '">' +
        '<figure class="cake__media">' +
          '<img src="' + esc(cake.img) + '" alt="Торт «' + esc(cake.name) + '»" width="1000" height="1000" loading="lazy">' +
        '</figure>' +
        '<div class="cake__body">' +
          '<div class="cake__head">' +
            '<h3 class="cake__name">' + esc(cake.name) + '</h3>' +
            '<span class="cake__price">от ' + SA.formatPrice(cake.price) + '</span>' +
          '</div>' +
          '<p class="cake__desc">' + esc(cake.desc) + '</p>' +
          '<div class="cake__foot">' +
            '<span class="cake__meta">' + esc(cake.categoryLabel) + ' · ' + esc(cake.weight) + ' · ' + esc(cake.servings) + '</span>' +
            '<div class="cake__actions">' +
              '<button class="link-btn" type="button" data-detail="' + esc(cake.id) + '">Подробнее</button>' +
              '<button class="btn btn--line btn--xs" type="button" data-order="' + esc(cake.id) + '">Заказать</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  const popularGrid = document.getElementById('popularGrid');
  if (popularGrid) {
    const popular = SA.CAKES.filter(function (cake) { return cake.popular; }).slice(0, 4);
    popularGrid.innerHTML = popular.map(cakeCard).join('');
  }

  const catalogGrid = document.getElementById('catalogGrid');
  if (catalogGrid) {
    const filterBar = document.getElementById('catalogFilters');
    const countEl = document.getElementById('catalogCount');
    const emptyEl = document.getElementById('catalogEmpty');
    const filterLabels = {
      all: 'Все торты',
      berry: 'Ягодные',
      chocolate: 'Шоколадные',
      author: 'Авторские'
    };
    let activeFilter = 'all';
    const params = new URLSearchParams(window.location.search);
    if (params.get('filter') && filterLabels[params.get('filter')]) {
      activeFilter = params.get('filter');
    }

    function plural(n, forms) {
      const n10 = n % 10;
      const n100 = n % 100;
      if (n10 === 1 && n100 !== 11) return forms[0];
      if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
      return forms[2];
    }

    function renderCatalog() {
      const list = activeFilter === 'all'
        ? SA.CAKES
        : SA.CAKES.filter(function (cake) { return cake.category === activeFilter; });
      catalogGrid.innerHTML = list.map(cakeCard).join('');
      if (countEl) {
        countEl.textContent = 'Показано ' + list.length + ' ' + plural(list.length, ['торт', 'торта', 'тортов']);
      }
      if (emptyEl) emptyEl.hidden = list.length > 0;
      if (filterBar) {
        filterBar.querySelectorAll('[data-filter]').forEach(function (btn) {
          const isActive = btn.getAttribute('data-filter') === activeFilter;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
      }
    }

    if (filterBar) {
      filterBar.querySelectorAll('[data-filter]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeFilter = btn.getAttribute('data-filter');
          renderCatalog();
        });
      });
    }
    renderCatalog();
  }

  /* ---------- Отзывы ---------- */
  function reviewQuote(review) {
    return (
      '<article class="review-quote">' +
        '<p class="review-quote__text">«' + esc(review.text) + '»</p>' +
        '<div class="review-quote__by">' +
          '<span class="review-quote__name">' + esc(review.name) + '</span>' +
          '<span class="review-quote__meta">Торт «' + esc(review.cake) + '» · ' + esc(review.date) + '</span>' +
        '</div>' +
      '</article>'
    );
  }

  const homeReviews = document.getElementById('homeReviews');
  if (homeReviews) {
    homeReviews.innerHTML = SA.REVIEWS.slice(0, 3).map(reviewQuote).join('');
  }

  const reviewsGrid = document.getElementById('reviewsGrid');
  if (reviewsGrid) {
    const limit = parseInt(reviewsGrid.getAttribute('data-count') || '0', 10);
    const list = limit > 0 ? SA.REVIEWS.slice(0, limit) : SA.REVIEWS;
    reviewsGrid.innerHTML = list.map(reviewQuote).join('');
  }

  /* ---------- Окно «Подробнее» ---------- */
  const modal = document.getElementById('cakeModal');
  let lastFocused = null;
  let modalCakeId = null;

  function openModal(cake, trigger) {
    if (!modal || !cake) return;
    lastFocused = trigger || document.activeElement;
    modalCakeId = cake.id;

    const img = modal.querySelector('#modalImg');
    img.src = cake.img;
    img.alt = 'Торт «' + cake.name + '»';

    modal.querySelector('#modalCategory').textContent = 'Каталог · ' + cake.categoryLabel;
    modal.querySelector('#modalTitle').textContent = cake.name;
    modal.querySelector('#modalDesc').textContent = cake.desc;
    modal.querySelector('#modalLong').textContent = cake.long;
    modal.querySelector('#modalWeight').textContent = cake.weight;
    modal.querySelector('#modalServings').textContent = cake.servings;
    modal.querySelector('#modalComposition').textContent = cake.composition;
    modal.querySelector('#modalPrice').innerHTML = '<small>от</small> ' + SA.formatPrice(cake.price);

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    body.classList.add('modal-open');
    const closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    body.classList.remove('modal-open');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  if (modal) {
    modal.querySelectorAll('[data-close-modal]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
    const modalOrderBtn = modal.querySelector('#modalOrderBtn');
    if (modalOrderBtn) {
      modalOrderBtn.addEventListener('click', function () {
        if (modalCakeId) window.location.href = 'order.html?cake=' + encodeURIComponent(modalCakeId);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'Tab' && modal.classList.contains('is-open')) {
        const focusable = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ---------- Делегирование кликов по карточкам ---------- */
  document.addEventListener('click', function (e) {
    const detailBtn = e.target.closest('[data-detail]');
    if (detailBtn) {
      const cake = SA.getCake(detailBtn.getAttribute('data-detail'));
      if (cake) openModal(cake, detailBtn);
      return;
    }
    const orderBtn = e.target.closest('[data-order]');
    if (orderBtn) {
      const id = orderBtn.getAttribute('data-order');
      if (id) window.location.href = 'order.html?cake=' + encodeURIComponent(id);
    }
  });

  /* ---------- Форма на странице контактов ---------- */
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    const success = document.getElementById('contactSuccess');
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const name = contactForm.querySelector('[name="name"]');
      const contact = contactForm.querySelector('[name="contact"]');
      const message = contactForm.querySelector('[name="message"]');
      let valid = true;

      [name, contact, message].forEach(function (field) {
        const errorEl = contactForm.querySelector('[data-error-for="' + field.name + '"]');
        let msg = '';
        if (!field.value.trim()) {
          msg = 'Пожалуйста, заполните это поле.';
        } else if (field === name && field.value.trim().length < 2) {
          msg = 'Укажите имя — хотя бы 2 символа.';
        } else if (field === message && field.value.trim().length < 10) {
          msg = 'Расскажите чуть подробнее — хотя бы 10 символов.';
        }
        field.classList.toggle('is-invalid', !!msg);
        field.setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (errorEl) errorEl.textContent = msg;
        if (msg && valid) {
          valid = false;
          field.focus();
        }
      });

      if (!valid) return;

      contactForm.hidden = true;
      if (success) {
        success.hidden = false;
        success.focus();
      }
    });

    contactForm.querySelectorAll('.field-control').forEach(function (field) {
      field.addEventListener('input', function () {
        if (field.classList.contains('is-invalid')) {
          field.classList.remove('is-invalid');
          field.setAttribute('aria-invalid', 'false');
          const errorEl = contactForm.querySelector('[data-error-for="' + field.name + '"]');
          if (errorEl) errorEl.textContent = '';
        }
      });
    });
  }
})();
