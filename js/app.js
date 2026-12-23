(async function () {
  'use strict';

  await window.CATALOG.ready; // каталог із Supabase або демо з data.js (див. js/catalog.js)
  const { categories, periods, grades, metals, items } = window.CATALOG;
  const byId = new Map(items.map((it) => [it.id, it]));
  const MAX_COMPARE = 4;
  const fmt = new Intl.NumberFormat('uk-UA');
  const money = (n) => fmt.format(n) + ' ₴';
  const $ = (sel, root = document) => root.querySelector(sel);
  const N = window.Numix; // спільні частини: галерея, серії, «Повідомити» (js/common.js)

  /* ---------- Збереження ---------- */
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('numix:' + key); return v ? JSON.parse(v) : fallback; }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('numix:' + key, JSON.stringify(value)); } catch (e) { /* приватний режим */ }
    }
  };

  /* ---------- Стан ---------- */
  const state = {
    cat: 'coins',
    query: '',
    periods: new Set(),
    yearFrom: null,
    yearTo: null,
    grades: new Set(),
    priceMin: null,
    priceMax: null,
    inStock: false,
    notOwned: false,
    metalSel: new Set(),
    sort: 'new',
    view: store.get('view', 'grid'),
    onlyFav: false,
    onlyOwned: false,
    compare: new Set(),
    cart: store.get('cart', {}),
    fav: new Set(store.get('fav', [])),
    owned: new Set(store.get('owned', [])),
    series: null,
    denoms: new Set(),
    onlyNew: false,
    onlySale: false
  };

  // Посилання на каталог можуть містити параметри: ?cat=sets, ?series=…, ?q=…
  const params = new URLSearchParams(location.search);
  if (categories.some((c) => c.id === params.get('cat'))) state.cat = params.get('cat');
  if (params.get('series') && items.some((it) => it.series === params.get('series'))) {
    state.series = params.get('series');
    state.cat = items.find((it) => it.series === state.series).cat;
  }
  if (params.get('q')) state.query = params.get('q').slice(0, 80);
  // ?new=1 — новинки, ?sale=1 — знижки: відкриваємо першу категорію, де такі є.
  if (params.get('new') === '1') state.onlyNew = true;
  if (params.get('sale') === '1') state.onlySale = true;
  if ((state.onlyNew || state.onlySale) && !params.get('cat')) {
    const hit = categories.find((c) => items.some((it) => it.cat === c.id && (!state.onlyNew || it.isNew) && (!state.onlySale || it.oldPrice > it.price)));
    if (hit) state.cat = hit.id;
  }

  /* Обране та колекція: у гостя — в localStorage, у користувача — в його акаунті. */
  const Auth = window.Auth;
  const loggedIn = () => !!(Auth && Auth.user);
  let syncTimer;

  const persist = () => {
    store.set('cart', state.cart);
    store.set('view', state.view);
    if (loggedIn()) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        Auth.updateData({ fav: [...state.fav], owned: [...state.owned] })
          .catch((e) => toast('Не вдалося зберегти: ' + e.message));
      }, 400);
    } else {
      store.set('fav', [...state.fav]);
      store.set('owned', [...state.owned]);
    }
  };

  if (Auth) {
    let authSeen = false;
    const onAuth = (user, event) => {
      authSeen = true;
      if (event === 'data' || event === 'profile') return; // наші власні збереження
      if (user) {
        // Переносимо в акаунт те, що гість встиг додати до входу.
        const guestFav = store.get('fav', []);
        const guestOwned = store.get('owned', []);
        state.fav = new Set([...(user.data.fav || []), ...guestFav]);
        state.owned = new Set([...(user.data.owned || []), ...guestOwned]);
        if (guestFav.length || guestOwned.length) {
          store.set('fav', []);
          store.set('owned', []);
          persist();
        }
      } else {
        state.fav = new Set(store.get('fav', []));
        state.owned = new Set(store.get('owned', []));
        state.onlyFav = false;
        state.onlyOwned = false;
      }
      refresh();
      if (cartOpen && cartStep === 'checkout') renderCart();
    };
    Auth.on(onAuth);
    // Каталог міг вантажитися довше, ніж відновлювалася сесія, — тоді подію входу ми пропустили.
    Auth.ready.then(() => { if (!authSeen && Auth.user) onAuth(Auth.user, 'restore'); });
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Зображення предметів (фото або CSS-заглушки) ---------- */
  const visual = (it) => N.visual(it);

  const heartSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';

  /* ---------- Пошук ---------- */
  const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
  function searchHit(it, q) {
    const cat = categories.find((c) => c.id === it.cat);
    const period = periods.find((p) => p.id === it.period);
    const hay = [it.name, it.code, it.year, metals[it.metal], it.grade, it.desc, it.series, it.denomination, cat && cat.label, cat && cat.title, period && period.label]
      .join(' ').toLowerCase();
    return words(q).every((w) => hay.includes(w));
  }

  /* Підсвічує в назві слова із запиту */
  function highlight(text, q) {
    const lower = text.toLowerCase();
    const mark = new Array(text.length).fill(false);
    words(q).forEach((w) => {
      let i = lower.indexOf(w);
      while (i !== -1) { mark.fill(true, i, i + w.length); i = lower.indexOf(w, i + w.length); }
    });
    let out = '', open = false;
    for (let i = 0; i < text.length; i++) {
      if (mark[i] !== open) { out += mark[i] ? '<mark>' : '</mark>'; open = mark[i]; }
      out += esc(text[i]);
    }
    return out + (open ? '</mark>' : '');
  }

  /* ---------- Фільтрація ---------- */
  const inCategory = () => items.filter((it) => it.cat === state.cat);

  function matches(it, skip) {
    if (it.cat !== state.cat) return false;
    if (state.query && !searchHit(it, state.query)) return false;
    if (skip !== 'series' && state.series && it.series !== state.series) return false;
    if (skip !== 'denom' && state.denoms.size && !state.denoms.has(it.denomination)) return false;
    if (state.onlyNew && !it.isNew) return false;
    if (state.onlySale && !(it.oldPrice > it.price)) return false;
    if (skip !== 'period' && state.periods.size && !state.periods.has(it.period)) return false;
    if (state.yearFrom != null && it.year < state.yearFrom) return false;
    if (state.yearTo != null && it.year > state.yearTo) return false;
    if (skip !== 'grade' && state.grades.size && !state.grades.has(it.grade)) return false;
    if (skip !== 'price' && state.priceMin != null && it.price < state.priceMin) return false;
    if (skip !== 'price' && state.priceMax != null && it.price > state.priceMax) return false;
    if (state.inStock && it.stock < 1) return false;
    if (state.notOwned && state.owned.has(it.id)) return false;
    if (skip !== 'metal' && state.metalSel.size && !state.metalSel.has(it.metal)) return false;
    if (state.onlyFav && !state.fav.has(it.id)) return false;
    if (state.onlyOwned && !state.owned.has(it.id)) return false;
    return true;
  }

  const sorters = {
    'new': (a, b) => b.year - a.year || a.name.localeCompare(b.name, 'uk'),
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    'year-asc': (a, b) => a.year - b.year,
    'year-desc': (a, b) => b.year - a.year,
    'name': (a, b) => a.name.localeCompare(b.name, 'uk')
  };

  /* ---------- Рендер: категорії та фільтри ---------- */
  const catVisual = {
    coins: { cat: 'coins', metal: 'gold' },
    sets: { cat: 'sets' },
    banknotes: { cat: 'banknotes', hue: 40 },
    medals: { cat: 'medals', metal: 'silver' },
    accessories: { cat: 'accessories' }
  };

  function renderTabs() {
    $('#tabs').innerHTML = categories.map((c) => {
      const n = items.filter((it) => it.cat === c.id).length;
      return `<button type="button" class="tab" data-cat="${c.id}" ${c.id === state.cat ? 'aria-current="page"' : ''}>
        <span class="tab-visual" aria-hidden="true"><span class="thumb">${visual(catVisual[c.id] || { cat: c.id, metal: 'gold' })}</span></span>
        <span class="tab-text"><span class="tab-label">${esc(c.label)}</span><span class="tab-num">${n} ${plural(n, ['позиція', 'позиції', 'позицій'])}</span></span>
      </button>`;
    }).join('');
    const cat = categories.find((c) => c.id === state.cat);
    let title = cat.title;
    if (state.onlyFav) title = 'Обране: ' + cat.label.toLowerCase();
    if (state.onlyOwned) title = 'Моя колекція: ' + cat.label.toLowerCase();
    $('#pageTitle').textContent = title;
    $('#crumbs').textContent = 'Каталог / ' + cat.label;
    document.title = cat.title + ' — Numix';
  }

  /* Ціна: повзунок у логарифмічній шкалі (від десятків до сотень тисяч гривень) */
  const STEPS = 1000;
  const BINS = 28;
  let priceLo = 1, priceHi = 2;
  const niceRound = (v) => {
    const step = v < 100 ? 5 : v < 1000 ? 10 : v < 10000 ? 100 : 1000;
    return Math.round(v / step) * step;
  };
  const posToPrice = (pos) => {
    if (pos <= 0) return priceLo;
    if (pos >= STEPS) return priceHi;
    const v = Math.exp(Math.log(priceLo) + (Math.log(priceHi) - Math.log(priceLo)) * pos / STEPS);
    return Math.min(priceHi, Math.max(priceLo, niceRound(v)));
  };
  const priceToPos = (v) => Math.round((Math.log(Math.max(v, priceLo)) - Math.log(priceLo)) / (Math.log(priceHi) - Math.log(priceLo)) * STEPS);

  function priceBounds() {
    const ps = inCategory().map((it) => it.price);
    priceLo = Math.max(1, Math.min(...ps));
    priceHi = Math.max(priceLo + 1, Math.max(...ps));
  }

  function paintPrice() {
    const lo = Number($('#priceLo').value), hi = Number($('#priceHi').value);
    const box = $('#priceRange');
    box.style.setProperty('--a', (lo / STEPS * 100) + '%');
    box.style.setProperty('--b', (hi / STEPS * 100) + '%');
    box.classList.toggle('lo-top', lo >= STEPS - 5);
    $('#priceLoOut').textContent = money(state.priceMin ?? priceLo);
    $('#priceHiOut').textContent = money(state.priceMax ?? priceHi);
  }

  const periodYears = { rus: 'X–XIII ст.', unr: '1917–1921', ussr: '1922–1991', ua: 'з 1991' };
  const gradeInfo = {
    VF: 'VF, Very Fine — помітні сліди обігу, дрібні деталі стерті',
    XF: 'XF, Extremely Fine — незначні сліди обігу',
    AU: 'AU, About Uncirculated — ледь помітні сліди обігу',
    UNC: 'UNC, Uncirculated — без слідів обігу',
    BU: 'BU, Brilliant Uncirculated — без обігу, з первісним блиском',
    PROOF: 'PROOF — дзеркальне колекційне карбування'
  };
  // На сенсорному екрані навести курсор нема чим — там опис показується після дотику.
  const GRADE_HINT = 'Що правіше на шкалі, то кращий стан. '
    + (matchMedia('(hover: hover)').matches ? 'Наведіть, щоб побачити опис.' : 'Торкніться, щоб побачити опис.');
  $('#gradeHint').textContent = GRADE_HINT;

  function activeFilterCount() {
    return state.periods.size + state.grades.size + state.metalSel.size +
      (state.priceMin != null || state.priceMax != null ? 1 : 0) +
      (state.yearFrom != null || state.yearTo != null ? 1 : 0) +
      (state.inStock ? 1 : 0) + (state.notOwned ? 1 : 0) +
      (state.series ? 1 : 0) + state.denoms.size + (state.onlyNew ? 1 : 0) + (state.onlySale ? 1 : 0);
  }

  /* Поля, які не перемальовуються під час введення: роки, повзунки, перемикачі */
  function renderFilters() {
    priceBounds();
    $('#priceLo').value = state.priceMin != null ? priceToPos(state.priceMin) : 0;
    $('#priceHi').value = state.priceMax != null ? priceToPos(state.priceMax) : STEPS;
    paintPrice();
    $('#yearFrom').value = state.yearFrom ?? '';
    $('#yearTo').value = state.yearTo ?? '';
    $('#inStock').checked = state.inStock;
    $('#notOwned').checked = state.notOwned;
    $('#onlyNew').checked = state.onlyNew;
    $('#onlySale').checked = state.onlySale;
    renderFacets();
  }

  /* Опції з живими лічильниками: скільки знайдеться, якщо обрати */
  function renderFacets() {
    const focused = document.activeElement;
    const focusKey = focused && focused.dataset && ['metal', 'grade', 'period'].find((k) => focused.dataset[k]);
    const focusVal = focusKey && focused.dataset[focusKey];

    const pool = inCategory();

    // Метал — можна обрати кілька
    const present = Object.keys(metals).filter((k) => pool.some((it) => it.metal === k));
    state.metalSel.forEach((k) => { if (!present.includes(k)) state.metalSel.delete(k); });
    const poolM = items.filter((it) => matches(it, 'metal'));
    $('#metalField').hidden = present.length < 2;
    $('#metalList').innerHTML = present.map((k) => {
      const n = poolM.filter((it) => it.metal === k).length;
      const on = state.metalSel.has(k);
      return `<button type="button" class="metal-opt" data-metal="${k}" aria-pressed="${on}" ${n || on ? '' : 'disabled'}>
        <i class="swatch sw-${k}" aria-hidden="true"></i><span>${esc(metals[k])}</span><b class="num">${n}</b>
      </button>`;
    }).join('');

    // Епоха — таймлайн
    const poolP = items.filter((it) => matches(it, 'period'));
    $('#periodList').innerHTML = periods.map((p) => {
      const n = poolP.filter((it) => it.period === p.id).length;
      const on = state.periods.has(p.id);
      return `<label class="tl-item${n || on ? '' : ' is-empty'}">
        <input type="checkbox" data-period="${p.id}" ${on ? 'checked' : ''}>
        <span class="tl-dot" aria-hidden="true"></span>
        <span class="tl-text"><span class="tl-label">${esc(p.label.split(',')[0])}</span><span class="tl-years">${esc(periodYears[p.id] || '')}</span></span>
        <span class="num">${n}</span>
      </label>`;
    }).join('');

    // Стан — шкала
    const poolG = items.filter((it) => matches(it, 'grade'));
    $('#gradeList').innerHTML = grades.map((g) => {
      const n = poolG.filter((it) => it.grade === g).length;
      const on = state.grades.has(g);
      return `<button type="button" class="grade" data-grade="${g}" aria-pressed="${on}" aria-label="${esc(gradeInfo[g] || g)}: ${n}" ${n || on ? '' : 'disabled'}>
        <b>${g}</b><small>${n}</small>
      </button>`;
    }).join('');

    // Серія й номінал — чипи з лічильниками
    const chipList = (field, list, key, all, selected) => {
      $(field).hidden = all.length < 2 && !all.some(selected);
      $(list).innerHTML = all.map(([val, n]) => {
        const on = selected(val);
        return `<button type="button" class="chip" data-${key}="${esc(val)}" aria-pressed="${on}" ${n || on ? '' : 'disabled'}>${esc(val)} <span class="num">${n}</span></button>`;
      }).join('');
    };
    const countBy = (poolF, prop, sort) => {
      const vals = [...new Set(pool.map((it) => it[prop]).filter(Boolean))].sort(sort);
      return vals.map((v) => [v, poolF.filter((it) => it[prop] === v).length]);
    };
    chipList('#seriesField', '#seriesList', 'series', countBy(items.filter((it) => matches(it, 'series')), 'series', (a, b) => a.localeCompare(b, 'uk')), (v) => state.series === v);
    const unitRank = (v) => (/копій/.test(v) ? 0 : 1);
    chipList('#denomField', '#denomList', 'denom', countBy(items.filter((it) => matches(it, 'denom')), 'denomination',
      (a, b) => unitRank(a) - unitRank(b) || parseFloat(a) - parseFloat(b) || a.localeCompare(b, 'uk')), (v) => state.denoms.has(v));

    // Гістограма цін
    const poolPrice = items.filter((it) => matches(it, 'price'));
    const bins = new Array(BINS).fill(0);
    poolPrice.forEach((it) => { bins[Math.min(BINS - 1, Math.max(0, Math.floor(priceToPos(it.price) / STEPS * BINS)))]++; });
    const top = Math.max(1, ...bins);
    const a = Number($('#priceLo').value) / STEPS * BINS, b = Number($('#priceHi').value) / STEPS * BINS;
    $('#priceHisto').innerHTML = bins.map((n, i) =>
      `<i class="${i + 1 > a && i < b ? 'on' : ''}" style="--h:${n ? Math.max(14, n / top * 100) : 4}%"></i>`
    ).join('');

    // Лічильник активних фільтрів
    const count = activeFilterCount();
    document.querySelectorAll('[data-filter-count]').forEach((el) => { el.textContent = count; el.hidden = !count; });

    if (focusKey) {
      const el = document.querySelector(`#filters [data-${focusKey}="${focusVal}"]`);
      if (el && !el.disabled) el.focus();
    }
  }

  function renderActiveFilters() {
    const tags = [];
    if (state.query) tags.push(['query', `«${state.query}»`]);
    if (state.series) tags.push(['series', `Серія «${state.series}»`]);
    state.denoms.forEach((d) => tags.push(['denom:' + d, d]));
    if (state.onlyNew) tags.push(['onlyNew', 'Новинки']);
    if (state.onlySale) tags.push(['onlySale', 'Зі знижкою']);
    state.periods.forEach((p) => tags.push(['period:' + p, periods.find((x) => x.id === p).label]));
    if (state.yearFrom != null) tags.push(['yearFrom', 'від ' + state.yearFrom]);
    if (state.yearTo != null) tags.push(['yearTo', 'до ' + state.yearTo]);
    state.grades.forEach((g) => tags.push(['grade:' + g, g]));
    if (state.priceMin != null || state.priceMax != null) tags.push(['price', money(state.priceMin ?? priceLo) + ' – ' + money(state.priceMax ?? priceHi)]);
    if (state.inStock) tags.push(['inStock', 'В наявності']);
    if (state.notOwned) tags.push(['notOwned', 'Немає в колекції']);
    state.metalSel.forEach((m) => tags.push(['metal:' + m, metals[m]]));
    if (state.onlyFav) tags.push(['onlyFav', 'Лише обране']);
    if (state.onlyOwned) tags.push(['onlyOwned', 'Лише моя колекція']);
    $('#activeFilters').innerHTML = tags.map(([key, label]) =>
      `<button type="button" class="tag" data-remove="${esc(key)}" aria-label="Прибрати фільтр: ${esc(label)}">${esc(label)} <span aria-hidden="true">×</span></button>`
    ).join('');
  }

  /* ---------- Рендер: результати ---------- */
  function cardHtml(it) {
    const fav = state.fav.has(it.id);
    const owned = state.owned.has(it.id);
    const out = it.stock < 1;
    return `
      <article class="card">
        <button type="button" class="fav-btn" data-action="fav" data-id="${it.id}" aria-pressed="${fav}" aria-label="${fav ? 'Прибрати з обраного' : 'Додати в обране'}: ${esc(it.name)}">${heartSvg}</button>
        <button type="button" class="card-media" data-action="open" data-id="${it.id}" aria-label="Детальніше: ${esc(it.name)}">
          ${visual(it)}
          ${N.badgesHtml(it)}
          ${owned ? '<span class="badge owned">У колекції</span>' : ''}
        </button>
        <div class="card-meta"><span>${esc(it.code)}</span><span>${esc(it.grade)}</span></div>
        <h3><a href="${N.productUrl(it.id)}" data-action="open" data-id="${it.id}">${esc(it.name)}</a></h3>
        <dl class="specs">
          <dt>Матеріал</dt><dd>${esc(metals[it.metal])}</dd>
          <dt>Рік</dt><dd class="mono">${it.year}</dd>
        </dl>
        <div class="card-foot">
          <span class="price-wrap">${N.priceHtml(it)}</span>
          <label class="cmp"><input type="checkbox" data-action="compare" data-id="${it.id}" ${state.compare.has(it.id) ? 'checked' : ''}> Порівняти</label>
        </div>
        <div class="card-actions">
          ${out
            ? `<button type="button" class="btn btn-outline" data-action="notify" data-id="${it.id}">Повідомити</button>`
            : `<button type="button" class="btn btn-primary" data-action="cart" data-id="${it.id}">${state.cart[it.id] ? 'У кошику · ' + state.cart[it.id] : 'У кошик'}</button>`}
        </div>
      </article>`;
  }

  function rowHtml(it) {
    const out = it.stock < 1;
    return `
      <tr>
        <td><div class="thumb-cell"><div class="thumb">${visual(it)}</div></div></td>
        <td class="mono">${esc(it.code)}</td>
        <td><a class="name-btn" href="${N.productUrl(it.id)}" data-action="open" data-id="${it.id}">${esc(it.name)}</a></td>
        <td>${esc(metals[it.metal])}</td>
        <td class="mono">${it.year}</td>
        <td class="mono">${esc(it.grade)}</td>
        <td class="mono" style="color:var(--ink);font-weight:600">${money(it.price)}${N.discount(it) ? ` <span class="sale-tag">−${N.discount(it)}%</span>` : ''}</td>
        <td>${out
          ? `<button type="button" class="btn btn-outline" data-action="notify" data-id="${it.id}">Повідомити</button>`
          : `<button type="button" class="btn btn-primary" data-action="cart" data-id="${it.id}">У кошик</button>`}</td>
      </tr>`;
  }

  function renderResults() {
    const list = items.filter((it) => matches(it)).sort(sorters[state.sort]);
    $('#resultCount').textContent = list.length + ' ' + plural(list.length, ['позиція', 'позиції', 'позицій']);
    $('#filtersApply').textContent = list.length ? `Показати ${list.length} ${plural(list.length, ['позицію', 'позиції', 'позицій'])}` : 'Нічого не знайдено';
    const isGrid = state.view === 'grid';
    $('#grid').hidden = !isGrid || !list.length;
    $('#tableWrap').hidden = isGrid || !list.length;
    $('#empty').hidden = list.length > 0;
    if (isGrid) $('#grid').innerHTML = list.map(cardHtml).join('');
    else $('#tableBody').innerHTML = list.map(rowHtml).join('');
    document.querySelectorAll('.segmented button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  }

  function plural(n, forms) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
  }

  function renderCounters() {
    const cartCount = Object.values(state.cart).reduce((a, b) => a + b, 0);
    const setCount = (key, n) => document.querySelectorAll(`[data-count="${key}"]`).forEach((el) => {
      el.textContent = n;
      el.toggleAttribute('data-zero', !n); // на телефоні нульовий лічильник ховається
    });
    setCount('cart', cartCount);
    setCount('fav', state.fav.size);
    setCount('collection', state.owned.size);
    $('#favBtn').setAttribute('aria-pressed', String(state.onlyFav));
    $('#collectionBtn').setAttribute('aria-pressed', String(state.onlyOwned));
    $('#compareBar').hidden = state.compare.size === 0;
    $('#compareCount').textContent = state.compare.size;
    document.body.style.paddingBottom = state.compare.size ? '72px' : '';
  }

  function renderAll() {
    renderTabs();
    renderFilters();
    renderActiveFilters();
    renderResults();
    renderCounters();
  }

  function refresh() {
    renderFacets();
    renderActiveFilters();
    renderResults();
    renderCounters();
    renderTabs();
  }

  /* ---------- Повідомлення ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  /* ---------- Дії з товаром ---------- */
  function addToCart(id, qty = 1) {
    const it = byId.get(id);
    const current = state.cart[id] || 0;
    if (current + qty > it.stock) { toast('Більше немає в наявності'); return; }
    state.cart[id] = current + qty;
    persist();
    toast('Додано в кошик: ' + it.name);
    refresh();
    if (cartOpen) renderCart();
    if (productDialog.open) openProduct(productDialog.dataset.id);
  }

  // «Додати відсутні в кошик» для серії
  function buySeries(name) {
    const it = items.find((x) => x.series === name);
    const missing = N.seriesMissing(N.seriesItems(items, it), state.owned, state.cart);
    if (!missing.length) return;
    missing.forEach((x) => { state.cart[x.id] = 1; });
    persist();
    toast(`Додано в кошик: ${missing.length} ${plural(missing.length, ['предмет', 'предмети', 'предметів'])} із серії`);
    refresh();
    if (productDialog.open) openProduct(productDialog.dataset.id);
  }

  function toggleFav(id) {
    state.fav.has(id) ? state.fav.delete(id) : state.fav.add(id);
    persist();
    refresh();
  }

  function toggleOwned(id) {
    state.owned.has(id) ? state.owned.delete(id) : state.owned.add(id);
    persist();
    refresh();
    if (productDialog.open) openProduct(productDialog.dataset.id);
  }

  function toggleCompare(id, input) {
    if (state.compare.has(id)) state.compare.delete(id);
    else if (state.compare.size >= MAX_COMPARE) {
      if (input) input.checked = false;
      toast('Можна порівняти до ' + MAX_COMPARE + ' предметів');
      return;
    } else state.compare.add(id);
    renderCounters();
  }

  /* ---------- Картка товару ---------- */
  const productDialog = $('#productDialog');

  function openProduct(id) {
    const it = byId.get(id);
    const cat = categories.find((c) => c.id === it.cat);
    const period = periods.find((p) => p.id === it.period);
    const out = it.stock < 1;
    const owned = state.owned.has(id);
    const fav = state.fav.has(id);
    const subscribed = out && Auth && Auth.isSubscribed(id);
    const prevSide = productDialog.open && $('#productBody [data-side]:not([hidden])');
    $('#productBody').innerHTML = `
      <div class="dialog-head">
        <span class="crumbs" style="margin:0">${esc(cat.label)} / ${esc(it.code)}</span>
        <div class="dialog-head-actions">
          <a class="btn btn-outline btn-sm" href="${N.productUrl(id)}">Сторінка товару</a>
          <button type="button" class="icon-btn" data-close aria-label="Закрити">✕</button>
        </div>
      </div>
      <div class="pd">
        <div class="pd-gallery">${N.gallery(it)}</div>
        <div class="pd-info">
          <h2 id="pdTitle">${esc(it.name)}</h2>
          <p style="margin:0;color:var(--muted)">${esc(it.desc)}</p>
          ${N.specsHtml(it)}
          <div class="pd-price-row">${N.priceHtml(it, 'pd-price')}${N.discount(it) ? `<span class="badge sale">−${N.discount(it)}%</span>` : ''}${it.isNew ? '<span class="badge new">Новинка</span>' : ''}</div>
          <div class="${out ? 'stock-no' : 'stock-ok'}">${out ? 'Немає в наявності' : 'В наявності: ' + it.stock + ' шт.'}</div>
          <div class="pd-actions">
            ${out
              ? `<button type="button" class="btn btn-primary" data-action="notify" data-id="${id}">${subscribed ? '✓ Ви підписані на сповіщення' : 'Повідомити про надходження'}</button>`
              : `<button type="button" class="btn btn-primary" data-action="cart" data-id="${id}">${state.cart[id] ? 'У кошику · ' + state.cart[id] + ' — додати ще' : 'Додати в кошик'}</button>`}
            <button type="button" class="btn btn-outline" data-action="fav" data-id="${id}" aria-pressed="${fav}">${fav ? 'В обраному' : 'В обране'}</button>
          </div>
          ${out ? '' : `<button type="button" class="link-btn accent quick-buy" data-action="quick" data-id="${id}">Купити в один клік →</button>`}
          <label class="check"><input type="checkbox" data-action="owned" data-id="${id}" ${owned ? 'checked' : ''}> Є в моїй колекції</label>
        </div>
      </div>
      ${N.seriesBlock(it, items, state.owned, state.cart)}`;
    // Після оновлення картки (кошик, колекція) лишаємо ту сторону монети, яку роздивлялися.
    const sideBtn = prevSide && productDialog.dataset.id === id && $(`#productBody [data-side-btn="${prevSide.dataset.side}"]`);
    if (sideBtn) sideBtn.click();
    productDialog.dataset.id = id;
    if (!productDialog.open) productDialog.showModal();
  }

  /* ---------- Порівняння ---------- */
  const compareDialog = $('#compareDialog');

  function openCompare() {
    const list = [...state.compare].map((id) => byId.get(id));
    const rows = [
      ['Код', (it) => it.code],
      ['Категорія', (it) => categories.find((c) => c.id === it.cat).label],
      ['Номінал', (it) => it.denomination || '—'],
      ['Матеріал', (it) => metals[it.metal]],
      ['Проба', (it) => it.fineness || '—'],
      ['Тираж', (it) => (it.mintage ? fmt.format(it.mintage) + ' шт.' : '—')],
      ['Період', (it) => periods.find((p) => p.id === it.period).label],
      ['Рік', (it) => it.year],
      ['Стан', (it) => it.grade],
      ['Вага / склад', (it) => it.weight],
      ['Розмір', (it) => it.diameter],
      ['Гурт', (it) => it.edge],
      ['Ціна', (it) => money(it.price)],
      ['Наявність', (it) => (it.stock > 0 ? it.stock + ' шт.' : 'Немає')]
    ];
    const head = `<tr><th></th>${list.map((it) => `<th><div class="thumb-cell" style="width:100%;height:90px"><div style="transform:scale(.6)">${visual(it)}</div></div><div style="text-transform:none;font-family:var(--sans);font-size:14px;color:var(--ink);font-weight:600;letter-spacing:0;white-space:normal">${esc(it.name)}</div></th>`).join('')}</tr>`;
    const body = rows.map(([label, get]) => {
      const vals = list.map(get);
      const diff = new Set(vals.map(String)).size > 1;
      return `<tr class="${diff ? 'diff' : ''}"><td>${label}</td>${vals.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`;
    }).join('');
    const actions = `<tr><td></td>${list.map((it) => `<td>${it.stock > 0 ? `<button type="button" class="btn btn-primary" data-action="cart" data-id="${it.id}">У кошик</button>` : ''}</td>`).join('')}</tr>`;
    $('#compareTable').innerHTML = `<table class="table compare-table"><thead>${head}</thead><tbody>${body}${actions}</tbody></table><p class="small" style="padding:0 14px">Жовтим підсвічено рядки, де предмети відрізняються.</p>`;
    compareDialog.showModal();
  }

  /* ---------- Кошик і оформлення ---------- */
  const drawer = $('#cartDrawer');
  const backdrop = $('#drawerBackdrop');
  let cartOpen = false;
  let cartStep = 'cart';
  let lastFocus = null;

  function openCart() {
    cartOpen = true;
    cartStep = 'cart';
    lastFocus = document.activeElement;
    renderCart();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.hidden = false;
    $('#cartClose').focus();
  }

  function closeCart() {
    cartOpen = false;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.hidden = true;
    if (lastFocus) lastFocus.focus();
  }

  const cartTotal = () => Object.entries(state.cart).reduce((sum, [id, q]) => sum + byId.get(id).price * q, 0);

  function renderCart() {
    const el = $('#cartContent');
    const entries = Object.entries(state.cart).filter(([id]) => byId.has(id));

    if (cartStep === 'done') return;
    if (!entries.length) {
      $('#drawerTitle').textContent = 'Кошик';
      el.innerHTML = '<p style="color:var(--muted)">Кошик порожній. Додайте монети, набори чи банкноти з каталогу.</p><button type="button" class="btn btn-outline" data-cart="close">До каталогу</button>';
      return;
    }

    if (cartStep === 'cart') {
      $('#drawerTitle').textContent = 'Кошик';
      el.innerHTML = entries.map(([id, q]) => {
        const it = byId.get(id);
        return `<div class="cart-item">
          <div class="thumb-cell"><div class="thumb" style="transform:scale(.4)">${visual(it)}</div></div>
          <div>
            <div class="name">${esc(it.name)}</div>
            <div class="small mono">${esc(it.code)} · ${esc(it.grade)}</div>
            <div class="qty" role="group" aria-label="Кількість">
              <button type="button" data-cart="dec" data-id="${id}" aria-label="Зменшити">−</button>
              <span>${q}</span>
              <button type="button" data-cart="inc" data-id="${id}" aria-label="Збільшити">+</button>
            </div>
          </div>
          <div style="text-align:right">
            <div class="price">${money(it.price * q)}</div>
            <button type="button" class="remove" data-cart="remove" data-id="${id}">Видалити</button>
          </div>
        </div>`;
      }).join('') + `
        <div class="cart-total"><span>Разом</span><b>${money(cartTotal())}</b></div>
        <p class="small" style="margin:0">Доставка розраховується за тарифами перевізника. Кожен предмет — із сертифікатом автентичності.</p>
        <button type="button" class="btn btn-primary btn-block" data-cart="checkout">Оформити замовлення</button>`;
      return;
    }

    // Крок оформлення
    const u = loggedIn() ? Auth.user : null;
    const d = (u && u.data) || {};
    const phoneVal = d.contactPhone || (u && u.phone ? Auth.formatPhone(u.phone) : '');
    $('#drawerTitle').textContent = 'Оформлення';
    el.innerHTML = `
      ${u
        ? `<p class="auth-note" style="margin:0">Замовлення збережеться в <a href="account.html#orders">особистому кабінеті</a>.</p>`
        : `<p class="auth-note" style="margin:0">Є акаунт? <button type="button" class="link-btn accent" data-open-auth="login" style="min-height:0;padding:0">Увійдіть</button>, щоб дані заповнилися самі, а замовлення з’явилося в кабінеті.</p>`}
      <form class="form" id="checkoutForm" novalidate>
        <label class="field">Ім’я та прізвище<input name="name" required autocomplete="name" placeholder="Ім’я Прізвище" value="${esc(u ? u.name : '')}"></label>
        <label class="field">Телефон<input name="phone" type="tel" required autocomplete="tel" placeholder="+380 XX XXX XX XX" pattern="\\+?[0-9 ]{10,17}" value="${esc(phoneVal)}"></label>
        <label class="field">Ел. пошта (необов’язково)<input name="email" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(u && u.email ? u.email : '')}"></label>
        <fieldset class="radio-group">
          <legend>Доставка</legend>
          <label class="radio"><input type="radio" name="delivery" value="np" checked> Нова Пошта — відділення</label>
          <label class="radio"><input type="radio" name="delivery" value="np-courier"> Нова Пошта — кур’єр</label>
          <label class="radio"><input type="radio" name="delivery" value="up"> Укрпошта</label>
          <label class="radio"><input type="radio" name="delivery" value="pickup"> Самовивіз із шоуруму</label>
        </fieldset>
        <div id="addressFields" class="form">
          <label class="field">Місто
            <input name="city" required autocomplete="off" list="npCities" placeholder="Почніть вводити: Київ, Львів…" value="${esc(d.city || '')}">
            <datalist id="npCities"></datalist>
          </label>
          <label class="field"><span data-branch-label>Відділення або поштомат</span>
            <input name="branch" required autocomplete="off" list="npBranches" placeholder="Номер або вулиця" value="${esc(d.branch || '')}">
            <datalist id="npBranches"></datalist>
          </label>
          <span class="hint" data-np-hint>Підказуємо міста й відділення Нової Пошти.</span>
          ${u ? '<label class="check"><input type="checkbox" name="saveAddress" checked> Зберегти адресу в профілі</label>' : ''}
        </div>
        <fieldset class="radio-group">
          <legend>Оплата</legend>
          <label class="radio"><input type="radio" name="pay" value="card" checked> ${ONLINE_PAY ? 'Карткою онлайн — Monobank, Apple Pay, Google Pay' : 'Карткою — посилання на оплату надішле менеджер'}</label>
          <label class="radio"><input type="radio" name="pay" value="cod"> Під час отримання</label>
          <label class="radio"><input type="radio" name="pay" value="invoice"> Рахунок для юридичних осіб</label>
        </fieldset>
        <div class="cart-total"><span>До сплати</span><b>${money(cartTotal())}</b></div>
        <p class="small" style="margin:0">Підтверджуючи замовлення, ви погоджуєтеся з умовами <a href="oferta.html" target="_blank">публічної оферти</a> й <a href="privacy.html" target="_blank">обробкою персональних даних</a>.</p>
        <button type="submit" class="btn btn-primary btn-block">Підтвердити замовлення</button>
        <button type="button" class="btn btn-outline btn-block" data-cart="back">Назад до кошика</button>
      </form>`;
  }

  /* ---------- Адреса доставки: підказки Нової Пошти ---------- */
  const ONLINE_PAY = !!(window.NUMIX_CONFIG || {}).onlinePayments && Auth && Auth.mode === 'supabase';
  const NP = window.NovaPoshta;
  const ADDRESS_UI = {
    'np': { label: 'Відділення або поштомат', placeholder: 'Номер або вулиця', hint: 'Підказуємо міста й відділення Нової Пошти.' },
    'np-courier': { label: 'Адреса: вулиця, будинок, квартира', placeholder: 'вул. Хрещатик, 1, кв. 10', hint: 'Кур’єр зателефонує перед доставкою.' },
    'up': { label: 'Індекс і адреса', placeholder: '01001, вул. Хрещатик, 1', hint: 'Доставка у відділення Укрпошти за індексом.' }
  };
  let npCities = new Map(); // label → ref
  let npCityRef = null;
  let npTimer;

  const fillList = (id, values) => {
    const dl = document.getElementById(id);
    if (dl) dl.innerHTML = values.map((v) => `<option value="${esc(v)}"></option>`).join('');
  };

  function updateAddressUi(form) {
    const mode = form.delivery.value;
    $('#addressFields').hidden = mode === 'pickup';
    const ui = ADDRESS_UI[mode];
    if (!ui) return;
    $('[data-branch-label]', form).textContent = ui.label;
    form.branch.placeholder = ui.placeholder;
    $('[data-np-hint]', form).textContent = ui.hint;
    const np = mode.startsWith('np') && NP;
    form.city.setAttribute('list', np ? 'npCities' : '');
    form.branch.setAttribute('list', mode === 'np' && NP ? 'npBranches' : '');
  }

  async function npCityInput(form) {
    const v = form.city.value.trim();
    npCityRef = npCities.get(v) || null;
    if (npCityRef) { npBranches(form); return; }
    try {
      const list = await NP.cities(v);
      list.forEach((c) => npCities.set(c.label, c.ref));
      if (form.city.value.trim() === v) fillList('npCities', list.map((c) => c.label));
    } catch (e) { console.warn('[Numix] Нова Пошта недоступна:', e.message); }
  }

  async function npBranches(form) {
    if (form.delivery.value !== 'np') return;
    try {
      if (!npCityRef && form.city.value.trim()) {
        // Місто збережене в профілі текстом — шукаємо його в довіднику.
        const name = form.city.value.trim().toLowerCase();
        const list = await NP.cities(form.city.value);
        const hit = list.find((c) => c.label.toLowerCase() === name || c.name.toLowerCase() === name) || null;
        if (hit) { npCityRef = hit.ref; npCities.set(hit.label, hit.ref); }
      }
      if (!npCityRef) return;
      const q = form.branch.value.trim();
      const list = await NP.warehouses(npCityRef, /^\d+$/.test(q) || q.length >= 2 ? q : '');
      if (form.branch.value.trim() === q) fillList('npBranches', list);
    } catch (e) { console.warn('[Numix] Нова Пошта недоступна:', e.message); }
  }

  async function submitOrder(form) {
    const pickup = form.delivery.value === 'pickup';
    form.city.required = !pickup;
    form.branch.required = !pickup;
    if (!form.reportValidity()) return;
    const labelOf = (name) => {
      const input = form.querySelector(`input[name="${name}"]:checked`);
      return input ? input.parentElement.textContent.trim() : '';
    };
    const draft = {
      items: Object.entries(state.cart).map(([id, qty]) => {
        const it = byId.get(id);
        return { id, code: it.code, name: it.name, qty, price: it.price };
      }),
      total: cartTotal(),
      name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      delivery: labelOf('delivery'),
      payment: labelOf('pay'),
      payMethod: form.pay.value,
      address: pickup ? '' : [form.city.value.trim(), form.branch.value.trim()].filter(Boolean).join(', ')
    };

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Оформлюємо…';
    let order;
    try {
      order = await Auth.placeOrder(draft);
    } catch (e) {
      toast(e.message || 'Не вдалося оформити замовлення');
      submit.disabled = false;
      submit.textContent = 'Підтвердити замовлення';
      return;
    }

    if (loggedIn()) {
      const patch = { contactPhone: draft.phone };
      if (!pickup && form.saveAddress && form.saveAddress.checked) {
        patch.city = form.city.value.trim();
        patch.branch = form.branch.value.trim();
      }
      Auth.updateData(patch).catch((e) => toast('Адресу не збережено в профілі: ' + e.message));
    }

    // Залишки на вітрині зменшуємо одразу, не чекаючи перезавантаження.
    draft.items.forEach((i) => { const it = byId.get(i.id); if (it) it.stock = Math.max(0, it.stock - i.qty); });
    state.cart = {};
    persist();
    cartStep = 'done';
    const live = Auth.mode === 'supabase'; // замовлення збережено в базі

    // Онлайн-оплата: переходимо на сторінку Monobank.
    let payNote = '';
    if (draft.payMethod === 'card') {
      if (ONLINE_PAY) {
        submit.textContent = 'Переходимо до оплати…';
        try {
          const url = await Auth.startPayment(order);
          if (url) { location.href = url; return; }
        } catch (e) { toast(e.message); }
      }
      payNote = ' Посилання на оплату карткою надішлемо після підтвердження.';
    }
    $('#drawerTitle').textContent = 'Дякуємо!';
    $('#cartContent').innerHTML = `
      <div class="success">
        <div class="check-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>
        <h3 style="margin:0;font-size:22px">Замовлення ${esc(order.id)} прийнято</h3>
        <p style="margin:0;color:var(--muted)">${live
          ? 'Менеджер зателефонує для підтвердження.' + payNote
          : 'Менеджер зателефонує для підтвердження.' + payNote + ' Це демо-версія: замовлення нікуди не надсилається.'}</p>
        ${loggedIn() ? '<a class="btn btn-primary" href="account.html#orders">Мої замовлення</a>' : ''}
        <button type="button" class="btn btn-outline" data-cart="close">Продовжити покупки</button>
      </div>`;
    refresh();
  }

  /* ---------- Обробники ---------- */
  function resetFilters() {
    state.denoms.clear();
    Object.assign(state, { query: '', series: null, onlyNew: false, onlySale: false, yearFrom: null, yearTo: null, priceMin: null, priceMax: null, inStock: false, notOwned: false, onlyFav: false, onlyOwned: false });
    state.periods.clear();
    state.grades.clear();
    state.metalSel.clear();
    $('#search').value = '';
    renderAll();
  }

  function handleItemAction(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const { action, id } = el.dataset;
    if (action === 'open') {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return; // відкрити сторінку в новій вкладці
      e.preventDefault();
      openProduct(id);
    }
    else if (action === 'fav') { toggleFav(id); if (productDialog.open) openProduct(productDialog.dataset.id); }
    else if (action === 'cart') addToCart(id);
    else if (action === 'notify') N.openNotify(byId.get(id), () => { if (productDialog.open) openProduct(productDialog.dataset.id); });
    else if (action === 'quick') N.openQuickBuy(byId.get(id), (order) => {
      const it = byId.get(id);
      it.stock = Math.max(0, it.stock - 1);
      if (state.cart[id] > it.stock) { if (it.stock) state.cart[id] = it.stock; else delete state.cart[id]; persist(); }
      refresh();
      if (productDialog.open) openProduct(id);
    });
    else if (action === 'reset') resetFilters();
  }

  document.addEventListener('click', (e) => {
    const sb = e.target.closest('[data-series-buy]');
    if (sb) { buySeries(sb.dataset.seriesBuy); return; }
    const sl = e.target.closest('#productDialog [data-series-link]');
    if (sl && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); openProduct(sl.dataset.seriesLink); return; }
    if (e.target.closest('#results, #productDialog, #compareDialog')) {
      if (e.target.matches('input[type="checkbox"][data-action]')) return; // обробляється в change
      handleItemAction(e);
    }
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-action="compare"]')) toggleCompare(t.dataset.id, t);
    if (t.matches('[data-action="owned"]')) toggleOwned(t.dataset.id);
  });

  // Закриття діалогу кліком по затемненню
  [productDialog, compareDialog].forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  function setCategory(cat) {
    if (cat === state.cat) return;
    state.cat = cat;
    if (state.series) { state.series = null; history.replaceState(null, '', location.pathname + location.hash); }
    state.denoms.clear();
    state.periods.clear();
    state.grades.clear();
    state.priceMin = null;
    state.priceMax = null;
    state.metalSel.clear();
    renderAll();
  }

  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (b) setCategory(b.dataset.cat);
  });

  /* ---------- Пошук із підказками ---------- */
  const searchInput = $('#search');
  // На вузькому екрані довга підказка обрізається — показуємо коротшу
  const fullPlaceholder = searchInput.placeholder;
  const narrow = matchMedia('(max-width: 560px)');
  const fitPlaceholder = () => { searchInput.placeholder = narrow.matches ? 'Пошук: «10 гривень», «УНР»…' : fullPlaceholder; };
  fitPlaceholder();
  narrow.addEventListener('change', fitPlaceholder);
  const suggest = $('#searchSuggest');
  const MAX_SUGGEST = 6;
  let suggestIdx = -1;
  let searchTimer;

  const suggestOptions = () => [...suggest.querySelectorAll('[role="option"]')];

  function setSuggestOpen(open) {
    suggest.hidden = !open;
    searchInput.setAttribute('aria-expanded', String(open));
    if (!open) { suggestIdx = -1; searchInput.removeAttribute('aria-activedescendant'); }
  }

  function renderSuggest() {
    const q = searchInput.value.trim();
    if (!q) { setSuggestOpen(false); return; }
    const found = items.filter((it) => searchHit(it, q));
    const ql = q.toLowerCase();
    // Спершу ті, де збіг у назві чи коді, потім — поточна категорія
    const rank = (it) => (it.name.toLowerCase().includes(ql) || it.code.toLowerCase().includes(ql) ? 0 : 2) + (it.cat === state.cat ? 0 : 1);
    found.sort((a, b) => rank(a) - rank(b) || b.stock - a.stock);
    suggestIdx = -1;

    if (!found.length) {
      suggest.innerHTML = `<div class="suggest-empty">Нічого не знайдено за «${esc(q)}». Спробуйте назву, рік, метал або код.</div>`;
      setSuggestOpen(true);
      return;
    }

    const counts = categories.map((c) => ({ ...c, n: found.filter((it) => it.cat === c.id).length })).filter((c) => c.n);
    suggest.innerHTML = `
      <div class="suggest-list">
        ${found.slice(0, MAX_SUGGEST).map((it, i) => {
          const cat = categories.find((c) => c.id === it.cat);
          return `<div class="suggest-item" role="option" id="sg-${i}" aria-selected="false" data-suggest-id="${it.id}">
            <span class="thumb-cell"><span class="thumb">${visual(it)}</span></span>
            <span class="suggest-text">
              <span class="suggest-name">${highlight(it.name, q)}</span>
              <span class="suggest-meta">${esc(cat.label)} · ${esc(it.code)} · ${it.year}${it.stock < 1 ? ' · <span class="out">немає</span>' : ''}</span>
            </span>
            <span class="suggest-price">${money(it.price)}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="suggest-foot">
        <span>Знайдено ${found.length} ${plural(found.length, ['позицію', 'позиції', 'позицій'])}:</span>
        ${counts.map((c) => `<button type="button" class="chip" data-suggest-cat="${c.id}" tabindex="-1">${esc(c.label)} · ${c.n}</button>`).join('')}
      </div>`;
    setSuggestOpen(true);
  }

  function moveSuggest(step) {
    const opts = suggestOptions();
    if (!opts.length) return;
    suggestIdx = (suggestIdx + step + opts.length) % opts.length;
    opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === suggestIdx)));
    searchInput.setAttribute('aria-activedescendant', opts[suggestIdx].id);
    opts[suggestIdx].scrollIntoView({ block: 'nearest' });
  }

  function applySearch(cat) {
    clearTimeout(searchTimer);
    state.query = searchInput.value.trim();
    if (cat) setCategory(cat);
    else if (state.query && !items.some((it) => matches(it))) {
      // У поточній категорії порожньо — переходимо туди, де знайшлося найбільше
      const best = categories
        .map((c) => ({ id: c.id, n: items.filter((it) => it.cat === c.id && searchHit(it, state.query)).length }))
        .sort((a, b) => b.n - a.n)[0];
      if (best && best.n) setCategory(best.id);
    }
    refresh();
    setSuggestOpen(false);
    $('#catalog').scrollIntoView({ behavior: 'smooth' });
  }

  function pickSuggest(id) {
    const it = byId.get(id);
    setSuggestOpen(false);
    state.query = searchInput.value.trim();
    setCategory(it.cat);
    refresh();
    openProduct(id);
  }

  searchInput.addEventListener('input', () => {
    renderSuggest();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.query = searchInput.value.trim(); refresh(); }, 180);
  });
  searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) renderSuggest(); });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggest.hidden) renderSuggest();
      e.preventDefault();
      moveSuggest(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && !suggest.hidden && suggestIdx > -1) {
      e.preventDefault();
      pickSuggest(suggestOptions()[suggestIdx].dataset.suggestId);
    } else if (e.key === 'Escape' && !suggest.hidden) {
      e.preventDefault();
      setSuggestOpen(false);
    }
  });
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); applySearch(); });

  // mousedown, щоб поле не втрачало фокус раніше за клік
  suggest.addEventListener('mousedown', (e) => e.preventDefault());
  suggest.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-suggest-id]');
    if (opt) { pickSuggest(opt.dataset.suggestId); return; }
    const c = e.target.closest('[data-suggest-cat]');
    if (c) applySearch(c.dataset.suggestCat);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!suggest.hidden && !e.target.closest('#searchWrap')) setSuggestOpen(false);
  });

  $('#periodList').addEventListener('change', (e) => {
    const p = e.target.dataset.period;
    if (!p) return;
    e.target.checked ? state.periods.add(p) : state.periods.delete(p);
    refresh();
  });

  $('#gradeList').addEventListener('click', (e) => {
    const g = e.target.closest('[data-grade]');
    if (!g) return;
    const v = g.dataset.grade;
    state.grades.has(v) ? state.grades.delete(v) : state.grades.add(v);
    g.setAttribute('aria-pressed', String(state.grades.has(v)));
    $('#gradeHint').textContent = gradeInfo[v] || GRADE_HINT; // на телефоні — єдиний спосіб побачити опис
    refresh();
  });

  const yearInput = (key) => (e) => {
    const v = parseInt(e.target.value, 10);
    state[key] = Number.isFinite(v) ? v : null;
    refresh();
  };
  $('#yearFrom').addEventListener('change', yearInput('yearFrom'));
  $('#yearTo').addEventListener('change', yearInput('yearTo'));

  function onPriceInput(e) {
    const loEl = $('#priceLo'), hiEl = $('#priceHi');
    let lo = Number(loEl.value), hi = Number(hiEl.value);
    if (lo > hi) {
      if (e.target === loEl) { lo = hi; loEl.value = lo; } else { hi = lo; hiEl.value = hi; }
    }
    state.priceMin = lo <= 0 ? null : posToPrice(lo);
    state.priceMax = hi >= STEPS ? null : posToPrice(hi);
    paintPrice();
    refresh();
  }
  $('#priceLo').addEventListener('input', onPriceInput);
  $('#priceHi').addEventListener('input', onPriceInput);

  $('#gradeList').addEventListener('mouseover', (e) => {
    const g = e.target.closest('[data-grade]');
    $('#gradeHint').textContent = g ? gradeInfo[g.dataset.grade] : GRADE_HINT;
  });
  $('#gradeList').addEventListener('focusin', (e) => {
    const g = e.target.closest('[data-grade]');
    if (g) $('#gradeHint').textContent = gradeInfo[g.dataset.grade];
  });
  $('#gradeList').addEventListener('mouseleave', () => { $('#gradeHint').textContent = GRADE_HINT; });

  $('#inStock').addEventListener('change', (e) => { state.inStock = e.target.checked; refresh(); });
  $('#onlyNew').addEventListener('change', (e) => { state.onlyNew = e.target.checked; refresh(); });
  $('#onlySale').addEventListener('change', (e) => { state.onlySale = e.target.checked; refresh(); });
  $('#seriesList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-series]');
    if (!b) return;
    state.series = state.series === b.dataset.series ? null : b.dataset.series;
    if (!state.series) history.replaceState(null, '', location.pathname + location.hash);
    refresh();
  });
  $('#denomList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-denom]');
    if (!b) return;
    const v = b.dataset.denom;
    state.denoms.has(v) ? state.denoms.delete(v) : state.denoms.add(v);
    refresh();
  });
  $('#notOwned').addEventListener('change', (e) => { state.notOwned = e.target.checked; refresh(); });
  $('#resetFilters').addEventListener('click', resetFilters);

  $('#metalList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-metal]');
    if (!b) return;
    const m = b.dataset.metal;
    state.metalSel.has(m) ? state.metalSel.delete(m) : state.metalSel.add(m);
    refresh();
  });

  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderResults(); });

  document.querySelector('.segmented').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    state.view = b.dataset.view;
    persist();
    renderResults();
  });

  $('#activeFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    const [key, val] = b.dataset.remove.split(':');
    if (key === 'period') state.periods.delete(val);
    else if (key === 'grade') state.grades.delete(val);
    else if (key === 'query') { state.query = ''; $('#search').value = ''; }
    else if (key === 'series') { state.series = null; history.replaceState(null, '', location.pathname + location.hash); }
    else if (key === 'metal') state.metalSel.delete(val);
    else if (key === 'denom') state.denoms.delete(b.dataset.remove.slice(6));
    else if (key === 'price') { state.priceMin = null; state.priceMax = null; }
    else if (['yearFrom', 'yearTo'].includes(key)) state[key] = null;
    else state[key] = false;
    renderFilters();
    refresh();
  });

  $('#favBtn').addEventListener('click', () => { state.onlyFav = !state.onlyFav; state.onlyOwned = false; refresh(); });
  $('#collectionBtn').addEventListener('click', () => { state.onlyOwned = !state.onlyOwned; state.onlyFav = false; refresh(); });

  /* На телефоні фільтри — нижня шторка */
  function setFiltersOpen(open) {
    $('#filters').classList.toggle('open', open);
    document.body.classList.toggle('filters-open', open);
    $('#filtersToggle').setAttribute('aria-expanded', String(open));
  }
  $('#filtersToggle').addEventListener('click', () => setFiltersOpen(!$('#filters').classList.contains('open')));
  $('#filtersApply').addEventListener('click', () => {
    setFiltersOpen(false);
    $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#filtersClose').addEventListener('click', () => setFiltersOpen(false));
  $('#filtersScrim').addEventListener('click', () => setFiltersOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#filters').classList.contains('open')) setFiltersOpen(false);
  });

  $('#compareClear').addEventListener('click', () => { state.compare.clear(); renderResults(); renderCounters(); });
  $('#compareOpen').addEventListener('click', () => { if (state.compare.size >= 2) openCompare(); else toast('Оберіть щонайменше 2 предмети'); });

  $('#cartBtn').addEventListener('click', openCart);
  $('#cartClose').addEventListener('click', closeCart);
  backdrop.addEventListener('click', closeCart);

  $('#cartContent').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cart]');
    if (!b) return;
    const { cart: act, id } = b.dataset;
    if (act === 'inc') { addToCart(id); return; }
    if (act === 'dec') { state.cart[id] > 1 ? state.cart[id]-- : delete state.cart[id]; }
    if (act === 'remove') delete state.cart[id];
    if (act === 'checkout') cartStep = 'checkout';
    if (act === 'back') cartStep = 'cart';
    if (act === 'close') { closeCart(); return; }
    persist();
    renderCart();
    refresh();
  });

  $('#cartContent').addEventListener('change', (e) => {
    const form = e.target.form;
    if (e.target.name === 'delivery') { updateAddressUi(form); npBranches(form); }
    if (e.target.name === 'city' && NP) npCityInput(form);
  });
  $('#cartContent').addEventListener('input', (e) => {
    const form = e.target.form;
    if (!NP || !form || !form.delivery || !form.delivery.value.startsWith('np')) return;
    if (e.target.name === 'city') { clearTimeout(npTimer); npTimer = setTimeout(() => npCityInput(form), 250); }
    if (e.target.name === 'branch') { clearTimeout(npTimer); npTimer = setTimeout(() => npBranches(form), 250); }
  });
  $('#cartContent').addEventListener('focusin', (e) => {
    if (e.target.name === 'branch' && NP && !document.getElementById('npBranches').options.length) npBranches(e.target.form);
  });

  $('#cartContent').addEventListener('submit', (e) => {
    e.preventDefault();
    submitOrder(e.target);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cartOpen) closeCart();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      $('#search').focus();
    }
  });

  $('#sort').value = state.sort;
  if (state.query) $('#search').value = state.query;
  renderAll();
  if (state.series || params.get('cat')) $('#catalog').scrollIntoView({ block: 'start' });
  if (params.get('payment')) {
    toast(`Дякуємо! Якщо оплата пройшла, статус замовлення ${params.get('payment').slice(0, 20)} зміниться на «Оплачено» за хвилину.`);
    history.replaceState(null, '', location.pathname);
  }
  if (location.hash === '#cart') { history.replaceState(null, '', location.pathname); openCart(); }
})();
