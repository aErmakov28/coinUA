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
  image       text,                                         -- фото аверсу (необов’язково)
  image_back  text,                                         -- фото реверсу (необов’язково)
  series      text,                                         -- назва серії: «Флора і фауна» тощо
  denomination text,                                        -- номінал: «10 гривень»
  mintage     integer check (mintage is null or mintage > 0),  -- тираж
  fineness    text,                                         -- проба: «925»
  pure_weight text,                                         -- вага чистого металу: «31,1 г (1 унція)»
  kit         text[] not null default '{}',                 -- комплектація: certificate, capsule, case, booklet
  old_price   integer check (old_price is null or old_price >= 0),  -- стара ціна → показується знижка
  is_new      boolean not null default false,               -- позначка «Новинка»
  active      boolean not null default true,                -- false — сховати з каталогу
  sort        integer not null default 0,                   -- порядок «Спершу нові»
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Для баз, створених попередньою версією скрипта
alter table public.products add column if not exists image_back text;
alter table public.products add column if not exists series text;
alter table public.products add column if not exists denomination text;
alter table public.products add column if not exists mintage integer;
alter table public.products add column if not exists fineness text;
alter table public.products add column if not exists pure_weight text;
alter table public.products add column if not exists kit text[] not null default '{}';
alter table public.products add column if not exists old_price integer;
alter table public.products add column if not exists is_new boolean not null default false;
create index if not exists products_series_idx on public.products (series) where series is not null;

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
  pay_method text not null default 'card' check (pay_method in ('card', 'cod', 'invoice')),
  invoice_id text,                    -- рахунок Monobank (онлайн-оплата)
  paid_at    timestamptz,
  address    text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists pay_method text not null default 'card';
alter table public.orders add column if not exists invoice_id text;
alter table public.orders add column if not exists paid_at timestamptz;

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
drop function if exists public.place_order(jsonb, text, text, text, text, text, text);
create or replace function public.place_order(
  p_items      jsonb,   -- [{ "id": "c01", "qty": 2 }, …]
  p_name       text,
  p_phone      text,
  p_email      text,
  p_delivery   text,
  p_payment    text,    -- підпис способу оплати для людини
  p_address    text,
  p_pay_method text default 'card'   -- card | cod | invoice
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
  if coalesce(p_pay_method, 'card') not in ('card', 'cod', 'invoice') then
    raise exception 'Невідомий спосіб оплати';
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

  insert into public.orders (user_id, items, total, name, phone, email, delivery, payment, pay_method, address)
  values (auth.uid(), v_lines, v_total, trim(p_name), trim(p_phone), nullif(trim(p_email), ''),
          coalesce(p_delivery, ''), coalesce(p_payment, ''), coalesce(p_pay_method, 'card'), coalesce(trim(p_address), ''))
  returning * into v_order;

  return v_order;
end $$;

revoke all on function public.place_order(jsonb, text, text, text, text, text, text, text) from public;
grant execute on function public.place_order(jsonb, text, text, text, text, text, text, text) to anon, authenticated;


-- ---------- «Повідомити, коли з’явиться» ----------
create table if not exists public.stock_alerts (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products (id) on delete cascade,
  contact     text not null check (length(contact) between 5 and 200),   -- пошта або +380…
  user_id     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  notified_at timestamptz,                                               -- коли повідомили
  unique (product_id, contact)
);

alter table public.stock_alerts enable row level security;

-- Підписатися може будь-хто (і гість), але читати список — лише адміністратор у панелі.
drop policy if exists "Підписка на надходження" on public.stock_alerts;
create policy "Підписка на надходження" on public.stock_alerts
  for insert to anon, authenticated
  with check (
    notified_at is null
    and (user_id is null or user_id = auth.uid())
    and (contact ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or contact ~ '^\+380\d{9}$')
  );

-- Кому вже можна писати: товар з’явився, а повідомлення ще не надсилали.
-- Table Editor → stock_alerts_ready. Після розсилки проставте notified_at у stock_alerts.
create or replace view public.stock_alerts_ready
with (security_invoker = true) as
  select a.id, a.contact, a.created_at, p.id as product_id, p.name, p.price, p.stock
  from public.stock_alerts a
  join public.products p on p.id = a.product_id
  where a.notified_at is null and p.stock > 0 and p.active;
revoke all on public.stock_alerts_ready from anon, authenticated;


-- ---------- Відгуки з фото ----------
create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  product_id  text not null references public.products (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null check (length(author_name) between 1 and 80),
  rating      smallint not null check (rating between 1 and 5),
  body        text not null check (length(body) between 10 and 2000),
  photos      text[] not null default '{}' check (cardinality(photos) <= 3),   -- шляхи в Storage
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  verified    boolean not null default false,   -- автор купував цей товар у нас
  created_at  timestamptz not null default now(),
  unique (product_id, user_id)                  -- один відгук на товар від людини
);

create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);

alter table public.reviews enable row level security;

-- Усі бачать схвалені відгуки, автор — ще й свій, поки він на модерації.
drop policy if exists "Відгуки: читання" on public.reviews;
create policy "Відгуки: читання" on public.reviews
  for select to anon, authenticated
  using (status = 'approved' or user_id = auth.uid());

-- Писати можуть лише зареєстровані; статус і позначку «купив» ставить база, а не браузер.
drop policy if exists "Відгуки: додавання" on public.reviews;
create policy "Відгуки: додавання" on public.reviews
  for insert to authenticated
  with check (user_id = auth.uid());
-- Політик на update/delete немає: модерує адміністратор у панелі (status → approved / rejected).

create or replace function public.reviews_before_insert() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id  := auth.uid();
  new.status   := 'pending';
  new.verified := exists (
    select 1 from public.orders o
    where o.user_id = auth.uid()
      and o.status <> 'cancelled'
      and o.items @> jsonb_build_array(jsonb_build_object('id', new.product_id))
  );
  -- Фото — лише з власної папки користувача в Storage.
  if exists (select 1 from unnest(new.photos) p where p not like auth.uid()::text || '/%') then
    raise exception 'Невірний шлях до фото';
  end if;
  return new;
end $$;

drop trigger if exists reviews_guard on public.reviews;
create trigger reviews_guard before insert on public.reviews
  for each row execute function public.reviews_before_insert();


-- ---------- Сховище фото до відгуків ----------
-- Публічний бакет: фото схвалених відгуків бачать усі. До 5 МБ, лише зображення.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Завантажувати можна лише у свою папку: review-photos/<user id>/…
drop policy if exists "Фото відгуків: завантаження у свою папку" on storage.objects;
create policy "Фото відгуків: завантаження у свою папку" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = auth.uid()::text);


-- ---------- Заявки «Продати нам» (онлайн-оцінка) ----------
-- Заявки приймає лише функція supabase/functions/sell-request (вона ж перевіряє Cloudflare Turnstile),
-- тому політик для браузера немає зовсім: ні читати, ні писати напряму не можна.
create table if not exists public.sell_requests (
  id          uuid primary key default gen_random_uuid(),
  number      bigint generated always as identity (start with 101) unique,
  name        text not null check (length(name) between 2 and 120),
  phone       text not null check (length(phone) between 10 and 20),
  email       text check (email is null or length(email) <= 200),
  city        text check (city is null or length(city) <= 120),
  category    text not null default 'other',
  description text not null check (length(description) between 10 and 3000),
  price_wish  text check (price_wish is null or length(price_wish) <= 60),
  photos      text[] not null default '{}',       -- шляхи в приватному бакеті sell-photos
  status      text not null default 'new'
              check (status in ('new', 'in_review', 'offer_sent', 'bought', 'rejected')),
  manager_note text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.sell_requests enable row level security;

drop trigger if exists sell_requests_touch on public.sell_requests;
create trigger sell_requests_touch before update on public.sell_requests
  for each row execute function public.touch_updated_at();

-- Фото заявок — приватний бакет: бачить лише адміністратор у панелі (Storage → sell-photos).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sell-photos', 'sell-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
