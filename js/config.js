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
  supabaseAnonKey: ''
};
