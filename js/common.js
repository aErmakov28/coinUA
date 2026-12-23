/*
 * Спільні частини інтерфейсу для каталогу (app.js) і сторінки товару (product.js):
 * зображення та галерея аверс/реверс зі збільшенням, блок серії з прогресом колекції,
 * вікно «Повідомити, коли з’явиться», зірочки рейтингу, стиснення фото перед завантаженням.
 *
 * Публічний API: window.Numix
 */
(function () {
  'use strict';

  const fmt = new Intl.NumberFormat('uk-UA');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => fmt.format(n) + ' ₴';

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('numix:' + key); return v ? JSON.parse(v) : fallback; }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('numix:' + key, JSON.stringify(value)); } catch (e) { /* приватний режим */ }
    }
  };

  const productUrl = (id) => 'product.html?id=' + encodeURIComponent(id);
  const seriesUrl = (name) => './?series=' + encodeURIComponent(name);

  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function plural(n, forms) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
  }

  /* ---------- Зображення ---------- */
  // Чи є в предмета зворотний бік, який варто показувати.
  const hasBack = (it) => (it.image ? !!it.imageBack : ['coins', 'medals', 'banknotes'].includes(it.cat));

  // side: 'front' (аверс) | 'back' (реверс); alt — підпис для фото (у картках порожній, бо є aria-label кнопки).
  function visual(it, side = 'front', alt = '') {
    const src = side === 'back' ? it.imageBack : it.image;
    if (src) return `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
    const rev = side === 'back' ? ' rev' : '';
    switch (it.cat) {
      case 'banknotes': return `<div class="note${rev}" style="--h:${Number(it.hue) || 40}"></div>`;
      case 'sets': return `<div class="set">${'<i></i>'.repeat(6)}</div>`;
      case 'accessories': return '<div class="album"></div>';
      default: return `<div class="coin ${it.metal === 'mixed' ? 'silver' : esc(it.metal)}${rev}"></div>`;
    }
  }

  const SIDE_LABEL = { front: 'Аверс', back: 'Реверс' };

  /* Галерея: велике зображення + перемикач сторін. Наведення — лупа, клік — повноекранний перегляд. */
  function gallery(it) {
    const sides = hasBack(it) ? ['front', 'back'] : ['front'];
    const alt = (side) => `${it.name}, ${SIDE_LABEL[side].toLowerCase()}`;
    return `
      <div class="gx" data-gallery="${esc(it.id)}">
        <button type="button" class="gx-stage pd-media big" data-zoom aria-label="Збільшити зображення">
          ${sides.map((s, i) => `<div class="gx-side" data-side="${s}" ${i ? 'hidden' : ''}>${visual(it, s, alt(s))}</div>`).join('')}
          <span class="gx-hint" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M11 8v6M8 11h6"/></svg>${it.image ? 'Збільшити' : 'Умовне зображення'}</span>
        </button>
        ${sides.length > 1 ? `
        <div class="gx-thumbs" role="group" aria-label="Сторона">
          ${sides.map((s, i) => `<button type="button" class="gx-thumb" data-side-btn="${s}" aria-pressed="${!i}"><span class="gx-mini">${visual(it, s)}</span>${SIDE_LABEL[s]}</button>`).join('')}
        </div>` : ''}
      </div>`;
  }

  function setSide(gx, side) {
    gx.querySelectorAll('[data-side]').forEach((el) => { el.hidden = el.dataset.side !== side; });
    gx.querySelectorAll('[data-side-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sideBtn === side)));
  }
  const currentSide = (gx) => { const v = gx.querySelector('[data-side]:not([hidden])'); return v ? v.dataset.side : 'front'; };

  /* ---------- Повноекранний перегляд ---------- */
  let lb, lbSlides = [], lbIndex = 0;

  function ensureLightbox() {
    if (lb) return lb;
    lb = document.createElement('dialog');
    lb.className = 'lightbox';
    lb.setAttribute('aria-label', 'Перегляд зображення');
    lb.innerHTML = `
      <div class="lb-top">
        <div class="lb-tabs" role="group" aria-label="Зображення"></div>
        <button type="button" class="icon-btn lb-close" data-lb-close aria-label="Закрити">✕</button>
      </div>
      <div class="lb-stage" tabindex="0"><div class="lb-view"></div></div>
      <p class="lb-tip">Клік або дотик — збільшити, рухайте, щоб роздивитися деталі</p>`;
    document.body.appendChild(lb);

    const stage = lb.querySelector('.lb-stage');
    const view = lb.querySelector('.lb-view');
    const origin = (e) => {
      const r = stage.getBoundingClientRect();
      view.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    };
    stage.addEventListener('click', (e) => { origin(e); stage.classList.toggle('zoomed'); });
    stage.addEventListener('pointermove', (e) => { if (stage.classList.contains('zoomed')) origin(e); });
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.closest('[data-lb-close]')) lb.close();
      const t = e.target.closest('[data-lb-go]');
      if (t) showSlide(Number(t.dataset.lbGo));
    });
    lb.addEventListener('keydown', (e) => {
      if (lbSlides.length < 2) return;
      if (e.key === 'ArrowRight') showSlide((lbIndex + 1) % lbSlides.length);
      if (e.key === 'ArrowLeft') showSlide((lbIndex - 1 + lbSlides.length) % lbSlides.length);
    });
    return lb;
  }

  function showSlide(i) {
    lbIndex = i;
    const stage = lb.querySelector('.lb-stage');
    stage.classList.remove('zoomed');
    lb.querySelector('.lb-view').innerHTML = lbSlides[i].html;
    lb.querySelector('.lb-tabs').innerHTML = lbSlides.length > 1
      ? lbSlides.map((s, j) => `<button type="button" class="chip" data-lb-go="${j}" aria-pressed="${j === i}">${esc(s.label)}</button>`).join('')
      : `<span class="lb-label">${esc(lbSlides[i].label)}</span>`;
  }

  // slides: [{ html, label }]
  function openLightbox(slides, start = 0) {
    ensureLightbox();
    lbSlides = slides;
    showSlide(start);
    if (!lb.open) lb.showModal();
    lb.querySelector('.lb-stage').focus();
  }

  function openItemLightbox(it, side) {
    const sides = hasBack(it) ? ['front', 'back'] : ['front'];
    openLightbox(sides.map((s) => ({ label: SIDE_LABEL[s], html: visual(it, s, `${it.name}, ${SIDE_LABEL[s].toLowerCase()}`) })), Math.max(0, sides.indexOf(side)));
  }

  // Делеговані обробники для всіх галерей на сторінці.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-side-btn]');
    if (b) { setSide(b.closest('[data-gallery]'), b.dataset.sideBtn); return; }
    const z = e.target.closest('[data-zoom]');
    if (z) {
      const gx = z.closest('[data-gallery]');
      const it = Numix.findItem(gx.dataset.gallery);
      if (it) openItemLightbox(it, currentSide(gx));
    }
  });

  // Лупа при наведенні мишею
  const canHover = matchMedia('(hover: hover) and (pointer: fine)');
  document.addEventListener('pointermove', (e) => {
    if (!canHover.matches) return;
    const stage = e.target.closest && e.target.closest('.gx-stage');
    document.querySelectorAll('.gx-stage.loupe').forEach((s) => { if (s !== stage) s.classList.remove('loupe'); });
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    stage.style.setProperty('--zx', ((e.clientX - r.left) / r.width) * 100 + '%');
    stage.style.setProperty('--zy', ((e.clientY - r.top) / r.height) * 100 + '%');
    stage.classList.add('loupe');
  });
  document.addEventListener('pointerleave', () => document.querySelectorAll('.gx-stage.loupe').forEach((s) => s.classList.remove('loupe')));

  /* ---------- Серії ---------- */
  function seriesItems(items, it) {
    if (!it.series) return [];
    return items.filter((x) => x.series === it.series).sort((a, b) => a.year - b.year || a.name.localeCompare(b.name, 'uk'));
  }

  // Що з серії ще можна докупити: немає в колекції, є на складі, ще не в кошику.
  function seriesMissing(list, owned, cart) {
    return list.filter((x) => !owned.has(x.id) && x.stock > 0 && !cart[x.id]);
  }

  function seriesBlock(it, items, owned, cart) {
    const list = seriesItems(items, it);
    if (list.length < 2) return '';
    const have = list.filter((x) => owned.has(x.id)).length;
    const missing = seriesMissing(list, owned, cart);
    const sum = missing.reduce((s, x) => s + x.price, 0);
    const pct = Math.round((have / list.length) * 100);
    const notAvailable = list.filter((x) => !owned.has(x.id) && x.stock < 1).length;
    return `
      <section class="series" aria-label="Серія «${esc(it.series)}»">
        <div class="series-head">
          <b>Серія «${esc(it.series)}»</b>
          <span class="series-count">У вашій колекції <b class="mono">${have}</b> з <b class="mono">${list.length}</b></span>
        </div>
        <div class="series-bar" role="progressbar" aria-label="Зібрано серію" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${have}"><i style="width:${pct}%"></i></div>
        <ul class="series-list">
          ${list.map((x) => {
            const own = owned.has(x.id);
            const state = own ? '<span class="series-own">✓ Є</span>'
              : x.stock < 1 ? '<span class="series-out">Немає</span>'
              : cart[x.id] ? '<span class="series-cart">У кошику</span>'
              : `<span class="mono">${money(x.price)}</span>`;
            return `<li class="${own ? 'is-owned' : ''} ${x.id === it.id ? 'is-current' : ''}">
              <a href="${productUrl(x.id)}" data-series-link="${esc(x.id)}"><span class="series-thumb">${visual(x)}</span><span class="series-name">${esc(x.name)}<span class="small mono"> · ${x.year}</span></span></a>
              ${state}
            </li>`;
          }).join('')}
        </ul>
        <div class="series-actions">
          ${missing.length
            ? `<button type="button" class="btn btn-primary" data-series-buy="${esc(it.series)}">Додати відсутні в кошик · ${missing.length} шт. · ${money(sum)}</button>`
            : have === list.length
              ? '<span class="series-done">Серію зібрано повністю 🎉</span>'
              : `<span class="small">${notAvailable ? 'Решти зараз немає в наявності — підпишіться на сповіщення в картці предмета.' : 'Усе, чого бракує, уже у вашому кошику.'}</span>`}
          <a class="link-btn accent" href="${seriesUrl(it.series)}">Уся серія в каталозі →</a>
        </div>
        <p class="small series-note">Відмічайте «Є в моїй колекції» — і ми підкажемо, чого бракує.</p>
      </section>`;
  }

  /* ---------- Ціна, бейджі, характеристики ---------- */
  const discount = (it) => (it.oldPrice > it.price ? Math.round((1 - it.price / it.oldPrice) * 100) : 0);

  function priceHtml(it, cls = 'price') {
    const d = discount(it);
    return d
      ? `<span class="${cls} is-sale">${money(it.price)}</span> <s class="old-price" aria-label="Стара ціна">${money(it.oldPrice)}</s>`
      : `<span class="${cls}">${money(it.price)}</span>`;
  }

  // Бейджі поверх зображення: «Немає», «−15%», «Новинка».
  function badgesHtml(it) {
    const b = [];
    if (it.stock < 1) b.push('<span class="badge out">Немає</span>');
    if (discount(it)) b.push(`<span class="badge sale">−${discount(it)}%</span>`);
    if (it.isNew) b.push('<span class="badge new">Новинка</span>');
    return b.length ? `<span class="badges">${b.join('')}</span>` : '';
  }

  const fmtInt = (n) => fmt.format(n);

  // Повний список характеристик для картки й сторінки товару (порожні поля пропускаються).
  function specsHtml(it) {
    const C = window.CATALOG;
    const period = C.periods.find((p) => p.id === it.period);
    const kit = (it.kit || []).map((k) => (C.kit && C.kit[k]) || k);
    const rows = [
      ['Номінал', it.denomination && esc(it.denomination)],
      ['Матеріал', esc(C.metals[it.metal])],
      ['Проба', it.fineness && `<span class="mono">${esc(it.fineness)}</span>`],
      ['Вага чистого металу', it.pureWeight && esc(it.pureWeight)],
      ['Період', period && esc(period.label)],
      ['Рік', `<span class="mono">${it.year}</span>`],
      ['Стан', `<span class="mono">${esc(it.grade)}</span>`],
      ['Тираж', it.mintage && `${fmtInt(it.mintage)} шт.`], // без моноширинного шрифту: пробіл між тисячами в ньому завширшки з цифру
      ['Вага / склад', it.weight && it.weight !== '—' && esc(it.weight)],
      ['Розмір', it.diameter && it.diameter !== '—' && esc(it.diameter)],
      ['Гурт', it.edge && it.edge !== '—' && esc(it.edge)],
      ['Серія', it.series && `<a href="${seriesUrl(it.series)}">${esc(it.series)}</a>`],
      ['Комплектація', kit.length && esc(kit.join(', '))]
    ].filter(([, v]) => v);
    return `<dl class="specs">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }

  /* ---------- Рейтинг ---------- */
  function stars(rating, size = 16) {
    const r = Math.max(0, Math.min(5, Number(rating) || 0));
    const pct = (r / 5) * 100;
    return `<span class="stars" style="--pct:${pct}%;--sz:${size}px" role="img" aria-label="Оцінка ${r.toFixed(1).replace('.', ',')} з 5"></span>`;
  }

  /* ---------- Стиснення фото (для відгуків) ---------- */
  async function compressImage(file, maxSide = 1400, quality = 0.82) {
    if (!/^image\//.test(file.type)) throw new Error('Можна додавати лише зображення');
    if (file.size > 20 * 1024 * 1024) throw new Error('Фото завелике — до 20 МБ');
    const bitmap = await (window.createImageBitmap
      ? createImageBitmap(file)
      : new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Не вдалося відкрити фото'));
        img.src = URL.createObjectURL(file);
      }));
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Не вдалося стиснути фото'))), 'image/jpeg', quality));
  }

  /* ---------- «Повідомити, коли з’явиться» ---------- */
  let notifyDialog;
  function openNotify(it, onDone) {
    const Auth = window.Auth;
    if (!notifyDialog) {
      notifyDialog = document.createElement('dialog');
      notifyDialog.className = 'dialog dialog-auth';
      notifyDialog.setAttribute('aria-labelledby', 'notifyTitle');
      document.body.appendChild(notifyDialog);
      notifyDialog.addEventListener('click', (e) => {
        if (e.target === notifyDialog || e.target.closest('[data-close]')) notifyDialog.close();
      });
    }
    const u = Auth && Auth.user;
    const prefill = u ? (u.email || (u.data && u.data.contactPhone) || Auth.formatPhone(u.phone) || '') : '';
    const done = Auth && Auth.isSubscribed(it.id);
    notifyDialog.innerHTML = `
      <div class="dialog-body">
        <div class="dialog-head">
          <h2 id="notifyTitle">Повідомити про надходження</h2>
          <button type="button" class="icon-btn" data-close aria-label="Закрити">✕</button>
        </div>
        <div class="notify-item"><span class="series-thumb">${visual(it)}</span><div><b>${esc(it.name)}</b><div class="small mono">${esc(it.code)} · ${money(it.price)}</div></div></div>
        ${done ? '<p class="auth-msg info">Ви вже підписані на цей предмет. Можна вказати ще один контакт.</p>' : ''}
        <form class="form" data-notify-form novalidate>
          <label class="field">Пошта або номер телефону
            <input name="contact" required autocomplete="email" inputmode="email" placeholder="you@example.com або +380…" value="${esc(prefill)}">
          </label>
          <p class="small" style="margin:0">Напишемо один раз, щойно предмет з’явиться в наявності. Без розсилок.</p>
          <p class="auth-msg error" data-notify-error hidden></p>
          <button type="submit" class="btn btn-primary btn-block">Повідомити мене</button>
        </form>
      </div>`;
    const form = notifyDialog.querySelector('[data-notify-form]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type="submit"]');
      const err = form.querySelector('[data-notify-error]');
      err.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Зберігаємо…';
      try {
        const contact = await Auth.subscribeStock(it.id, form.contact.value);
        notifyDialog.querySelector('.dialog-body').innerHTML = `
          <div class="success">
            <div class="check-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>
            <h3 style="margin:0;font-size:22px">Готово!</h3>
            <p style="margin:0;color:var(--muted)">Повідомимо на <b>${esc(contact.includes('@') ? contact : Auth.formatPhone(contact))}</b>, щойно «${esc(it.name)}» з’явиться в наявності.${Auth.mode === 'demo' ? '<br><span class="small">Демо-версія: підписка зберігається лише в цьому браузері.</span>' : ''}</p>
            <button type="button" class="btn btn-outline" data-close>Закрити</button>
          </div>`;
        if (onDone) onDone();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Повідомити мене';
      }
    });
    if (!notifyDialog.open) notifyDialog.showModal();
    form.contact.focus();
  }

  /* ---------- Купити в один клік ---------- */
  // Лише ім’я й телефон: менеджер сам уточнить доставку й оплату. onDone(order) — після успіху.
  let quickDialog;
  function openQuickBuy(it, onDone) {
    const Auth = window.Auth;
    if (!quickDialog) {
      quickDialog = document.createElement('dialog');
      quickDialog.className = 'dialog dialog-auth';
      quickDialog.setAttribute('aria-labelledby', 'quickTitle');
      document.body.appendChild(quickDialog);
      quickDialog.addEventListener('click', (e) => {
        if (e.target === quickDialog || e.target.closest('[data-close]')) quickDialog.close();
      });
    }
    const u = Auth && Auth.user;
    const d = (u && u.data) || {};
    const phone = d.contactPhone || (u && u.phone ? Auth.formatPhone(u.phone) : '');
    quickDialog.innerHTML = `
      <div class="dialog-body">
        <div class="dialog-head">
          <h2 id="quickTitle">Купити в один клік</h2>
          <button type="button" class="icon-btn" data-close aria-label="Закрити">✕</button>
        </div>
        <div class="notify-item"><span class="series-thumb">${visual(it)}</span><div><b>${esc(it.name)}</b><div class="small mono">${esc(it.code)} · ${money(it.price)}</div></div></div>
        <form class="form" data-quick-form novalidate>
          <label class="field">Ім’я<input name="name" required autocomplete="name" placeholder="Як до вас звертатися" value="${esc(u ? u.name : '')}"></label>
          <label class="field">Телефон<input name="phone" type="tel" required autocomplete="tel" inputmode="tel" placeholder="+380 XX XXX XX XX" value="${esc(phone)}"></label>
          <p class="small" style="margin:0">Менеджер зателефонує, щоб уточнити доставку й оплату. Натискаючи кнопку, ви погоджуєтеся з умовами <a href="oferta.html" target="_blank">публічної оферти</a>.</p>
          <p class="auth-msg error" data-quick-error hidden></p>
          <button type="submit" class="btn btn-primary btn-block">Замовити за ${money(it.price)}</button>
        </form>
      </div>`;
    const form = quickDialog.querySelector('[data-quick-form]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = form.querySelector('[data-quick-error]');
      const btn = form.querySelector('[type="submit"]');
      err.hidden = true;
      const name = form.name.value.trim();
      const ph = form.phone.value.trim();
      if (name.length < 2) { err.textContent = 'Вкажіть ім’я'; err.hidden = false; return; }
      if (!Auth.normalizePhone(ph)) { err.textContent = 'Номер має бути у форматі +380 XX XXX XX XX'; err.hidden = false; return; }
      btn.disabled = true;
      btn.textContent = 'Оформлюємо…';
      try {
        const order = await Auth.placeOrder({
          items: [{ id: it.id, code: it.code, name: it.name, qty: 1, price: it.price }],
          total: it.price, name, phone: ph, email: (u && u.email) || '',
          delivery: 'Купівля в один клік — доставку уточнить менеджер',
          payment: 'Уточнить менеджер', payMethod: 'cod', address: ''
        });
        quickDialog.querySelector('.dialog-body').innerHTML = `
          <div class="success">
            <div class="check-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>
            <h3 style="margin:0;font-size:22px">Замовлення ${esc(order.id)} прийнято</h3>
            <p style="margin:0;color:var(--muted)">Менеджер зателефонує на ${esc(ph)}, щоб уточнити доставку й оплату.${Auth.mode === 'demo' ? '<br><span class="small">Демо-версія: замовлення нікуди не надсилається.</span>' : ''}</p>
            <button type="button" class="btn btn-outline" data-close>Закрити</button>
          </div>`;
        if (onDone) onDone(order);
      } catch (ex) {
        err.textContent = ex.message || 'Не вдалося оформити замовлення';
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = `Замовити за ${money(it.price)}`;
      }
    });
    if (!quickDialog.open) quickDialog.showModal();
    (form.name.value ? form.phone : form.name).focus();
  }

  const Numix = window.Numix = {
    esc, money, store, toast, plural, productUrl, seriesUrl,
    hasBack, visual, gallery, openLightbox, openItemLightbox,
    seriesItems, seriesMissing, seriesBlock, stars, compressImage, openNotify,
    discount, priceHtml, badgesHtml, specsHtml, openQuickBuy,
    findItem: (id) => (window.CATALOG.items || []).find((x) => x.id === id)
  };
})();
