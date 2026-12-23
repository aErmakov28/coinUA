/*
 * Налаштування Numix.
 *
 * Поки supabaseUrl і supabaseAnonKey порожні, сайт працює в ДЕМО-режимі:
 * каталог береться з js/data.js, акаунти й замовлення зберігаються лише
 * в цьому браузері (localStorage).
 *
 * Щоб підключити базу даних Supabase (каталог, замовлення, обране, колекція,
 * справжня реєстрація з листом/SMS), виконайте кроки з README.md, розділ
 * «База даних Supabase», і вставте сюди Project URL та anon public key
 * (Project Settings → API).
 *
 * Anon key — публічний ключ, його можна зберігати у фронтенді: доступ до даних
 * обмежують правила Row Level Security із supabase/schema.sql.
 * Ключ service_role сюди НІКОЛИ не вставляйте — він обходить усі правила.
 */
window.NUMIX_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Онлайн-оплата Monobank. Увімкніть (true) лише після того, як розгорнете функції
  // supabase/functions/create-payment і monobank-webhook (див. README, «Онлайн-оплата»).
  // Токен Monobank зберігається в секретах Supabase, а НЕ тут.
  onlinePayments: false,

  // Форма «Продати нам»: увімкніть (true) після розгортання функції supabase/functions/sell-request.
  // Поки false, форма не надсилає заявки, а пропонує написати нам напряму.
  sellRequests: false,

  // Cloudflare Turnstile (захист форм від ботів): публічний Site Key з dash.cloudflare.com → Turnstile.
  // Секретний ключ — лише в секретах Supabase (TURNSTILE_SECRET), не тут.
  turnstileSiteKey: '',

  // Ключ API Нової Пошти — необов’язковий: пошук міст і відділень працює й без нього.
  novaPoshtaKey: '',

  // Контакти магазину: показуються на сторінці «Контакти» і в підвалі сайту.
  // Порожні поля не показуються.
  shop: {
    phone: '',          // '+380 44 123 45 67'
    email: '',          // 'hello@numix.ua'
    telegram: '',       // 'numix_shop' — без @
    viber: '',          // '+380441234567'
    address: '',        // 'Київ, вул. Хрещатик, 1, офіс 10'
    hours: '',          // 'Пн–Пт 10:00–19:00, Сб 11:00–16:00'
    company: ''         // 'ФОП Прізвище І. П., ЄДРПОУ 1234567890'
  }
};
