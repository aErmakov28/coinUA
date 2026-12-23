/*
 * Сторінка «Продати нам»: заявка на оцінку з фото.
 * Надсилає дані у функцію Supabase sell-request (вона перевіряє капчу Turnstile і зберігає заявку).
 * Поки функцію не підключено (sellRequests: false), форма нічого не надсилає і пропонує написати напряму.
 */
(function () {
  'use strict';

  const N = window.Numix;
  const { esc, toast } = N;
  const cfg = window.NUMIX_CONFIG || {};
  const shop = cfg.shop || {};
  const form = document.getElementById('sellForm');
  if (!form) return;

  const live = !!(cfg.sellRequests && cfg.supabaseUrl && cfg.supabaseAnonKey);
  const MAX = 6;
  let picked = [];

  /* ---------- Капча ---------- */
  if (cfg.turnstileSiteKey) {
    const box = document.getElementById('turnstile');
    box.hidden = false;
    window.numixTurnstile = () => window.turnstile.render(box, {
      sitekey: cfg.turnstileSiteKey,
      language: 'uk',
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    });
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=numixTurnstile&render=explicit';
    s.async = true;
    document.head.appendChild(s);
  }

  /* ---------- Фото ---------- */
  const previews = document.getElementById('sellPreviews');
  const addBtn = document.getElementById('sellAdd');
  function renderPreviews() {
    previews.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
    previews.innerHTML = picked.map((f, i) => `
      <span class="photo-preview"><img src="${URL.createObjectURL(f)}" alt=""><button type="button" data-unpick="${i}" aria-label="Прибрати фото ${i + 1}">✕</button></span>`).join('');
    addBtn.hidden = picked.length >= MAX;
    document.getElementById('sellPhotoCount').textContent = picked.length ? `${picked.length} з ${MAX}` : `до ${MAX} фото`;
  }
  form.addEventListener('change', (e) => {
    if (!e.target.matches('[data-photo-input]')) return;
    const files = [...e.target.files].filter((f) => /^image\//.test(f.type));
    if (picked.length + files.length > MAX) toast(`Можна додати до ${MAX} фото`);
    picked = [...picked, ...files].slice(0, MAX);
    e.target.value = '';
    renderPreviews();
  });
  form.addEventListener('click', (e) => {
    const un = e.target.closest('[data-unpick]');
    if (un) { picked.splice(Number(un.dataset.unpick), 1); renderPreviews(); }
  });

  /* ---------- Надсилання ---------- */
  const err = document.getElementById('sellError');
  const fail = (msg) => { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

  function contactsHtml() {
    const digits = (v) => String(v).replace(/[^\d+]/g, '');
    const list = [
      shop.telegram && `<a href="https://t.me/${esc(shop.telegram.replace(/^@/, ''))}" target="_blank" rel="noopener">Telegram</a>`,
      shop.viber && `<a href="viber://chat?number=${esc(digits(shop.viber).replace('+', '%2B'))}">Viber</a>`,
      shop.email && `<a href="mailto:${esc(shop.email)}">${esc(shop.email)}</a>`,
      shop.phone && `<a href="tel:${esc(digits(shop.phone))}">${esc(shop.phone)}</a>`
    ].filter(Boolean);
    return list.length ? list.join(' · ') : '<a href="contacts.html">сторінка «Контакти»</a>';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const f = form.elements;
    const phone = f.phone.value.trim();
    if (f.name.value.trim().length < 2) return fail('Вкажіть ім’я');
    if (phone.replace(/\D/g, '').length < 10) return fail('Перевірте номер телефону');
    if (f.description.value.trim().length < 10) return fail('Опишіть предмет — хоча б кілька слів');
    if (!picked.length) return fail('Додайте хоча б одне фото: аверс і реверс');
    if (!f.agree.checked) return fail('Потрібна згода на обробку персональних даних');

    if (!live) {
      document.getElementById('sellBox').innerHTML = `
        <div class="success">
          <h3 style="margin:0;font-size:22px">Форма поки не підключена</h3>
          <p style="margin:0;color:var(--muted);max-width:52ch">Це демо-версія: заявку <b>не надіслано</b>. Надішліть фото й опис напряму — ${contactsHtml()}.</p>
          <a class="btn btn-outline" href="./">До каталогу</a>
        </div>`;
      return;
    }

    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Стискаємо фото…';
    try {
      const data = new FormData();
      ['name', 'phone', 'email', 'city', 'category', 'description', 'price_wish'].forEach((k) => data.append(k, (f[k].value || '').trim()));
      const token = form.querySelector('[name="cf-turnstile-response"]');
      if (token) data.append('cf-turnstile-response', token.value);
      const blobs = await Promise.all(picked.map((file) => N.compressImage(file, 1800, 0.86)));
      blobs.forEach((b, i) => data.append('photos', b, `photo-${i + 1}.jpg`));
      btn.textContent = 'Надсилаємо…';
      const res = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/functions/v1/sell-request', {
        method: 'POST',
        headers: { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey },
        body: data
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Не вдалося надіслати заявку');
      document.getElementById('sellBox').innerHTML = `
        <div class="success">
          <div class="check-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></div>
          <h3 style="margin:0;font-size:22px">Заявку №${esc(out.number)} прийнято</h3>
          <p style="margin:0;color:var(--muted)">Експерт перегляне фото й зателефонує на ${esc(phone)} з оцінкою.</p>
          <a class="btn btn-outline" href="./">До каталогу</a>
        </div>`;
    } catch (ex) {
      fail(/failed to fetch|network/i.test(ex.message) ? 'Немає зв’язку з сервером. Перевірте інтернет і спробуйте ще раз' : ex.message);
      btn.disabled = false;
      btn.textContent = 'Надіслати на оцінку';
      if (window.turnstile) window.turnstile.reset();
    }
  });

  if (!live) document.getElementById('sellDemo').hidden = false;
})();
