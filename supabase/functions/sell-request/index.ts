// Supabase Edge Function: приймає заявку «Продати нам» з фото.
//
// Браузер надсилає multipart/form-data: name, phone, email, city, category, description, price_wish,
// photos (1–6 файлів), cf-turnstile-response. Функція перевіряє капчу Cloudflare Turnstile,
// кладе фото в приватний бакет sell-photos і створює рядок у sell_requests.
//
// Секрети: TURNSTILE_SECRET — секретний ключ Turnstile (якщо не задано, капча не перевіряється — лише для тестів).
// Розгортання: supabase functions deploy sell-request --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const CATEGORIES = ['coins', 'banknotes', 'medals', 'collection', 'other'];
const MAX_PHOTOS = 6;
const MAX_SIZE = 5 * 1024 * 1024;
const text = (v: FormDataEntryValue | null, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const form = await req.formData();

    // 1. Капча
    const secret = Deno.env.get('TURNSTILE_SECRET');
    if (secret) {
      const token = text(form.get('cf-turnstile-response'), 2048);
      if (!token) return json({ error: 'Підтвердіть, що ви не робот' }, 400);
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret, response: token, remoteip: req.headers.get('cf-connecting-ip') ?? '' }),
      }).then((r) => r.json());
      if (!check.success) return json({ error: 'Перевірка «я не робот» не пройшла. Оновіть сторінку й спробуйте ще раз' }, 400);
    }

    // 2. Поля
    const name = text(form.get('name'), 120);
    const phone = text(form.get('phone'), 20);
    const email = text(form.get('email'), 200);
    const city = text(form.get('city'), 120);
    const category = CATEGORIES.includes(text(form.get('category'), 20)) ? text(form.get('category'), 20) : 'other';
    const description = text(form.get('description'), 3000);
    const priceWish = text(form.get('price_wish'), 60);
    if (name.length < 2) return json({ error: 'Вкажіть ім’я' }, 400);
    if (phone.replace(/\D/g, '').length < 10) return json({ error: 'Перевірте номер телефону' }, 400);
    if (description.length < 10) return json({ error: 'Опишіть предмет — хоча б кілька слів' }, 400);

    const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return json({ error: 'Додайте хоча б одне фото' }, 400);
    if (files.length > MAX_PHOTOS) return json({ error: `Не більше ${MAX_PHOTOS} фото` }, 400);
    if (files.some((f) => f.size > MAX_SIZE || !/^image\/(jpeg|png|webp)$/.test(f.type))) {
      return json({ error: 'Фото мають бути JPEG, PNG або WebP до 5 МБ' }, 400);
    }

    // 3. Фото → приватний бакет, заявка → таблиця
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const folder = crypto.randomUUID();
    const paths: string[] = [];
    for (const [i, f] of files.entries()) {
      const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${folder}/${i + 1}.${ext}`;
      const { error } = await db.storage.from('sell-photos').upload(path, f, { contentType: f.type });
      if (error) throw error;
      paths.push(path);
    }

    const { data, error } = await db.from('sell_requests').insert({
      name, phone, email: email || null, city: city || null, category, description,
      price_wish: priceWish || null, photos: paths,
    }).select('number').single();
    if (error) throw error;

    return json({ number: data.number });
  } catch (e) {
    console.error(e);
    return json({ error: 'Не вдалося надіслати заявку. Спробуйте пізніше' }, 500);
  }
});
