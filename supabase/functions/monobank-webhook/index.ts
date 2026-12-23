// Supabase Edge Function: Monobank повідомляє сюди про зміну статусу оплати.
//
// Тілу запиту не довіряємо: беремо лише invoiceId і перепитуємо статус у Monobank з нашим токеном.
// Тож підробити «оплачено» запитом ззовні неможливо.
//
// Розгортання: supabase functions deploy monobank-webhook --no-verify-jwt
// (Monobank не надсилає JWT Supabase, тому перевірку JWT вимикаємо.)

import { createClient } from 'npm:@supabase/supabase-js@2';

const MONO = 'https://api.monobank.ua/api/merchant';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  try {
    const { invoiceId } = await req.json();
    if (typeof invoiceId !== 'string' || !invoiceId) return new Response('Bad request', { status: 400 });

    const res = await fetch(`${MONO}/invoice/status?invoiceId=${encodeURIComponent(invoiceId)}`, {
      headers: { 'X-Token': Deno.env.get('MONOBANK_TOKEN')! },
    });
    if (!res.ok) {
      console.error('Monobank invoice/status', res.status, await res.text());
      return new Response('Upstream error', { status: 502 }); // Monobank повторить запит
    }
    const inv = await res.json(); // { status: created | processing | hold | success | failure | reversed | expired, amount, ... }

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: order } = await db.from('orders').select('id, total, status').eq('invoice_id', invoiceId).maybeSingle();
    if (!order) return new Response('ok'); // не наш рахунок або вже створено новий

    if (inv.status === 'success' && inv.amount === order.total * 100 && ['new', 'confirmed'].includes(order.status)) {
      await db.from('orders').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', order.id);
    }
    return new Response('ok');
  } catch (e) {
    console.error(e);
    return new Response('Server error', { status: 500 });
  }
});
