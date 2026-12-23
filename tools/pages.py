# Генерує інформаційні сторінки й сторінку товару з шапкою та підвалом account.html.
# Запуск із кореня проєкту: python tools/pages.py
import os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
acc = open(root + '/account.html', encoding='utf-8').read()
head_tpl = acc.split('<title>')[0]
after_title = acc.split('</title>', 1)[1].split('<body>')[0]
after_title = after_title.replace('  <meta name="robots" content="noindex">\n', '')
header = acc.split('<body>')[1].split('<main')[0].replace('href="#account"', 'href="#main"')
footer = acc.split('</main>')[1].split('<script src="js/data.js">')[0]
footer = footer.replace('<span>Особистий кабінет</span>', '<span>Numix — монети, набори, банкноти</span>')

def page(fname, title, desc, crumbs, body, scripts, extra_head=''):
    html = (head_tpl + f'<title>{title}</title>\n  <meta name="description" content="{desc}">' + extra_head + after_title +
            '<body>' + header + f'<main class="container page" id="main">\n    <nav class="crumbs" id="crumbs" aria-label="Навігація">{crumbs}</nav>\n' + body + '\n  </main>\n' + footer +
            ''.join(f'  <script src="{s}"></script>\n' for s in scripts) + '</body>\n</html>\n')
    open(root + '/' + fname, 'w', encoding='utf-8', newline='\n').write(html)

base = ['js/data.js', 'js/config.js', 'js/catalog.js', 'js/auth.js', 'js/common.js', 'js/ui.js']

page('product.html', 'Товар — Numix', 'Монети, набори й банкноти для колекціонерів: фото аверсу й реверсу, характеристики, відгуки.',
     '<a href="./">Каталог</a>',
     '    <div id="productRoot" aria-live="polite"><p style="color:var(--muted)">Завантаження…</p></div>',
     base + ['js/product.js'])

def info(fname, title, h1, desc, crumb, content, extra=()):
    page(fname, f'{title} — Numix', desc, f'<a href="./">Каталог</a> / {crumb}',
         f'''    <div class="info-page">
      <h1 class="info-title">{h1}</h1>
{content}
    </div>''', base + ['js/pages.js', *extra], f'\n  <link rel="canonical" href="https://aermakov28.github.io/coinUA/{fname}">')

info('delivery.html', 'Доставка й оплата', 'Доставка й оплата', 'Як ми доставляємо монети, набори й банкноти та як можна оплатити замовлення.', 'Доставка й оплата', '''      <p class="lead">Відправляємо по всій Україні. Кожен предмет пакуємо так, щоб він доїхав у тому стані, в якому ви його побачили на фото.</p>

      <section class="info-grid" aria-label="Способи доставки">
        <article class="bento info-card">
          <h2>Нова Пошта — відділення чи поштомат</h2>
          <p>Зазвичай 1–3 дні. Обираєте місто й відділення прямо в кошику. Вартість — за тарифами перевізника, сплачуєте при отриманні.</p>
        </article>
        <article class="bento info-card">
          <h2>Нова Пошта — кур’єр</h2>
          <p>Доставка до дверей у зручний час. Кур’єр зателефонує заздалегідь.</p>
        </article>
        <article class="bento info-card">
          <h2>Укрпошта</h2>
          <p>Доставка у відділення за індексом, зокрема в невеликі населені пункти. Зазвичай 3–7 днів.</p>
        </article>
        <article class="bento info-card">
          <h2>Самовивіз</h2>
          <p>Заберіть замовлення самостійно й роздивіться предмет на місці. Адреса й години роботи — на сторінці <a href="contacts.html">«Контакти»</a>.</p>
        </article>
      </section>

      <section class="info-section">
        <h2>Як ми пакуємо</h2>
        <ul class="info-list">
          <li>Монети — у капсулах або холдерах, банкноти — у захисних конвертах, набори — в оригінальній упаковці.</li>
          <li>Зовні — жорстка коробка з амортизацією, щоб нічого не гнулося й не терлося.</li>
          <li>Посилки оголошуємо на повну вартість: якщо з посилкою щось станеться, перевізник відшкодує її.</li>
          <li>Відправляємо після того, як менеджер підтвердить замовлення телефоном.</li>
        </ul>
      </section>

      <section class="info-section">
        <h2>Оплата</h2>
        <div class="info-grid">
          <article class="bento info-card">
            <h2>Карткою онлайн</h2>
            <p>Visa, Mastercard, Apple Pay, Google Pay — через захищену сторінку Monobank. Дані картки ми не бачимо й не зберігаємо.</p>
          </article>
          <article class="bento info-card">
            <h2>При отриманні</h2>
            <p>Накладений платіж Новою Поштою: оглядаєте посилку у відділенні й оплачуєте. За грошовий переказ перевізник бере комісію за своїми тарифами.</p>
          </article>
          <article class="bento info-card">
            <h2>За рахунком</h2>
            <p>Для юридичних осіб і ФОП: виставимо рахунок, надамо видаткову накладну.</p>
          </article>
        </div>
      </section>

      <section class="info-section">
        <h2>Під час отримання</h2>
        <p>Перевірте посилку у відділенні, не виходячи: цілісність упаковки, вміст і стан предмета. Якщо щось не так — попросіть працівника скласти акт і <a href="contacts.html">напишіть нам</a>. Усе вирішимо.</p>
      </section>

      <p class="info-cta"><a class="btn btn-primary" href="./">До каталогу</a> <a class="btn btn-outline" href="returns.html">Умови повернення</a></p>''')

info('returns.html', 'Повернення', 'Повернення й обмін', 'Умови повернення монет, наборів і банкнот, куплених у Numix.', 'Повернення', '''      <p class="lead">Якщо предмет вам не підійшов, його можна повернути протягом <b>14 днів</b> з дня отримання — відповідно до Закону України «Про захист прав споживачів».</p>

      <section class="info-grid" aria-label="Коротко">
        <article class="bento info-card">
          <span class="trust-num mono">14 днів</span>
          <h2>На повернення</h2>
          <p>Рахуються від дня, коли ви отримали посилку.</p>
        </article>
        <article class="bento info-card">
          <span class="trust-num mono">100%</span>
          <h2>Якщо предмет не оригінал</h2>
          <p>Якщо експертиза покаже, що предмет не відповідає опису чи не є оригіналом, повернемо повну вартість і витрати на доставку.</p>
        </article>
        <article class="bento info-card">
          <span class="trust-num mono">7 днів</span>
          <h2>Повернення коштів</h2>
          <p>Після того як предмет повернеться до нас і ми перевіримо його стан.</p>
        </article>
      </section>

      <section class="info-section">
        <h2>Умови</h2>
        <ul class="info-list">
          <li>Предмет у тому самому стані, у якому ви його отримали: без нових подряпин, слідів чищення чи пальців на поверхні.</li>
          <li>Збережено капсулу, холдер чи упаковку, сертифікат і всі документи, що були в комплекті.</li>
          <li>Капсули з монетами PROOF не розкриті — так метал захищений від окиснення.</li>
          <li>Якщо ви просто передумали, зворотну доставку оплачуєте ви. Якщо предмет бракований чи не відповідає опису, доставку оплачуємо ми.</li>
        </ul>
      </section>

      <section class="info-section">
        <h2>Як повернути</h2>
        <ol class="info-steps">
          <li><b>Напишіть нам</b> — номер замовлення (NX-…) і причину повернення. Контакти — на сторінці <a href="contacts.html">«Контакти»</a>.</li>
          <li><b>Надішліть предмет</b> Новою Поштою на адресу, яку дасть менеджер. Оголосіть повну вартість.</li>
          <li><b>Отримайте гроші</b> на картку, з якої платили, або на рахунок — протягом 7 днів після перевірки.</li>
        </ol>
      </section>

      <section class="info-section">
        <h2>Обмін</h2>
        <p>Хочете інший рік, стан чи монету з тієї самої серії? Замість повернення можемо обміняти предмет — доплатите або отримаєте різницю.</p>
      </section>

      <p class="info-cta"><a class="btn btn-primary" href="contacts.html">Зв’язатися з нами</a> <a class="btn btn-outline" href="delivery.html">Доставка й оплата</a></p>''')

info('contacts.html', 'Контакти', 'Контакти', 'Як зв’язатися з магазином Numix: телефон, пошта, месенджери, адреса.', 'Контакти', '''      <p class="lead">Відповімо на питання про предмети, допоможемо зібрати серію чи підібрати подарунок.</p>
      <div id="contactsRoot" class="info-grid contacts-grid"></div>

      <section class="info-section">
        <h2>Часті питання</h2>
        <details class="faq"><summary>Чи можна подивитися предмет перед покупкою?</summary><p>Так: оберіть «Самовивіз» або оплату при отриманні — оглянете посилку у відділенні перед оплатою. Також можемо надіслати додаткові фото чи відео.</p></details>
        <details class="faq"><summary>Як дізнатися, коли з’явиться предмет, якого немає?</summary><p>У картці предмета натисніть «Повідомити про надходження» і вкажіть пошту чи телефон — напишемо, щойно він з’явиться.</p></details>
        <details class="faq"><summary>Чи викуповуєте ви монети?</summary><p>Так. Заповніть <a href="sell.html">заявку на оцінку</a> з фото аверсу й реверсу — оцінимо безкоштовно й запропонуємо ціну.</p></details>
        <details class="faq"><summary>Як перевіряєте автентичність?</summary><p>Чотири етапи: походження, вага й розміри, метал і деталі, стан. Докладніше — у блоці <a href="./#authenticity">«Автентичність»</a>.</p></details>
      </section>''')


info('sell.html', 'Продати монети — онлайн-оцінка', 'Продати нам', 'Безкоштовна онлайн-оцінка монет, банкнот, медалей і колекцій за фото. Викуп по всій Україні.', 'Продати нам', """      <p class="lead">Оцінимо монети, банкноти, медалі чи цілу колекцію за фото — безкоштовно й без зобов’язань.</p>

      <section class="info-grid" aria-label="Як це працює">
        <article class="bento info-card">
          <span class="trust-num mono">01</span>
          <h2>Надішліть фото</h2>
          <p>Аверс і реверс кожного предмета, коротко — що це й у якому стані.</p>
        </article>
        <article class="bento info-card">
          <span class="trust-num mono">02</span>
          <h2>Отримайте оцінку</h2>
          <p>Експерт перегляне фото й зателефонує з ціною. Якщо потрібно — попросимо додаткові фото.</p>
        </article>
        <article class="bento info-card">
          <span class="trust-num mono">03</span>
          <h2>Продайте</h2>
          <p>Ціна влаштовує — домовимося про передачу: особисто або Новою Поштою. Не влаштовує — нічого не винні.</p>
        </article>
      </section>

      <div class="sell-layout">
        <section class="bento sell-box" id="sellBox" aria-labelledby="sellTitle">
          <h2 id="sellTitle" class="sell-title">Заявка на оцінку</h2>
          <p class="auth-msg info" id="sellDemo" hidden>Демо-версія: форма поки не надсилає заявки. Щоб підключити — README, розділ «Продати нам».</p>
          <form class="form" id="sellForm" novalidate>
            <div class="form-row">
              <label class="field">Ім’я<input name="name" required autocomplete="name" placeholder="Як до вас звертатися"></label>
              <label class="field">Телефон<input name="phone" type="tel" required autocomplete="tel" inputmode="tel" placeholder="+380 XX XXX XX XX"></label>
            </div>
            <div class="form-row">
              <label class="field">Ел. пошта (необов’язково)<input name="email" type="email" autocomplete="email" placeholder="you@example.com"></label>
              <label class="field">Місто<input name="city" autocomplete="address-level2" placeholder="Київ"></label>
            </div>
            <label class="field">Що продаєте
              <select name="category">
                <option value="coins">Монети</option>
                <option value="banknotes">Банкноти</option>
                <option value="medals">Медалі, жетони, нагороди</option>
                <option value="collection">Колекція цілком</option>
                <option value="other">Інше</option>
              </select>
            </label>
            <label class="field">Опис
              <textarea name="description" rows="4" maxlength="3000" required placeholder="Наприклад: 10 гривень 2001 «Ярослав Мудрий», Proof, у капсулі з сертифікатом. Або: альбом радянських монет, близько 200 шт."></textarea>
            </label>
            <label class="field">Бажана ціна (необов’язково)<input name="price_wish" maxlength="60" placeholder="Якщо маєте орієнтир"></label>
            <div class="field">
              <span>Фото — <span id="sellPhotoCount">до 6 фото</span></span>
              <div class="photo-row">
                <div class="photo-previews" id="sellPreviews"></div>
                <label class="photo-add" id="sellAdd"><input type="file" accept="image/*" multiple data-photo-input class="sr-only"><span aria-hidden="true">+</span><span class="small">Додати фото</span></label>
              </div>
            </div>
            <div id="turnstile" class="turnstile" hidden></div>
            <label class="check"><input type="checkbox" name="agree" required> <span>Погоджуюся з <a href="privacy.html" target="_blank">обробкою персональних даних</a></span></label>
            <p class="auth-msg error" id="sellError" hidden></p>
            <button type="submit" class="btn btn-primary btn-lg">Надіслати на оцінку</button>
          </form>
        </section>

        <aside class="info-section sell-tips">
          <h2>Як сфотографувати</h2>
          <ul class="info-list">
            <li>Окремо аверс і реверс, предмет на весь кадр.</li>
            <li>Денне світло без спалаху, однотонне тло.</li>
            <li>Не чистіть монети перед оцінкою — це знижує ціну.</li>
            <li>Капсулу й сертифікат сфотографуйте поруч.</li>
            <li>Колекцію — загальним планом і найцінніші предмети окремо.</li>
          </ul>
        </aside>
      </div>""", extra=('js/sell.js',))

LEGAL_NOTE = """      <p class="auth-msg info legal-draft" data-legal-draft hidden>Шаблон документа. Перед запуском магазину звірте текст з юристом і заповніть дані продавця (<code>shop</code> у <code>js/config.js</code>).</p>"""
SELLER = """<span data-shop="company">[найменування продавця]</span>"""

info('oferta.html', 'Публічна оферта', 'Публічна оферта', 'Умови продажу товарів в інтернет-магазині Numix.', 'Публічна оферта', LEGAL_NOTE + f"""
      <section class="info-section legal">
        <h2>1. Загальні положення</h2>
        <p>Цей документ — публічна пропозиція (оферта) {SELLER} (далі — Продавець) укласти договір купівлі-продажу товарів дистанційним способом на умовах, викладених нижче, відповідно до статей 633 і 641 Цивільного кодексу України та Закону України «Про електронну комерцію».</p>
        <p>Оформлюючи замовлення на сайті (через кошик або «Купити в один клік»), Покупець підтверджує, що ознайомився з цими умовами й приймає їх (акцептує оферту).</p>

        <h2>2. Предмет договору</h2>
        <p>Продавець передає у власність Покупця колекційні предмети (монети, набори, банкноти, медалі, жетони, аксесуари), а Покупець приймає й оплачує їх. Опис, характеристики, стан і ціна кожного товару вказані на його сторінці. Якщо замість фото показано умовне зображення, про це зазначено на сторінці товару.</p>

        <h2>3. Оформлення замовлення</h2>
        <ul class="info-list">
          <li>Замовлення оформлюється на сайті. Після цього менеджер зв’язується з Покупцем, щоб підтвердити наявність, доставку й оплату.</li>
          <li>Договір вважається укладеним з моменту підтвердження замовлення менеджером.</li>
          <li>Якщо товар закінчився або на сайті сталася помилка в ціні чи описі, Продавець повідомляє Покупця й пропонує заміну або скасовує замовлення; передоплату повертає повністю.</li>
        </ul>

        <h2>4. Ціна й оплата</h2>
        <ul class="info-list">
          <li>Ціни вказані в гривнях. Ціна фіксується на момент оформлення замовлення.</li>
          <li>Способи оплати — карткою онлайн, під час отримання або за рахунком. Докладніше — <a href="delivery.html">«Доставка й оплата»</a>.</li>
          <li>Вартість доставки не входить у ціну товару й сплачується за тарифами перевізника, якщо не домовлено інше.</li>
        </ul>

        <h2>5. Доставка й отримання</h2>
        <p>Товар доставляє перевізник, обраний Покупцем, або видається під час самовивозу. Покупець перевіряє посилку під час отримання. Ризик випадкової втрати чи пошкодження переходить до Покупця з моменту отримання товару.</p>

        <h2>6. Повернення й обмін</h2>
        <p>Повернення й обмін — відповідно до Закону України «Про захист прав споживачів» і умов на сторінці <a href="returns.html">«Повернення»</a>.</p>

        <h2>7. Відповідальність</h2>
        <p>Сторони відповідають за невиконання умов договору відповідно до законодавства України. Сторони звільняються від відповідальності, якщо невиконання спричинене обставинами непереборної сили.</p>

        <h2>8. Персональні дані</h2>
        <p>Оформлюючи замовлення, Покупець погоджується на обробку своїх персональних даних для виконання договору. Докладніше — <a href="privacy.html">«Конфіденційність»</a>.</p>

        <h2>9. Реквізити продавця</h2>
        <dl class="specs legal-req" id="sellerReq"></dl>
      </section>""")

info('privacy.html', 'Конфіденційність', 'Обробка персональних даних', 'Які персональні дані збирає Numix, навіщо й як їх захищено.', 'Конфіденційність', LEGAL_NOTE + f"""
      <section class="info-section legal">
        <p>Ця політика пояснює, які персональні дані обробляє {SELLER} (далі — ми) на сайті Numix, навіщо й як ви можете ними керувати. Ми діємо відповідно до Закону України «Про захист персональних даних».</p>

        <h2>Які дані ми збираємо</h2>
        <ul class="info-list">
          <li><b>Замовлення:</b> ім’я, телефон, пошта, місто й відділення або адреса доставки, склад замовлення.</li>
          <li><b>Акаунт:</b> пошта або телефон, ім’я, пароль (лише у вигляді захищеного хешу), обране, «моя колекція», історія замовлень.</li>
          <li><b>Відгуки:</b> текст, оцінка, фото й ім’я, яке показується біля відгуку.</li>
          <li><b>«Повідомити про надходження»:</b> пошта або телефон і товар.</li>
          <li><b>Заявки «Продати нам»:</b> ім’я, телефон, пошта, місто, опис і фото предметів.</li>
          <li><b>У вашому браузері</b> (localStorage) зберігаються кошик, тема оформлення й налаштування каталогу. Рекламних і аналітичних трекерів на сайті немає.</li>
        </ul>

        <h2>Навіщо</h2>
        <p>Щоб виконати й доставити замовлення, зв’язатися з вами, вести ваш акаунт, публікувати відгуки, повідомити про надходження товару й оцінити предмети, які ви хочете продати. Розсилок без вашої згоди ми не надсилаємо.</p>

        <h2>Хто ще отримує дані</h2>
        <ul class="info-list">
          <li><b>Supabase</b> — хостинг бази даних і файлів (сервери в ЄС).</li>
          <li><b>Нова Пошта, Укрпошта</b> — дані для доставки.</li>
          <li><b>Monobank</b> — онлайн-оплата. Дані картки вводяться на сторінці банку, ми їх не бачимо й не зберігаємо.</li>
          <li><b>Cloudflare Turnstile</b> — захист форм від ботів.</li>
          <li><b>Google Fonts</b> — шрифти сайту (сервіс отримує IP-адресу браузера).</li>
        </ul>
        <p>Ми не продаємо й не передаємо ваші дані іншим особам, крім випадків, передбачених законом.</p>

        <h2>Скільки зберігаємо</h2>
        <p>Дані акаунта — поки акаунт існує. Дані замовлень — стільки, скільки вимагає законодавство про бухгалтерський облік. Заявки й підписки — доки вони актуальні, але не довше 3 років.</p>

        <h2>Ваші права</h2>
        <p>Ви можете дізнатися, які дані про вас зберігаються, виправити їх, вимагати видалення або відкликати згоду на обробку. Напишіть нам — контакти на сторінці <a href="contacts.html">«Контакти»</a>.</p>

        <h2>Зміни</h2>
        <p>Якщо ця політика зміниться, нова редакція з’явиться на цій сторінці.</p>
      </section>""")
print('ok')
