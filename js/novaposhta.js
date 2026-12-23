/*
 * Пошук міст і відділень Нової Пошти для форми оформлення.
 * Використовує відкритий API 2.0 (https://developers.novaposhta.ua/). Ці методи працюють
 * і без ключа; якщо ключ є — вкажіть його в js/config.js (novaPoshtaKey).
 * Якщо API недоступне, поля форми лишаються звичайними текстовими.
 */
window.NovaPoshta = (function () {
  'use strict';

  const API = 'https://api.novaposhta.ua/v2.0/json/';
  const key = (window.NUMIX_CONFIG || {}).novaPoshtaKey || '';
  const cache = new Map();

  async function call(calledMethod, methodProperties) {
    const id = calledMethod + JSON.stringify(methodProperties);
    if (cache.has(id)) return cache.get(id);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key, modelName: 'Address', calledMethod, methodProperties }),
        signal: ctrl.signal
      });
      const d = await res.json();
      if (!d.success) throw new Error((d.errors || []).join(', ') || 'Помилка API Нової Пошти');
      cache.set(id, d.data);
      return d.data;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    // [{ ref, label: 'Київ, Київська обл.' }]
    async cities(query) {
      const q = String(query || '').trim();
      if (q.length < 2) return [];
      const data = await call('getCities', { FindByString: q, Limit: '20', Page: '1' });
      // API віддає за абеткою — піднімаємо точний збіг і міста над селами («Оде» → спершу Одеса).
      const lq = q.toLowerCase();
      const rank = (c) => (c.Description.toLowerCase() === lq ? 0 : 4)
        + (c.SettlementTypeDescription === 'місто' ? 0 : 2)
        + (c.Description.includes('(') ? 1 : 0);
      return [...data]
        .sort((a, b) => rank(a) - rank(b) || a.Description.length - b.Description.length)
        .map((c) => ({ ref: c.Ref, name: c.Description, label: c.Description + (c.AreaDescription && c.AreaDescription !== c.Description && !c.Description.includes('(') ? ', ' + c.AreaDescription + ' обл.' : '') }));
    },
    // ['Відділення №1: вул. …', 'Поштомат №…']
    async warehouses(cityRef, query) {
      if (!cityRef) return [];
      const q = String(query || '').trim();
      const data = await call('getWarehouses', { CityRef: cityRef, FindByString: q, Limit: '50', Page: '1' });
      // Якщо ввели номер — відділення з цим номером першим.
      const exact = (w) => (w.Number === q ? 0 : 1);
      return [...data].sort((a, b) => exact(a) - exact(b)).map((w) => w.Description);
    }
  };
})();
