// ===================== Заставка =====================
// Показывается при каждом запуске (она есть в разметке, ещё до скрипта), кроме возврата после обновления в фоне (appUpdated). Держится не меньше 10 секунд от начала загрузки
// страницы и до тех пор, пока не загрузилось всё: шрифты, значки, первый экран. Потом плавно исчезает.
// Устроена как заставка «Раскрытия скобок»: короткое решение «как в тетради» и стрелки, которые «рисует рука».
const SPLASH_MS = 10000;
// Сцены расписаны в секундах для 6-секундной заставки; при 10 секундах всё идёт медленнее в том же порядке.
const SPLASH_TS = SPLASH_MS / 6000;
const SPLASH_TAP_MS = 5000; // не раньше — пропуск касанием; это первая заставка дня, при остальных запусках в тот же день — сразу

// Сцена — три-четыре строки; знаки «=» стоят в одну колонку (строка без «=» начинается правее колонки).
// Строка — знаки через пробел; приписка через «/»: c1 — янтарный, c2 — синий (цвет стрелки, откуда знак взялся),
// Член, собранный из обоих (2ab), — обычного цвета: к нему сходятся обе стрелки.
// Стрелка: [откуда, куда, высота изгиба, цвет, начало (с), длительность (с), что из неё получилось — [строка, с какого, по какой]];
//   член появляется только после своей стрелки (это проверяет tools/check.js);
//   точка — [строка, номер знака или [с какого, по какой], 't' сверху | 'b' снизу, сдвиг по x].
// Зачёркивание: [строка, с какого знака, по какой, цвет, начало, длительность].
// keep — какие стрелки остаются в последнем кадре (главные, не больше двух); остальные гаснут, как только появился их член.
// steps — когда появляются знаки: [строка, с какого знака, по какой, время (с)]. Название и подпись — всегда в 4,9 и 5,2 с.
const SCENES = [
  { name: 'sum2ab', // (a + b)(a + b) = a² + ab + ba + b² = a² + 2ab + b²: каждое слагаемое — после своего умножения; откуда 2ab
    // от a (янтарные стрелки сверху): a·a, a·b; от b (синие снизу): b·a, b·b
    rows: ['( a + b ) ( a + b )', '= a/c1 ²/c1 + a/c1 b/c1 + b/c2 a/c2 + b/c2 ²/c2', '= a/c1 ²/c1 + 2 a b + b/c2 ²/c2'],
    arrows: [[[0, 1, 't', -2], [0, 6, 't'], 16, 'c1', 0.5, 0.45, [1, 0, 2]], [[0, 1, 't', 4], [0, 8, 't'], 58, 'c1', 1.25, 0.5, [1, 3, 5]],
      [[0, 3, 'b', -3], [0, 6, 'b'], 18, 'c2', 2.05, 0.45, [1, 6, 8]], [[0, 3, 'b', 3], [0, 8, 'b'], 34, 'c2', 2.8, 0.45, [1, 9, 11]],
      [[1, [4, 5], 'b'], [2, [4, 6], 't', -12], 20, 'c1', 3.6, 0.4], [[1, [7, 8], 'b'], [2, [4, 6], 't', 12], 20, 'c2', 3.7, 0.4]],
    keep: [4, 5],
    steps: [[0, 0, 9, 0], [1, 0, 2, 1.15], [1, 3, 5, 1.95], [1, 6, 8, 2.7], [1, 9, 11, 3.45], [2, 0, 3, 3.6], [2, 4, 6, 4.3], [2, 7, 9, 4.45]] },
  { name: 'diff', // (x − 3)² = x² − 2·x·3 + 3² = x² − 6x + 9: квадрат первого, удвоенное произведение, квадрат второго — по порядку
    rows: ['( x/c1 − 3/c2 ) ²', '= x/c1 ²/c1 − 2 · x/c1 · 3/c2 + 3/c2 ²/c2', '= x/c1 ²/c1 − 6 x + 9/c2'],
    arrows: [[[0, 1, 'b', -3], [1, [1, 2], 't'], 18, 'c1', 0.5, 0.45], [[0, 1, 'b', 3], [1, 6, 't'], 18, 'c1', 1.3, 0.45],
      [[0, 3, 'b', -3], [1, 8, 't'], 18, 'c2', 1.5, 0.45], [[0, 3, 't', -2], [1, [10, 11], 't'], 62, 'c2', 2.3, 0.6]],
    keep: [0, 3],
    steps: [[0, 0, 5, 0], [1, 0, 2, 1.15], [1, 3, 8, 2.15], [1, 9, 11, 3.15], [2, 0, 2, 3.65], [2, 3, 5, 3.9], [2, 6, 7, 4.2]] },
  { name: 'dsq', // (a − b)(a + b) = a² + ab − ab − b² = a² − b²: от a — a·a, a·b (янтарные), от −b — −b·a, −b·b (синие); ab сокращаются
    rows: ['( a − b ) ( a + b )', '= a/c1 ²/c1 +/c1 a/c1 b/c1 −/c2 a/c2 b/c2 −/c2 b/c2 ²/c2', '= a/c1 ²/c1 − b/c2 ²/c2'],
    arrows: [[[0, 1, 't', -2], [0, 6, 't'], 16, 'c1', 0.5, 0.45, [1, 0, 2]], [[0, 1, 't', 4], [0, 8, 't'], 58, 'c1', 1.25, 0.5, [1, 3, 5]],
      [[0, 3, 'b', -3], [0, 6, 'b'], 18, 'c2', 2.05, 0.45, [1, 6, 8]], [[0, 3, 'b', 3], [0, 8, 'b'], 34, 'c2', 2.8, 0.45, [1, 9, 11]]],
    strikes: [[1, 4, 5, 'c1', 3.65, 0.35], [1, 7, 8, 'c2', 3.95, 0.35]],
    keep: [],
    steps: [[0, 0, 9, 0], [1, 0, 2, 1.15], [1, 3, 5, 1.95], [1, 6, 8, 2.7], [1, 9, 11, 3.45], [2, 0, 5, 4.45]] },
  { name: 'fold', // x² + 6x + 9 = x² + 2·x·3 + 3² = (x + 3)²
    rows: ['x ² + 6 x + 9', '= x/c1 ²/c1 + 2 · x/c1 · 3/c2 + 3/c2 ²/c2', '= ( x/c1 + 3/c2 ) ²'],
    arrows: [[[1, [1, 2], 'b'], [2, 2, 't'], 20, 'c1', 2.9, 0.6], [[1, [10, 11], 'b'], [2, 4, 't'], 26, 'c2', 3.75, 0.7]],
    keep: [0, 1],
    steps: [[0, 0, 6, 0], [1, 0, 2, 0.9], [1, 9, 11, 1.5], [1, 3, 8, 2.1], [2, 0, 2, 3.7], [2, 3, 6, 4.65]] },
  { name: 'calc51', // 51² = (50 + 1)² = 50² + 2·50·1 + 1² = 2601 (2500 + 100 + 1 — в уме)
    rows: ['51 ²', '= ( 50/c1 + 1/c2 ) ²', '= 50/c1 ²/c1 + 2 · 50/c1 · 1/c2 + 1/c2 ²/c2', '= 2601'],
    arrows: [[[1, 2, 'b', -3], [2, [1, 2], 't'], 20, 'c1', 0.8, 0.45], [[1, 2, 'b', 3], [2, 6, 't'], 20, 'c1', 1.6, 0.45],
      [[1, 4, 'b', -3], [2, 8, 't'], 20, 'c2', 1.8, 0.45], [[1, 4, 't', -2], [2, [10, 11], 't'], 64, 'c2', 2.6, 0.6]],
    keep: [0, 3],
    steps: [[0, 0, 1, 0], [1, 0, 6, 0.4], [2, 0, 2, 1.45], [2, 3, 8, 2.45], [2, 9, 11, 3.45], [3, 0, 1, 4.1]] },
  { name: 'calc49', // 49·51 = (50 − 1)(50 + 1) = 50² − 1² = 2499
    rows: ['49 · 51', '= ( 50/c1 − 1/c2 ) ( 50/c1 + 1/c2 )', '= 50/c1 ²/c1 − 1/c2 ²/c2 = 2499'],
    arrows: [[[1, 2, 'b'], [2, [1, 2], 't'], 22, 'c1', 1.5, 0.7], [[1, 4, 'b'], [2, [4, 5], 't'], 22, 'c2', 2.6, 0.7]],
    keep: [0, 1],
    steps: [[0, 0, 2, 0], [1, 0, 10, 0.6], [2, 0, 2, 2.4], [2, 3, 5, 3.5], [2, 6, 7, 4.3]] },
];
function splashPick() {
  const forced = +(new URLSearchParams(location.search).get('scene') || 0); // для проверок: ?scene=1…6
  if (forced >= 1 && forced <= SCENES.length) return forced - 1;
  const last = store.get('splash', -1);
  let i = Math.floor(Math.random() * (SCENES.length - 1));
  if (i >= last && last >= 0) i++;
  store.set('splash', i);
  return i;
}

// Раскладка по настоящим ширинам знаков и анимация по шагам (Web Animations). При «уменьшении движения» — сразу последний кадр.
function splashRun() {
  const svg = document.getElementById('spEx');
  if (!svg || svg.childNodes.length) return;
  const sc = SCENES[splashPick()];
  svg.dataset.scene = sc.name;
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const g = document.createElementNS(NS, 'g'); svg.appendChild(g);
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (parent || g).appendChild(e); return e; };
  // степень — обычная цифра, поднятая и уменьшенная (знак ² в шрифте слишком мелкий)
  const kind = (t) => (/^[a-z]$/.test(t) ? 'v' : /^[+−=]$/.test(t) ? 'op' : t === '·' ? 'op mul' : t === '×' ? 'op mul x' : /^[()]$/.test(t) ? 'par' : /^[²³]$/.test(t) ? 'sq' : '');
  const gap = (a, b) => {
    if (/mul/.test(a.k) || /mul/.test(b.k)) return 5;
    if (/op/.test(a.k) || /op/.test(b.k)) return 12;
    if (b.k === 'sq') return 1;
    if (a.k === 'par' && b.k === 'v' || a.k === 'v' && b.k === 'par') return 4;
    return 2;
  };
  const YS = sc.rows.map((r, i) => 100 + 96 * i);
  // умножение и числа — как в языке заданий
  const mul = window.L10N.rules[LANG.task].mul;
  const rows = sc.rows.map((r) => taskNum(r.replace(/·/g, mul))).map((src, ri) => {
    const toks = src.split(' ').map((s) => { const [t, c] = s.split('/'); return { t, k: kind(t), c: c || '' }; });
    toks.forEach((o) => {
      o.el = mk('text', { class: (o.k + ' ' + o.c).trim() });
      o.el.textContent = o.k === 'sq' ? (o.t === '²' ? '2' : '3') : o.t;
      o.w = o.el.getComputedTextLength();
    });
    // ширина до первого «=» и после него
    const eq = toks.findIndex((o) => o.t === '=');
    let w = 0, pre = 0;
    toks.forEach((o, i) => { w += (i ? gap(toks[i - 1], o) : 0); if (i === eq) pre = w; w += o.w; });
    return { toks, w, eq, pre, y: YS[ri] };
  });
  // колонка «=»: самая длинная левая часть; строка без «=» начинается сразу за колонкой, как в тетради
  const eqw = rows.find((r) => r.eq >= 0).toks.find((o) => o.t === '=').w + 12;
  const col = Math.max(...rows.map((r) => (r.eq >= 0 ? r.pre : 0)));
  const start = (r) => (r.eq >= 0 ? col - r.pre : col + eqw);
  const minX = Math.min(...rows.map(start)), maxX = Math.max(...rows.map((r) => start(r) + r.w));
  const shift = 170 - (minX + maxX) / 2;
  rows.forEach((r) => {
    let x = start(r) + shift;
    r.toks.forEach((o, i) => {
      if (i) x += gap(r.toks[i - 1], o);
      o.x = x; o.c2 = x + o.w / 2;
      o.el.setAttribute('x', x.toFixed(1));
      o.el.setAttribute('y', r.y - (o.k.startsWith('op') ? 3 : o.k === 'sq' ? 24 : 0));
      x += o.w;
    });
  });
  // точки стрелок: середина знака (или группы знаков), над ним или под ним
  const pt = ([ri, ti, side, dx]) => {
    const r = rows[ri], [i, j] = Array.isArray(ti) ? ti : [ti, ti];
    const a = r.toks[i], b = r.toks[j];
    const x = (a.x + b.x + b.w) / 2 + (a.k === 'v' && i === j ? 2 : 0) + (dx || 0);
    const hasSq = r.toks.slice(i, j + 1).some((o) => o.k === 'sq');
    return { x, y: side === 't' ? r.y - (hasSq ? 52 : 42) : r.y + 10, side };
  };
  const arrows = sc.arrows.map(([a, b, h, cls, at, dur], ai) => {
    const p = pt(a), q = pt(b);
    // со строки на следующую: изгиб не больше половины промежутка, иначе вместо стрелки — петля
    if (p.side === 'b' && q.side === 't' && q.y > p.y) h = Math.min(h, (q.y - p.y) * 0.5);
    const dy1 = p.side === 't' ? -h : h, dy2 = q.side === 't' ? -h : h;
    // со строки на строку — уходит и приходит отвесно, чтобы не задевать соседние знаки (степени торчат вверх)
    const down = p.side === 'b' && q.side === 't' && q.y > p.y, kx = down ? 0 : 0.12;
    const c1 = { x: p.x + (q.x - p.x) * kx, y: p.y + dy1 }, c2 = { x: q.x - (q.x - p.x) * kx, y: q.y + dy2 };
    const line = mk('path', { class: cls, d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)} C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}` });
    const ang = Math.atan2(q.y - c2.y, q.x - c2.x), L = 11, sp = 0.5;
    const e = (k) => `${(q.x - L * Math.cos(ang + k)).toFixed(1)} ${(q.y - L * Math.sin(ang + k)).toFixed(1)}`;
    const head = mk('path', { class: cls, d: `M${e(-sp)} L${q.x.toFixed(1)} ${q.y.toFixed(1)} L${e(sp)}` });
    line.dataset.arrow = head.dataset.arrow = String(ai);
    return { line, head, at, dur, keep: (sc.keep || []).includes(ai) };
  });
  // зачёркивание: чуть наклонная черта поверх членов, тоже «рукой»
  const strikes = (sc.strikes || []).map(([ri, i, j, cls, at, dur]) => {
    const r = rows[ri], a = r.toks[i], b = r.toks[j];
    const line = mk('path', { class: cls + ' strike', d: `M${(a.x - 3).toFixed(1)} ${(r.y - 8).toFixed(1)} L${(b.x + b.w + 3).toFixed(1)} ${(r.y - 26).toFixed(1)}` });
    return { line, at, dur };
  });
  for (const a of arrows) if (a.keep) a.line.dataset.keep = a.head.dataset.keep = '1';
  // рамка рисунка — по содержимому: сцена крупная и стоит по центру, без пустых полей сверху и снизу
  const bb = g.getBBox(), pad = 8;
  svg.setAttribute('viewBox', [bb.x - pad, bb.y - pad, bb.width + 2 * pad, bb.height + 2 * pad].map((v) => v.toFixed(1)).join(' '));
  const title = document.getElementById('spTitle'), sub = document.getElementById('spSub');
  if (reduce || typeof svg.animate !== 'function') {
    // последний кадр: остаются только главные стрелки
    for (const a of arrows) if (!a.keep) a.line.style.display = a.head.style.display = 'none';
    return;
  }
  const T = (sec) => sec * SPLASH_TS * 1000;
  const fade = (els, at, dy) => els.forEach((el, k) => el.animate([{ opacity: 0, transform: `translateY(${dy === undefined ? 8 : dy}px)` }, { opacity: 1, transform: 'none' }],
    { duration: 600, delay: T(at + k * 0.07), easing: 'ease-out', fill: 'both' }));
  const draw = (el, at, dur, easing) => {
    const L = el.getTotalLength();
    // промежуток длиннее линии: иначе следующий штрих нулевой длины с круглым концом виден точкой в конце стрелки (Safari)
    el.style.strokeDasharray = L + ' ' + (L + 20);
    // и до своего начала линия совсем скрыта
    el.style.opacity = '0';
    el.animate([{ strokeDashoffset: L, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], { duration: dur, delay: at, easing, fill: 'forwards' });
  };
  for (const a of arrows) {
    draw(a.line, T(a.at), T(a.dur), 'cubic-bezier(.45,.05,.35,1)');
    draw(a.head, T(a.at + a.dur), 300, 'ease-out');
    // стрелка сделала своё (её член появился) — гаснет, чтобы в кадре не копились линии
    if (!a.keep) for (const el of [a.line, a.head]) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: T(a.at + a.dur + 0.55), easing: 'ease-in', fill: 'forwards' });
  }
  for (const s of strikes) draw(s.line, T(s.at), T(s.dur), 'ease-in-out');
  const seen = new Set();
  for (const [ri, i, j] of sc.steps) for (let k = i; k <= j; k++) seen.add(ri + ':' + k);
  for (const [ri, i, j, at] of sc.steps) fade(rows[ri].toks.slice(i, j + 1).map((o) => o.el), at, ri ? 8 : 6);
  // страховка: знак, которому не досталось шага, появляется вместе с последним шагом своей строки, а не виден с самого начала
  rows.forEach((r, ri) => {
    const lost = r.toks.filter((o, k) => !seen.has(ri + ':' + k)).map((o) => o.el);
    const last = Math.max(0, ...sc.steps.filter((st) => st[0] === ri).map((st) => st[3]));
    if (lost.length) fade(lost, last, 8);
  });
  fade([title], 4.9); fade([sub], 5.2);
}
function splashStart() {
  const go = () => { try { splashRun(); } catch (e) { /* без примера заставка всё равно работает */ } };
  // ширины знаков меряются после загрузки шрифта (он встроен — это доли секунды); не дольше 800 мс
  if (document.fonts && document.fonts.load) {
    Promise.race([document.fonts.load('600 50px "Lora B"'), new Promise((r) => setTimeout(r, 800))]).then(go, go);
  } else go();
}
let splashGone = false;
const splashWaiters = [];
const afterSplash = (fn) => { if (splashGone) fn(); else splashWaiters.push(fn); };
function splashHide() {
  const el = document.getElementById('splash');
  const loaded = new Promise((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', r, { once: true })));
  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  const icon = new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = 'icon-192.png'; }); // значок — в кэш браузера
  const minTime = new Promise((r) => setTimeout(r, Math.max(0, SPLASH_MS - performance.now())));
  const finish = () => {
    if (splashGone) return;
    splashGone = true;
    store.set('splashDay', dayKey()); // заставка дня показана: закрыли приложение раньше — не считается
    if (el) {
      el.classList.add('loaded');
      const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => { el.classList.add('done'); setTimeout(() => el.remove(), reduce ? 0 : 500); }, reduce ? 0 : 200);
    }
    splashWaiters.splice(0).forEach((fn) => fn());
  };
  Promise.all([loaded, fonts, icon, minTime]).then(finish, finish);
  // пропуск: когда всё загрузилось и прошло 5 секунд, внизу появляется «Коснитесь, чтобы начать»; до этого касание ничего не делает.
  // Сегодня заставка уже была — надпись и касание сразу (приложение под ней готово: всё, что нужно, — в самой странице).
  const again = store.get('splashDay', '') === dayKey();
  let canTap = false;
  const tap = () => { if (canTap) finish(); };
  if (el) {
    el.addEventListener('click', tap);
    document.addEventListener('keydown', (e) => { if (!splashGone && (e.key === 'Enter' || e.key === ' ')) tap(); });
    const allow = () => { if (splashGone) return; canTap = true; el.classList.add('tap'); };
    if (again) allow();
    else Promise.all([loaded, fonts, icon, new Promise((r) => setTimeout(r, Math.max(0, SPLASH_TAP_MS - performance.now())))]).then(allow);
  }
  setTimeout(finish, 15000); // что бы ни случилось, заставка не останется навсегда
}
