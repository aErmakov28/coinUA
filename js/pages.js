/* Інформаційні сторінки (доставка, повернення, контакти): лічильник кошика й контакти з js/config.js. */
(function () {
  'use strict';
  const N = window.Numix;
  const esc = N.esc;

  const count = document.getElementById('cartCount');
  const renderCount = () => {
    const n = Object.values(N.store.get('cart', {})).reduce((a, b) => a + b, 0);
    count.textContent = n;
    count.toggleAttribute('data-zero', !n);
  };
  renderCount();
  window.addEventListener('storage', renderCount);

  const s = (window.NUMIX_CONFIG || {}).shop || {};

  // Юридичні сторінки: дані продавця з config.js; поки їх немає — позначка «шаблон».
  document.querySelectorAll('[data-shop="company"]').forEach((el) => { if (s.company) el.textContent = s.company; });
  document.querySelectorAll('[data-legal-draft]').forEach((el) => { el.hidden = !!s.company; });
  const req = document.getElementById('sellerReq');
  if (req) {
    const rows = [['Продавець', s.company], ['Адреса', s.address], ['Телефон', s.phone], ['Пошта', s.email]].filter(([, v]) => v);
    req.innerHTML = rows.length
      ? rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')
      : '<dt>Продавець</dt><dd>[буде заповнено]</dd>';
  }

  const root = document.getElementById('contactsRoot');
  if (!root) return;
  const digits = (v) => String(v).replace(/[^\d+]/g, '');
  const cards = [
    s.phone && ['Телефон', `<a href="tel:${esc(digits(s.phone))}">${esc(s.phone)}</a>`],
    s.email && ['Пошта', `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`],
    s.telegram && ['Telegram', `<a href="https://t.me/${esc(s.telegram.replace(/^@/, ''))}" rel="noopener" target="_blank">@${esc(s.telegram.replace(/^@/, ''))}</a>`],
    s.viber && ['Viber', `<a href="viber://chat?number=${esc(digits(s.viber).replace('+', '%2B'))}">${esc(s.viber)}</a>`],
    s.address && ['Шоурум і самовивіз', `${esc(s.address)}${s.hours ? `<br><span class="small">${esc(s.hours)}</span>` : ''}`],
    !s.address && s.hours && ['Години роботи', esc(s.hours)]
  ].filter(Boolean);

  root.innerHTML = cards.length
    ? cards.map(([title, body]) => `<article class="bento info-card"><h2>${title}</h2><p>${body}</p></article>`).join('')
      + (s.company ? `<p class="small contacts-company">${esc(s.company)}</p>` : '')
    : `<article class="bento info-card"><h2>Контакти скоро з’являться</h2><p>Це демо-версія магазину. Телефон, пошту й адресу власник додає в <code>js/config.js</code> (розділ <code>shop</code>).</p></article>`;
})();
