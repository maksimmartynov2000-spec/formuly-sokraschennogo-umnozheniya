// Проверка приложения в браузере: вид на телефонах и планшетах (обе ориентации, светлая и тёмная тема),
// все экраны (первое открытие, программа, тема, ответ, освоение, микс, итог, окна), код прогресса, заставка;
// список файлов в sw.js, номер версии, старые сохранения, обновление в фоне, стёртая копия, переход с версий 5, 8 и 9, работа без интернета;
// языки: тексты нынешних учеников те же, 49 пар, первый запуск, смена языка, установка, вид.
// Скриншоты — в .work/check/ (посмотреть глазами). Нужен Playwright.
// Запуск: node tools/check.js            всё (разделы идут одновременно, около минуты)
//         node tools/check.js quick      вид — только iPhone 15 и iPad Pro 11
//         node tools/check.js обновление только разделы, в названии которых есть это слово
//         -v — показать и то, что прошло
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const { fakeSync } = require('../tests/fake-sync');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, '.work', 'check');
const ARGS = process.argv.slice(2);
const QUICK = ARGS.includes('quick'), VERBOSE = ARGS.includes('-v');
const ONLY = ARGS.filter((a) => a !== 'quick' && a !== '-v');
const PARALLEL = 11; // разделов одновременно: почти всё время уходит на ожидание заставки
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });

// Что лежит в репозитории, но самому приложению не нужно. Всё остальное должно быть в списке FILES в sw.js.
const NOT_SITE = [/^sw\.js$/, /^tools\//, /^tests\//, /^src\//, /(^|\/)\./, /\.md$/i, /^LICENSE/i, /^CNAME$/];
const V9 = '14825d4'; // коммит с версией 9: разложение ещё бывало не до конца
const V8 = 'a46e887'; // коммит с версией 8: последняя до выбора языков
const V5 = '6d61047'; // последний коммит до номеров версий (пятый PR) — у учеников на устройствах стоит он

const PAGE = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const RX_META = /(<meta name="app-build" content=")([^"]*)/, RX_BUILD = /^(const BUILD = ')([^']*)/m, RX_FILES = /^const FILES = \[([\s\S]*?)\];$/m;
const RX_VER = /<meta name="app-version" content="([^"]*)">/;
const FILES = [...((SW.match(RX_FILES) || [])[1] || '').matchAll(/(['"])(.+?)\1/g)].map((m) => m[2]);
const VER = Number((PAGE.match(RX_VER) || [])[1]) || 0;
const git = (...a) => { try { return execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).trimEnd(); } catch (e) { return null; } };
const TYPES = { js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8' };
const V = (n) => `2026-01-0${n}·${String(n).repeat(8)}`;

// Сайт — в памяти, у каждого раздела свой: адрес → содержимое. Приложения лежат в папках, как на github.io.
async function newSite() {
  const files = new Map();
  const T = { files, down: false, slow: 0, noStore: false };
  T.putPage = (app, n) => files.set(app, PAGE.replace(RX_META, (_, a) => a + V(n)));
  T.putSw = (app, n, more = []) => files.set(app + 'sw.js', SW.replace(RX_BUILD, (_, a) => a + V(n)).replace(RX_FILES, () => 'const FILES = ' + JSON.stringify([...FILES, ...more]) + ';'));
  T.putRest = (app) => { for (const f of FILES) if (f !== './' && fs.existsSync(path.join(ROOT, f))) files.set(app + f, fs.readFileSync(path.join(ROOT, f))); };
  T.put = (app, n, more) => { T.putRest(app); T.putPage(app, n); T.putSw(app, n, more); };
  const server = http.createServer(async (req, res) => {
    if (T.slow && req.url.includes('?v=')) await new Promise((r) => setTimeout(r, T.slow)); // задержать то, что качает sw.js
    if (T.down) { req.socket.destroy(); return; }
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/\/index\.html$/, '/');
    if (!files.has(p)) { res.writeHead(404); res.end(); return; }
    // как GitHub Pages: браузеру разрешено держать файл 10 минут
    res.writeHead(200, { 'Content-Type': TYPES[p.split('.').pop()] || 'text/html; charset=utf-8', 'Cache-Control': T.noStore ? 'no-store' : 'max-age=600' });
    res.end(files.get(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  T.origin = `http://127.0.0.1:${server.address().port}`;
  T.close = () => { server.closeAllConnections(); server.close(); };
  T.put('/', 1);
  return T;
}

const DEVICES = [
  ['iphone15', 393, 852], ['ipadpro11', 834, 1194], ['ipadpro11-land', 1194, 834],
  ['iphone-se', 375, 667], ['small', 360, 640], ['iphone15-land', 852, 393], ['ipadmini', 744, 1133], ['desktop', 1440, 900],
];
const SYNC = process.env.SYNC, CODES = (process.env.CODES || 'ABCD2345,EFGH6789,WXYZ2345').split(','); // коды вымышленные
const SYNC_URL = (PAGE.match(/const CLOUD_URL = '([^']+)'/) || [])[1];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function splashOk(ok, page, L, w, h) {
  const r = await page.evaluate(([w, h]) => {
    const el = document.getElementById('splash');
    if (!el) return { has: false };
    const q = el.getBoundingClientRect();
    const corners = [[1, 1], [w - 2, h - 2], [1, h - 1], [w / 2, h - 1]].map(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); });
    return { has: true, full: q.top <= 0 && q.left <= 0 && q.bottom >= h && q.right >= w, corners: corners.every(Boolean), bg: getComputedStyle(el).backgroundColor };
  }, [w, h]);
  ok(r.has, `${L}: заставка при запуске`);
  if (!r.has) return;
  ok(r.full && r.corners, `${L}: заставка на весь экран, до самого низа`);
  ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), `${L}: у заставки сплошной фон`);
  const t = await page.evaluate(() => performance.now());
  ok(t < 9500 && await page.evaluate(() => !window.__app.splashGone()), `${L}: заставка ещё на экране (${Math.round(t)} мс)`);
  await page.waitForFunction(() => window.__app.splashGone(), null, { timeout: 20000 });
  const t2 = await page.evaluate(() => performance.now());
  ok(t2 >= 9990, `${L}: заставка держится 10 секунд (${Math.round(t2)} мс)`);
}

async function layoutOk(ok, page, label, w) {
  const r = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth;
    const small = [...document.querySelectorAll('body *')].filter((el) => {
      if (!el.offsetParent || !el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
      if (el.closest('.fr.s, sup, .bx, .k')) return false; // маленькие дроби-коэффициенты, степени, номера вариантов — часть записи
      return parseFloat(getComputedStyle(el).fontSize) < 12;
    }).map((el) => el.className || el.tagName);
    const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent).filter((b) => { const q = b.getBoundingClientRect(); return q.height < 39.5 || q.width < 39.5; }).map((b) => b.textContent.trim().slice(0, 20) || b.className);
    // варианты ответа: содержимое помещается в кнопку (или кнопка прокручивается — тогда это ошибка вёрстки)
    const over = [...document.querySelectorAll('.opt')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim());
    const inputs = [...document.querySelectorAll('input, textarea')].filter((x) => x.offsetParent && parseFloat(getComputedStyle(x).fontSize) < 16).length;
    return { sw, small, btns, over, inputs };
  });
  ok(r.sw <= w, `${label}: нет прокрутки вбок (${r.sw} ≤ ${w})`);
  ok(r.small.length === 0, `${label}: нет текста мельче 12px ${r.small.slice(0, 3).join(', ')}`);
  ok(r.btns.length === 0, `${label}: кнопки не меньше 40px ${r.btns.slice(0, 4).join(' | ')}`);
  ok(r.over.length === 0, `${label}: варианты ответа помещаются ${r.over.slice(0, 2).join(' | ')}`);
  ok(r.inputs === 0, `${label}: поля ввода не мельче 16px`);
}

// «Дальше»: второе касание того же места раньше 0,35 с приложение пропускает, а робот нажимает быстрее человека
const tapNext = async (page) => { await page.waitForTimeout(360); await page.click('#bNext'); await page.waitForTimeout(360); };

// ---------- общее для проверок обновления ----------
const build = (page) => page.evaluate(() => window.__upd.build);
const found = (page) => page.evaluate(() => window.__upd.found);
const same = (page) => page.evaluate(() => window.__same === true);
const caches_ = (page) => page.evaluate(async () => (await caches.keys()).sort());
const check = (page) => page.evaluate(() => window.__upd.check());
const till = (page, key, v) => page.waitForFunction(([k, v]) => window.__upd && window.__upd[k] === v, [key, v], { timeout: 8000 }).then(() => true, () => false);
const noSplash = (page) => page.waitForFunction(() => window.__app.splashGone() && !document.getElementById('splash'), null, { timeout: 20000 });
const setVis = (page, state) => page.evaluate((s) => {
  Object.defineProperty(document, 'visibilityState', { get: () => s, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, state).catch(() => {}); // страница могла уже уйти на новую версию
const vis = async (page, state) => { await setVis(page, state); await page.waitForTimeout(1000); };
const saved = (page) => page.evaluate(() => Object.keys(localStorage).sort());
const controlled = async (page) => {
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__same = true; }); // пропадёт, если страница перезагрузится
};
// новая версия выложена, скачалась, приложение свернули — ждём, что включилась
const update = async (T, page, app, n) => {
  T.put(app, n);
  await check(page);
  if (!await till(page, 'found', V(n))) return false;
  await setVis(page, 'hidden');
  const r = await till(page, 'build', V(n));
  await page.waitForTimeout(300);
  return r;
};

// ---------- разделы ----------
const SECTIONS = [];
const section = (name, fn) => SECTIONS.push({ name, fn });

section('файлы и версия', async (T, browser, ok) => {
  const repo = (git('ls-files', '-co', '--exclude-standard', '-z') || '').split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f)) && !NOT_SITE.some((rx) => rx.test(f)));
  const lost = repo.filter((f) => !FILES.includes(f === 'index.html' ? './' : f));
  const extra = FILES.filter((f) => f !== './' && !repo.includes(f));
  ok(lost.length === 0, 'все файлы сайта есть в списке FILES в sw.js' + (lost.length ? ' — нет: ' + lost.join(', ') : ''));
  ok(extra.length === 0, 'в списке FILES нет лишнего' + (extra.length ? ' — лишние: ' + extra.join(', ') : ''));
  const mark = (PAGE.match(RX_META) || [])[2];
  ok(mark && mark === (SW.match(RX_BUILD) || [])[2], `метка в index.html и sw.js одна и та же (${mark})`);
  // номер версии: целое число, +1 в каждом PR, который меняет приложение
  const verOf = (html) => Number(((html || '').match(RX_VER) || [])[1]) || 0;
  const rawVer = (PAGE.match(RX_VER) || [])[1];
  ok(/^[1-9]\d*$/.test(rawVer || ''), `номер версии — целое число (${rawVer})`);
  const base = git('merge-base', 'origin/main', 'HEAD');
  if (!base) { console.log('  – версия: сравнить с main не с чем (нет origin/main)'); return; }
  const bare = (t) => (t || '').replace(RX_META, '$1').replace(RX_BUILD, '$1').replace(/<meta name="app-version"[^>]*>\n?/, '').trimEnd();
  const names = (git('diff', '--name-only', base) || '').split('\n').concat(repo.filter((f) => git('cat-file', '-e', base + ':' + f) === null));
  const changed = names.some((f) => f === 'index.html' || f === 'sw.js'
    ? bare(git('show', base + ':' + f)) !== bare(fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '')
    : f && !NOT_SITE.some((rx) => rx.test(f)));
  const was = verOf(git('show', base + ':index.html')), main = verOf(git('show', 'origin/main:index.html'));
  if (!main) ok(VER === 6, 'в main номера ещё нет: до этого было пять PR, первая версия с номером — шестая');
  else if (!changed) ok(VER === was, `приложение не менялось — номер прежний (${was})`);
  else ok(VER === main + 1, `приложение изменилось — номер на 1 больше, чем в main (${main} → ${main + 1})`);
});

for (const [name, w, h] of QUICK ? DEVICES.slice(0, 2) : DEVICES) {
  for (const scheme of ['light', 'dark']) {
    section(`вид ${name} ${scheme}`, async (T, browser, ok) => {
      const url = T.origin + '/';
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1, hasTouch: w < 1400 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      const L = `${name} ${scheme}`;
      const shot = async (s, full) => { if (scheme === 'light' || ['iphone15', 'ipadpro11'].includes(name)) await page.screenshot({ path: path.join(WORK, `${name}-${scheme}-${s}.png`), fullPage: !!full }); };
      await page.goto(url);
      await page.waitForTimeout(200);
      await splashOk(ok, page, L, w, h);
      await shot('0splash');
      await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 20000 });
      await layoutOk(ok, page, L + ' старт', w); await shot('0start');
      await page.fill('#inName', 'Аня');
      await page.click('[data-act="start"]');
      await page.waitForTimeout(100);
      await layoutOk(ok, page, L + ' программа', w); await shot('1prog', true);
      // все темы: открыть, ответить, проверить вид
      const ids = await page.evaluate(() => [...document.querySelectorAll('.trow:not(.off)')].map((b) => b.dataset.topic));
      ok(ids.length === 21, `${L}: доступна 21 тема (${ids.length})`);
      for (const id of (name === 'iphone15' || name === 'small' || name === 'ipadpro11') ? ids : ids.slice(0, 4)) {
        await page.evaluate((s) => window.__app.seed(s), +id * 31 + w);
        await page.click(`.trow[data-topic="${id}"]`);
        await page.waitForTimeout(30);
        await layoutOk(ok, page, `${L} тема ${id}`, w);
        if (scheme === 'light' && (name === 'iphone15' || name === 'small')) await shot('t' + String(id).padStart(2, '0'));
        await page.click('.opt[data-opt="0"]');
        await page.waitForTimeout(30);
        await layoutOk(ok, page, `${L} тема ${id} ответ`, w);
        if (id === '1') await shot('t01-answer');
        await page.click('#abBack');
      }
      // освоение темы: 7 верных подряд
      await page.evaluate(() => { delete window.__app.me().topics[2]; });
      await page.click('.trow[data-topic="2"]');
      await page.waitForTimeout(360); // второе касание того же места раньше 0,35 с приложение пропускает
      for (let i = 0; i < 7; i++) {
        const k = await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok));
        await page.click(`.opt[data-opt="${k}"]`);
        if (i < 6) { await tapNext(page); }
      }
      ok(await page.isVisible('.fb.star'), `${L}: после 7 верных подряд — «Тема освоена»`);
      ok(await page.evaluate(() => !!window.__app.me().topics[2].m), `${L}: тема 2 отмечена освоенной`);
      await shot('2mastered');
      await layoutOk(ok, page, L + ' освоено', w);
      await page.click('#abBack');
      // формулы и окно ученика
      await page.click('#tF'); await page.waitForTimeout(50);
      await layoutOk(ok, page, L + ' формулы', w); await shot('3formulas');
      await page.click('[data-act="close"]');
      await page.click('#tMe'); await page.waitForTimeout(50);
      await layoutOk(ok, page, L + ' ученик', w); await shot('4me');
      await page.click('[data-act="close"]');
      // микс
      await page.click('.tab[data-tab="mix"]');
      await layoutOk(ok, page, L + ' микс', w); await shot('5mix', true);
      await page.click('[data-act="mixn"][data-d="-5"]'); await page.click('[data-act="mixn"][data-d="-5"]'); await page.click('[data-act="mixn"][data-d="-5"]');
      ok(await page.textContent('.stepper output') === '5', `${L}: в миксе 5 заданий`);
      await page.click('[data-act="mixstart"]');
      for (let i = 0; i < 5; i++) {
        await layoutOk(ok, page, `${L} микс ${i + 1}`, w);
        await page.click(`.opt[data-opt="${i % 3}"]`);
        if (i === 0) await shot('6mixrun');
        await tapNext(page);
      }
      ok(await page.isVisible('.score'), `${L}: итог микса`);
      await layoutOk(ok, page, L + ' итог микса', w); await shot('7mixres', true);
      ok(errs.length === 0, `${L}: без ошибок JS ${errs.slice(0, 3).join('; ')}`);
      await ctx.close();
    });
  }
}

section('сохранение и код прогресса', async (T, browser, ok) => {
  const url = T.origin + '/';
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 393, height: 852 }, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(url);
  await page.fill('#inName', 'Петя'); await page.click('[data-act="start"]');
  await page.click('.trow[data-topic="1"]');
  for (let i = 0; i < 3; i++) { await page.click('.opt[data-opt="0"]'); await tapNext(page); }
  await page.reload();
  ok(await page.evaluate(() => window.__app.me().topics[1].n === 3), 'после перезагрузки прогресс на месте');
  ok((await page.textContent('.today .stat b')) === '3', '«Сегодня»: 3 задания');
  // отправка: в браузере без navigator.share — окно с текстом
  await page.evaluate(() => { navigator.share = undefined; });
  await page.click('[data-act="share"]');
  const text = await page.inputValue('#outCode');
  ok(/Петя/.test(text) && /FSU1\.[A-Za-z0-9_-]+/.test(text), 'текст для отправки: имя и код');
  ok(text.length < 4096, `текст помещается в сообщение Telegram (${text.length} < 4096)`);
  await page.click('[data-act="close"]');
  // добавить ученика и вставить код Пети — объединение с тем же именем
  await page.click('#tMe'); await page.click('[data-act="add"]'); await page.fill('#inNew', 'Маша'); await page.click('[data-act="addok"]');
  ok(await page.evaluate(() => window.__app.me().name) === 'Маша', 'добавлен второй ученик');
  await page.click('#tMe'); await page.click('[data-act="paste"]');
  await page.fill('#inCode', 'вот мой код: ' + text.match(/FSU1\.[A-Za-z0-9_-]+/)[0] + ' спасибо');
  await page.click('[data-act="readcode"]');
  ok(await page.isVisible('[data-act="merge"]'), 'код прочитан, предложено объединить с Петей');
  await page.screenshot({ path: path.join(WORK, 'paste.png') });
  await page.click('[data-act="merge"]');
  ok(await page.evaluate(() => window.__app.me().name === 'Петя' && window.__app.me().topics[1].n === 3), 'после объединения — Петя, прогресс не задвоился');
  ok(await page.evaluate(() => Object.keys(window.__app.db().profiles).length === 2), 'на устройстве два ученика');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('fsu:bak')).length >= 1), 'перед загрузкой кода сделана копия');
  // испорченный код
  await page.click('#tMe'); await page.click('[data-act="paste"]');
  await page.fill('#inCode', text.match(/FSU1\.[A-Za-z0-9_-]+/)[0].slice(0, -3) + 'AAA');
  await page.click('[data-act="readcode"]');
  ok(await page.isVisible('.sheet .fb.no'), 'испорченный код — понятная ошибка');
  await page.click('[data-act="close"]');
  // незаконченный микс переживает перезагрузку
  await page.click('.tab[data-tab="mix"]'); await page.click('[data-act="mixstart"]');
  await page.click('.opt[data-opt="0"]'); await tapNext(page);
  await page.reload();
  ok(await page.isVisible('[data-act="mixgo"]'), 'незаконченный микс можно продолжить после перезагрузки');
  ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
  await ctx.close();
});

section('старые сохранения', async (T, browser, ok) => {
  await Promise.all(JSON.parse(fs.readFileSync(path.join(__dirname, 'saves.json'), 'utf8')).map(async (s) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block', setup: false });
    // ключ — как APP.key в src/js/30-store.js; поменяли его в приложении — прогресс у людей пропадёт, и проверка это покажет
    await ctx.addInitScript((d) => { if (!localStorage.length) for (const k in d) localStorage.setItem('fsu:' + k, JSON.stringify(d[k])); }, s['данные']);
    const page = await ctx.newPage(), bad = [];
    page.on('pageerror', (e) => bad.push(String(e)));
    await page.goto(T.origin + '/');
    await noSplash(page);
    for (const sel of s['нажать'] || []) await page.click(sel);
    for (const [sel, want] of Object.entries(s['видно'])) {
      const got = await page.evaluate((q) => { const el = document.querySelector(q); return el && ('value' in el && el.tagName !== 'BUTTON' && el.tagName !== 'OUTPUT' ? el.value : el.textContent.trim()); }, sel);
      if (got !== want) bad.push(`${sel}: «${got}» вместо «${want}»`);
    }
    // приложение сохранило прогресс заново — ни один счётчик не изменился
    const lost = await page.evaluate((was) => {
      const now = JSON.parse(localStorage.getItem('fsu:db')), out = [];
      for (const id in was.profiles) for (const k of ['name', 'created', 'cfg', 'mix', 'topics', 'days', 'mixes', 'run']) {
        const a = was.profiles[id][k], b = (now.profiles[id] || {})[k];
        const sort = (o) => JSON.stringify(o, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
        if (sort(a) !== sort(b)) out.push(id + '.' + k);
      }
      return out;
    }, s['данные'].db);
    if (lost.length) bad.push('изменилось: ' + lost.join(', '));
    ok(bad.length === 0, s['что'] + (bad.length ? ' — ' + bad.join('; ') : ''));
    await ctx.close();
  }));
});

// Обновление само по себе: busy и экран подменяем, страницу удлиняем, чтобы было что прокручивать
section('обновление в фоне', async (T, browser, ok) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
  await ctx.addInitScript(() => {
    window.__busy = false; window.__screen = { tab: 'первая' }; window.__restored = null;
    const fix = (k, v) => Object.defineProperty(window, k, { get: () => v, set() {} });
    fix('appBusy', () => window.__busy);
    fix('appScreen', { save: () => window.__screen, restore: (s) => { window.__restored = s; } });
    new MutationObserver((_, o) => {
      if (!document.body) return;
      window.__early = window.appUpdated; // каким был признак, пока на экране ещё ничего нет
      document.body.style.minHeight = '4000px'; o.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  const open = async (addr) => { const page = await ctx.newPage(); await page.goto(T.origin + addr); await controlled(page); return page; };
  const updated = async (page, v) => eq(await page.evaluate(() => [window.__early, window.appUpdated]), [v, v]); // и до первого экрана, и потом

  T.put('/one/', 1);
  let page = await open('/one/?class=7#part');
  ok(eq([await page.evaluate(() => window.__upd.on), await found(page), await caches_(page)], [true, '', ['app:/one/:' + V(1)]]), 'первый запуск — копия на устройстве, имя из адреса приложения');
  ok(await updated(page, false), 'обычный запуск — appUpdated: false');
  await vis(page, 'hidden'); await vis(page, 'visible');
  ok(await same(page), 'та же версия — свернули и вернулись, ничего не происходит');
  await noSplash(page);
  await page.evaluate(() => { window.scrollTo(0, 777); window.__screen = { tab: 'третья' }; });
  await page.waitForTimeout(300);
  const keys = await saved(page), before = await page.screenshot();
  T.put('/one/', 2);
  await check(page);
  ok(await till(page, 'found', V(2)), 'новая версия скачалась');
  await page.waitForTimeout(500);
  ok(await same(page) && await build(page) === V(1) && before.equals(await page.screenshot()), 'на экране ничего не изменилось, перезагрузки нет');
  await vis(page, 'hidden');
  ok(await till(page, 'build', V(2)), 'свернули — включилась новая версия');
  ok(await page.evaluate(() => Math.round(window.scrollY)) === 777, 'прокрутка на месте');
  ok(eq(await page.evaluate(() => window.__restored), { tab: 'третья' }), 'свой экран вернулся (appScreen)');
  ok(await updated(page, true), 'appUpdated: true, и готов до первого экрана');
  const kept = await saved(page);
  ok(keys.every((k) => kept.includes(k)), 'сохранения на месте');
  ok(page.url() === T.origin + '/one/?class=7#part', 'адрес прежний, без служебной метки');
  ok(eq(await caches_(page), ['app:/one/:' + V(2)]), 'прежняя копия удалена');
  await page.reload();
  ok(await updated(page, false), 'страницу перезагрузили — appUpdated снова false');

  await page.evaluate(() => {
    window.__same = true;
    const t = document.createElement('textarea'); t.id = '__field'; document.body.prepend(t); t.focus();
  });
  T.put('/one/', 3);
  await check(page); await till(page, 'found', V(3));
  await vis(page, 'hidden');
  ok(await same(page), 'курсор в поле ввода — не обновляется, даже если свернули');
  await vis(page, 'visible');
  await page.evaluate(() => { document.activeElement.blur(); window.__busy = true; });
  await vis(page, 'hidden');
  ok(await same(page), 'appBusy вернула true — не обновляется');
  await vis(page, 'visible');
  await page.evaluate(() => { window.__busy = false; });
  await page.waitForTimeout(300);
  ok(await same(page), 'освободился, но приложение на экране — не перезагружается');
  await vis(page, 'hidden');
  ok(await till(page, 'build', V(3)), 'свернули свободным — обновилось');

  T.put('/one/', 4);
  await check(page); await till(page, 'found', V(4));
  await page.close(); page = await open('/one/');
  ok(await till(page, 'build', V(4)), 'закрыли и открыли заново — сразу новая версия');
  ok(await updated(page, false), 'и это обычный запуск — appUpdated: false');

  // только целиком и одной версии
  T.putSw('/one/', 5); // sw.js уже новый, а страницу сервер отдаёт прежнюю
  await check(page); await page.waitForTimeout(1000);
  ok(eq([await found(page), await caches_(page)], ['', ['app:/one/:' + V(4)]]), 'метки не совпали — работает прежняя версия');
  T.put('/one/', 5, ['img/проба 1.txt']); // файл из списка не скачивается
  await check(page); await page.waitForTimeout(1000);
  ok(eq([await found(page), await caches_(page)], ['', ['app:/one/:' + V(4)]]), 'один файл не скачался — работает прежняя версия');
  T.files.set('/one/img/проба 1.txt', 'картинка');
  await check(page);
  ok(await till(page, 'found', V(5)), 'всё на месте — новая версия принята');
  await vis(page, 'hidden');
  ok(await till(page, 'build', V(5)), 'и включилась');

  // два приложения на одном адресе
  T.put('/one-2/', 1); T.put('/', 1); // похожее имя и приложение в корне
  const two = await open('/one-2/'), root = await open('/');
  await page.evaluate(() => Promise.all([caches.open('чужая копия'), caches.open('neg-v1')]));
  const others = ['app:/:' + V(1), 'app:/one-2/:' + V(1), 'neg-v1', 'чужая копия'];
  T.put('/one/', 6);
  await check(page); await till(page, 'found', V(6)); await vis(page, 'hidden');
  ok(await till(page, 'build', V(6)), 'первое обновилось');
  ok(eq(await caches_(page), [...others, 'app:/one/:' + V(6)].sort()), 'чужие копии целы');
  T.put('/', 2);
  await check(root); await till(root, 'found', V(2)); await vis(root, 'hidden'); await till(root, 'build', V(2));
  ok(eq(await caches_(page), ['app:/:' + V(2), 'app:/one-2/:' + V(1), 'app:/one/:' + V(6), 'neg-v1', 'чужая копия'].sort()), 'приложение в корне тоже чужого не трогает');
  ok(await same(two) && await build(two) === V(1), 'второе не заметило');

  // без интернета
  T.put('/one-2/', 2, ['img/проба 1.txt']); T.files.set('/one-2/img/проба 1.txt', 'картинка');
  await check(two); await till(two, 'found', V(2));
  for (const p of [page, two, root]) await p.close();
  T.down = true; await ctx.setOffline(true);
  const errs = [];
  for (const [addr, n] of [['/one/', 6], ['/one/index.html', 6], ['/one-2/?class=7', 2], ['/', 2]]) {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('requestfailed', (r) => { if (r.url().startsWith(T.origin) && !/\/sw\.js$/.test(r.url())) errs.push(r.url()); });
    const opened = await p.goto(T.origin + addr).then(() => true, () => false);
    ok(opened && await till(p, 'build', V(n)), `без интернета: ${addr} открывается`);
    if (addr.startsWith('/one-2/') && opened) ok(await p.evaluate(() => fetch('img/проба 1.txt').then((r) => r.text(), () => '')) === 'картинка', 'файл из папки — тоже с устройства');
    if (opened) await check(p);
    await p.close();
  }
  ok(errs.length === 0, 'без интернета — без ошибок ' + errs.join('; '));
  await ctx.close();
});

// Обновление в самом приложении: каждый экран возвращается, заставки нет
section('обновление: свой экран', async (T, browser, ok) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(() => { // мелькала ли заставка
    window.__splashSeen = false;
    const look = () => { const el = document.getElementById('splash'); if (el && getComputedStyle(el).display !== 'none') window.__splashSeen = true; if (performance.now() < 3000) requestAnimationFrame(look); };
    look();
  });
  const text = () => page.evaluate(() => document.getElementById('app').innerHTML);
  let n = 1;
  const next = async (what, more) => { // экран до и после обновления одинаковый
    await still(page); // «Дальше» доезжает плавно: сравнивать, когда прокрутка кончилась
    const before = await text(), y = await page.evaluate(() => Math.round(window.scrollY));
    const done = await update(T, page, '/', ++n);
    ok(done, `${what}: обновилось`);
    ok(await text() === before, `${what}: экран тот же`);
    ok(await page.evaluate(() => Math.round(window.scrollY)) === y, `${what}: прокрутка та же (${y})`);
    ok(await page.evaluate(() => !window.__splashSeen && window.__app.splashGone() && !document.getElementById('splash')), `${what}: без заставки`);
    ok(await page.evaluate(() => document.getElementById('toast').hidden && !document.getElementById('updbar')), `${what}: без сообщений`);
    if (more) await more();
    await page.evaluate(() => { window.__same = true; });
  };
  await page.goto(T.origin + '/');
  await controlled(page);
  T.put('/', ++n);
  await check(page); await till(page, 'found', V(n)); await vis(page, 'hidden');
  ok(await same(page) && await page.evaluate(() => window.__app.busy()), 'идёт заставка — не обновляется');
  await vis(page, 'visible'); await noSplash(page);
  await setVis(page, 'hidden');
  ok(await till(page, 'build', V(n)), 'заставка кончилась, свернули — обновилось');
  ok(await page.isVisible('#inName'), 'первый экран на месте');
  await page.fill('#inName', 'Оля');
  await page.click('[data-act="start"]');
  await page.evaluate(() => window.scrollTo(0, 500));
  await next('программа');
  await page.click('.trow[data-topic="5"]');
  await next('задание без ответа', async () => {
    const k = await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok));
    await page.click(`.opt[data-opt="${k}"]`);
    ok(await page.evaluate(() => window.__app.me().topics[5].ok === 1), 'на то же задание можно ответить');
  });
  await next('задание с ответом', async () => {
    await tapNext(page);
    ok(await page.evaluate(() => !window.__app.ui.answered && window.__app.me().topics[5].n === 1), '«Дальше» работает, ответ не засчитан дважды');
  });
  await page.click('#abBack');
  await page.click('.tab[data-tab="mix"]');
  await page.click('[data-ml="2"]'); await page.click('[data-mf="d"]');
  await next('настройка микса');
  for (let i = 0; i < 3; i++) await page.click('[data-act="mixn"][data-d="-5"]');
  await page.click('[data-act="mixstart"]');
  for (let i = 0; i < 2; i++) { await page.click('.opt[data-opt="0"]'); await tapNext(page); }
  await next('середина микса');
  for (let i = 2; i < 5; i++) { await page.click('.opt[data-opt="1"]'); if (i < 4) { await tapNext(page); } }
  await next('последний ответ микса');
  await tapNext(page);
  await next('итог микса', async () => { ok(await page.isVisible('.score') && await page.evaluate(() => window.__app.me().mixes.length === 1), 'микс записан один раз'); });
  await page.click('[data-act="back"]');
  // окна
  await page.click('#tMe');
  ok(new RegExp('Версия ' + VER + '(?![\\d·.-])').test(await page.textContent('#sheet')), `человек видит «Версия ${VER}»`);
  await page.click('[data-act="upd"]');
  await page.waitForFunction(() => !document.getElementById('toast').hidden);
  ok(await page.textContent('#toast') === 'Это последняя версия', '«проверить обновление»: последняя версия');
  await page.waitForFunction(() => document.getElementById('toast').hidden, null, { timeout: 6000 });
  await next('окно «Ученик»', async () => { ok(await page.isVisible('#sheet [data-act="share"]'), 'окно «Ученик» открыто снова'); });
  await page.click('[data-act="close"]');
  await page.click('#tF');
  await next('окно «Формулы»', async () => { ok(await page.locator('#sheet .fml').count() === 3, 'три формулы открыты снова'); });
  await page.click('[data-act="close"]');
  // задание каждой темы — то же самое и отвечается (в части тем нет выражения или варианты во всю ширину)
  await page.click('.tab[data-tab="prog"]');
  const same21 = await page.evaluate(() => {
    const bad = [], ui = window.__app.ui, html = () => document.getElementById('app').innerHTML;
    for (let id = 1; id <= 21; id++) for (let k = 0; k < 5; k++) {
      document.querySelector(`.trow[data-topic="${id}"]`).click();
      const was = html(), s = JSON.parse(JSON.stringify(window.appScreen.save()));
      ui.task = null; ui.view = null;
      window.appScreen.restore(s);
      if (html() !== was) bad.push(id + ' без ответа');
      const n = window.__app.me().topics[id] ? window.__app.me().topics[id].ok : 0;
      document.querySelector(`.opt[data-opt="${ui.task.opts.findIndex((x) => x.ok)}"]`).click();
      if (window.__app.me().topics[id].ok !== n + 1) bad.push(id + ' ответ');
      const s2 = JSON.parse(JSON.stringify(window.appScreen.save())), was2 = html();
      ui.task = null; ui.view = null; ui.answered = null;
      window.appScreen.restore(s2);
      if (html() !== was2) bad.push(id + ' с ответом');
      document.getElementById('abBack').click();
    }
    return bad;
  });
  ok(same21.length === 0, 'задания всех 21 темы возвращаются такими же ' + same21.join(', '));
  await page.click('#tMe');
  await page.click('[data-act="paste"]');
  await page.waitForTimeout(100);
  await page.fill('#inCode', 'FSU1.начал');
  await page.evaluate(() => document.activeElement.blur());
  T.put('/', ++n);
  await check(page); await till(page, 'found', V(n)); await vis(page, 'hidden');
  ok(await same(page) && await page.inputValue('#inCode') === 'FSU1.начал', 'открыто окно с полем — не обновляется, введённое на месте');
  await vis(page, 'visible');
  await page.click('[data-act="close"]');
  await setVis(page, 'hidden'); ok(await till(page, 'build', V(n)), 'окно закрыли, свернули — обновилось');
  // экран, которого новая версия не знает
  const r = await page.evaluate(() => {
    const out = [];
    for (const s of [null, 5, {}, { who: window.__app.db().cur, tab: 'нет', view: 'нет', task: {}, recent: 5, mixRes: {} }, { who: window.__app.db().cur, view: 'topic', topic: 999 }, { who: window.__app.db().cur, view: 'mixrun' }, { who: window.__app.db().cur, view: 'mixres', mixRes: { n: 5 } }, { who: 'другой', view: 'topic', topic: 1 }]) {
      try { window.appScreen.restore(s); out.push(window.__app.ui.view); } catch (e) { out.push(String(e)); }
    }
    return out;
  });
  ok(r.every((x) => x === null), 'незнакомый экран пропускается ' + r.join(', '));
  ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
  await ctx.close();
});

// У учеников стоит версия 5 с прежним самообновлением — она должна перейти на новую и ничего не потерять
section('обновление с версии 5', async (T, browser, ok) => {
  const oldPage = git('show', V5 + ':index.html'), oldSw = git('show', V5 + ':sw.js');
  if (!oldPage || !oldSw) { ok(false, 'в истории нет коммита с версией 5 (' + V5 + '): нужна полная история, git fetch --unshallow'); return; }
  T.files.set('/', oldPage); T.files.set('/sw.js', oldSw);
  const db = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves.json'), 'utf8'))[0]['данные'].db;
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, setup: false });
  await ctx.addInitScript((d) => { if (!localStorage.getItem('fsu:db')) localStorage.setItem('fsu:db', JSON.stringify(d)); }, db);
  let page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(T.origin + '/');
  await page.evaluate(() => navigator.serviceWorker.register('sw.js')); // версия 5 включала его сама только на https
  await controlled(page);
  await page.waitForFunction(() => caches.has('fsu-v1'));
  await page.reload(); await page.waitForTimeout(300);
  T.put('/', 2);
  await page.evaluate(() => window.__app.check()).catch(() => {});
  ok(await till(page, 'build', V(2)), 'версия 5 перешла на новую сама');
  await controlled(page);
  for (let i = 0; i < 40 && (await caches_(page)).includes('fsu-v1'); i++) await page.waitForTimeout(500); // браузер даёт прежнему sw.js доработать
  ok(eq(await caches_(page), ['app:/:' + V(2)]), 'копия версии 5 убрана, новая на месте: ' + (await caches_(page)).join(', '));
  ok(!/[?&]v=/.test(page.url()), 'адрес чистый');
  ok(await page.evaluate((was) => { const now = window.__app.db().profiles; return Object.keys(was).every((id) => now[id] && JSON.stringify(now[id].topics) === JSON.stringify(was[id].topics) && JSON.stringify(now[id].run) === JSON.stringify(was[id].run)); }, db.profiles), 'прогресс обоих учеников и незаконченный микс на месте');
  await noSplash(page);
  ok(await update(T, page, '/', 3), 'дальше обновляется уже в фоне');
  await page.close();
  T.down = true; await ctx.setOffline(true);
  page = await ctx.newPage();
  await page.goto(T.origin + '/');
  ok(await build(page) === V(3) && await page.evaluate(() => window.__app.me().name === 'Аня'), 'без интернета открывается, ученик на месте');
  ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
  await ctx.close();
});

// Облако: два устройства одного ученика. Сервер — упрощённый (tests/fake-sync.js); настоящий — SYNC=адрес CODES=код1,код2,…
section('облако', async (T, browser, ok) => {
  const [CODE, CODE2, WRONG] = CODES, sync = SYNC ? null : fakeSync([CODE, CODE2]);
  let net = true, hang = false;
  const sent = [];
  const device = async (w, h, opt) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: w, height: h }, serviceWorkers: 'block' }, opt));
    await ctx.route(SYNC_URL, async (route) => {
      if (!net) { await route.abort(); return; }
      if (hang) { hang = false; return; } // запрос завис: ответа не будет
      const text = route.request().postData(); sent.push(text);
      let r;
      if (SYNC) { const x = await fetch(SYNC, { method: 'POST', body: text, headers: { Origin: 'https://example.test', 'Content-Type': 'text/plain' } }); r = { status: x.status, json: await x.json() }; } else r = sync.handle(text);
      await route.fulfill({ status: r.status, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(r.json) }).catch(() => {}); // страница могла закрыться
    });
    const page = await ctx.newPage();
    page.errs = []; page.on('pageerror', (e) => page.errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await page.goto(T.origin + '/'); await noSplash(page);
    return page;
  };
  const start = async (page, name) => { await page.fill('#inName', name); await page.click('[data-act="start"]'); };
  const solve = async (page, topic, k) => {
    await page.click(`.trow[data-topic="${topic}"]`);
    for (let i = 0; i < k; i++) { if (!i) await page.waitForTimeout(360); const j = await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok)); await page.click(`.opt[data-opt="${j}"]`); if (i < k - 1) { await tapNext(page); } }
    await page.click('#abBack');
  };
  const n = (page) => page.evaluate(() => { const p = window.__app.me(); return Object.values(p.topics).reduce((a, r) => a + r.n, 0); });
  const connect = async (page, code) => {
    if (!await page.isVisible('#sheet')) await page.click('#tMe');
    if (!await page.isVisible('#inCloud')) await page.click('[data-act="cloudin"]');
    await page.fill('#inCloud', code); await page.press('#inCloud', 'Enter');
    await page.waitForFunction(() => !window.__app.ui.linking, null, { timeout: 25000 });
  };
  const err = (page) => page.textContent('#cloud .fb.no').catch(() => '');
  const close = (page) => page.click('[data-act="close"]');
  const saved = (page) => page.waitForFunction(() => { const c = window.__app.me().cloud; return c && !c.dirty && !c.err; }, null, { timeout: 15000 }).then(() => true, () => false);

  const [a, b] = await Promise.all([device(393, 852, { hasTouch: true }), device(834, 1194, { colorScheme: 'dark' })]);
  // где «Отправить прогресс» и «Вставить код»: без облака — сверху, с облаком — внизу окна под «Запасным кодом»
  const spare = (page) => page.evaluate(() => {
    const cards = [...document.querySelectorAll('#sheet > .card')], i = cards.findIndex((c) => c.querySelector('[data-act="share"]'));
    return { i, last: i === cards.length - 1, h: cards[i].querySelector('h3').textContent, paste: !!cards[i].querySelector('[data-act="paste"]'), n: document.querySelectorAll('#sheet [data-act="share"], #sheet [data-act="paste"]').length };
  });
  const shot = async (page, name) => { await page.evaluate(() => { const c = document.getElementById('cloud'); if (c) c.scrollIntoView({ block: 'center' }); }); await layoutOk(ok, page, 'облако ' + name, page.viewportSize().width); await page.screenshot({ path: path.join(WORK, `cloud-${name}.png`) }); };
  await start(a, 'Аня'); await solve(a, 1, 3);
  ok(sent.length === 0, 'без личного кода на сервер ничего не уходит');
  await a.click('#tMe'); await shot(a, 'нет');
  ok(eq(await spare(a), { i: 1, last: false, h: 'Прогресс', paste: true, n: 2 }), 'без кода окно «Ученик» как раньше: отправка и вставка — сверху');
  await connect(a, 'ABC'); ok(/8 букв и цифр/.test(await err(a)), 'короткий код — понятная ошибка');
  ok(await a.evaluate(() => window.__app.busy()), 'открыто поле кода — обновление ждёт');
  await connect(a, WRONG); ok(/Такого личного кода нет/.test(await err(a)), 'неизвестный код — понятная ошибка');
  ok(await a.inputValue('#inCloud') === WRONG, 'введённое на месте'); await shot(a, 'ошибка');
  net = false; await connect(a, CODE); ok(/Нет связи/.test(await err(a)) && await a.evaluate(() => !window.__app.me().cloud), 'нет связи — код не сохранён'); net = true;
  hang = true;
  await connect(a, ' ' + CODE.toLowerCase().replace(/(.{4})/, '$1-') + ' ');
  ok(await a.evaluate((c) => window.__app.me().cloud && window.__app.me().cloud.code === c, CODE) && await n(a) === 3, 'код принят со второй попытки (первый запрос завис), прогресс на месте');
  await shot(a, 'подключено');
  ok(eq(await spare(a), { i: 5, last: true, h: 'Запасной код', paste: true, n: 2 }), 'подключён — отправка и вставка внизу окна, под «Запасным кодом» ' + JSON.stringify(await spare(a)));
  await a.evaluate(() => document.getElementById('spare').scrollIntoView({ block: 'end' })); await a.screenshot({ path: path.join(WORK, 'cloud-запасной.png') });
  await a.click('[data-act="cloudshow"]'); await shot(a, 'код');
  ok((await a.textContent('#myCode')).replace('-', '') === CODE, 'код можно посмотреть');
  await close(a);

  await start(b, 'Аня'); await solve(b, 2, 2); await connect(b, CODE); await shot(b, 'ipad'); await close(b);
  ok(await b.evaluate(() => window.__app.me().topics[1].n === 3), 'на втором устройстве виден прогресс с первого');
  await solve(b, 1, 4);
  ok(await b.evaluate(() => !!window.__app.me().topics[1].m), 'серия продолжилась: 3 + 4 = тема освоена');
  await setVis(b, 'hidden'); ok(await saved(b), 'свернули — прогресс отправлен'); await setVis(b, 'visible');
  await setVis(a, 'hidden'); await setVis(a, 'visible');
  await a.waitForFunction(() => /освоено/.test(document.querySelector('.trow[data-topic="1"]').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/освоено7 из 7/.test(await a.textContent('.trow[data-topic="1"] .pr')), 'вернулись на первое — экран показывает освоенную тему');
  // без связи
  net = false;
  await solve(a, 3, 2); const was = await n(a);
  await a.click('#tMe'); await a.click('[data-act="cloudnow"]');
  await a.waitForFunction(() => !!window.__app.me().cloud.err);
  ok(await n(a) === was && /отправится сам/.test(await a.textContent('#cloud .warn')), 'без связи прогресс на устройстве, об этом сказано'); await shot(a, 'без-связи');
  await a.reload(); await noSplash(a); ok(await n(a) === was, 'перезагрузка без связи — прогресс на месте');
  net = true; await a.evaluate(() => window.dispatchEvent(new Event('online')));
  ok(await saved(a), 'связь появилась — отправилось само');
  await b.click('#tMe'); await b.click('[data-act="cloudnow"]'); await saved(b);
  await b.waitForFunction((k) => Object.values(window.__app.me().topics).reduce((s, r) => s + r.n, 0) === k, was, { timeout: 8000 }).catch(() => {});
  ok(await n(b) === was, `итог на устройствах один: ${was} (${await n(b)})`); await close(b);
  // задание под пальцами не меняется, когда приходит ответ
  await a.click('.trow[data-topic="4"]');
  const q = await a.evaluate(() => document.getElementById('app').innerHTML);
  await a.evaluate(() => window.dispatchEvent(new Event('online'))); await a.waitForTimeout(700);
  ok(await a.evaluate(() => document.getElementById('app').innerHTML) === q, 'ответ сервера не трогает открытое задание'); await a.click('#abBack');
  // FSU1 как раньше
  await a.evaluate(() => { navigator.share = undefined; }); await a.click('[data-act="share"]');
  const text = await a.inputValue('#outCode'); await close(a);
  ok(/FSU1\./.test(text) && !text.includes(CODE), 'отчёт с кодом FSU1 на месте, личного кода в нём нет');
  await b.click('#tMe'); await b.click('[data-act="paste"]'); await b.fill('#inCode', text); await b.click('[data-act="readcode"]'); await b.click('[data-act="merge"]');
  ok(await saved(b) && await n(b) === was, 'вставили код FSU1 в подключённый профиль — не удвоилось');
  // второй ученик на том же устройстве
  await a.click('#tMe'); await a.click('[data-act="add"]'); await a.fill('#inNew', 'Ваня'); await a.click('[data-act="addok"]');
  await connect(a, CODE); ok(/уже у ученика «Аня»/.test(await err(a)), 'тот же код второму ученику нельзя');
  await connect(a, CODE2); ok(await n(a) === 0 && await a.evaluate(() => !!window.__app.me().cloud), 'у второго свой код и свой прогресс'); await close(a);
  await solve(a, 5, 1); await a.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await saved(a);
  // копия: вернули — новые ответы считаются
  await a.click('#tMe'); await a.click('#sheet [data-act="switch"]:not(:has(.pill))');
  await a.click('#tMe'); await a.click('#sheet [data-act="restore"]');
  await a.waitForTimeout(500); ok(await saved(a), 'копию вернули — профиль подключён');
  if (await a.evaluate(() => window.__app.me().name) !== 'Аня') { await a.click('#tMe'); await a.click('#sheet [data-act="switch"]:not(:has(.pill))'); await saved(a); }
  ok(await n(a) === was, `после возврата копии прогресс из облака вернулся (${await n(a)})`);
  await solve(a, 6, 2); await setVis(a, 'hidden'); await saved(a); await setVis(a, 'visible');
  await setVis(b, 'hidden'); await setVis(b, 'visible'); await b.waitForTimeout(700);
  ok(await n(a) === was + 2 && await n(b) === was + 2, `новые ответы после копии дошли (${await n(a)}, ${await n(b)})`);
  // отключение
  await a.click('#tMe'); await a.click('[data-act="cloudoff"]');
  ok(await a.evaluate(() => !window.__app.me().cloud) && await n(a) === was + 2, 'отключили — прогресс остался');
  ok((await spare(a)).h === 'Прогресс', 'отключили — отправка и вставка снова сверху'); await close(a);
  const k = sent.length; await solve(a, 7, 1); await setVis(a, 'hidden'); await a.waitForTimeout(300); await setVis(a, 'visible');
  ok(!sent.slice(k).some((t) => t.includes(CODE)), 'после отключения ничего не уходит');
  await connect(a, CODE); ok(await n(a) === was + 3, `подключили снова — не удвоилось (${await n(a)})`);
  ok(!sent.some((t) => /Аня|Ваня/.test(t)), 'имена на сервер не уходят');
  ok(a.errs.concat(b.errs).length === 0, 'без ошибок JS ' + a.errs.concat(b.errs).join('; '));
  await a.context().close(); await b.context().close();
});

for (const [w, h] of [[360, 640], [852, 393]]) {
  section(`облако: вид ${w}×${h}`, async (T, browser, ok) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'saves.json'), 'utf8')).find((x) => /облаку/.test(x['что']))['данные'].db;
    await ctx.addInitScript((d) => localStorage.setItem('fsu:db', JSON.stringify(d)), S);
    const page = await ctx.newPage();
    await page.goto(T.origin + '/'); await noSplash(page);
    await page.click('#tMe'); await page.waitForTimeout(300);
    for (const s of ['cloudshow', 'cloudin']) {
      await page.click(`[data-act="${s}"]`); await page.waitForTimeout(100);
      await layoutOk(ok, page, `облако ${w}×${h} ${s}`, w);
      await page.evaluate(() => document.getElementById('cloud').scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(WORK, `cloud-${w}-${s}.png`) });
    }
    await ctx.close();
  });
}

// Порядок сцен: у каждого знака ровно один шаг; член появляется только после стрелки, которая к нему ведёт, а стрелка — после того,
// откуда она идёт; название — после всей сцены
section('заставка: порядок сцен', async (T, browser, ok) => {
  const url = T.origin + '/';
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await ctx.newPage();
  await page.goto(url);
  const bad = await page.evaluate(() => {
    const out = [];
    for (const sc of SCENES) {
      const when = {};
      sc.rows.forEach((r, ri) => r.split(' ').forEach((t, k) => { when[ri + ':' + k] = []; }));
      for (const [ri, i, j, at] of sc.steps) for (let k = i; k <= j; k++) (when[ri + ':' + k] || (out.push(`${sc.name}: шаг вне строки ${ri}:${k}`), [])).push(at);
      for (const key in when) if (when[key].length !== 1) out.push(`${sc.name}: знак ${key} — шагов ${when[key].length}`);
      const tm = (ri, ti) => { const [i, j] = Array.isArray(ti) ? ti : [ti, ti]; let m = []; for (let k = i; k <= j; k++) m.push(when[ri + ':' + k][0]); return m; };
      const cls = (ri, k) => (sc.rows[ri].split(' ')[k].split('/')[1] || '');
      for (const [[r1, t1], [r2, t2], , c, at, dur, res] of sc.arrows) {
        if (Math.max(...tm(r1, t1)) > at) out.push(`${sc.name}: стрелка в ${at} из знака, который ещё не появился`);
        if (r2 > r1 && Math.min(...tm(r2, t2)) < at + dur + 0.15) out.push(`${sc.name}: член ${r2}:${t2} появляется раньше, чем дорисована стрелка (${at + dur})`);
        if (r2 === r1 && !res) out.push(`${sc.name}: у стрелки внутри строки (${at}) не указано, что из неё получилось`);
        if (res) {
          if (Math.min(...tm(res[0], [res[1], res[2]])) < at + dur + 0.15) out.push(`${sc.name}: член ${res} появляется раньше, чем дорисована его стрелка (${at + dur})`);
          for (let k = res[1]; k <= res[2]; k++) if (cls(res[0], k) && cls(res[0], k) !== c) out.push(`${sc.name}: член ${res} не того цвета, что стрелка`);
        }
      }
      // в строке, которая получается умножением (стрелки с «что получилось»), у каждого цветного знака есть своя стрелка того же цвета
      const resRows = new Set(sc.arrows.filter((a) => a[6]).map((a) => a[6][0]));
      for (const ri of resRows) sc.rows[ri].split(' ').forEach((t, k) => {
        const c = cls(ri, k); if (!c) return;
        if (!sc.arrows.some((a) => a[3] === c && a[6] && a[6][0] === ri && k >= a[6][1] && k <= a[6][2])) out.push(`${sc.name}: у знака ${ri}:${k} «${t}» нет своей стрелки`);
      });
      for (const [ri, i, j, , at] of sc.strikes || []) if (Math.max(...tm(ri, [i, j])) > at) out.push(`${sc.name}: зачёркивание раньше членов`);
      const end = Math.max(...sc.steps.map((s) => s[3]), ...sc.arrows.map((a) => a[4] + a[5]), ...(sc.strikes || []).map((s) => s[4] + s[5]));
      if (end > 4.8) out.push(`${sc.name}: сцена кончается в ${end}, после названия (4,9)`);
    }
    return out;
  });
  ok(bad.length === 0, 'сцены заставки: всё появляется по порядку ' + bad.join('; '));
  await ctx.close();
});

const SCN = ['sum2ab', 'diff', 'dsq', 'fold', 'calc51', 'calc49'];
const SPD = QUICK ? [['iphone15', 393, 852], ['ipadpro11', 834, 1194]] : [['iphone15', 393, 852], ['ipadpro11', 834, 1194], ['ipadpro11-land', 1194, 834], ['small', 360, 640], ['iphone15-land', 852, 393]];
for (const [name, w, h] of SPD) {
  for (const scheme of ['light', 'dark']) {
    section(`заставка: вид ${name} ${scheme}`, async (T, browser, ok) => {
      const url = T.origin + '/';
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 1, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
      const L = `заставка ${name} ${scheme}`;
      for (let k = 1; k <= 6; k++) {
        await page.goto(url + '?scene=' + k);
        await page.waitForTimeout(300);
        const r = await page.evaluate(() => {
          const sp = document.getElementById('splash'), svg = document.getElementById('spEx');
          const vb = svg.getBoundingClientRect(), g = svg.querySelector('g').getBoundingClientRect();
          const t = document.getElementById('spTitle').getBoundingClientRect(), bar = document.querySelector('.sp-bar').getBoundingClientRect();
          const W = innerWidth, H = innerHeight;
          const pts = [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2], [W / 2, H - 2]];
          return { scene: svg.dataset.scene, texts: svg.querySelectorAll('text').length, paths: svg.querySelectorAll('path').length,
            cover: pts.every(([x, y]) => sp.contains(document.elementFromPoint(x, y))), bg: getComputedStyle(sp).backgroundColor,
            inside: g.left >= -1 && g.right <= W + 1 && g.top >= -1, below: t.top >= g.bottom - 6 && bar.bottom <= H,
            title: getComputedStyle(document.getElementById('spTitle')).opacity, anim: document.getAnimations().filter((a) => a.playState === 'running').length,
            arrows: (() => {
              // видимые в последнем кадре стрелки: сколько их, задевают ли знаки (кроме своих концов) и друг друга
              const vis = [...svg.querySelectorAll('path[data-arrow]')].filter((p) => getComputedStyle(p).display !== 'none');
              const lines = vis.filter((p, i) => vis.findIndex((q) => q.dataset.arrow === p.dataset.arrow) === i);
              const texts = [...svg.querySelectorAll('text')].map((t) => t.getBBox());
              const pts = lines.map((p) => { const L = p.getTotalLength(), a = []; for (let k = 0; k <= 60; k++) a.push(p.getPointAtLength(L * k / 60)); return a; });
              let hit = 0, cross = 0;
              const inb = (q, b, d) => q.x > b.x - d && q.x < b.x + b.width + d && q.y > b.y - d && q.y < b.y + b.height + d;
              pts.forEach((a) => {
                // свои знаки (откуда и куда стрелка) не считаются: у курсивной буквы рамка высокая, конец стрелки в неё заходит
                const other = texts.filter((b) => !inb(a[0], b, 14) && !inb(a[a.length - 1], b, 14));
                a.slice(6, 55).forEach((q) => { if (other.some((b) => q.x > b.x + 3 && q.x < b.x + b.width - 3 && q.y > b.y + 6 && q.y < b.y + b.height - 6)) hit++; });
              });
              for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++)
                if (pts[i].some((p) => pts[j].some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 3))) cross++;
              return { n: lines.length, hit, cross };
            })(),
            mid: (() => { const a = svg.getBoundingClientRect(), b = document.querySelector('.sp-bar').getBoundingClientRect(); return ((a.top + b.bottom) / 2) / H; })(),
            exH: vb.height / H, subPx: parseFloat(getComputedStyle(document.getElementById('spSub')).fontSize),
            t2one: (() => { const e = document.querySelector('.sp-t2'); return e.getClientRects().length === 1 && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 1.8; })(),
            tapHidden: getComputedStyle(document.querySelector('.sp-tap')).opacity === '0' };
        });
        ok(r.scene === SCN[k - 1], `${L}: ?scene=${k} — сцена ${SCN[k - 1]} (${r.scene})`);
        ok(r.texts >= 10 && r.paths >= 4, `${L} ${k}: пример и стрелки на месте (${r.texts}, ${r.paths})`);
        ok(r.cover, `${L} ${k}: фон заставки на весь экран, до самого низа`);
        ok(!/rgba\(.*, 0\)|transparent/.test(r.bg), `${L} ${k}: фон непрозрачный`);
        ok(r.inside && r.below, `${L} ${k}: пример помещается, название и полоса под ним`);
        ok(r.arrows.n <= 2 && r.arrows.hit === 0 && r.arrows.cross === 0, `${L} ${k}: в последнем кадре не больше двух стрелок, они не задевают знаки и друг друга (${JSON.stringify(r.arrows)})`);
        ok(r.mid > 0.4 && r.mid < 0.6, `${L} ${k}: заставка по центру экрана по вертикали (${r.mid.toFixed(2)})`);
        ok(r.exH > (h > w ? 0.25 : 0.33), `${L} ${k}: сцена крупная (${r.exH.toFixed(2)} высоты экрана)`);
        ok(r.subPx >= 13 && r.t2one, `${L} ${k}: подпись не мельче 13 px, «сокращённого умножения» в одну строку`);
        ok(r.tapHidden, `${L} ${k}: до 5-й секунды надписи «Коснитесь» нет`);
        ok(r.title === '1' && r.anim === 0, `${L} ${k}: «уменьшение движения» — сразу последний кадр (${r.title}, ${r.anim})`);
        if (['iphone15', 'ipadpro11', 'ipadpro11-land'].includes(name)) await page.screenshot({ path: path.join(WORK, `splash-${name}-${scheme}-${k}.png`) });
      }
      ok(errs.length === 0, `${L}: без ошибок JS ${errs.join('; ')}`);
      await ctx.close();
    });
  }
}

section('заставка: другая сцена', async (T, browser, ok) => {
  const url = T.origin + '/';
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const seen = [];
  for (let i = 0; i < 8; i++) { await page.goto(url); await page.waitForTimeout(150); seen.push(await page.evaluate(() => document.getElementById('spEx').dataset.scene)); }
  ok(seen.every((s, i) => s && (!i || s !== seen[i - 1])), 'при каждом запуске сцена не та же, что в прошлый раз: ' + seen.join(' '));
  await ctx.close();
});

// Пропуск касанием: до 5 секунд ничего, после — надпись «Коснитесь, чтобы начать», касание сразу открывает приложение
section('заставка: касание', async (T, browser, ok) => {
  const url = T.origin + '/';
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(url + '?scene=2');
  await page.waitForTimeout(2500);
  await page.mouse.click(196, 700);
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.getElementById('splash') && !document.getElementById('splash').classList.contains('tap')), 'касание до 5-й секунды ничего не делает');
  await page.waitForFunction(() => document.getElementById('splash').classList.contains('tap'), null, { timeout: 6000 }).catch(() => {});
  const t = await page.evaluate(() => performance.now());
  ok(t >= 5000 && t < 6500, `надпись «Коснитесь, чтобы начать» — после 5-й секунды (${Math.round(t)} мс)`);
  await page.waitForTimeout(900);
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.sp-tap')).opacity === '1'), 'надпись видна');
  await page.screenshot({ path: path.join(WORK, 'splash-tap.png') });
  await page.mouse.click(196, 400);
  await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 2000 }).catch(() => {});
  ok(await page.evaluate(() => !document.getElementById('splash') && window.__app.splashGone() && performance.now() < 8500), 'касание после надписи сразу открывает приложение');
  ok(await page.isVisible('#inName'), 'после касания — первый экран');
  await ctx.close();
});

// Живая заставка: анимация идёт, 10 секунд, потом исчезает; первый экран под ней уже готов
section('заставка: живая', async (T, browser, ok) => {
  const url = T.origin + '/';
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(url + '?scene=1');
  await page.waitForTimeout(400);
  const hidden = await page.evaluate(() => [...document.querySelectorAll('#spEx path')].every((p) => getComputedStyle(p).opacity === '0'));
  ok(hidden, 'до своего начала стрелки полностью скрыты (без точек)');
  await page.waitForTimeout(2600);
  await page.screenshot({ path: path.join(WORK, 'splash-live-3s.png') });
  await page.waitForFunction(() => performance.now() > 8800, null, { timeout: 9000 });
  await page.screenshot({ path: path.join(WORK, 'splash-live-9s.png') });
  ok(await page.evaluate(() => !!document.getElementById('splash') && !window.__app.splashGone() && performance.now() < 9900), 'заставка держится 10 секунд');
  ok(await page.isVisible('#inName'), 'первый экран загружен под заставкой');
  await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 4000 }).catch(() => {});
  ok(await page.evaluate(() => !document.getElementById('splash') && window.__app.splashGone() && performance.now() >= 9990), 'после 10 секунд заставка плавно исчезает');
  ok(errs.length === 0, 'живая заставка: без ошибок JS ' + errs.join('; '));
  await ctx.close();
});

section('обновление: стёртая копия', async (T, browser, ok) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
  T.noStore = true; // иначе браузер откроет страницу без сети и без нашей копии
  const FIX = 'app:/fix/:' + V(1);
  T.put('/fix/', 1, ['img/a.txt']); T.files.set('/fix/img/a.txt', 'картинка');
  const open = async () => { const p = await ctx.newPage(); await p.goto(T.origin + '/fix/'); await controlled(p); return p; };
  const paths = ['/fix/', '/fix/img/a.txt', ...FILES.filter((f) => f !== './').map((f) => '/fix/' + f)].sort();
  const inCopy = (p) => p.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname).sort(), FIX);
  const filled = async (p) => { for (let i = 0; i < 30; i++) { if (eq(await inCopy(p), paths)) return true; await p.waitForTimeout(200); } return false; };
  const offline = async (on) => { T.down = on; await ctx.setOffline(on); };
  let p = await open();
  await p.evaluate(() => caches.open('чужая копия'));
  await p.evaluate((n) => caches.delete(n), FIX);
  T.slow = 1500; await p.close(); p = await open();
  ok(await build(p) === V(1) && eq(await inCopy(p), []), 'копию стёрли, открыли с интернетом — приложение на экране раньше, чем докачалась копия');
  ok(await filled(p) && await same(p), 'копия докачалась сама, без перезагрузки');
  T.slow = 0;
  ok((await caches_(p)).includes('чужая копия'), 'чужая копия цела');
  await p.close(); await offline(true); p = await ctx.newPage();
  ok(await p.goto(T.origin + '/fix/').then(() => true, () => false) && await build(p) === V(1), 'и без интернета приложение открывается');
  await p.evaluate(async (n) => (await caches.open(n)).delete('img/a.txt'), FIX);
  await p.close(); p = await ctx.newPage();
  ok(await p.goto(T.origin + '/fix/').then(() => true, () => false) && await build(p) === V(1), 'пропал один файл, связи нет — приложение всё равно открывается');
  await offline(false); await p.close(); p = await open();
  ok(await filled(p), 'связь появилась — файл вернулся');
  await p.evaluate(async (n) => (await caches.open(n)).delete('img/a.txt'), FIX);
  T.putPage('/fix/', 2); T.files.set('/fix/img/a.txt', 'картинка новой версии'); // страница на сайте уже другая, sw.js — ещё прежний
  await p.close(); p = await open(); await p.waitForTimeout(1000);
  ok(await build(p) === V(1) && !(await inCopy(p)).includes('/fix/img/a.txt'), 'на сайте другая версия — её файлы в копию не попадают');
  T.put('/fix/', 2, ['img/a.txt']);
  await check(p); await till(p, 'found', V(2)); await noSplash(p); await vis(p, 'hidden');
  ok(await till(p, 'build', V(2)) && eq((await caches_(p)).filter((k) => k.startsWith('app:/fix/')), ['app:/fix/:' + V(2)]), 'выкладка закончилась — обновилось как обычно');
  await ctx.close();
});

// ---------- версия 7: ошибки и полировка (на версии 6 каждая из этих проверок не проходит) ----------
const enterApp = async (T, browser, opt, saves) => {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', viewport: { width: 393, height: 852 }, hasTouch: true }, opt));
  if (saves) await ctx.addInitScript((d) => { if (!localStorage.getItem('fsu:db')) localStorage.setItem('fsu:db', JSON.stringify(d)); }, saves);
  const page = await ctx.newPage();
  page.errs = []; page.on('pageerror', (e) => page.errs.push(String(e)));
  await page.goto(T.origin + '/'); await noSplash(page);
  if (!saves) { await page.fill('#inName', 'Аня'); await page.click('[data-act="start"]'); }
  return page;
};
const rect = (page, s) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; }, s);
const still = (page) => page.evaluate(async () => { await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))); let y = -1; while (y !== window.scrollY) { y = window.scrollY; await new Promise((r) => setTimeout(r, 120)); } }); // анимации и плавная прокрутка закончились

section('v7: микс, новый день, тексты', async (T, browser, ok) => {
  const prof = (run) => ({ v: 1, cur: 'pa', profiles: { pa: { id: 'pa', name: 'Аня', created: 350, cfg: { two: true, frac: true, roots: true }, mix: { f: ['s', 'd', 'q'], lv: [1, 2], n: 5 }, topics: { 1: { n: 6, ok: 1, st: 0, m: 0, t: 5000 } }, days: {}, mixes: [], run }, pb: { id: 'pb', name: 'Ваня', created: 350, cfg: { two: true, frac: true, roots: true }, mix: { f: ['s', 'd', 'q'], lv: [1], n: 20 }, topics: { 1: { n: 1, ok: 1, st: 1, m: 0, t: 5000 } }, days: {}, mixes: [], run: null } } });
  const wrong = (k) => Array.from({ length: k }, () => ({ q: 'Work out', x: '1', x2: '', your: '2', right: '3', topic: 1 }));
  const run = (i, n) => ({ n, i, ok: 1, f: ['s', 'd', 'q'], lv: [1], wrong: wrong(i - 1), last: 1 });
  await Promise.all([
    (async () => {
      const page = await enterApp(T, browser);
      await page.click('.tab[data-tab="mix"]');
      for (let i = 0; i < 3; i++) await page.click('[data-act="mixn"][data-d="-5"]');
      await page.click('[data-act="mixstart"]');
      for (let i = 0; i < 5; i++) { await page.click('.opt[data-opt="0"]'); if (i < 4) { await tapNext(page); } }
      await page.click('#abBack'); await page.click('[data-act="mixgo"]');
      ok(await page.isVisible('.score') && / из 5$/.test(await page.textContent('.score')), 'микс решён, вышли до итога, «Продолжить» — сразу итог из 5');
      ok(await page.evaluate(() => { const p = window.__app.me(); return p.run === null && p.mixes.length === 1 && p.mixes[0].n === 5 && Object.values(p.topics).reduce((a, r) => a + r.n, 0) === 5; }), 'микс записан один раз, лишних ответов нет');
      ok(page.errs.length === 0, 'без ошибок JS ' + page.errs.join('; '));
      await page.context().close();
    })(),
    ...[[5, 5], [6, 5]].map(async ([i, n]) => {
      const page = await enterApp(T, browser, {}, prof(run(i, n)));
      const L = `сохранение версии 6, решено ${i} при заказанных ${n}`;
      ok((await page.textContent('#app .card p')).startsWith(`Решено ${i} из ${i}, верно 1`), L + ': карточка без «6 из 5»');
      if (i === 5) {
        await page.click('#tMe');
        ok((await page.textContent('[data-act="switch"][data-id="pb"] .small')) === '1 задание', 'список учеников: «1 задание»');
        await page.click('[data-act="close"]'); await still(page);
      }
      // версию 6 обновили на лишнем задании: его не возвращаем
      const v = await page.evaluate(() => { const t = { topic: 1, q: 'Work out', x: '1', opts: [{ h: '1', ok: true }, { h: '2', ok: false }] }; window.appScreen.restore({ who: 'pa', tab: 'mix', view: 'mixrun', task: t, answered: null }); return window.__app.ui.view; });
      ok(v === null && await page.isVisible('[data-act="mixgo"]'), L + ': лишнее задание после обновления не открывается');
      await page.click('[data-act="mixgo"]');
      ok(await page.isVisible('.score') && await page.textContent('.score') === `1 из ${i}`, L + ': «Продолжить» — сразу итог');
      ok(await page.locator('.mist .card').count() === i - 1, L + ': все ошибки в итоге');
      await page.context().close();
    }),
    (async () => {
      const page = await enterApp(T, browser);
      await page.click('.trow[data-topic="1"]'); await page.click('.opt[data-opt="0"]'); await page.click('#abBack');
      ok(await page.textContent('.today .stat b') === '1', 'сегодня: 1 задание');
      const was = await page.textContent('.today .small');
      await page.evaluate(() => { window.scrollTo(0, 300); const D = Date, s = 864e5; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + s); } static now() { return D.now() + s; } }; });
      await setVis(page, 'hidden'); await setVis(page, 'visible');
      ok(await page.textContent('.today .stat b') === '0' && await page.textContent('.today .small') !== was, 'вернулись назавтра: новая дата, счёт с нуля');
      ok(await page.evaluate(() => Math.round(window.scrollY)) === 300 && await page.evaluate(() => window.__app.me().topics[1].n === 1), 'прокрутка и прогресс на месте');
      await page.context().close();
    })(),
  ]);
});

section('v7: второе касание и окно', async (T, browser, ok) => {
  await Promise.all([[393, 852], [852, 393], [360, 640], [667, 375]].map(async ([w, h]) => {
    const page = await enterApp(T, browser, { viewport: { width: w, height: h } });
    const L = `${w}×${h}`, st = () => page.evaluate(() => ({ n: (window.__app.me().topics[9] || { n: 0 }).n, a: !!window.__app.ui.answered }));
    await page.click('.trow[data-topic="9"]');
    // машина занята — между касаниями могло пройти больше положенного: такой случай не считается
    let took = 0;
    const twice = async (p, gap) => { const t = Date.now(); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(gap); await page.touchscreen.tap(p.x, p.y); took = Date.now() - t; await page.waitForTimeout(60); };
    const late = () => took > 340;
    let skip = 0, auto = 0, dead = 0, seen = 0;
    for (const gap of [60, 160]) for (let k = 0; k < 6; k++) {
      await page.evaluate((i) => { window.scrollTo(0, 0); document.querySelector(`.opt[data-opt="${i}"]`).scrollIntoView({ block: 'nearest' }); }, k);
      await page.waitForTimeout(400);
      const r = await rect(page, `.opt[data-opt="${k}"]`), n0 = (await st()).n;
      await twice(r, gap);
      if (late()) { if (!(await st()).a) { await page.waitForTimeout(400); await page.click('.opt[data-opt="0"]'); } await still(page); await page.waitForTimeout(400); await page.click('#bNext'); continue; }
      seen++;
      if (!(await st()).a) { skip++; if ((await st()).n > n0 + 1) auto++; continue; }
      await still(page); await page.waitForTimeout(360);
      const b = await rect(page, '#bNext'), n1 = (await st()).n;
      await twice(b, gap);
      const s = await st();
      if (late()) { if (s.a) { await still(page); await page.waitForTimeout(400); await page.click('#bNext'); } continue; }
      if (s.n > n1) auto++;
      if (s.a) dead++;
    }
    ok(skip === 0, `${L}: быстрый второй тап по варианту не пропускает разбор (${skip} из ${seen})`);
    ok(seen >= 4, `${L}: проверено двойных касаний ${seen}`);
    ok(auto === 0 && dead === 0, `${L}: двойной тап по «Дальше» — только новое задание (${auto}, ${dead})`);
    await page.context().close();
  }).concat([(async () => {
    const page = await enterApp(T, browser, { viewport: { width: 1440, height: 900 }, hasTouch: false });
    const a = () => page.evaluate(() => !!window.__app.ui.answered);
    await page.click('.trow[data-topic="9"]');
    // 1–6 и сразу Enter; без ожиданий между нажатиями: оба события в одной задаче
    const quick = await page.evaluate(() => { const k = (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); k('1'); document.getElementById('bNext').click(); return !!window.__app.ui.answered; });
    ok(quick, 'клавиатура: «Дальше» сразу вслед за ответом не срабатывает');
    await page.waitForTimeout(360); await page.keyboard.press('Enter');
    ok(!await a(), 'клавиатура: через 0,36 с Enter — следующее задание');
    // Enter держат на варианте: ответ есть, «Дальше» само не нажимается
    await page.focus('.opt[data-opt="2"]');
    await page.keyboard.down('Enter'); await page.waitForTimeout(500); await page.keyboard.down('Enter'); await page.keyboard.down('Enter');
    ok(await a(), 'клавиатура: Enter держат — разбор остаётся'); await page.keyboard.up('Enter');
    // касание в другом месте работает сразу
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    const [o, n] = [await rect(page, '.opt[data-opt="0"]'), null];
    await page.mouse.click(o.x, o.y); const b = await rect(page, '#bNext'); await page.mouse.click(b.right - 20, b.y);
    ok(!await a(), '«Дальше» в другом месте экрана нажимается без задержки');
    await page.context().close();
  })(), (async () => {
    const page = await enterApp(T, browser);
    await page.evaluate(() => window.scrollTo(0, 200)); await page.waitForTimeout(100);
    await page.click('#tMe'); await still(page);
    await page.mouse.move(196, 15); await page.mouse.wheel(0, 500); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.scrollY) === 200, 'окно открыто — страница под ним стоит');
    await page.mouse.move(196, 600); await page.mouse.wheel(0, 300); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.getElementById('sheet').scrollTop) > 100, 'само окно прокручивается');
    await page.click('[data-act="close"]'); await page.waitForTimeout(300);
    ok(await page.locator('.sheet').count() === 1 && await page.evaluate(() => window.scrollY) === 200, 'окно закрыли — следов нет, прокрутка на месте');
    await page.mouse.move(196, 400); await page.mouse.wheel(0, 300); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.scrollY) > 300, 'и страница снова прокручивается');
    await page.context().close();
  })()]));
});

section('v7: вид', async (T, browser, ok) => {
  await Promise.all([['320×568', 320, 568], ['360×640', 360, 640], ['375×667', 375, 667], ['393×852', 393, 852], ['852×393', 852, 393], ['667×375', 667, 375], ['744×1133', 744, 1133], ['834×1194', 834, 1194], ['1194×834', 1194, 834], ['1440×900', 1440, 900]].map(async ([L, w, h]) => {
    const page = await enterApp(T, browser, { viewport: { width: w, height: h } });
    const land = h < 520, big = w >= 700 && h >= 600;
    // шапка и карточки — одна левая граница
    const edge = async (what) => { const [a, b] = [await rect(page, what), await rect(page, '#app')]; return Math.abs(a.left - b.left); };
    ok(await edge('#abTitle') <= 1, `${L}: заголовок — в одну линию с карточками`);
    if (w < 560) {
      const r = await page.evaluate(() => [...document.querySelectorAll('.trow')].map((t) => { const q = (s) => t.querySelector(s).getBoundingClientRect(); return { under: q('.pr').top >= q('.nm').bottom, line: [...t.querySelectorAll('.mxs')].every((m) => m.scrollWidth <= m.clientWidth + 1) }; }));
      ok(r.every((x) => x.under), `${L}: точки серии — отдельной строкой`);
      ok(r.every((x) => x.line), `${L}: пример темы виден целиком (${r.map((x, i) => (x.line ? '' : i + 1)).filter(Boolean).join(', ')})`);
    }
    const tops = new Set(), badTitle = [], cut = [], off = [], small = [], order = [];
    for (let id = 1; id <= 21; id++) {
      await page.evaluate((s) => window.__app.seed(s), id * 13 + w);
      await page.click(`.trow[data-topic="${id}"]`); await still(page);
      tops.add(Math.round((await rect(page, '.qcard')).top));
      if (await page.evaluate(() => { const e = document.getElementById('abTitle'); return e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 2; })) badTitle.push(id);
      // всё помещается без прокрутки вбок и не мельче положенного: варианты от 20 px, условие от 21 px (планшет — от 30 px)
      const f = await page.evaluate(() => {
        const px = (e) => parseFloat(getComputedStyle(e).fontSize), mw = document.querySelector('.mxwrap'), res = { mx: mw ? px(mw.querySelector('.mx')) : 99, opt: px(document.querySelector('.opt')), bad: [] };
        if (mw && mw.scrollWidth > mw.clientWidth + 1) res.bad.push('условие');
        for (const o of document.querySelectorAll('.opt')) { const a = o.getBoundingClientRect(), k = o.querySelector('.k').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(o.querySelector('.ov')); for (const z of g.getClientRects()) if (z.left < a.left || z.right > a.right || (z.left < k.right - 1 && z.top < k.bottom - 1 && z.bottom > k.top + 1)) { res.bad.push('вариант'); break; } }
        return res;
      });
      if (f.mx < (big ? 30 : 21) || f.opt < 20 || f.bad.length) small.push(id + ':' + f.mx + '/' + f.opt + ' ' + f.bad);
      if (id === 1 && !land) ok(await edge('#abBack') <= 1, `${L}: «Назад» — в одну линию с карточками`);
      await page.waitForTimeout(200); await page.click('.opt[data-opt="0"]'); await still(page);
      const y0 = await page.evaluate(() => window.scrollY);
      tops.add(await page.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }); return Math.round(document.querySelector('.qcard').getBoundingClientRect().top + window.scrollY); })); /* одним вызовом: плавная прокрутка к «Дальше» могла ещё идти */ await page.evaluate((y) => window.scrollTo(0, y), y0);
      const n = await rect(page, '.next');
      if (n.bottom > h - 8) cut.push(`${id}: ${Math.round(n.bottom)}`);
      if (land) {
        const [q, o] = [await rect(page, '.qcard'), await rect(page, '.opts')], bar = await rect(page, '#appbar');
        if (q.top < bar.bottom || q.bottom > h || q.right > o.left) off.push(id);
      }
      if (await page.evaluate(() => !(document.querySelector('.qcard').compareDocumentPosition(document.querySelector('.opts')) & 4))) order.push(id);
      if ((id === 6 || id === 17) && [320, 360, 852, 834, 1440].includes(w)) await page.screenshot({ path: path.join(WORK, `v7-${w}-t${id}.png`) });
      await page.click('#abBack');
    }
    ok(tops.size === 1, `${L}: карточка задания всегда на одном месте (${[...tops].join(', ')})`);
    ok(!badTitle.length, `${L}: заголовок темы целиком ${badTitle.join(', ')}`);
    ok(!cut.length, `${L}: после ответа «Дальше» видна целиком ${cut.join('; ')}`);
    ok(!order.length, `${L}: в порядке чтения условие — раньше вариантов`);
    ok(!small.length, `${L}: условие и варианты помещаются и не мелкие, все 21 тема ${small.join('; ')}`);
    if (land) ok(!off.length, `${L}: условие слева от вариантов и остаётся на экране вместе с «Дальше» ${off.join(', ')}`);
    // «Начать» в миксе
    await page.click('.tab[data-tab="mix"]'); await still(page);
    const [s, t] = [await rect(page, '[data-act="mixstart"]'), await rect(page, '#tabbar')];
    ok(s.top > 56 && s.bottom <= t.top, `${L}: «Начать» в миксе видна сразу (${Math.round(s.bottom)} ≤ ${Math.round(t.top)})`);
    await page.click('[data-act="mixstart"]'); await still(page);
    const mt = new Set();
    for (let i = 0; i < 12; i++) { mt.add(Math.round((await rect(page, '.qcard')).top + await page.evaluate(() => window.scrollY))); await page.click('.opt[data-opt="1"]'); await tapNext(page); }
    ok(mt.size === 1, `${L}: в миксе карточка тоже не прыгает (${[...mt].join(', ')})`);
    ok(page.errs.length === 0, `${L}: без ошибок JS ${page.errs.join('; ')}`);
    await page.context().close();
  }));
});

section('v7: контраст и плавность', async (T, browser, ok) => {
  await Promise.all(['light', 'dark'].map(async (colorScheme) => {
    const page = await enterApp(T, browser, { colorScheme });
    const ratio = (sel, prop, back) => page.evaluate(([sel, prop, back]) => {
      const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const [a, b] = [lum(getComputedStyle(document.querySelector(sel))[prop]), lum(getComputedStyle(document.querySelector(back)).backgroundColor)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    }, [sel, prop, back]);
    const dot = await ratio('.trow .dots i:not(.on)', 'borderTopColor', '.trow');
    ok(dot >= 3, `${colorScheme}: пустые точки в списке — контраст ${dot.toFixed(2)} ≥ 3`);
    await page.click('.trow[data-topic="1"]');
    const dot2 = await ratio('.dots.big i:not(.on)', 'borderTopColor', 'body');
    ok(dot2 >= 3, `${colorScheme}: пустые точки над заданием — контраст ${dot2.toFixed(2)} ≥ 3`);
    const k = await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok));
    await page.click(`.opt[data-opt="${k}"]`);
    const good = await ratio('.fb.ok', 'color', '.fb.ok');
    ok(good >= 4.5, `${colorScheme}: «Верно» — контраст ${good.toFixed(2)} ≥ 4,5`);
    await page.context().close();
  }));
  await Promise.all(['no-preference', 'reduce'].map(async (reducedMotion) => {
    const page = await enterApp(T, browser, { reducedMotion });
    // какие анимации начались от нажатия и сколько длятся
    const moves = (sel) => page.evaluate((s) => { document.querySelector(s).click(); return document.getAnimations().filter((a) => a.effect && a.effect.target).map((a) => ({ on: a.effect.target.id || a.effect.target.className || a.effect.target.tagName, ms: a.effect.getComputedTiming().endTime })); }, sel);
    const calm = reducedMotion === 'reduce', all = [];
    const see = (what, got, want) => { all.push(...got); if (calm) ok(!got.length, `уменьшение движения: ${what} — без анимации (${got.map((x) => x.on).join(', ')})`); else ok(want.every((q) => got.some((x) => q.test(x.on))), `${what} — плавно (${got.map((x) => x.on + ' ' + x.ms).join(', ')})`); };
    see('открыть тему', await moves('.trow[data-topic="1"]'), [/^app$/]);
    const right = () => page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok));
    see('верный ответ', await moves(`.opt[data-opt="${await right()}"]`), [/^fb/, /^next/, /^on$/, /right/]);
    await page.click('#abBack');
    see('открыть окно', await moves('#tMe'), [/^sheet$/, /^veil$/]);
    see('закрыть окно', await moves('[data-act="close"]'), [/sheet sheet-out/, /veil sheet-out/]);
    ok(await page.evaluate(() => document.getElementById('sheet').hidden && !document.getElementById('sheet').innerHTML), 'окно закрыто сразу, анимация — только снимок');
    await page.click('.tab[data-tab="mix"]'); await page.click('[data-act="mixstart"]'); await still(page);
    see('ответ в миксе', await moves('.opt[data-opt="0"]'), [/^fb/, /^I$/]);
    ok(all.every((x) => x.ms <= 200), 'все анимации — не дольше 0,2 с');
    // анимация не мешает: сразу после открытия окна кнопки работают
    await page.click('#abBack');
    ok(await page.evaluate(() => { document.getElementById('tMe').click(); document.querySelector('[data-act="paste"]').click(); return !!document.getElementById('inCode'); }), 'во время анимации нажатия работают');
    ok(page.errs.length === 0, 'без ошибок JS ' + page.errs.join('; '));
    await page.context().close();
  }));
});

// sw.js: копию на устройстве стёрли — докачивается сама (repair из pages-template)

section('v7: заставка раз в день', async (T, browser, ok) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const url = T.origin + '/', st = () => page.evaluate(() => { const e = document.getElementById('splash'); return { on: !!e && !e.classList.contains('done') && !window.__app.splashGone(), tap: !!e && e.classList.contains('tap'), t: performance.now() }; });
  await page.goto(url); await page.waitForTimeout(1500);
  ok((await st()).on && !(await st()).tap, 'первый запуск: сразу пропустить нельзя');
  await page.goto(url); await page.waitForTimeout(1500);
  ok(!(await st()).tap, 'закрыли, не досмотрев, — следующая заставка снова полная');
  await page.waitForFunction(() => document.getElementById('splash').classList.contains('tap'), null, { timeout: 8000 });
  ok((await st()).t >= 5000, 'первая заставка дня: касание — не раньше 5-й секунды');
  await page.touchscreen.tap(196, 400); await noSplash(page);
  await page.goto(url);
  let s = await st();
  ok(s.on && s.tap && s.t < 3000, 'второй запуск в тот же день: заставка есть, «Коснитесь, чтобы начать» — сразу');
  await page.touchscreen.tap(196, 400); await noSplash(page);
  ok((await st()).t < 5000 && await page.isVisible('#inName'), 'касание сразу открывает приложение');
  await page.goto(url); await page.waitForTimeout(8500);
  ok((await st()).on, 'без касания заставка идёт как обычно');
  await noSplash(page); ok((await st()).t >= 9990, 'и кончается сама через 10 секунд');
  await page.evaluate(() => localStorage.setItem('fsu:splashDay', '"2026-01-01"'));
  await page.goto(url); await page.waitForTimeout(1500);
  s = await st(); ok(s.on && !s.tap, 'на следующий день — снова полная');
  ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
  await ctx.close();
});

// ---------- версия 8: тема 11 — «Устный счёт · ОГЭ» (на версии 7 не проходит) ----------
section('v8: название темы 11', async (T, browser, ok) => {
  const NAME = 'Устный счёт · ОГЭ', r = (n, k, st, m) => ({ n, ok: k, st, m, t: 5000 });
  const prof = { v: 1, cur: 'pa', profiles: { pa: { id: 'pa', name: 'Аня', created: 350, cfg: { two: true, frac: true, roots: true }, mix: { f: ['s', 'd', 'q'], lv: [1, 2, 3], n: 5 }, topics: { 7: r(4, 3, 2, 0), 11: r(9, 8, 6, 0) }, days: {}, mixes: [], run: null } } }; // сохранение версии 7
  await Promise.all([[320, 568], [360, 640], [393, 852], [667, 375], [834, 1194]].map(async ([w, h]) => {
    const page = await enterApp(T, browser, { viewport: { width: w, height: h } }, prof), L = `${w}×${h}`;
    const whole = (s) => page.evaluate((q) => { const e = document.querySelector(q); return e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 2; }, s);
    const names = await page.evaluate(() => [...document.querySelectorAll('.trow .nm b')].map((e) => e.textContent));
    ok(names.length === 21 && new Set(names).size === 21, `${L}: названия тем не повторяются`);
    ok(await page.textContent('.trow[data-topic="11"] .nm b') === NAME && await page.textContent('.trow[data-topic="7"] .nm b') === 'Устный счёт', `${L}: названия в списке`);
    ok(/8 из 9/.test(await page.textContent('.trow[data-topic="11"] .pr')) && /3 из 4/.test(await page.textContent('.trow[data-topic="7"] .pr')), `${L}: прогресс обеих тем на месте`);
    ok(await whole('.trow[data-topic="11"] .nm b'), `${L}: в списке название целиком`);
    await page.click('.trow[data-topic="11"]'); await still(page);
    ok(await page.textContent('#abTitle') === NAME && await whole('#abTitle'), `${L}: в заголовке целиком`);
    if (w === 320) await page.screenshot({ path: path.join(WORK, 'v8-320.png') });
    await page.waitForTimeout(360);
    await page.click(`.opt[data-opt="${await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok))}"]`);
    ok(await page.evaluate(() => { const t = window.__app.me().topics; return t[11].n === 10 && !!t[11].m && t[7].n === 4; }), `${L}: ответ засчитан теме 11, седьмой верный подряд — освоена`);
    await page.click('#abBack');
    ok((await page.textContent('.today')).includes(NAME), `${L}: «Освоено сегодня» — новое название`);
    const rep = await page.evaluate(() => reportText(window.__app.me()));
    ok(rep.includes(NAME + ' (освоена)'), `${L}: отчёт репетитору — новое название`);
    // микс: перед названием стоит уровень — «ОГЭ» не повторяется; в ошибках итога уровня нет — название полное
    await page.click('.tab[data-tab="mix"]'); await page.click('[data-act="mixstart"]');
    const line = async (id) => { for (let i = 0; i < 3000; i++) { if (await page.evaluate((id) => { for (let k = 0; k < 300; k++) { if (window.__app.ui.task.topic === id) return true; newTask(); } show(); return false; }, id)) break; } await page.evaluate(() => show()); return page.textContent('.tmeta.mixm>:last-child'); };
    ok(await line(7) === 'База · Устный счёт', `${L}: микс, тема 7`);
    ok(await line(11) === 'ОГЭ · первая часть · Устный счёт', `${L}: микс, тема 11 — «ОГЭ» один раз`);
    await page.waitForTimeout(360);
    await page.click(`.opt[data-opt="${await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => !x.ok))}"]`);
    await page.click('#abBack'); await page.click('[data-act="mixdrop"]');
    ok((await page.textContent('.mist .q')).startsWith(NAME + ' · '), `${L}: ошибки в итоге микса — полное название`);
    ok(page.errs.length === 0, `${L}: без ошибок JS ${page.errs.join('; ')}`);
    await page.context().close();
  }));
});

// ---------- версия 9: языки ----------
const LANGS = ['ru', 'en-GB', 'en-US', 'de', 'fr', 'es', 'zh'];
const HTML = { zh: 'zh-Hans' };
// Все экраны, окна и сообщения подряд, без перезагрузок. Работает и в версии 8: имена функций те же. → { экран: тексты и подписи }
const WALK = `window.__walk = (fast) => {
  const out = {}, D = dayKey(), n0 = dayNum(D), attrs = ['placeholder', 'aria-label'];
  const dump = (sel) => { const el = document.querySelector(sel); if (!el || el.hidden) return ''; return el.textContent + ' ¦ ' + [...el.querySelectorAll('[placeholder],[aria-label]')].map((x) => attrs.map((a) => x.getAttribute(a) || '').join('')).join(' ¦ '); };
  const snap = (k) => { out[k] = [dump('#abTitle'), dump('#app'), dump('#sheet'), dump('#tabbar')].join(' ‖ '); if (window.__onSnap) window.__onSnap(k); };
  const keep = JSON.stringify(DB), ui = Object.assign({}, UI);
  const p = newProfile('Anna'); p.id = 'pw'; const q = newProfile('Ben'); q.id = 'pq'; p.created = q.created = 300;
  for (const [id, n, ok, st, m] of [[1, 9, 8, 8, n0], [2, 5, 3, 2, 0], [10, 21, 11, 0, 0], [21, 1, 1, 1, 0]]) p.topics[id] = { n, ok, st, m, t: 500000 };
  p.days[D] = { n: 12, ok: 9, s: 600, m: [1], tp: [1, 2, 10, 21] }; p.mixes = [{ d: 350, n: 5, ok: 4, f: ['s'], lv: [1] }, { d: 351, n: 21, ok: 20, f: ['s', 'd', 'q'], lv: [1, 2] }];
  DB.cur = null; UI.view = null; show(); snap('старт');
  DB.profiles = { pw: p, pq: q }; DB.cur = 'pw'; UI.sheet = null;
  UI.tab = 'prog'; show(); snap('программа'); p.cfg.roots = false; show(); snap('программа без корней'); p.cfg.roots = true;
  const drill = (id, view) => { seedRnd(70 + id); UI.view = view; UI.topic = id; UI.task = genTask(id, optsFor(p), null); UI.shownAt = Date.now(); };
  const right = () => UI.task.opts.findIndex((x) => x.ok), miss = () => UI.task.opts.findIndex((x) => !x.ok);
  const wrong = [];
  for (const t of TOPICS) {
    drill(t.id, 'topic'); UI.answered = null; show(); snap('тема ' + t.id);
    wrong.push({ q: UI.task.q, x: UI.task.x, x2: UI.task.x2 || '', your: UI.task.opts[miss()].h, right: UI.task.opts[right()].h, topic: t.id });
    if (fast && ![1, 21].includes(t.id)) continue;
    UI.answered = { i: right(), ok: true, mastered: false, st: 3, prevSt: 2, wasMastered: false }; show(); snap('верно ' + t.id);
    UI.answered = { i: miss(), ok: false, mastered: false, st: 0, prevSt: 2, wasMastered: false }; show(); snap('неверно ' + t.id);
    UI.answered = { i: right(), ok: true, mastered: true, st: 7, prevSt: 6, wasMastered: false }; show(); snap('освоена ' + t.id);
  }
  p.run = { n: 5, i: 2, ok: 1, f: ['s', 'd', 'q'], lv: [1, 2, 3], wrong: wrong.slice(0, 1), last: 3 };
  drill(11, 'mixrun'); UI.answered = null; show(); snap('микс: задание');
  p.run.i = 5; UI.answered = { i: right(), ok: true, mastered: false, st: 3, prevSt: 2, wasMastered: false }; show(); snap('микс: последнее');
  UI.answered = null; UI.view = null; UI.tab = 'mix'; p.run.i = 3; show(); snap('микс: незаконченный');
  p.run = null; show(); snap('микс'); p.mix.lv = []; show(); snap('микс: пусто'); p.mix.lv = [1, 2, 3];
  UI.view = 'mixres';
  for (const [k, r] of [['ошибки', { n: 20, i: 15, ok: 0, wrong }], ['чисто', { n: 5, i: 5, ok: 5, wrong: [] }], ['нет ответов', { n: 5, i: 0, ok: 0, wrong: [] }]]) { UI.mixRes = r; show(); snap('итог: ' + k); }
  UI.view = null; UI.tab = 'prog'; show();
  const sheet = (k, kind, data) => { UI.sheet = { kind, data: data || {} }; document.querySelector('#sheet').hidden = false; refreshSheet(); snap(k); };
  store.set('bak', ['копия за день', 'перед загрузкой кода', 'перед подключением облака'].map((why, i) => ({ at: Date.UTC(2026, 10, 3, 4, 5) + i * 864e5, why, db: DB })));
  sheet('формулы', 'formulas'); sheet('ученик', 'me'); sheet('ученик: добавить', 'me', { add: true }); sheet('ученик: имя', 'me', { rename: true }); sheet('облако: код', 'me', { cloud: true }); sheet('облако: ошибка', 'me', { cloud: true, err: cloudErr('code'), text: 'ABCD-2345' });
  store.set('bak', [{ at: Date.UTC(2026, 10, 9, 4, 5), why: 'перед возвратом копии', db: DB }]); sheet('ученик: копия', 'me'); store.del('bak'); sheet('ученик: нет копий', 'me');
  p.cloud = { code: 'ABCD2345', dev: 'a'.repeat(20), own: emptySlice(), base: null, paste: null, at: 0, err: '', dirty: true }; sheet('облако: ещё нет', 'me');
  p.cloud.at = Date.UTC(2026, 11, 20, 4, 5); p.cloud.dirty = false; sheet('облако: есть', 'me', { showCode: true });
  for (const e of ['net', 'code', 'off', 'devices', 'often', 'busy']) { p.cloud.err = e; sheet('облако: ' + e, 'me'); }
  delete p.cloud;
  sheet('код', 'paste');
  const good = packProfile(p), errs = ['—', 'FSU1.AB', 'FSU1.' + 'A'.repeat(30), good.slice(0, -9)];
  for (const [i, c] of errs.entries()) { let err = ''; try { unpackCode(c); } catch (e) { err = e.message; } sheet('код: ошибка ' + i, 'paste', { text: c, err }); }
  const c2 = unpackCode(good); sheet('код: тот же', 'paste', { prof: c2 }); const c3 = unpackCode(good); c3.name = 'Carl'; sheet('код: новый', 'paste', { prof: c3 });
  out['отчёт'] = reportText(p); sheet('отправить', 'copy', { text: 'FSU1.x' });
  if (typeof setupHtml === 'function') {
    sheet('настройки', 'settings'); sheet('первый запуск', 'lang'); sheet('установка', 'install');
    for (const steps of Object.keys(STEPS).concat('prompt', 'installed')) for (const pre of [null, 'openSafari', 'openChrome', 'openChromeEdge']) { document.querySelector('#sheet').innerHTML = installHtml({ type: 'phone', steps, pre }); if (!pre || steps === 'iphone') snap('установка: ' + steps + ' ' + pre); }
  }
  UI.sheet = null; document.querySelector('#sheet').hidden = true; document.querySelector('#sheet').innerHTML = '';
  Object.assign(UI, ui); DB = Object.assign(DB, JSON.parse(keep)); saveDb(); show();
  return out;
};`;
const openApp = async (T, browser, opt) => { // без заставки: appUpdated, как после обновления в фоне
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', viewport: { width: 393, height: 852 } }, opt));
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', (e) => page.errs.push(String(e)));
  await page.goto(T.origin + '/?app-v=x'); await page.evaluate(WALK);
  return page;
};

section('языки: тексты как в версии 8', async (T, browser, ok) => {
  const old = git('show', V8 + ':index.html');
  if (!old) { ok(false, 'в истории нет коммита с версией 8 (' + V8 + '): нужна полная история, git fetch --unshallow'); return; }
  T.files.set('/v8/', old); // тот же адрес — то же хранилище
  const now = await openApp(T, browser), was = await now.context().newPage(); was.errs = []; was.on('pageerror', (e) => was.errs.push(String(e)));
  await was.goto(T.origin + '/v8/?app-v=x'); await was.evaluate(WALK);
  // в версии 10 числа в темах 4, 5 и 9 другие: те же задания показывает и версия 8, остальные темы каждая версия составляет сама
  const [b, given] = await now.evaluate(() => { const g = genTask, list = []; window.genTask = (id, ...r) => { const t = g(id, ...r); if ([4, 5, 9].includes(id)) list.push([id, JSON.parse(JSON.stringify(t, (k, v) => (k === 'n' || k === 'chk' ? undefined : v)))]); return t; }; try { return [window.__walk(), list]; } finally { window.genTask = g; } });
  const [a, left] = await was.evaluate((list) => { const g = genTask; window.genTask = (id, ...r) => { if (![4, 5, 9].includes(id)) return g(id, ...r); const [k, t] = list.shift(); if (k !== id) throw new Error('порядок заданий другой'); return t; }; try { return [window.__walk(), list.length]; } finally { window.genTask = g; } }, given);
  ok(given.length > 5 && !left, `заданий тем 4, 5 и 9 для сравнения: ${given.length}`);
  const norm = (s) => s.replace(/FSU1\.[\w-]{20,}/g, 'КОД').replace(/Версия \d+/g, 'Версия N');
  const diff = Object.keys(a).filter((k) => norm(a[k]) !== norm(b[k] || ''));
  ok(Object.keys(a).length > 110, `экранов и окон для сравнения: ${Object.keys(a).length}`);
  ok(!diff.length, 'русский интерфейс и русские задания: каждая буква как в версии 8' + (diff.length ? ' — ' + diff.length + ': ' + diff.slice(0, 3).map((k) => `${k}\n      было  ${norm(a[k]).slice(0, 700)}\n      стало ${norm(b[k] || '').slice(0, 700)}`).join('\n') : ''));
  ok(!now.errs.length && !was.errs.length, 'без ошибок JS ' + now.errs.join('; ') + was.errs.join('; '));
  await now.context().close();
});

section('языки: 49 пар языков', async (T, browser, ok) => {
  const page = await openApp(T, browser);
  const report = await page.evaluate(() => window.__walk(true)['отчёт']);
  let screens = 0; const bad = [];
  for (const ui of LANGS) for (const task of LANGS) {
    const r = await page.evaluate(([ui, task]) => {
      LANG.ui = ui; LANG.task = task; drawLang();
      const o = window.__walk(ui === 'ru' || ui === 'de'), out = [];
      const nm = L10N.dict[ui], meta = (n) => document.querySelector('meta[name="' + n + '"]').content;
      if (document.title !== nm.appName || meta('apple-mobile-web-app-title') !== nm.appShort || meta('application-name') !== nm.appShort) out.push('название: ' + document.title);
      for (const k in o) {
        if (k === 'отчёт') continue;
        const t = o[k].replace(/Русский/g, '');
        if (/\[[\w. ]+\]|\{\w+\}|undefined|NaN/.test(t)) out.push(k + ': дыра ' + t.match(/.{0,30}(\[[\w. ]+\]|\{\w+\}|undefined|NaN).{0,20}/)[0]);
        if (ui !== 'ru' && task !== 'ru' && /[а-яё]/i.test(t)) out.push(k + ': кириллица «' + t.match(/.{0,20}[а-яё]+.{0,20}/i)[0] + '»');
        if (ui !== 'zh' && task !== 'zh' && /[\u3400-\u9fff]/.test(t.replace(/中文/g, ''))) out.push(k + ': иероглифы');
        if (L10N.rules[task].mul !== '×' && /[×÷]/.test(t)) out.push(k + ': чужой знак «' + t.match(/.{0,20}[×÷].{0,20}/)[0] + '»');
        if (L10N.rules[task].mul === '×' && /\d·\d/.test(t)) out.push(k + ': чужой знак «·»');
      }
      return { n: Object.keys(o).length, out, report: o['отчёт'], html: document.documentElement.lang, q: document.documentElement.lang };
    }, [ui, task]);
    screens += r.n;
    r.out.forEach((x) => bad.push(`${ui}/${task} ${x}`));
    if (r.report !== report) bad.push(`${ui}/${task}: отчёт изменился`);
    if (r.html !== (HTML[ui] || ui)) bad.push(`${ui}: язык страницы ${r.html}`);
  }
  ok(!bad.length, `49 пар: ${screens} экранов без дыр, чужих букв и чужих знаков, отчёт всегда русский` + (bad.length ? ` — ${bad.length}: ` + bad.slice(0, 8).join('\n      ') : ''));
  ok(/^Формулы сокращённого умножения — Anna\nСегодня, /.test(report) && /Темы: .*Вычислите удобным способом/.test(report), 'отчёт — по-русски');
  const miss = await page.evaluate(() => L10N.missing);
  ok(!miss.length, 'ни одна фраза не потерялась ' + miss.join(', '));
  ok(!page.errs.length, 'без ошибок JS ' + page.errs.join('; '));
  await page.context().close();
});

section('языки: первый запуск', async (T, browser, ok) => {
  const cases = [['ru-RU', 'ru'], ['en-AU', 'en-GB'], ['en-US', 'en-US'], ['de-DE', 'de'], ['fr-FR', 'fr'], ['es-ES', 'es'], ['zh-CN', 'zh'], ['id-ID', 'en-GB']];
  await Promise.all(cases.map(async ([locale, id]) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 393, height: 852 }, locale, setup: false, reducedMotion: 'reduce' });
    const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(T.origin + '/');
    const sp = await page.evaluate(() => [document.getElementById('spSub').textContent, document.querySelector('.sp-tap').textContent, T('splash'), U('splashTap'), LANG.ui, LANG.task, LANG.first]);
    const nm = await page.evaluate(() => [document.getElementById('spTitle').textContent.replace('Формулысокр', 'Формулы сокр'), document.getElementById('spTitle').lang, document.title, document.getElementById('splash').getAttribute('aria-label'), L10N.dict[LANG.ui].appName, L10N.html(LANG.ui)]);
    ok(nm[0] === nm[4] && nm[1] === nm[5] && nm[2] === nm[4] && nm[3].includes(nm[4]), `${locale}: название на заставке и во вкладке — ${nm.join(' | ')}`);
    ok(sp[0] === sp[2] && sp[1] === sp[3] && sp[4] === id && sp[5] === id && sp[6], `${locale}: заставка и первый запуск — ${id}`);
    ok(await page.evaluate(() => window.appBusy()), `${locale}: на первом запуске обновление ждёт`);
    await noSplash(page);
    ok(await page.isVisible('#sheet.full') && await page.textContent('#sheet h1') === await page.evaluate(() => U('pickLang')), `${locale}: сначала выбор языков`);
    await page.keyboard.press('Escape');
    ok(await page.isVisible('#sheet.full'), `${locale}: выбор языков Escape не закрывает`);
    await layoutOk(ok, page, `${locale}: выбор языков`, 393);
    await page.screenshot({ path: path.join(WORK, `first-${id}-1.png`) });
    if (locale === 'de-DE') { // закрыли, не дойдя до конца, — в следующий раз выбор языков снова
      await page.reload(); await noSplash(page);
      ok(await page.isVisible('[data-act="langnext"]'), 'закрыли до «Продолжить» — выбор языков снова');
      await page.click('.lang[data-which="ui"][data-lang="fr"]');
      ok(await page.textContent('#sheet h1') === await page.evaluate(() => L10N.dict.fr.pickLang) && await page.evaluate(() => LANG.task === 'de'), 'язык интерфейса сменился сразу, язык заданий прежний');
    }
    await page.click('[data-act="langnext"]');
    ok(await page.isVisible('.steps') && await page.textContent('#sheet h1') === await page.evaluate(() => U('instTitle')), `${locale}: потом установка`);
    await layoutOk(ok, page, `${locale}: установка`, 393);
    await page.screenshot({ path: path.join(WORK, `first-${id}-2.png`) });
    await page.click('[data-act="close"]');
    ok(await page.isVisible('#inName') && !await page.isVisible('#sheet'), `${locale}: потом имя`);
    await page.screenshot({ path: path.join(WORK, `first-${id}-3.png`) });
    await page.fill('#inName', 'Anna'); await page.click('[data-act="start"]');
    const keys = await page.evaluate(() => ['setup', 'langUi', 'langTask'].map((k) => JSON.parse(localStorage.getItem('fsu:' + k))));
    ok(eq(keys, ['done', locale === 'de-DE' ? 'fr' : id, id]), `${locale}: выбор запомнен (${keys})`);
    await page.reload(); await noSplash(page);
    ok(!await page.isVisible('#sheet') && await page.isVisible('.topics'), `${locale}: второй раз экранов первого запуска нет`);
    ok(!errs.length, `${locale}: без ошибок JS ${errs.join('; ')}`);
    await ctx.close();
  }));
});

section('языки: смена языка посреди задания', async (T, browser, ok) => {
  const page = await enterApp(T, browser);
  const state = () => page.evaluate(() => JSON.stringify([UI.view, UI.topic, UI.task, UI.answered, me()]));
  const change = async (ui, task, what) => {
    const was = await state();
    await page.click('#tSet'); await still(page);
    await page.click(`.lang[data-which="ui"][data-lang="${ui}"]`); await page.click(`.lang[data-which="task"][data-lang="${task}"]`);
    ok(await page.evaluate(([u, t]) => LANG.ui === u && LANG.task === t && document.querySelector('#sheet h2').textContent === L10N.dict[u].settings && document.activeElement.dataset.lang === t, [ui, task]), `${what}: окно настроек сменило язык сразу`);
    await page.click('.sh-x'); await still(page);
    ok(await state() === was, `${what} → ${ui}/${task}: задание, ответ и прогресс те же`);
    ok(await page.evaluate(() => { const html = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.innerHTML; }; return [...document.querySelectorAll('.opt .ov')].map((x) => x.innerHTML).join('|') === UI.task.opts.map((o) => html(taskX(o.h))).join('|'); }), `${what}: варианты те же и на тех же местах`);
    ok(await page.evaluate(([u, t]) => { const q = document.querySelector('.qtext'); return q.textContent === taskQ(UI.task.q, UI.task.x2) && q.closest('[lang]').lang === L10N.html(t) && plain((document.querySelector('.qcard .mx') || { innerHTML: '' }).innerHTML).replace(/&nbsp;/g, '\u00a0') === plain(taskX(UI.task.x)) && document.documentElement.lang === L10N.html(u); }, [ui, task]), `${what}: формулировка и знаки — ${task}`);
  };
  await page.click('.trow[data-topic="21"]'); await still(page);
  await change('de', 'de', 'без ответа'); await change('zh', 'fr', 'без ответа');
  const k = await page.evaluate(() => UI.task.opts.findIndex((x) => !x.ok));
  await page.click(`.opt[data-opt="${k}"]`); await still(page);
  await change('es', 'ru', 'с ответом');
  ok(await page.textContent('.fb.no') === await page.evaluate(() => U('fbNo').replace(/<[^>]*>/g, '')), 'сообщение об ошибке — на новом языке');
  await page.waitForTimeout(400); await page.click('#bNext'); await still(page);
  ok(await page.evaluate(() => UI.answered === null && me().topics[21].n === 1), 'дальше — новое задание, ответ посчитан один раз');
  await page.click('#abBack'); await page.click('.tab[data-tab="mix"]'); await page.click('[data-act="mixstart"]'); await still(page);
  await change('en-US', 'zh', 'микс');
  const w = await page.evaluate(() => UI.task.opts.findIndex((x) => !x.ok));
  await page.click(`.opt[data-opt="${w}"]`); await page.waitForTimeout(400); await page.click('#abBack'); await page.click('[data-act="mixdrop"]'); await still(page);
  ok(await page.evaluate(() => { const m = document.querySelector('.mist .q span'); return m && m.textContent === taskQ(UI.mixRes.wrong[0].q, UI.mixRes.wrong[0].x2) && /^[А-Я]/.test(UI.mixRes.wrong[0].q); }), 'ошибки микса показаны на языке заданий, в памяти — как в версии 8');
  await page.reload(); await noSplash(page);
  ok(await page.evaluate(() => LANG.ui === 'en-US' && LANG.task === 'zh' && document.querySelector('.tab span').textContent === 'Topics'), 'после перезапуска языки те же');
  await page.click('#tMe'); await page.click('[data-act="add"]'); await page.fill('#inNew', 'Ben'); await page.click('[data-act="addok"]');
  ok(await page.evaluate(() => me().name === 'Ben' && LANG.ui === 'en-US' && LANG.task === 'zh'), 'выбор языков — на всё устройство, а не на ученика');
  // стартовый экран: имя, которое уже набрали, не пропадает
  const two = await enterApp(T, browser); await two.evaluate(() => { DB.cur = null; show(); });
  await two.fill('#inName', 'Carl'); await two.click('#tSet'); await two.click('.lang[data-which="ui"][data-lang="fr"]');
  ok(await two.inputValue('#inName') === 'Carl', 'на стартовом экране набранное имя остаётся');
  ok(!page.errs.length && !two.errs.length, 'без ошибок JS ' + page.errs.concat(two.errs).join('; '));
  await page.context().close(); await two.context().close();
});

section('обновление с версии 9', async (T, browser, ok) => {
  const oldPage = git('show', V9 + ':index.html'), oldSw = git('show', V9 + ':sw.js');
  if (!oldPage || !oldSw) { ok(false, 'в истории нет коммита с версией 9 (' + V9 + '): нужна полная история, git fetch --unshallow'); return; }
  // на экране — задание, каких версия 10 уже не составляет (разложено не до конца), в миксе — такая же ошибка; задания — на немецком
  for (const [mode, lang] of [['тема', 'de'], ['микс', 'de'], ['тема', 'ru']]) {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
    T.files.set('/', oldPage); T.files.set('/sw.js', oldSw);
    const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(T.origin + '/'); await controlled(page); await noSplash(page);
    ok(/"9"/.test((oldPage.match(RX_VER) || [''])[0]), mode + ': начали с версии 9');
    await page.fill('#inName', 'Аня'); await page.click('[data-act="start"]');
    const shown = await page.evaluate(([mode, lang]) => {
      __app.setLang('ru', lang);
      const p = me(), U = M(4, 'c'), V = C(2); let t;
      for (let i = 1; i < 5000; i++) { seedRnd(i); t = genTask(4, { f: ['q'], two: false, frac: false, roots: false }, null); if (plain(t.x) === plain(render(P(psub(sqP(U), sqP(V)))))) break; }
      const w = t.opts.find((o) => !o.ok), r = t.opts.find((o) => o.ok), wrong = { q: t.q, x: t.x, x2: '', your: w.h, right: r.h, topic: 4 };
      if (mode === 'тема') go({ view: 'topic', topic: 4, task: t, answered: null, shownAt: Date.now() });
      else { const run = { n: 5, i: 5, ok: 4, f: ['q'], lv: [1], wrong: [wrong], last: 4 }; p.run = null; go({ view: 'mixres', mixRes: run, tab: 'mix' }); }
      saveDb(); return plain(t.x) + ' → ' + plain(r.h);
    }, [mode, lang]);
    ok(shown === '16c^2−4 → (4c−2)(4c+2)', mode + ': прежнее задание ' + shown);
    const text = () => page.evaluate(() => document.getElementById('app').textContent), db = () => page.evaluate(() => localStorage.getItem('fsu:db')), was = await text(), wasDb = await db();
    ok(await update(T, page, '/', 2), mode + ': обновилось в фоне');
    // по-немецки в версии 10 изменилась одна фраза — формулировка; остальное — буква в букву
    const want = lang === 'de' ? was.replace('Faktorisiere mit der 3. binomischen Formel', 'Faktorisiere') : was;
    ok((want !== was) === (lang === 'de') && await text() === want && await db() === wasDb, `${mode}, ${lang}: экран и прогресс те же, буква в букву`);
    if (mode === 'тема') { await page.click('.opt[data-opt="' + await page.evaluate(() => UI.task.opts.findIndex((o) => o.ok)) + '"]'); ok(await page.evaluate(() => UI.answered.ok && me().topics[4].ok === 1), 'на прежнее задание можно ответить'); }
    ok(!errs.length, mode + ': без ошибок JS ' + errs.join('; '));
    await ctx.close();
  }
});

section('обновление с версии 8', async (T, browser, ok) => {
  const oldPage = git('show', V8 + ':index.html'), oldSw = git('show', V8 + ':sw.js');
  if (!oldPage || !oldSw) { ok(false, 'в истории нет коммита с версией 8 (' + V8 + '): нужна полная история, git fetch --unshallow'); return; }
  // язык устройства — немецкий: у нынешнего ученика это ничего не должно изменить
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, setup: false, locale: 'de-DE' });
  T.files.set('/', oldPage); T.files.set('/sw.js', oldSw);
  const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(T.origin + '/'); await controlled(page); await noSplash(page);
  ok(/"8"/.test((oldPage.match(RX_VER) || [''])[0]), 'начали с версии 8');
  await page.fill('#inName', 'Аня'); await page.click('[data-act="start"]');
  await page.click('.trow[data-topic="21"]'); await still(page);
  const text = () => page.evaluate(() => document.getElementById('app').textContent), db = () => page.evaluate(() => { const p = JSON.parse(localStorage.getItem('fsu:db')); return JSON.stringify(p); });
  const was = await text(), wasDb = await db();
  ok(await update(T, page, '/', 2), 'обновилось в фоне');
  ok(await text() === was && await db() === wasDb, 'задание и прогресс те же, буква в букву');
  const same9 = () => page.evaluate(() => LANG.ui === 'ru' && LANG.task === 'ru' && !LANG.first && document.getElementById('sheet').hidden && localStorage.getItem('fsu:setup') === '"done"');
  ok(await same9(), 'интерфейс и задания русские, экранов первого запуска нет');
  await page.reload(); await noSplash(page);
  ok(await same9() && await page.isVisible('.topics'), 'и после перезапуска');
  await ctx.close();
  // версия 8 закрыта, новая открылась сразу; на устройстве — только след заставки, без ученика
  for (const [what, keys] of [['был ученик', { 'fsu:db': wasDb, 'fsu:splash': '2' }], ['видели только заставку', { 'fsu:splash': '2' }], ['чужие приложения', { 'neg:db': '{}' }]]) {
    const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 393, height: 852 }, setup: false, locale: 'fr-FR' });
    await c.addInitScript((d) => { if (!localStorage.length) for (const k in d) localStorage.setItem(k, d[k]); }, keys);
    const p = await c.newPage(); await p.goto(T.origin + '/');
    const r = await p.evaluate(() => [LANG.ui, LANG.task, LANG.first]);
    ok(eq(r, what === 'чужие приложения' ? ['fr', 'fr', true] : ['ru', 'ru', false]), `запуск со значка, ${what}: ${r}`);
    await c.close();
  }
  ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
});

section('языки: установка', async (T, browser, ok) => {
  const page = await openApp(T, browser);
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ', AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) ', WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ';
  const SAF = 'Version/18.0 Mobile/15E148 Safari/604.1', CHR = 'Chrome/130.0.0.0 Safari/537.36';
  const table = [
    ['iPhone, Safari', { ua: IOS + SAF }, 'iphone', null], ['iPhone, Chrome', { ua: IOS + 'CriOS/130.0 Mobile/15E148 Safari/604.1' }, 'iphone', 'openSafari'], ['iPhone, Telegram', { ua: IOS + 'Mobile/15E148' }, 'inapp', null],
    ['iPad, Safari', { ua: MAC + 'Version/18.0 Safari/605.1.15', touch: 5 }, 'ipad', null], ['Mac, Safari', { ua: MAC + 'Version/18.0 Safari/605.1.15', touch: 0 }, 'mac', null],
    ['Android, Chrome', { ua: AND + 'Chrome/130.0.0.0 Mobile Safari/537.36' }, 'android', null], ['Android, Samsung', { ua: AND + 'SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36' }, 'android', 'openChrome'], ['Android, приглашение', { ua: AND + CHR, prompt: true }, 'prompt', null],
    ['Windows, Chrome', { ua: WIN + CHR }, 'chrome', null], ['Windows, Edge', { ua: WIN + CHR + ' Edg/130.0.0.0' }, 'edge', null], ['Windows, Firefox', { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0' }, 'chrome', 'openChromeEdge'],
    ['уже установлено', { ua: IOS + SAF, standalone: true }, 'installed', null],
  ];
  for (const [what, env, steps, pre] of table) { const r = await page.evaluate((e) => deviceOf(e), env); ok(r.steps === steps && r.pre === pre, `${what}: ${r.steps} ${r.pre}`); }
  // приглашение браузера: кнопка «Установить», после согласия — «установлено»
  await page.evaluate(() => { openSheet('install'); const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  ok(await page.isVisible('[data-act="doinstall"]'), 'браузер умеет ставить сам — кнопка «Установить»');
  await page.click('[data-act="doinstall"]'); await page.waitForSelector('.inst-ok');
  ok(await page.evaluate(() => window.__asked === 1), 'приглашение показано, после согласия — «Приложение установлено»');
  await page.click('[data-act="settings"]');
  ok(await page.isVisible('.langs') && await page.isVisible('.inst-ok') && !await page.isVisible('[data-act="install"]'), 'в настройках вместо кнопки установки — «установлено»');
  ok(!page.errs.length, 'без ошибок JS ' + page.errs.join('; '));
  await page.context().close();
});

for (const [w, h] of QUICK ? [[320, 568]] : [[320, 568], [360, 640], [393, 852], [852, 393], [834, 1194]]) {
  section(`языки: вид ${w}×${h}`, async (T, browser, ok) => {
    const page = await openApp(T, browser, { viewport: { width: w, height: h }, colorScheme: w === 360 ? 'dark' : 'light', hasTouch: true });
    const bad = [];
    for (const id of LANGS) {
      await still(page); // окно прошлого языка доехало
      const r = await page.evaluate(([id]) => {
        LANG.ui = LANG.task = id; drawLang();
        const out = [];
        window.__onSnap = (k) => { // ничего не вылезает: страница, кнопки, подписи, условие, шапка и вкладки
          const say = (t) => out.push(k + ': ' + t), W = window.innerWidth;
          if (document.documentElement.scrollWidth > W) say('прокрутка вбок ' + document.documentElement.scrollWidth);
          const sheet = document.querySelector('#sheet'); if (!sheet.hidden && sheet.scrollWidth > sheet.clientWidth) say('окно вбок ' + sheet.scrollWidth);
          for (const el of document.querySelectorAll('#app *, #sheet *, .tab, .tab span, #abTitle')) {
            if (!el.offsetParent || el.closest('svg')) continue;
            const q = el.getBoundingClientRect();
            if (q.right > W + 1 || q.left < -1) say('за краем «' + el.textContent.trim().slice(0, 30) + '»');
            else if (el.matches('.btn, .tab, .pill, .chk, .seg button, .opt, .stat span') && el.scrollWidth > el.clientWidth + 1) say('не помещается «' + el.textContent.trim().slice(0, 40) + '»');
            else if (el.id === 'abTitle' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 4)) say('шапка обрезана «' + el.textContent + '»');
            if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !el.closest('.k, .bx, sup, .fr.s') && parseFloat(getComputedStyle(el).fontSize) < 12) say('мелко «' + el.textContent.trim().slice(0, 20) + '»');
          }
        };
        window.__walk(true); window.__onSnap = null;
        return [...new Set(out)];
      }, [id]);
      r.forEach((x) => bad.push(id + ' ' + x));
      const shot = async (k, js) => { await page.evaluate(js); await page.waitForTimeout(60); await page.screenshot({ path: path.join(WORK, `lang-${w}-${id}-${k}.png`) }); };
      await page.evaluate(() => { if (!me()) { addProfile('Anna'); me().topics[1] = { n: 9, ok: 8, st: 8, m: 300, t: 1 }; } });
      await shot('prog', "UI.view = null; UI.tab = 'prog'; show(); scrollTo(0, 260)");
      await shot('task', "UI.view = 'topic'; UI.topic = 21; seedRnd(5); UI.task = genTask(21, optsFor(me()), null); UI.answered = { i: UI.task.opts.findIndex((x) => !x.ok), ok: false, st: 0, prevSt: 2 }; show()");
      await shot('mix', "UI.view = null; UI.tab = 'mix'; show(); scrollTo(0, 0)");
      await shot('me', "UI.view = null; openSheet('me')");
      await shot('set', "openSheet('settings')");
      await page.evaluate('closeSheet()');
    }
    ok(!bad.length, `7 языков, все экраны: всё помещается` + (bad.length ? ` — ${bad.length}: ` + bad.slice(0, 12).join('\n      ') : ''));
    ok(!page.errs.length, 'без ошибок JS ' + page.errs.join('; '));
    await page.context().close();
    // заставка: подпись помещается, умножение и числа — как в языке заданий, стрелки не задевают знаки
    await Promise.all(LANGS.map(async (id) => {
      const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, reducedMotion: 'reduce', setup: false }), p = await c.newPage();
      await c.addInitScript((id) => { for (const [k, v] of [['setup', 'done'], ['langUi', id], ['langTask', id]]) localStorage.setItem('fsu:' + k, JSON.stringify(v)); }, id);
      for (const sc of [1, 2, 3, 4, 5, 6]) {
        await p.goto(T.origin + '/?scene=' + sc); await p.waitForFunction(() => document.querySelector('#spEx text')); await p.waitForTimeout(100);
        const r = await p.evaluate(() => {
          const b = (s) => document.querySelector(s).getBoundingClientRect(), s = b('#spSub'), t = b('.sp-tap'), e = b('#spEx'), svg = document.getElementById('spEx');
          const lines = [...svg.querySelectorAll('path[data-arrow]')].filter((q) => getComputedStyle(q).display !== 'none' && q.getTotalLength() > 30), texts = [...svg.querySelectorAll('text')].map((x) => x.getBBox());
          const inb = (q, z, d) => q.x > z.x - d && q.x < z.x + z.width + d && q.y > z.y - d && q.y < z.y + z.height + d; let hit = 0;
          for (const l of lines) { const n = l.getTotalLength(), a = Array.from({ length: 61 }, (_, k) => l.getPointAtLength(n * k / 60)), other = texts.filter((z) => !inb(a[0], z, 14) && !inb(a[60], z, 14)); a.slice(6, 55).forEach((q) => { if (other.some((z) => q.x > z.x + 3 && q.x < z.x + z.width - 3 && q.y > z.y + 6 && q.y < z.y + z.height - 6)) hit++; }); }
          return { sub: s.left >= 0 && s.right <= innerWidth && (s.bottom <= t.top + 1 || s.right <= t.left) && t.right <= innerWidth && e.right <= innerWidth + 1, hit, text: svg.textContent, mul: L10N.rules[LANG.task].mul, res: [taskNum('2601'), taskNum('2499')], sub2: document.getElementById('spSub').textContent, want: L10N.dict[LANG.task].splash };
        });
        ok(r.sub && r.sub2 === r.want, `заставка ${id}, сцена ${sc}: подпись помещается`);
        ok(r.hit === 0, `заставка ${id}, сцена ${sc}: стрелки не задевают знаки (${r.hit})`);
        ok((![2, 4, 5, 6].includes(sc) || r.text.includes(r.mul)) && !r.text.includes(r.mul === '×' ? '·' : '×') && (sc < 5 || r.text.includes(r.res[sc - 5])), `заставка ${id}, сцена ${sc}: знак ${r.mul} и число (${r.text})`);
        if (sc === 6) await p.screenshot({ path: path.join(WORK, `lang-${w}-${id}-splash.png`) });
      }
      await c.close();
    }));
  });
}

// самые длинные задания: слова условия длиннее, числа — с разрядами. Правила те же, что в «v7: вид»: условие от 21 px, варианты от 20 px
for (const [w, h] of QUICK ? [[320, 568]] : [[320, 568], [360, 640], [393, 852], [852, 393], [667, 375], [834, 1194]]) {
  section(`языки: самые длинные задания ${w}×${h}`, async (T, browser, ok) => {
    const page = await openApp(T, browser, { viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const land = h < 520, big = w >= 700 && h >= 600;
    await page.evaluate(() => addProfile('Anna'));
    for (const lang of LANGS) {
      const bad = await page.evaluate(([lang, land, big, h]) => {
        LANG.ui = LANG.task = lang; drawLang(); const bad = [], tops = new Set();
        const box = document.createElement('div'); box.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:20px;left:0;top:0'; document.body.append(box);
        const wide = (h) => { box.innerHTML = '<span>' + h + '</span>'; return box.firstChild.getBoundingClientRect().width; };
        for (const { id } of TOPICS) {
          seedRnd(id * 7); let a = [0], b = [0], c = [0];
          for (let i = 0; i < 80; i++) { const t = genTask(id, optsFor(me()), null), x = wide(taskX(t.x)), o = Math.max(...t.opts.map((y) => wide(taskX(y.h)))), q = taskQ(t.q, t.x2).length + (t.x2 ? 100 : 0); if (x > a[0] || !a[1]) a = [x, t]; if (o > b[0]) b = [o, t]; if (q > c[0]) c = [q, t]; }
          box.innerHTML = '';
          [a[1], b[1], c[1]].forEach((t, k) => {
            UI.view = 'topic'; UI.topic = id; UI.task = JSON.parse(JSON.stringify({ q: t.q, x: t.x, x2: t.x2, wide: t.wide, topic: t.topic, key: t.key, opts: t.opts.map((o) => ({ h: o.h, ok: o.ok })) })); UI.answered = null; UI.shownAt = Date.now(); show(); window.scrollTo(0, 0);
            const m = document.querySelector('.mxwrap'), L = id + '/' + k + ' «' + plain(t.x || t.opts[0].h) + '»: ', px = (e) => parseFloat(getComputedStyle(e).fontSize);
            if ((m && m.scrollWidth > m.clientWidth + 1) || document.documentElement.scrollWidth > innerWidth) bad.push(L + 'не помещается');
            for (const o of document.querySelectorAll('.opt')) { const q = o.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(o.querySelector('.ov')); if ([...g.getClientRects()].some((z) => z.left < q.left || z.right > q.right)) { bad.push(L + 'вариант за краем «' + o.textContent + '»'); break; } }
            const fx = m ? px(m.querySelector('.mx')) : 99, fo = px(document.querySelector('.opt')); if (fx < (big ? 30 : 21) || fo < 20) bad.push(L + 'мелко ' + fx + ' ' + fo);
            const top = document.querySelector('#abTitle'); if (top.scrollHeight > top.clientHeight + 3 || top.scrollWidth > top.clientWidth) bad.push(L + 'название темы обрезано');
            tops.add(Math.round(document.querySelector('.qcard').getBoundingClientRect().top));
            answer(0);
            const n = document.querySelector('.next').getBoundingClientRect(); if (n.bottom > h - 8) bad.push(L + '«Дальше» до ' + Math.round(n.bottom));
            if (land) { const q = document.querySelector('.qcard').getBoundingClientRect(); if (q.bottom > h || q.top < document.querySelector('#appbar').getBoundingClientRect().bottom) bad.push(L + 'условие не целиком ' + Math.round(q.bottom)); }
          });
        }
        box.remove(); UI.view = null; UI.task = null; UI.answered = null;
        if (tops.size > 1) bad.push('карточка прыгает ' + [...tops]);
        return bad;
      }, [lang, land, big, h]);
      ok(!bad.length, `${w}×${h} ${lang}: самые длинные задания всех тем помещаются — ${bad.length}: ${bad.slice(0, 8).join('; ')}`);
    }
    ok(!page.errs.length, `${w}×${h}: без ошибок JS ` + page.errs.join('; '));
    await page.context().close();
  });
}

(async () => {
  const browser = await chromium.launch();
  // к настоящему серверу проверки не обращаются: по умолчанию «нет связи»
  const newContext = browser.newContext.bind(browser);
  // и по умолчанию приложение — у нынешнего ученика: интерфейс и задания русские, первый запуск пройден.
  // setup: false — ничего не подставлять: первый запуск, старые сохранения и обновления с прежних версий
  browser.newContext = async ({ setup, ...o } = {}) => {
    const c = await newContext(o);
    await c.route(SYNC_URL, (r) => r.abort());
    if (setup !== false) await c.addInitScript(() => { try { if (!localStorage.getItem('fsu:setup')) for (const [k, v] of [['setup', 'done'], ['langUi', 'ru'], ['langTask', 'ru']]) localStorage.setItem('fsu:' + k, JSON.stringify(v)); } catch (e) { /* нет хранилища */ } });
    return c;
  };
  const list = SECTIONS.filter((s) => !ONLY.length || ONLY.some((x) => s.name.includes(x)));
  if (!list.length) { console.log('Нет таких разделов. Есть: ' + SECTIONS.map((s) => s.name).join(', ')); process.exit(2); }
  // самые долгие — первыми
  list.sort((a, b) => /^(обновление|облако$)/.test(b.name) - /^(обновление|облако$)/.test(a.name));
  let fails = 0, passed = 0, i = 0;
  const run = async () => {
    while (i < list.length) {
      const s = list[i++], lines = [], t = Date.now();
      let bad = 0;
      const ok = (cond, what) => { if (cond) passed++; else bad++; if (!cond || VERBOSE) lines.push((cond ? '  ✓ ' : '  ✗ ') + what); return cond; };
      const T = await newSite();
      try { await s.fn(T, browser, ok); } catch (e) { ok(false, 'раздел оборвался: ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n    ')); }
      T.close();
      fails += bad;
      console.log(`${bad ? '✗' : '✓'} ${s.name} (${Math.round((Date.now() - t) / 1000)} с)` + (lines.length ? '\n' + lines.join('\n') : ''));
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, run));
  await browser.close();
  console.log(fails ? `\nНе прошло: ${fails}` : `\nВсё прошло: ${passed} проверок. Скриншоты — в .work/check/`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
