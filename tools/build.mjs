// Генерує з js/data.js:
//   supabase/seed.sql — стартовий каталог для таблиці products;
//   sitemap.xml       — карта сайту для Google (сторінки товарів і розділів).
// Запуск: node tools/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const SITE = 'https://aermakov28.github.io/coinUA/';
const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../js/data.js', import.meta.url), 'utf8'), ctx);
const { items, categories } = ctx.window.CATALOG;
const plural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2];
const goods = (n) => `${n} ${plural(n, ['товар', 'товари', 'товарів'])}`;

/* ---------- seed.sql ---------- */
const q = (v) => (v === undefined || v === null ? 'null'
  : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : Array.isArray(v) ? `array[${v.map(q).join(', ')}]::text[]`
  : `'${String(v).replace(/'/g, "''")}'`);
const cols = ['id', 'code', 'cat', 'name', 'metal', 'period', 'year', 'grade', 'price', 'stock', 'weight', 'diameter', 'edge', 'description', 'hue', 'image', 'image_back', 'series',
  'denomination', 'mintage', 'fineness', 'pure_weight', 'kit', 'old_price', 'is_new', 'sort'];
const rows = items.map((it, i) => '  (' + [
  it.id, it.code, it.cat, it.name, it.metal, it.period, it.year, it.grade, it.price, it.stock,
  it.weight, it.diameter, it.edge, it.desc, it.hue, it.image, it.imageBack, it.series,
  it.denomination, it.mintage, it.fineness, it.pureWeight, it.kit || [], it.oldPrice, !!it.isNew, items.length - i
].map(q).join(', ') + ')');

writeFileSync(new URL('../supabase/seed.sql', import.meta.url), `-- =========================================================
-- Numix — стартовий каталог (${goods(items.length)}, згенеровано з js/data.js командою node tools/build.mjs)
-- Запускайте ПІСЛЯ schema.sql. Повторний запуск оновить товари, не дублюючи їх.
-- Далі товари зручно редагувати в панелі Supabase: Table Editor → products.
-- =========================================================
insert into public.products (${cols.join(', ')}) values
${rows.join(',\n')}
on conflict (id) do update set
${cols.filter((c) => c !== 'id').map((c) => `  ${c} = excluded.${c}`).join(',\n')};
`);

/* ---------- sitemap.xml ---------- */
const urls = [
  [SITE, '1.0'],
  ...categories.map((c) => [`${SITE}?cat=${c.id}`, '0.8']),
  ...items.map((it) => [`${SITE}product.html?id=${encodeURIComponent(it.id)}`, '0.7']),
  ...['sell.html', 'delivery.html', 'returns.html', 'contacts.html', 'oferta.html', 'privacy.html'].map((p) => [SITE + p, '0.4'])
];
const xmlEsc = (s) => s.replace(/&/g, '&amp;');
writeFileSync(new URL('../sitemap.xml', import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, pr]) => `  <url><loc>${xmlEsc(loc)}</loc><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`);

console.log(`seed.sql: ${goods(items.length)}; sitemap.xml: ${urls.length} адрес`);
