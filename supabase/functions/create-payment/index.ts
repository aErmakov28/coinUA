// Supabase Edge Function: створює рахунок Monobank для замовлення й повертає посилання на оплату.
//
// Секрети (Project Settings → Edge Functions → Secrets, або `supabase secrets set`):
//   MONOBANK_TOKEN — токен еквайрингу з https://web.monobank.ua (для тестів — тестовий токен з https://api.monobank.ua)
//   SITE_URL       — адреса сайту, напр. https://aermakov28.github.io/coinUA/
// SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY Supabase підставляє сам.
//
// Розгортання: supabase functions deploy create-payment --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2';

const MONO = 'https://api.monobank.ua/api/merchant';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const { order_id, return_url } = await req.json();
    if (typeof order_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(order_id)) return json({ error: 'Невірне замовлення' }, 400);

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: order, error } = await db.from('orders').select('*').eq('id', order_id).maybeSingle();
    if (error) throw error;
    if (!order) return json({ error: 'Замовлення не знайдено' }, 404);
    if (order.pay_method !== 'card' || !['new', 'confirmed'].includes(order.status)) {
      return json({ error: 'Замовлення не очікує оплати карткою' }, 409);
    }

    // Повертаємо покупця лише на наш сайт.
    const site = Deno.env.get('SITE_URL') ?? '';
    const redirectUrl = typeof return_url === 'string' && site && return_url.startsWith(site) ? return_url : site;

    const res = await fetch(`${MONO}/invoice/create`, {
      method: 'POST',
      headers: { 'X-Token': Deno.env.get('MONOBANK_TOKEN')!, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: order.total * 100, // у копійках; сума береться з бази, а не з браузера
        ccy: 980,
        merchantPaymInfo: {
          reference: `NX-${order.number}`,
          destination: `Оплата замовлення NX-${order.number} у Numix`,
        },
        redirectUrl,
        webHookUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/monobank-webhook`,
        validity: 86400, // посилання дійсне добу
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.pageUrl) {
      console.error('Monobank invoice/create', res.status, data);
      return json({ error: 'Не вдалося створити оплату' }, 502);
    }

    await db.from('orders').update({ invoice_id: data.invoiceId }).eq('id', order.id);
    return json({ pageUrl: data.pageUrl });
  } catch (e) {
    console.error(e);
    return json({ error: 'Помилка сервера' }, 500);
  }
});
