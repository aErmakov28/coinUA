/*
 * Завантаження каталогу.
 *
 * Якщо в js/config.js задано Supabase, товари беруться з таблиці products
 * (ціни й залишки там актуальні, їх редагують у панелі Supabase).
 * Інакше — або якщо база недоступна — лишається демо-каталог із js/data.js.
 *
 * window.CATALOG.ready — Promise, після якого CATALOG.items містить товари.
 * window.CATALOG.source — 'supabase' | 'demo'.
 */
(function () {
  'use strict';

  const cfg = window.NUMIX_CONFIG || {};
  const catalog = window.CATALOG;
  catalog.source = 'demo';

  // Рядок таблиці → формат товару, з яким працює інтерфейс.
  const fromRow = (r) => ({
    id: r.id, code: r.code, cat: r.cat, name: r.name, metal: r.metal, period: r.period,
    year: r.year, grade: r.grade, price: r.price, stock: r.stock,
    weight: r.weight, diameter: r.diameter, edge: r.edge, desc: r.description,
    ...(r.hue != null ? { hue: r.hue } : {}),
    ...(r.image ? { image: r.image } : {}),
    ...(r.image_back ? { imageBack: r.image_back } : {}),
    ...(r.series ? { series: r.series } : {}),
    ...(r.denomination ? { denomination: r.denomination } : {}),
    ...(r.mintage != null ? { mintage: r.mintage } : {}),
    ...(r.fineness ? { fineness: r.fineness } : {}),
    ...(r.pure_weight ? { pureWeight: r.pure_weight } : {}),
    ...(r.kit && r.kit.length ? { kit: r.kit } : {}),
    ...(r.old_price != null && r.old_price > r.price ? { oldPrice: r.old_price } : {}),
    ...(r.is_new ? { isNew: true } : {})
  });

  async function load() {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
    const url = cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/products?select=*&order=sort.desc,created_at.desc';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        headers: { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey },
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) throw new Error('таблиця products порожня — запустіть supabase/seed.sql');
      catalog.items = rows.map(fromRow);
      catalog.source = 'supabase';
    } catch (e) {
      console.warn('[Numix] Каталог із Supabase не завантажився, показую демо-каталог:', e.message);
    } finally {
      clearTimeout(timer);
    }
  }

  catalog.ready = load();
})();
