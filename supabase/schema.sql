-- =========================================================
-- Numix — схема бази даних Supabase
-- Запустіть цей файл у Supabase: SQL Editor → New query → Run.
-- Потім запустіть supabase/seed.sql, щоб заповнити каталог.
-- Скрипт можна запускати повторно: він нічого не дублює.
-- =========================================================

-- ---------- Каталог ----------
create table if not exists public.products (
  id          text primary key,
  code        text not null unique,
  cat         text not null check (cat in ('coins', 'sets', 'banknotes', 'medals', 'accessories')),
  name        text not null,
  metal       text not null check (metal in ('gold', 'silver', 'cuni', 'steel', 'paper', 'mixed')),
  period      text not null check (period in ('rus', 'unr', 'ussr', 'ua')),
  year        integer not null,
  grade       text not null check (grade in ('VF', 'XF', 'AU', 'UNC', 'BU', 'PROOF')),
  price       integer not null check (price >= 0),          -- гривні
  stock       integer not null default 0 check (stock >= 0),
  weight      text not null default '—',
  diameter    text not null default '—',
  edge        text not null default '—',
  description text not null default '',
  hue         integer,                                      -- відтінок умовного зображення банкноти
  image       text,                                         -- посилання на фото (необов’язково)
  active      boolean not null default true,                -- false — сховати з каталогу
  sort        integer not null default 0,                   -- порядок «Спершу нові»
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.products enable row level security;

-- Каталог бачать усі (і гості), але лише активні товари.
drop policy if exists "Каталог доступний усім" on public.products;
create policy "Каталог доступний усім" on public.products
  for select to anon, authenticated
  using (active);
-- Політик на зміну немає: товари редагує лише адміністратор у панелі Supabase.

create or replace function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();


-- ---------- Обране й колекція ----------
create table if not exists public.user_items (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('fav', 'owned')),
  product_id text not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, product_id)
);

alter table public.user_items enable row level security;

drop policy if exists "Свої обране й колекція: читання" on public.user_items;
create policy "Свої обране й колекція: читання" on public.user_items
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Свої обране й колекція: додавання" on public.user_items;
create policy "Свої обране й колекція: додавання" on public.user_items
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Свої обране й колекція: видалення" on public.user_items;
create policy "Свої обране й колекція: видалення" on public.user_items
  for delete to authenticated using (user_id = auth.uid());


-- ---------- Замовлення ----------
create table if not exists public.orders (
  id         uuid primary key default gen_random_uuid(),
  number     bigint generated always as identity (start with 1001) unique,
  user_id    uuid references auth.users (id) on delete set null,   -- null — замовлення гостя
  status     text not null default 'new'
             check (status in ('new', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled')),
  items      jsonb not null,          -- [{ id, code, name, qty, price }] — ціни на момент замовлення
  total      integer not null check (total >= 0),
  name       text not null,
  phone      text not null,
  email      text,
  delivery   text not null,
  payment    text not null,
  address    text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);

alter table public.orders enable row level security;

-- Покупець бачить лише свої замовлення. Створюються вони тільки через place_order(),
-- а статус змінює лише адміністратор — політик на insert/update/delete немає навмисно.
drop policy if exists "Свої замовлення: читання" on public.orders;
create policy "Свої замовлення: читання" on public.orders
  for select to authenticated using (user_id = auth.uid());

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();


-- ---------- Оформлення замовлення ----------
-- Ціни й залишки беруться з бази, а не з браузера, тож підробити суму неможливо.
-- Працює і для гостей, і для користувачів (тоді замовлення прив’язується до акаунта).
create or replace function public.place_order(
  p_items    jsonb,   -- [{ "id": "c01", "qty": 2 }, …]
  p_name     text,
  p_phone    text,
  p_email    text,
  p_delivery text,
  p_payment  text,
  p_address  text
) returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line  jsonb;
  v_qty   integer;
  v_prod  public.products;
  v_lines jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_order public.orders;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Кошик порожній або завеликий';
  end if;
  if coalesce(length(trim(p_name)), 0) not between 2 and 120 then
    raise exception 'Вкажіть ім’я та прізвище';
  end if;
  if coalesce(length(regexp_replace(p_phone, '\D', '', 'g')), 0) not between 10 and 15 then
    raise exception 'Перевірте номер телефону';
  end if;
  if length(coalesce(p_email, '')) > 200 or length(coalesce(p_address, '')) > 300
     or length(coalesce(p_delivery, '')) > 100 or length(coalesce(p_payment, '')) > 100 then
    raise exception 'Задовгі дані у формі';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_line ->> 'qty')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'Невірна кількість товару';
    end if;

    select * into v_prod from public.products
      where id = v_line ->> 'id' and active
      for update;                                   -- блокуємо рядок, щоб двоє не купили останній
    if not found then
      raise exception 'Товар % більше недоступний', v_line ->> 'id';
    end if;
    if v_prod.stock < v_qty then
      raise exception 'Товару «%» залишилось лише %', v_prod.name, v_prod.stock;
    end if;

    update public.products set stock = stock - v_qty where id = v_prod.id;
    v_lines := v_lines || jsonb_build_object(
      'id', v_prod.id, 'code', v_prod.code, 'name', v_prod.name, 'qty', v_qty, 'price', v_prod.price);
    v_total := v_total + v_prod.price * v_qty;
  end loop;

  insert into public.orders (user_id, items, total, name, phone, email, delivery, payment, address)
  values (auth.uid(), v_lines, v_total, trim(p_name), trim(p_phone), nullif(trim(p_email), ''),
          coalesce(p_delivery, ''), coalesce(p_payment, ''), coalesce(trim(p_address), ''))
  returning * into v_order;

  return v_order;
end $$;

revoke all on function public.place_order(jsonb, text, text, text, text, text, text) from public;
grant execute on function public.place_order(jsonb, text, text, text, text, text, text) to anon, authenticated;
