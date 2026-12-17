// Проверка приложения в браузере: вид на телефонах и планшетах (обе ориентации, светлая и тёмная тема),
// все экраны (первое открытие, программа, тема, ответ, освоение, микс, итог, окна), код прогресса,
// самообновление и работа без интернета. Скриншоты — в .work/check/ (посмотреть глазами).
// Запуск: node tools/check.js   (нужен Playwright)      node tools/check.js quick — только iPhone 15 и iPad Pro 11
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, '.work', 'check');
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
const QUICK = process.argv.includes('quick');

// копия сайта во временной папке: в ней меняем метку, чтобы изобразить «вышла новая версия»
const SITE = path.join(ROOT, '.work', 'site');
fs.mkdirSync(SITE, { recursive: true });
const SRC = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const put = (build) => fs.writeFileSync(path.join(SITE, 'index.html'), SRC.replace(/(name="app-build" content=")[^"]*/, '$1' + build));
for (const f of ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(ROOT, f), path.join(SITE, f));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(SITE, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(SITE) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(p));
});

let fails = 0;
const ok = (cond, what) => { if (!cond) { console.log('  ✗ ' + what); fails++; } else if (process.argv.includes('-v')) console.log('  ✓ ' + what); return cond; };

const DEVICES = [
  ['iphone15', 393, 852], ['ipadpro11', 834, 1194], ['ipadpro11-land', 1194, 834],
  ['iphone-se', 375, 667], ['small', 360, 640], ['iphone15-land', 852, 393], ['ipadmini', 744, 1133], ['desktop', 1440, 900],
];

async function layoutOk(page, label, w) {
  const r = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth;
    const small = [...document.querySelectorAll('body *')].filter((el) => {
      if (!el.offsetParent || !el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
      if (el.closest('.fr.s, sup, .bx, .k')) return false; // маленькие дроби-коэффициенты, степени, номера вариантов — часть записи
      return parseFloat(getComputedStyle(el).fontSize) < 12;
    }).map((el) => el.className || el.tagName);
    const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('#updbar')).filter((b) => { const q = b.getBoundingClientRect(); return q.height < 40 || q.width < 40; }).map((b) => b.textContent.trim().slice(0, 20) || b.className);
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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  // в обычных проверках заставка убирается сразу (она держится 10 секунд); её саму проверяет блок «заставка» в конце
  const _newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await _newContext(o);
    if (!(o && o.splash)) await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const e = document.getElementById('splash'); if (e) e.remove(); }));
    return ctx;
  };
  put('2026-01-01·aaaaaaaa');

  // ---------- вид: все экраны на всех устройствах ----------
  for (const [name, w, h] of QUICK ? DEVICES.slice(0, 2) : DEVICES) {
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1, hasTouch: w < 1400 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      const L = `${name} ${scheme}`;
      const shot = async (s, full) => { if (scheme === 'light' || ['iphone15', 'ipadpro11'].includes(name)) await page.screenshot({ path: path.join(WORK, `${name}-${scheme}-${s}.png`), fullPage: !!full }); };
      await page.goto(url);
      await page.waitForTimeout(200);
      await layoutOk(page, L + ' старт', w); await shot('0start');
      await page.fill('#inName', 'Аня');
      await page.click('[data-act="start"]');
      await page.waitForTimeout(100);
      await layoutOk(page, L + ' программа', w); await shot('1prog', true);
      // все темы: открыть, ответить, проверить вид
      const ids = await page.evaluate(() => [...document.querySelectorAll('.trow:not(.off)')].map((b) => b.dataset.topic));
      ok(ids.length === 21, `${L}: доступна 21 тема (${ids.length})`);
      for (const id of (name === 'iphone15' || name === 'small' || name === 'ipadpro11') ? ids : ids.slice(0, 4)) {
        await page.evaluate((s) => window.__app.seed(s), +id * 31 + w);
        await page.click(`.trow[data-topic="${id}"]`);
        await page.waitForTimeout(30);
        await layoutOk(page, `${L} тема ${id}`, w);
        if (scheme === 'light' && (name === 'iphone15' || name === 'small')) await shot('t' + String(id).padStart(2, '0'));
        await page.click('.opt[data-opt="0"]');
        await page.waitForTimeout(30);
        await layoutOk(page, `${L} тема ${id} ответ`, w);
        if (id === '1') await shot('t01-answer');
        await page.click('#abBack');
      }
      // освоение темы: 7 верных подряд
      await page.evaluate(() => { delete window.__app.me().topics[2]; });
      await page.click('.trow[data-topic="2"]');
      for (let i = 0; i < 7; i++) {
        const k = await page.evaluate(() => window.__app.ui.task.opts.findIndex((x) => x.ok));
        await page.click(`.opt[data-opt="${k}"]`);
        if (i < 6) await page.click('#bNext');
      }
      ok(await page.isVisible('.fb.star'), `${L}: после 7 верных подряд — «Тема освоена»`);
      ok(await page.evaluate(() => !!window.__app.me().topics[2].m), `${L}: тема 2 отмечена освоенной`);
      await shot('2mastered');
      await layoutOk(page, L + ' освоено', w);
      await page.click('#abBack');
      // формулы и окно ученика
      await page.click('#tF'); await page.waitForTimeout(50);
      await layoutOk(page, L + ' формулы', w); await shot('3formulas');
      await page.click('[data-act="close"]');
      await page.click('#tMe'); await page.waitForTimeout(50);
      await layoutOk(page, L + ' ученик', w); await shot('4me');
      await page.click('[data-act="close"]');
      // микс
      await page.click('.tab[data-tab="mix"]');
      await layoutOk(page, L + ' микс', w); await shot('5mix', true);
      await page.click('[data-act="mixn"][data-d="-5"]'); await page.click('[data-act="mixn"][data-d="-5"]'); await page.click('[data-act="mixn"][data-d="-5"]');
      ok(await page.textContent('.stepper output') === '5', `${L}: в миксе 5 заданий`);
      await page.click('[data-act="mixstart"]');
      for (let i = 0; i < 5; i++) {
        await layoutOk(page, `${L} микс ${i + 1}`, w);
        await page.click(`.opt[data-opt="${i % 3}"]`);
        if (i === 0) await shot('6mixrun');
        await page.click('#bNext');
      }
      ok(await page.isVisible('.score'), `${L}: итог микса`);
      await layoutOk(page, L + ' итог микса', w); await shot('7mixres', true);
      ok(errs.length === 0, `${L}: без ошибок JS ${errs.slice(0, 3).join('; ')}`);
      await ctx.close();
    }
  }

  // ---------- сохранение, код прогресса, второй ученик ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(url);
    await page.fill('#inName', 'Петя'); await page.click('[data-act="start"]');
    await page.click('.trow[data-topic="1"]');
    for (let i = 0; i < 3; i++) { await page.click('.opt[data-opt="0"]'); await page.click('#bNext'); }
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
    await page.click('.opt[data-opt="0"]'); await page.click('#bNext');
    await page.reload();
    ok(await page.isVisible('[data-act="mixgo"]'), 'незаконченный микс можно продолжить после перезагрузки');
    ok(errs.length === 0, 'без ошибок JS ' + errs.join('; '));
    await ctx.close();
  }

  // ---------- самообновление ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
    const page = await ctx.newPage();
    put('2026-01-01·aaaaaaaa');
    await page.goto(url);
    await page.fill('#inName', 'Оля'); await page.click('[data-act="start"]');
    await page.waitForTimeout(1800);
    ok(await page.evaluate(() => window.__app.on && window.__app.found === null), 'та же сборка — ничего не происходит');
    put('2026-01-02·bbbbbbbb');
    await page.evaluate(() => window.__app.check());
    await page.waitForFunction(() => window.__app && window.__app.build === '2026-01-02·bbbbbbbb', null, { timeout: 5000 }).catch(() => {});
    ok(await page.evaluate(() => window.__app.build) === '2026-01-02·bbbbbbbb', 'новая сборка, ученик свободен — обновилось само');
    ok(!/[?&]v=/.test(page.url()), 'адрес после обновления чистый');
    await page.click('.trow[data-topic="1"]');
    put('2026-01-03·cccccccc');
    await page.evaluate(() => window.__app.check());
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => window.__app.build) === '2026-01-02·bbbbbbbb', 'ученик решает задание — не перезагрузилось');
    ok(await page.isVisible('#updbar'), 'показана плашка «Обновить»');
    await page.screenshot({ path: path.join(WORK, 'updbar.png') });
    await page.click('#updbar [data-upd="go"]');
    await page.waitForFunction(() => window.__app && window.__app.build === '2026-01-03·cccccccc', null, { timeout: 5000 }).catch(() => {});
    ok(await page.evaluate(() => window.__app.build) === '2026-01-03·cccccccc', 'кнопка «Обновить» — обновилось');
    ok(await page.evaluate(() => window.__app.me() && window.__app.me().name === 'Оля'), 'после обновления ученик на месте');
    await ctx.close();
  }

  // ---------- без интернета (service worker работает только на https или localhost) ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
    const page = await ctx.newPage();
    const lurl = url.replace('127.0.0.1', 'localhost');
    await page.goto(lurl);
    await page.evaluate(() => navigator.serviceWorker.register('sw.js'));
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForTimeout(500);
    await ctx.setOffline(true);
    await page.reload();
    ok(await page.isVisible('#inName'), 'без интернета приложение открывается');
    await ctx.close();
  }

  // ---------- заставка ----------
  {
    // порядок сцен: у каждого знака ровно один шаг; член появляется только после стрелки, которая к нему ведёт, а стрелка — после того, откуда она идёт;
    // название — после всей сцены
    {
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
    }
    const SCN = ['sum2ab', 'diff', 'dsq', 'fold', 'calc51', 'calc49'];
    const SPD = QUICK ? [['iphone15', 393, 852], ['ipadpro11', 834, 1194]] : [['iphone15', 393, 852], ['ipadpro11', 834, 1194], ['ipadpro11-land', 1194, 834], ['small', 360, 640], ['iphone15-land', 852, 393]];
    for (const [name, w, h] of SPD) {
      for (const scheme of ['light', 'dark']) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 1, splash: true });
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
      }
    }
    // сцена каждый раз другая
    {
      const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce', splash: true });
      const page = await ctx.newPage();
      const seen = [];
      for (let i = 0; i < 8; i++) { await page.goto(url); await page.waitForTimeout(150); seen.push(await page.evaluate(() => document.getElementById('spEx').dataset.scene)); }
      ok(seen.every((s, i) => s && (!i || s !== seen[i - 1])), 'при каждом запуске сцена не та же, что в прошлый раз: ' + seen.join(' '));
      await ctx.close();
    }
    // пропуск касанием: до 5 секунд ничего, после — надпись «Коснитесь, чтобы начать», касание сразу открывает приложение
    {
      const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, splash: true });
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
    }
    // живая заставка: анимация идёт, 10 секунд, потом исчезает; первый экран под ней уже готов
    {
      const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, splash: true });
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
      await page.goto(url + '?scene=1');
      await page.waitForTimeout(400);
      const hidden = await page.evaluate(() => [...document.querySelectorAll('#spEx path')].every((p) => getComputedStyle(p).opacity === '0'));
      ok(hidden, 'до своего начала стрелки полностью скрыты (без точек)');
      await page.waitForTimeout(2600);
      await page.screenshot({ path: path.join(WORK, 'splash-live-3s.png') });
      await page.waitForTimeout(6000);
      await page.screenshot({ path: path.join(WORK, 'splash-live-9s.png') });
      ok(await page.evaluate(() => !!document.getElementById('splash') && !window.__app.splashGone() && performance.now() < 9900), 'заставка держится 10 секунд');
      ok(await page.isVisible('#inName'), 'первый экран загружен под заставкой');
      await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 4000 }).catch(() => {});
      ok(await page.evaluate(() => !document.getElementById('splash') && window.__app.splashGone() && performance.now() >= 9990), 'после 10 секунд заставка плавно исчезает');
      ok(errs.length === 0, 'живая заставка: без ошибок JS ' + errs.join('; '));
      await ctx.close();
    }
  }

  await browser.close();
  server.close();
  console.log(fails ? `\nНе прошло: ${fails}` : `\nВсё прошло. Скриншоты — в .work/check/`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
