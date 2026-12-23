/*
 * Сторінка товару: product.html?id=c01
 * Галерея аверс/реверс зі збільшенням, характеристики, кошик, обране, колекція,
 * серія з прогресом, «Повідомити, коли з’явиться», відгуки з фото, схожі предмети.
 * Для пошукових систем оновлює title, description, canonical і розмітку schema.org.
 */
(async function () {
  'use strict';

  await window.CATALOG.ready;
  const N = window.Numix;
  const Auth = window.Auth;
  const { categories, periods, metals, items } = window.CATALOG;
  const { esc, money, store, toast } = N;
  const byId = new Map(items.map((x) => [x.id, x]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const root = $('#productRoot');
  const SITE = 'https://aermakov28.github.io/coinUA/';
  const dateFmt = (iso) => new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });

  const id = new URLSearchParams(location.search).get('id');
  const it = byId.get(id);

  /* ---------- Метадані для пошуку й соцмереж ---------- */
  function setMeta(name, content, attr = 'name') {
    let el = document.head.querySelector(`meta[${attr}="${name}"]`);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, name); document.head.appendChild(el); }
    el.setAttribute('content', content);
  }
  function setLd(idAttr, data) {
    let el = document.getElementById(idAttr);
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = idAttr; document.head.appendChild(el); }
    el.textContent = JSON.stringify(data);
  }

  if (!it) {
    document.title = 'Товар не знайдено — Numix';
    setMeta('robots', 'noindex');
    $('#crumbs').innerHTML = '<a href="./">Каталог</a> / Товар не знайдено';
    root.innerHTML = `
      <div class="empty">
        <p><b>Такого товару немає.</b> Можливо, його вже продано або посилання застаріло.</p>
        <a class="btn btn-primary" href="./">Перейти до каталогу</a>
      </div>`;
    return;
  }

  const cat = categories.find((c) => c.id === it.cat);
  const period = periods.find((p) => p.id === it.period);
  const url = SITE + N.productUrl(it.id);
  const absolute = (src) => (src ? new URL(src, SITE).href : null);
  const images = [it.image, it.imageBack].filter(Boolean).map(absolute);
  const summary = `${it.name}, ${it.year} р. Стан ${it.grade}, ${metals[it.metal].toLowerCase()}. ${it.desc}`.slice(0, 300);

  document.title = `${it.name} — купити за ${money(it.price)} | Numix`;
  setMeta('description', summary);
  setMeta('og:type', 'product', 'property');
  setMeta('og:title', it.name, 'property');
  setMeta('og:description', summary, 'property');
  setMeta('og:url', url, 'property');
  if (images[0]) setMeta('og:image', images[0], 'property');
  const canonical = document.createElement('link');
  canonical.rel = 'canonical';
  canonical.href = url;
  document.head.appendChild(canonical);

  function productLd(rating) {
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: it.name,
      sku: it.code,
      description: it.desc,
      category: cat.title,
      brand: { '@type': 'Brand', name: 'Numix' },
      offers: {
        '@type': 'Offer',
        url,
        price: it.price,
        priceCurrency: 'UAH',
        availability: it.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
      }
    };
    if (images.length) ld.image = images;
    if (rating && rating.count) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: rating.avg.toFixed(1), reviewCount: rating.count };
    setLd('ldProduct', ld);
  }
  productLd();
  setLd('ldCrumbs', {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Каталог', item: SITE },
      { '@type': 'ListItem', position: 2, name: cat.title, item: SITE + '?cat=' + cat.id },
      { '@type': 'ListItem', position: 3, name: it.name, item: url }
    ]
  });

  $('#crumbs').innerHTML = `<a href="./">Каталог</a> / <a href="./?cat=${esc(cat.id)}">${esc(cat.title)}</a> / <span>${esc(it.code)}</span>`;

  /* ---------- Кошик, обране, колекція ---------- */
  const cart = () => store.get('cart', {});
  function renderCartCount() {
    const n = Object.values(cart()).reduce((a, b) => a + b, 0);
    const el = $('#cartCount');
    el.textContent = n;
    el.toggleAttribute('data-zero', !n);
  }

  // У гостя списки в localStorage, у користувача — в акаунті (так само, як у каталозі).
  const lists = () => (Auth && Auth.user
    ? { fav: new Set(Auth.user.data.fav || []), owned: new Set(Auth.user.data.owned || []) }
    : { fav: new Set(store.get('fav', [])), owned: new Set(store.get('owned', [])) });

  async function toggle(key, itemId = it.id) {
    const set = lists()[key];
    set.has(itemId) ? set.delete(itemId) : set.add(itemId);
    try {
      if (Auth && Auth.user) await Auth.updateData({ [key]: [...set] });
      else store.set(key, [...set]);
    } catch (e) { toast('Не вдалося зберегти: ' + e.message); }
    renderMain();
  }

  function addToCart(itemId, qty = 1, silent) {
    const x = byId.get(itemId);
    const c = cart();
    if ((c[itemId] || 0) + qty > x.stock) { if (!silent) toast('Більше немає в наявності'); return false; }
    c[itemId] = (c[itemId] || 0) + qty;
    store.set('cart', c);
    if (!silent) toast('Додано в кошик: ' + x.name);
    return true;
  }

  /* ---------- Основний блок ---------- */
  function renderMain() {
    const { fav, owned } = lists();
    const c = cart();
    const out = it.stock < 1;
    const subscribed = out && Auth && Auth.isSubscribed(it.id);
    const prevSide = $('#productRoot [data-side]:not([hidden])');
    $('#ppMain').innerHTML = `
      <div class="pp-gallery">${N.gallery(it)}</div>
      <div class="pd-info pp-info">
        <div class="card-meta"><span>${esc(it.code)}</span><span>${esc(it.grade)}</span></div>
        <h1 id="ppTitle">${esc(it.name)}</h1>
        <a href="#reviews" class="pp-rating" id="ppRating" hidden></a>
        <p class="pp-desc">${esc(it.desc)}</p>
        <dl class="specs">
          <dt>Матеріал</dt><dd>${esc(metals[it.metal])}</dd>
          <dt>Період</dt><dd>${esc(period.label)}</dd>
          <dt>Рік</dt><dd class="mono">${it.year}</dd>
          <dt>Стан</dt><dd class="mono">${esc(it.grade)}</dd>
          <dt>Вага / склад</dt><dd>${esc(it.weight)}</dd>
          <dt>Розмір</dt><dd>${esc(it.diameter)}</dd>
          <dt>Гурт</dt><dd>${esc(it.edge)}</dd>
          ${it.series ? `<dt>Серія</dt><dd><a href="${N.seriesUrl(it.series)}">${esc(it.series)}</a></dd>` : ''}
        </dl>
        <div class="pd-price">${money(it.price)}</div>
        <div class="${out ? 'stock-no' : 'stock-ok'}">${out ? 'Немає в наявності' : 'В наявності: ' + it.stock + ' шт.'}</div>
        <div class="pd-actions">
          ${out
            ? `<button type="button" class="btn btn-primary" data-act="notify">${subscribed ? '✓ Ви підписані на сповіщення' : 'Повідомити про надходження'}</button>`
            : c[it.id]
              ? `<a class="btn btn-primary" href="./#cart">У кошику · ${c[it.id]} — оформити</a><button type="button" class="btn btn-outline" data-act="cart" aria-label="Додати ще один">+1</button>`
              : '<button type="button" class="btn btn-primary" data-act="cart">Додати в кошик</button>'}
          <button type="button" class="btn btn-outline" data-act="fav" aria-pressed="${fav.has(it.id)}">${fav.has(it.id) ? 'В обраному' : 'В обране'}</button>
          <button type="button" class="btn btn-outline" data-act="share" aria-label="Поділитися посиланням"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>
        </div>
        <label class="check"><input type="checkbox" data-act="owned" ${owned.has(it.id) ? 'checked' : ''}> Є в моїй колекції</label>
        <ul class="pp-trust">
          <li><a href="./#authenticity">Перевірено на автентичність</a> — вага, метал, деталі</li>
          <li><a href="delivery.html">Доставка Новою Поштою й Укрпоштою</a>, оплата карткою або при отриманні</li>
          <li><a href="returns.html">14 днів на повернення</a></li>
        </ul>
      </div>`;
    const sideBtn = prevSide && $(`#ppMain [data-side-btn="${prevSide.dataset.side}"]`);
    if (sideBtn) sideBtn.click();
    $('#ppSeries').innerHTML = N.seriesBlock(it, items, owned, c);
    renderCartCount();
    if (lastRating) showRating(lastRating);
  }

  /* ---------- Відгуки ---------- */
  let lastRating = null;
  let reviewsCache = [];
  let picked = []; // обрані фото для відгуку (File)

  function showRating(r) {
    const el = $('#ppRating');
    if (!el || !r.count) return;
    el.innerHTML = `${N.stars(r.avg)} <b>${r.avg.toFixed(1).replace('.', ',')}</b> · ${r.count} ${N.plural(r.count, ['відгук', 'відгуки', 'відгуків'])}`;
    el.hidden = false;
  }

  function reviewHtml(r) {
    return `
      <article class="review${r.pending ? ' is-pending' : ''}">
        <header class="review-head">
          <span class="avatar sm" aria-hidden="true">${esc((r.name || '?').charAt(0).toUpperCase())}</span>
          <div>
            <b>${esc(r.name)}</b>${r.verified ? ' <span class="verified">✓ Купив у Numix</span>' : ''}
            <div class="small">${dateFmt(r.date)}${r.pending ? ' · <span class="pending-label">на модерації — бачите лише ви</span>' : ''}</div>
          </div>
          ${N.stars(r.rating, 15)}
        </header>
        <p>${esc(r.text).replace(/\n/g, '<br>')}</p>
        ${r.photos && r.photos.length ? `<div class="review-photos">${r.photos.map((src, i) => `
          <button type="button" class="review-photo" data-review-photo="${esc(r.id)}" data-index="${i}" aria-label="Фото ${i + 1} до відгуку ${esc(r.name)}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </article>`;
  }

  function formHtml() {
    return `
      <form class="form review-form" data-review-form novalidate>
        <h3>Ваш відгук</h3>
        <fieldset class="rate">
          <legend>Оцінка</legend>
          <div class="rate-stars">
            ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" value="${n}" id="rate${n}"><label for="rate${n}" title="${n} з 5"><span class="sr-only">${n} з 5</span></label>`).join('')}
          </div>
        </fieldset>
        <label class="field">Враження про предмет, стан, упаковку, доставку
          <textarea name="text" rows="4" maxlength="2000" required placeholder="Що сподобалося? Чи відповідає стан опису?"></textarea>
        </label>
        <div class="field">
          <span>Фото — до 3 шт.</span>
          <div class="photo-row">
            <div class="photo-previews" data-previews></div>
            <label class="photo-add"><input type="file" accept="image/*" multiple data-photo-input class="sr-only"><span aria-hidden="true">+</span><span class="small">Додати фото</span></label>
          </div>
        </div>
        <p class="auth-msg error" data-review-error hidden></p>
        <div class="review-submit">
          <button type="submit" class="btn btn-primary">Надіслати відгук</button>
          <span class="small">Відгук з’явиться після перевірки модератором.</span>
        </div>
      </form>`;
  }

  function renderPreviews() {
    const box = $('[data-previews]');
    if (!box) return;
    box.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
    box.innerHTML = picked.map((f, i) => `
      <span class="photo-preview"><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-unpick="${i}" aria-label="Прибрати фото ${i + 1}">✕</button></span>`).join('');
    $('.photo-add').hidden = picked.length >= 3;
  }

  async function renderReviews() {
    const box = $('#reviews');
    box.innerHTML = '<h2>Відгуки</h2><p class="small">Завантаження відгуків…</p>';
    let list = [];
    try { list = await Auth.listReviews(it.id); }
    catch (e) {
      console.warn('[Numix] Відгуки не завантажились:', e.message);
      box.innerHTML = '<h2>Відгуки</h2><p class="small">Не вдалося завантажити відгуки. Спробуйте оновити сторінку.</p>';
      return;
    }
    reviewsCache = list;
    const published = list.filter((r) => !r.pending);
    const minePending = list.filter((r) => r.pending && r.mine);
    const shown = [...minePending, ...published];
    const count = published.length;
    const avg = count ? published.reduce((s, r) => s + r.rating, 0) / count : 0;
    lastRating = { avg, count };
    showRating(lastRating);
    productLd(lastRating);
    const dist = [5, 4, 3, 2, 1].map((n) => [n, published.filter((r) => r.rating === n).length]);
    const alreadyWrote = list.some((r) => r.mine);

    box.innerHTML = `
      <h2>Відгуки${count ? ` <span class="count">${count}</span>` : ''}</h2>
      <div class="reviews-layout">
        <aside class="reviews-summary bento">
          ${count ? `
            <div class="rs-score"><b>${avg.toFixed(1).replace('.', ',')}</b>${N.stars(avg, 20)}<span class="small">${count} ${N.plural(count, ['відгук', 'відгуки', 'відгуків'])}</span></div>
            <ul class="rs-dist">${dist.map(([n, k]) => `<li><span class="mono">${n}★</span><span class="rs-bar"><i style="width:${count ? (k / count) * 100 : 0}%"></i></span><span class="mono small">${k}</span></li>`).join('')}</ul>`
            : '<p class="rs-empty"><b>Ще немає відгуків.</b><br><span class="small">Купували цей предмет? Будьте першим — розкажіть про стан і додайте фото.</span></p>'}
          ${Auth.user
            ? (alreadyWrote ? '<p class="small" style="margin:0">Дякуємо, ваш відгук уже є.</p>' : '')
            : '<button type="button" class="btn btn-outline btn-block" data-open-auth="login">Увійти, щоб залишити відгук</button>'}
        </aside>
        <div class="reviews-main">
          ${Auth.user && !alreadyWrote ? formHtml() : ''}
          ${shown.length ? `<div class="review-list">${shown.map(reviewHtml).join('')}</div>` : ''}
        </div>
      </div>`;
    picked = [];
  }

  async function submitReview(form) {
    const err = $('[data-review-error]', form);
    const btn = $('[type="submit"]', form);
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = picked.length ? 'Завантажуємо фото…' : 'Надсилаємо…';
    try {
      const rating = form.rating.value;
      if (!rating) throw new Error('Поставте оцінку від 1 до 5 зірок');
      // У демо фото зберігаються в браузері, тому стискаємо сильніше.
      const side = Auth.mode === 'supabase' ? 1600 : 800;
      const photos = await Promise.all(picked.map((f) => N.compressImage(f, side, Auth.mode === 'supabase' ? 0.85 : 0.72)));
      await Auth.addReview(it.id, { rating, text: form.text.value, photos });
      toast('Дякуємо! Відгук з’явиться після перевірки');
      await renderReviews();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Надіслати відгук';
    }
  }

  /* ---------- Схожі предмети ---------- */
  function renderRelated() {
    const sameSeries = (x) => (it.series && x.series === it.series ? 1 : 0);
    const list = items
      .filter((x) => x.cat === it.cat && x.id !== it.id)
      .sort((a, b) => sameSeries(b) - sameSeries(a)
        || Math.abs(Math.log(a.price / it.price)) - Math.abs(Math.log(b.price / it.price)))
      .slice(0, 4);
    if (!list.length) { $('#ppRelated').hidden = true; return; }
    $('#ppRelated').innerHTML = `
      <h2>Схожі предмети</h2>
      <div class="related">${list.map((x) => `
        <a class="related-card" href="${N.productUrl(x.id)}">
          <span class="related-media">${N.visual(x)}</span>
          <span class="small mono">${esc(x.code)} · ${esc(x.grade)}</span>
          <b>${esc(x.name)}</b>
          <span class="price">${money(x.price)}</span>
        </a>`).join('')}
      </div>`;
  }

  /* ---------- Розмітка й обробники ---------- */
  root.innerHTML = `
    <article class="pp" aria-labelledby="ppTitle">
      <div class="pp-main" id="ppMain"></div>
      <div id="ppSeries"></div>
      <section class="reviews" id="reviews" aria-label="Відгуки"></section>
      <section class="pp-related" id="ppRelated" aria-label="Схожі предмети"></section>
    </article>`;

  root.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]');
    if (a && a.dataset.act !== 'owned') {
      const act = a.dataset.act;
      if (act === 'cart') { if (addToCart(it.id)) renderMain(); }
      if (act === 'fav') toggle('fav');
      if (act === 'notify') N.openNotify(it, renderMain);
      if (act === 'share') {
        const data = { title: it.name, text: `${it.name} — ${money(it.price)}`, url };
        try {
          if (navigator.share) await navigator.share(data);
          else { await navigator.clipboard.writeText(url); toast('Посилання скопійовано'); }
        } catch (ex) { if (ex.name !== 'AbortError') toast('Не вдалося поділитися'); }
      }
      return;
    }
    const sb = e.target.closest('[data-series-buy]');
    if (sb) {
      const missing = N.seriesMissing(N.seriesItems(items, it), lists().owned, cart());
      const added = missing.filter((x) => addToCart(x.id, 1, true)).length;
      toast(`Додано в кошик: ${added} ${N.plural(added, ['предмет', 'предмети', 'предметів'])} із серії`);
      renderMain();
      return;
    }
    const ph = e.target.closest('[data-review-photo]');
    if (ph) {
      const r = reviewsCache.find((x) => x.id === ph.dataset.reviewPhoto);
      N.openLightbox(r.photos.map((src, i) => ({ label: `Фото ${i + 1}`, html: `<img src="${esc(src)}" alt="Фото покупця ${i + 1}">` })), Number(ph.dataset.index));
      return;
    }
    const un = e.target.closest('[data-unpick]');
    if (un) { picked.splice(Number(un.dataset.unpick), 1); renderPreviews(); }
  });

  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-act="owned"]')) toggle('owned');
    if (e.target.matches('[data-photo-input]')) {
      const files = [...e.target.files].filter((f) => /^image\//.test(f.type));
      if (picked.length + files.length > 3) toast('Можна додати до 3 фото');
      picked = [...picked, ...files].slice(0, 3);
      e.target.value = '';
      renderPreviews();
    }
  });

  root.addEventListener('submit', (e) => {
    if (e.target.matches('[data-review-form]')) { e.preventDefault(); submitReview(e.target); }
  });

  window.addEventListener('storage', (e) => { if (e.key === 'numix:cart') renderMain(); });

  renderMain();
  renderRelated();
  await Auth.ready;
  renderMain();
  renderReviews();
  Auth.on((user, event) => {
    if (event === 'data') return; // наші власні збереження
    renderMain();
    if (event !== 'profile') renderReviews();
  });
})();
