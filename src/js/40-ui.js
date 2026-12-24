// ===================== Экраны =====================
// Два раздела: «Программа» (сегодня, настройки, темы по уровням → тренировка) и «Микс» (настройка → N заданий → итог).
// Кнопка «Формулы» — всегда в шапке; кнопка «Ученик» — имя, отправить и вставить код, ученики, облако, тема, копии; «Настройки» — языки и установка.
// Все фразы — в словарях (04-words-shared.js, 05-words.js): U — на языке интерфейса, T, taskQ, taskX — на языке заданий (34-lang.js).
const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const UI = { tab: 'prog', view: null, topic: null, task: null, answered: null, shownAt: 0, recent: [], sheet: null, mixRes: null, sharing: false, linking: false, sample: {} };

const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// Короткая анимация уже нарисованного: ничего не ждёт и нажатиям не мешает. При «уменьшении движения» — ничего.
function anim(el, frames, ms) { if (el && el.animate && !calm()) el.animate(frames, { duration: ms || 160, easing: 'cubic-bezier(.2,.7,.3,1)' }); }
const RISE = [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }];
const enter = () => anim($('#app'), [{ opacity: 0.35 }, { opacity: 1 }]); // новый экран
let toastTm = 0;
function toast(text, ms) {
  const el = $('#toast');
  el.textContent = text; el.hidden = false;
  anim(el, [{ opacity: 0 }, { opacity: 1 }]);
  clearTimeout(toastTm);
  toastTm = setTimeout(() => { el.hidden = true; }, ms || 2600);
}
const tasksWord = (n) => U('tasksN', { n });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const dayRu = (k) => { const [, m, d] = k.split('-').map(Number); return d + ' ' + MONTHS[m - 1]; }; // для отчёта
const dayText = (k) => { const [y, m, d] = k.split('-').map(Number); return LANG.ui === 'ru' ? dayRu(k) : dateText(new Date(y, m - 1, d), { day: 'numeric', month: 'long' }); };
// почему сделана копия: в хранилище — по-русски, как в прежних версиях, на экране — на языке интерфейса
const WHY = { 'копия за день': 'whyDay', 'перед загрузкой кода': 'whyCode', 'перед подключением облака': 'whyCloud', 'перед возвратом копии': 'whyBack' };

const optsFor = (p, f) => Object.assign({ f: f || ['s', 'd', 'q'] }, p.cfg);
const formulaHtml = (F) => render(F.l) + OP('=') + render(F.r);

// пример задания для списка тем (одинаковый при каждом открытии)
function sampleOf(t) {
  const k = t.id + LANG.task;
  if (UI.sample[k] !== undefined) return UI.sample[k];
  const keep = RND;
  let h = '';
  try {
    seedRnd(1000 + t.id * 7);
    const task = genTask(t.id, { f: ['s', 'd', 'q'], two: true, frac: false, roots: true }, null);
    h = taskX(task.x || task.opts[0].h);
  } catch (e) { h = ''; }
  RND = keep;
  return (UI.sample[k] = h);
}
const dots = (n, big) => '<span class="dots' + (big ? ' big' : '') + '" aria-label="' + U('dotsAria', { n }) + '">' + Array.from({ length: MASTER_N }, (_, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</span>';

// ---------- шапка и вкладки ----------
function setBar() {
  drawName();
  const root = !UI.view;
  document.documentElement.classList.toggle('isroot', root && !!me());
  document.documentElement.classList.toggle('notab', !root || !me());
  $('#abBack').hidden = root;
  $('#tMe').hidden = !root || !me();
  $('#tF').hidden = !me();
  let title = appShort(LANG.ui);
  if (me()) {
    if (UI.view === 'topic') title = topicName(UI.topic);
    else if (UI.view === 'mixrun') title = U('tabMix');
    else if (UI.view === 'mixres') title = U('mixResTitle');
    else title = U(UI.tab === 'mix' ? 'tabMix' : 'tabProg');
  }
  $('#abTitle').textContent = title;
  $('#tF').textContent = U('formulas');
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.tab));
}
function show() {
  UI.day = dayKey();
  setBar();
  const p = me();
  const app = $('#app');
  document.documentElement.classList.toggle('train', !!p && (UI.view === 'topic' || UI.view === 'mixrun'));
  if (!p) app.innerHTML = viewStart();
  else if (UI.view === 'topic' || UI.view === 'mixrun') app.innerHTML = viewTrain();
  else if (UI.view === 'mixres') app.innerHTML = viewMixRes();
  else app.innerHTML = UI.tab === 'mix' ? viewMix() : viewProg();
  fitTitle(); // ещё раз: класс train, от которого зависит размер, уже стоит
  fitTask();
  if (UI.view === 'mixres') document.querySelectorAll('.mist .mx, .mist .ans span').forEach((e) => splitSegs(e));
}
// варианты ответа в две (три) колонки, но если хоть один не помещается — в одну (две)
// Перенос длинного выражения — только перед знаком вне скобок (равенство в варианте — только перед «=»): каждый кусок сам не рвётся
function splitSegs(el, eqOnly) {
  if (!el || el.querySelector('.pc')) return;
  let depth = 0, seg = null;
  const out = [];
  for (const n of [...el.childNodes]) {
    if (!seg || (depth === 0 && n.nodeType === 1 && n.classList.contains('o') && (!eqOnly || n.textContent === '='))) { seg = document.createElement('span'); seg.className = 'pc'; out.push(seg); }
    if (!(n.nodeType === 1 && n.classList.contains('fr'))) for (const c of n.textContent) depth += c === '(' ? 1 : c === ')' ? -1 : 0;
    seg.appendChild(n);
  }
  el.append(...out);
}
// Размер подбирается под самое длинное выражение задания: сначала чуть мельче, потом перенос. Всё — до показа, без мигания.
const FIT_X = 21, FIT_OPT = 20; // мельче не делать
function shrinkTo(el, over, min) {
  let s = parseFloat(getComputedStyle(el).fontSize);
  while (over() && s > min) { s = Math.max(min, s - 1); el.style.fontSize = s + 'px'; }
  return !over();
}
// Заголовок целиком: длинное слово («Замаскированные») на узком телефоне — мельче, но не меньше 12 px
function fitTitle() {
  const el = $('#abTitle');
  el.style.fontSize = '';
  shrinkTo(el, () => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 2, 12);
}
function fitTask() {
  const wrap = $('.qcard .mxwrap'), box = $('.ta .opts');
  if (!box || !UI.task) return;
  const opts = [...box.querySelectorAll('.opt')], ovs = opts.map((b) => b.querySelector('.ov'));
  const over = () => {
    const c = getComputedStyle(opts[0]), room = opts[0].clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
    return ovs.some((v) => Math.max(v.scrollWidth, v.getBoundingClientRect().width) > room + 1);
  };
  const base = () => parseFloat(getComputedStyle(box).fontSize);
  const set = (wide, brk) => { box.classList.toggle('wide', wide); box.classList.toggle('brk', brk); $('#app').classList.toggle('wopts', wide); box.style.fontSize = ''; };
  // телефон боком: сначала пробуем две колонки — так все шесть вариантов на экране
  const wide = !!UI.task.wide && !matchMedia('(orientation:landscape) and (max-height:520px)').matches;
  set(wide, false);
  if (!wide && !shrinkTo(box, over, Math.max(FIT_OPT, base() * 0.85))) set(true, false);
  if (!shrinkTo(box, over, FIT_OPT)) { box.style.fontSize = ''; ovs.forEach((v) => splitSegs(v, v.textContent.includes('='))); set(true, true); shrinkTo(box, over, FIT_OPT); }
  // условие — после вариантов: от них зависит ширина его колонки (телефон боком)
  if (wrap) {
    const mx = wrap.firstElementChild, wide1 = () => wrap.scrollWidth > wrap.clientWidth + 1;
    mx.style.fontSize = ''; mx.classList.remove('brk');
    if (!shrinkTo(mx, wide1, Math.max(FIT_X, parseFloat(getComputedStyle(mx).fontSize) * 0.72))) {
      mx.style.fontSize = ''; splitSegs(mx); mx.classList.add('brk'); shrinkTo(mx, wide1, FIT_X);
    }
  }
}
// приложение не закрывали, а день сменился: «Сегодня» — уже за новый день (вызывает boot)
function dayTurn() {
  if (document.visibilityState !== 'visible' || UI.day === dayKey() || !me() || UI.view || UI.tab !== 'prog') return;
  const y = window.scrollY; show(); window.scrollTo(0, y);
}
function go(patch) { Object.assign(UI, patch); show(); window.scrollTo(0, 0); enter(); }

// ---------- первое открытие ----------
function viewStart() {
  return '<div class="start">'
    + '<div class="logo">' + (LANG.ui === 'ru' ? 'Формулы<br>сокращённого умножения' : appName(LANG.ui)) + '</div>'
    + (LANG.ui === 'ru' ? '' : '<p class="lead">' + U('lead') + '</p>') // по-русски — как в версии 8, без пояснения
    + '<div class="card fml" style="text-align:center"><div class="start-f">' + FORMULAS.map((F) => '<div class="mx" style="font-size:22px">' + formulaHtml(F) + '</div>').join('') + '</div></div>'
    + '<div class="card"><h3>' + U('whoName') + '</h3><p>' + U('whoNote') + '</p>'
    + '<div style="margin-top:12px"><input class="text" id="inName" type="text" autocomplete="given-name" maxlength="40" placeholder="' + U('name') + '" enterkeyhint="go"></div>'
    + '<div class="row" style="margin-top:12px"><button type="button" class="btn primary big wide" data-act="start">' + U('start') + '</button></div></div>'
    + '<button type="button" class="btn ghost" data-act="paste">' + U('haveCode') + '</button>'
    + '</div>';
}

// ---------- «Программа» ----------
function todayCard(p) {
  const d = p.days[dayKey()] || { n: 0, ok: 0, s: 0, m: [], tp: [] };
  const mins = Math.round(d.s / 60);
  let h = '<section class="card today"><div class="row" style="justify-content:space-between"><h2>' + U('today') + '</h2><span class="small">' + esc(p.name) + ' · ' + dayText(dayKey()) + '</span></div>';
  h += '<div class="stats"><div class="stat"><b>' + d.n + '</b><span>' + U('tasksW', { n: d.n }) + '</span></div>'
    + '<div class="stat"><b>' + (d.n ? pctText(d.ok, d.n) : '—') + '</b><span>' + U('statRight') + '</span></div>'
    + '<div class="stat"><b>' + mins + '</b><span>' + U('statMin') + '</span></div></div>';
  if (d.m.length) h += '<div><span class="pill g">' + U('masteredToday') + '</span> ' + d.m.map((id) => esc(topicName(id))).join(', ') + '</div>';
  h += '<button type="button" class="btn primary wide" data-act="share">' + U('shareBtn') + '</button></section>';
  return h;
}
function cfgCard(p) {
  const ex = {
    two: A.sq(A.bin(mono(3, { a: 1 }), mono(2, { b: 1 }), -1)),
    frac: A.sq(A.bin(mono(Q(1, 2), { x: 1 }), pconst(4), 1)),
    roots: A.mul(A.bin(prad(7), pconst(2), -1), A.bin(prad(7), pconst(2), 1)),
  };
  const row = (k, name) => '<button type="button" class="chk" data-cfg="' + k + '" aria-pressed="' + !!p.cfg[k] + '"><span class="bxc"></span><span class="nm"><b>' + name + '</b><span class="mxs">' + render(ex[k]) + '</span></span></button>';
  return '<section class="card"><h3>' + U('cfgTitle') + '</h3><p>' + U('cfgNote') + '</p><div class="chks">'
    + row('two', U('cfgTwo')) + row('frac', U('cfgFrac')) + row('roots', U('cfgRoots')) + '</div></section>';
}
function viewProg() {
  const p = me(), o = optsFor(p);
  let h = todayCard(p) + cfgCard(p);
  for (const L of LEVELS) {
    const ts = TOPICS.filter((t) => t.lv === L.lv);
    const done = ts.filter((t) => isMastered(p, t.id)).length;
    h += '<div class="lvhead"><h2>' + levelName(L.lv) + ' <span class="pill ' + (done === ts.length ? 'g' : 'b') + '">' + U('ofN', { a: done, b: ts.length }) + '</span></h2><p>' + U('ls' + L.lv) + '</p></div><div class="topics">';
    for (const t of ts) {
      const on = topicOn(t, o), r = p.topics[t.id] || { n: 0, ok: 0, st: 0, m: 0 };
      const cnt = r.n ? '<span>' + U('ofN', { a: r.ok, b: r.n }) + '</span>' : '';
      const pr = !on ? '<span class="small">' + U('needRoots') + '</span>' : (r.m ? '<span class="pill g">' + U('mastered') + '</span>' : dots(r.st)) + cnt;
      const smp = sampleOf(t);
      h += '<button type="button" class="trow' + (on ? '' : ' off') + (r.m ? ' done' : '') + '" data-topic="' + t.id + '"' + (on ? '' : ' aria-disabled="true"') + '>'
        + '<span class="nm"><b>' + esc(topicName(t.id)) + '</b><span>' + esc(topicSub(t.id)) + '</span>' + (smp ? '<span class="mxs" lang="' + taskLang() + '">' + smp + '</span>' : '') + '</span>'
        + '<span class="pr">' + pr + '</span></button>';
    }
    h += '</div>';
  }
  h += '<p class="small" style="text-align:center;margin:6px 0 0">' + U('masterRule') + '</p>';
  return h;
}

// ---------- тренировка (тема и микс) ----------
function newTask() {
  const p = me();
  let id = UI.topic;
  if (UI.view === 'mixrun') {
    const pool = mixPool(p, p.run);
    if (!pool.length) { p.run = null; saveDb(); go({ view: null, tab: 'mix' }); return; }
    const choice = pool.filter((t) => t.id !== p.run.last);
    id = (choice.length ? pick(choice) : pick(pool)).id;
    p.run.last = id; saveDb();
  }
  const o = optsFor(p, UI.view === 'mixrun' ? p.run.f : null);
  UI.task = genTask(id, o, UI.recent);
  UI.recent.push(UI.task.key); if (UI.recent.length > 12) UI.recent.shift();
  UI.answered = null; UI.shownAt = Date.now();
}
function viewTrain() {
  const p = me(), t = UI.task, mix = UI.view === 'mixrun';
  const topic = TOPIC[t.topic];
  // два блока: условие (.tq) и ответы (.ta) — телефон боком показывает их рядом; порядок в разметке — порядок чтения
  let h = '<div class="tq">';
  if (mix) {
    const run = p.run;
    const i = Math.min(run.i + (UI.answered ? 0 : 1), run.n);
    // «ОГЭ» уже есть в названии уровня — у темы 11 здесь его не повторяем
    h += '<div class="tmeta mixm"><span>' + U('taskOf', { i, n: run.n }) + '</span><span>' + esc(levelName(topic.lv)) + ' · ' + esc(topicName(topic.id).replace(/ · ОГЭ$/, '')) + '</span></div><div class="bar"><i style="width:' + pct(run.i, run.n) + '%"></i></div>';
  } else {
    const r = p.topics[t.topic] || { st: 0, m: 0 };
    h += '<div class="tmeta"><span>' + esc(levelName(topic.lv)) + '</span>' + (r.m ? '<span class="pill g">' + U('masteredRow', { n: r.st }) + '</span>' : dots(Math.min(r.st, MASTER_N), true)) + '</div>';
  }
  h += '<section class="card qcard" lang="' + taskLang() + '"><div class="qtext">' + esc(taskQ(t.q, t.x2)) + '</div>'
    + (t.x ? '<div class="mxwrap"><div class="mx">' + taskX(t.x) + '</div></div>' : '')
    + (t.x2 ? '<div class="qx2">' + taskX2(t.x2) + '</div>' : '') + '</section></div>';
  h += '<div class="ta"><div class="opts' + (t.wide ? ' wide' : '') + '" lang="' + taskLang() + '">' + t.opts.map((x, i) => {
    let cls = 'opt';
    if (UI.answered) { if (x.ok) cls += ' right'; else if (UI.answered.i === i) cls += ' wrong'; }
    return '<button type="button" class="' + cls + '" data-opt="' + i + '"' + (UI.answered ? ' disabled' : '') + '><span class="k">' + (i + 1) + '</span><span class="ov">' + taskX(x.h) + '</span></button>';
  }).join('') + '</div>';
  if (UI.answered) {
    const a = UI.answered;
    if (a.mastered) h += '<div class="fb star">' + U('fbStar') + '</div>';
    else if (a.ok) h += '<div class="fb ok">' + sentences('<b>' + U('fbOk') + '</b>', !mix && !a.wasMastered && U('fbRow', { n: Math.min(a.st, MASTER_N) })) + '</div>';
    else h += '<div class="fb no">' + sentences(U('fbNo'), !mix && !a.wasMastered && a.prevSt && U('fbAgain')) + '</div>';
    h += '<div class="next">';
    if (mix) h += '<button type="button" class="btn primary big wide" data-act="next" id="bNext">' + U(mixDone(p.run) ? 'result' : 'next') + '</button>';
    else if (a.mastered) {
      const nx = nextTopic(UI.topic);
      if (nx) h += '<button type="button" class="btn primary big wide" data-act="goto" data-id="' + nx.id + '" id="bNext">' + U('nextTopic', { t: esc(topicName(nx.id)) }) + '</button>';
      h += '<button type="button" class="btn big wide" data-act="next"' + (nx ? '' : ' id="bNext"') + '>' + U('more') + '</button>';
      if (!nx) h += '<button type="button" class="btn ghost wide" data-act="back">' + U('toProg') + '</button>';
    } else h += '<button type="button" class="btn primary big wide" data-act="next" id="bNext">' + U('next') + '</button>';
    h += '</div>';
  }
  return h + '</div>';
}
// следующая неосвоенная тема по порядку программы (сначала после текущей, потом с начала)
function nextTopic(id) {
  const p = me(), o = optsFor(p);
  const i = TOPICS.findIndex((t) => t.id === id);
  const order = TOPICS.slice(i + 1).concat(TOPICS.slice(0, i));
  return order.find((t) => topicOn(t, o) && !isMastered(p, t.id)) || null;
}
function answer(i) {
  if (UI.answered || !UI.task) return;
  const p = me(), t = UI.task, x = t.opts[i];
  const secs = (Date.now() - UI.shownAt) / 1000;
  const before = p.topics[t.topic] || { st: 0, m: 0 };
  const prevSt = before.st, wasMastered = !!before.m;
  const res = recordAnswer(p, t.topic, x.ok, secs);
  if (UI.view === 'mixrun' && p.run) {
    p.run.i++;
    if (x.ok) p.run.ok++;
    else p.run.wrong.push({ q: t.q, x: t.x, x2: t.x2 || '', your: x.h, right: t.opts.find((y) => y.ok).h, topic: t.topic });
    saveDb();
  }
  TAP.answer = performance.now();
  UI.answered = { i, ok: x.ok, mastered: res.mastered && UI.view === 'topic', st: p.topics[t.topic].st, prevSt, wasMastered };
  show();
  const nb = $('#bNext'); if (nb) nb.focus({ preventScroll: true });
  // результат мягко появляется, новая точка серии заполняется, полоса микса доезжает
  document.querySelectorAll('.ta .fb, .ta .next').forEach((el) => anim(el, RISE));
  document.querySelectorAll('.opt.right, .opt.wrong').forEach((el) => anim(el, [{ opacity: 0.5 }, { opacity: 1 }]));
  if (x.ok) anim([...document.querySelectorAll('.tmeta .dots i.on')].pop(), [{ transform: 'scale(.3)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'none' }], 200);
  const run = UI.view === 'mixrun' && p.run;
  if (run) anim($('.bar>i'), [{ transform: 'scaleX(' + (run.i - 1) / run.i + ')' }, { transform: 'none' }], 200);
  // «Дальше» — на экране целиком: прокрутить ровно настолько, сколько не хватает (отступ — scroll-margin у .next)
  const nx = $('.next'); if (nx) nx.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
}
function nextStep() {
  const p = me();
  if (UI.view === 'mixrun') {
    if (!p.run || mixDone(p.run)) { finishMix(); return; }
  }
  newTask(); go();
}

// ---------- «Микс» ----------
// Все ответы даны, итог ещё не открыт. До версии 7 «Продолжить» здесь давало лишнее задание: решено 6 из 5 — такой микс тоже закончен.
const mixDone = (run) => !!run && run.i >= run.n;
function mixPool(p, cfg) {
  const o = optsFor(p, cfg.f);
  return TOPICS.filter((t) => cfg.lv.includes(t.lv) && topicOn(t, o));
}
function viewMix() {
  const p = me(), m = p.mix;
  let h = '';
  if (p.run) {
    h += '<section class="card"><h2>' + U('runTitle') + '</h2><p>' + U('runText', { a: p.run.i, b: Math.max(p.run.n, p.run.i), c: p.run.ok }) + '</p>'
      + '<div class="next" style="margin-top:12px"><button type="button" class="btn primary big wide" data-act="mixgo">' + U('cont') + '</button>'
      + '<button type="button" class="btn ghost wide danger" data-act="mixdrop">' + U('mixDrop') + '</button></div></section>';
  }
  const chk = (attr, val, on, title, sub) => '<button type="button" class="chk" data-' + attr + '="' + val + '" aria-pressed="' + on + '"><span class="bxc"></span><span class="nm"><b>' + title + '</b>' + sub + '</span></button>';
  h += '<section class="card"><h3>' + U('formulas') + '</h3><div class="chks">'
    + FORMULAS.map((F) => chk('mf', F.f, m.f.includes(F.f), formulaName(F.f), '<span class="mxs">' + formulaHtml(F) + '</span>')).join('') + '</div></section>';
  h += '<section class="card"><h3>' + U('levels') + '</h3><div class="chks">'
    + LEVELS.map((L) => chk('ml', L.lv, m.lv.includes(L.lv), levelName(L.lv), '<span>' + U('ls' + L.lv) + '</span>')).join('') + '</div></section>';
  h += '<section class="card"><h3>' + U('howMany') + '</h3><div class="stepper"><button type="button" class="btn" data-act="mixn" data-d="-5" aria-label="' + U('less') + '"' + (m.n <= 5 ? ' disabled' : '') + '>−</button><output>' + m.n + '</output><button type="button" class="btn" data-act="mixn" data-d="5" aria-label="' + U('moreN') + '"' + (m.n >= 100 ? ' disabled' : '') + '>+</button></div></section>';
  const pool = mixPool(p, m);
  if (!pool.length) h += '<div class="warn">' + U(!m.f.length || !m.lv.length ? 'pickBoth' : 'pickMore') + '</div>';
  else h += '<p class="small" style="margin:0 4px">' + U('mixTopics', { n: pool.length }) + '</p>';
  // «Начать» закреплена над нижней панелью; есть незаконченный микс — на виду «Продолжить», а эта — на своём месте
  h += '<div' + (p.run ? '' : ' class="dock"') + '><button type="button" class="btn primary big wide" data-act="mixstart"' + (pool.length ? '' : ' disabled') + '>' + U(p.run ? 'mixNew' : 'start') + '</button></div>';
  if (p.mixes.length) {
    h += '<section class="card"><h3>' + U('past') + '</h3><div class="mixlist">' + p.mixes.slice().reverse().map((x) => '<div><span>' + dayText(dayFromNum(x.d)) + ' · ' + tasksWord(x.n) + '</span><b>' + U('ofN', { a: x.ok, b: x.n }) + '</b></div>').join('') + '</div></section>';
  }
  return h;
}
function startMix() {
  const p = me();
  p.run = { n: p.mix.n, i: 0, ok: 0, f: p.mix.f.slice(), lv: p.mix.lv.slice(), wrong: [], last: 0 };
  saveDb();
  UI.view = 'mixrun'; newTask(); go();
}
function finishMix() {
  const p = me(), run = p.run;
  if (!run) { go({ view: null, tab: 'mix' }); return; }
  if (run.i > 0) { const x = { d: dayNum(dayKey()), n: run.i, ok: run.ok, f: run.f, lv: run.lv }; p.mixes.push(x); p.mixes = p.mixes.slice(-12); cloudMix(p, x); }
  p.run = null; saveDb();
  if (p.cloud) cloudSync(p);
  go({ view: 'mixres', mixRes: run, task: null });
}
function viewMixRes() {
  const r = UI.mixRes;
  let h = '<section class="card" style="text-align:center"><div class="score">' + U('ofN', { a: r.ok, b: r.i }) + '</div><p style="text-align:center">' + (r.i ? U('pctRight', { p: pctText(r.ok, r.i) }) : U('noAnswers')) + (r.i < r.n ? ' · ' + U('solvedOf', { a: r.i, b: r.n }) : '') + '</p></section>';
  if (r.wrong.length) {
    h += '<h2 style="margin:6px 2px 0">' + U('mistakes') + '</h2><div class="mist">' + r.wrong.map((w) => '<section class="card"><div class="q">' + esc(topicName(w.topic)) + ' · <span lang="' + taskLang() + '">' + esc(taskQ(w.q, w.x2)) + '</span></div>'
      + (w.x ? '<div class="mxwrap"><div class="mx" lang="' + taskLang() + '">' + taskX(w.x) + '</div></div>' : '') + (w.x2 ? '<div class="qx2" style="text-align:left" lang="' + taskLang() + '">' + taskX2(w.x2) + '</div>' : '')
      + '<div class="ans"><small>' + U('yourAns') + '</small><span class="w">' + taskX(w.your) + '</span></div><div class="ans"><small>' + U('rightAns') + '</small><span class="r">' + taskX(w.right) + '</span></div></section>').join('') + '</div>';
  } else if (r.i) h += '<div class="fb ok"><b>' + U('clean') + '</b></div>';
  h += '<div class="next"><button type="button" class="btn primary big wide" data-act="mixstart">' + U('mixMore') + '</button><button type="button" class="btn wide" data-act="back">' + U('mixSet') + '</button></div>';
  return h;
}

// ---------- окна ----------
function openSheet(kind, data) {
  const opened = !UI.sheet; // окно поверх окна только меняет содержимое
  UI.sheet = { kind, data: data || {} };
  $('#veil').hidden = false;
  const root = document.documentElement;
  if (!root.classList.contains('lock')) root.style.setProperty('--sbw', window.innerWidth - root.clientWidth + 'px');
  root.classList.add('lock');
  const el = $('#sheet');
  el.hidden = false;
  drawSheet();
  el.scrollTop = 0;
  if (!opened) return;
  anim($('#veil'), [{ opacity: 0 }, { opacity: 1 }]);
  if (kind !== 'paste' && !setupFull(UI.sheet)) anim(el, [{ transform: 'translate(-50%,100%)' }, { transform: 'translate(-50%,0)' }], 200); // в «Вставить код» сразу поле ввода: под клавиатурой окно не двигаем
}
// Окно закрывается сразу, а уезжает его снимок: он без номеров и кнопок для программы, нажатия проходят сквозь него
function sheetGhost() {
  const el = $('#sheet'), veil = $('#veil');
  if (el.hidden || calm() || !el.animate) return;
  for (const [src, to] of [[veil, { opacity: 0 }], [el, { transform: 'translate(-50%,100%)' }]]) {
    const g = src.cloneNode(true), y = src.scrollTop;
    [g, ...g.querySelectorAll('[id]')].forEach((x) => x.removeAttribute('id'));
    g.inert = true; g.setAttribute('aria-hidden', 'true'); g.classList.add('sheet-out');
    document.body.appendChild(g); g.scrollTop = y;
    g.animate([{}, to], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => g.remove(), 160);
  }
}
function closeSheet() { UI.sheet = null; document.documentElement.classList.remove('lock'); sheetGhost(); $('#veil').hidden = true; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
function drawSheet() {
  const el = $('#sheet');
  el.innerHTML = sheetHtml();
  el.classList.toggle('full', setupFull(UI.sheet)); // первый запуск — на весь экран
  const h = el.querySelector('h1, h2');
  el.setAttribute('aria-label', h ? h.textContent : appName(LANG.ui));
}
function refreshSheet() { if (UI.sheet) drawSheet(); }
const sheetHead = (title) => '<div class="sh-head"><h2>' + title + '</h2><button type="button" class="sh-x" data-act="close" aria-label="' + U('closeX') + '">✕</button></div>';
function sheetHtml() {
  const s = UI.sheet, p = me();
  if (SETUP.includes(s.kind)) return setupHtml(s);
  if (s.kind === 'formulas') {
    return sheetHead(U('formulas')) + '<div class="fmls">' + FORMULAS.map((F) => '<div class="fml"><span class="label">' + formulaName(F.f) + '</span><div class="mxwrap"><div class="mx">' + formulaHtml(F) + '</div></div></div>').join('') + '</div>';
  }
  if (s.kind === 'me') {
    const t = totals(p);
    const theme = store.get('theme', 'auto');
    let h = sheetHead(esc(p.name));
    h += '<div class="card"><div class="stats"><div class="stat"><b>' + t.n + '</b><span>' + U('total') + '</span></div><div class="stat"><b>' + (t.n ? pctText(t.ok, t.n) : '—') + '</b><span>' + U('statRight') + '</span></div><div class="stat"><b>' + t.m + '</b><span>' + U('topicsDone', { n: TOPICS.length }) + '</span></div></div></div>';
    // подключённым к облаку код нужен редко — он внизу окна, под заголовком «Запасной код»
    const codeCard = (title, text, main) => '<div class="card"' + (main ? '' : ' id="spare"') + '><h3>' + title + '</h3><p>' + text + '</p>'
      + '<div class="next" style="margin-top:12px"><button type="button" class="btn' + main + ' wide" data-act="share">' + U('share') + '</button><button type="button" class="btn wide" data-act="paste">' + U('paste') + '</button></div></div>';
    if (!p.cloud) h += codeCard(U('progress'), U('codeNote'), ' primary');
    h += cloudCard(p, s.data);
    const list = profileList();
    h += '<div class="card"><h3>' + U('students') + '</h3><div class="plist" style="margin-top:10px">' + list.map((x) => '<button type="button" class="btn wide" data-act="switch" data-id="' + x.id + '"><span>' + esc(x.name) + '</span>' + (x.id === p.id ? '<span class="pill g">' + U('now') + '</span>' : '<span class="small">' + tasksWord(totals(x).n) + '</span>') + '</button>').join('') + '</div>'
      + (s.data.add ? '<div class="row" style="margin-top:10px"><input class="text" id="inNew" type="text" maxlength="40" placeholder="' + U('studentName') + '" style="flex:1"><button type="button" class="btn primary" data-act="addok">' + U('add') + '</button></div>'
        : s.data.rename ? '<div class="row" style="margin-top:10px"><input class="text" id="inRen" type="text" maxlength="40" value="' + esc(p.name) + '" style="flex:1"><button type="button" class="btn primary" data-act="renok">' + U('save') + '</button></div>'
          : '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-act="add">' + U('addStudent') + '</button><button type="button" class="btn ghost" data-act="rename">' + U('rename') + '</button></div>') + '</div>';
    h += '<div class="card"><h3>' + U('theme') + '</h3><div class="seg" style="margin-top:10px" role="group">' + [['auto', U('themeAuto')], ['light', U('themeLight')], ['dark', U('themeDark')]].map(([k, n]) => '<button type="button" data-theme-set="' + k + '" aria-pressed="' + (theme === k) + '">' + n + '</button>').join('') + '</div></div>';
    const bak = store.get('bak', []);
    h += '<div class="card"><h3>' + U('copies') + '</h3><p>' + U('copiesNote') + '</p>'
      + (bak.length ? '<div class="plist" style="margin-top:10px">' + bak.slice().reverse().map((b, i) => '<button type="button" class="btn wide" data-act="restore" data-i="' + (bak.length - 1 - i) + '"><span>' + whenText(b.at) + '</span><span class="small">' + esc(WHY[b.why] ? U(WHY[b.why]) : b.why) + '</span></button>').join('') + '</div>' : '<p>' + U('noCopies') + '</p>') + '</div>';
    if (p.cloud) h += codeCard(U('codeSpare'), U('codeNoteCloud'), '');
    h += '<p class="small" style="text-align:center">' + U('version', { n: esc(VERSION) }) + ' · <button type="button" class="btn ghost" data-act="upd" style="min-height:44px;font-size:14px">' + U('checkUpd') + '</button></p>';
    return h;
  }
  if (s.kind === 'paste') {
    let h = sheetHead(U('paste')) + '<p class="small" style="margin:0">' + U('pasteNote') + '</p>'
      + '<textarea class="text" id="inCode" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="' + CODE_PREFIX + '…">' + esc(s.data.text || '') + '</textarea>'
      + '<button type="button" class="btn primary wide" data-act="readcode">' + U('readCode') + '</button>';
    if (s.data.err) h += '<div class="fb no">' + esc(s.data.err) + '</div>';
    const c = s.data.prof;
    if (c) {
      const ct = totals(c), stat = (x) => U('codeStat', { tasks: tasksWord(x.n), ok: x.ok, n: x.m });
      const same = Object.values(DB.profiles).find((x) => x.name.toLowerCase() === c.name.toLowerCase());
      const last = Object.keys(c.days).sort().pop();
      h += '<div class="card"><h3>' + U('inCode', { name: esc(c.name) }) + '</h3><p>' + sentences(stat(ct), last && U('codeLast', { d: dayText(last) })) + '</p></div>';
      if (same) {
        h += '<div class="card"><h3>' + U('onDevice', { name: esc(same.name) }) + '</h3><p>' + sentences(stat(totals(same)), U('mergeNote')) + '</p></div>'
          + '<button type="button" class="btn primary big wide" data-act="merge" data-id="' + same.id + '">' + U('mergeWith', { name: esc(same.name) }) + '</button>';
      } else {
        h += '<button type="button" class="btn primary big wide" data-act="addcode">' + U('addFrom', { name: esc(c.name) }) + '</button>';
        if (p) h += '<button type="button" class="btn wide" data-act="merge" data-id="' + p.id + '">' + U('mergeCur', { name: esc(p.name) }) + '</button>';
      }
    }
    return h;
  }
  if (s.kind === 'copy') {
    return sheetHead(U('share')) + '<p class="small" style="margin:0">' + U('copyNote') + '</p><textarea class="text" id="outCode" readonly>' + esc(s.data.text) + '</textarea><button type="button" class="btn primary wide" data-act="copy">' + U('copy') + '</button>';
  }
  return '';
}

// ---------- облако ----------
function cloudCard(p, data) {
  const c = p.cloud;
  let h = '<div class="card" id="cloud"><h3>' + U('cloud') + (c ? ' <span class="pill ' + (c.err ? 'b' : 'g') + '">' + U(c.err ? 'cloudBad' : 'cloudOn') + '</span>' : '') + '</h3>';
  if (data.cloud) {
    h += '<p>' + U('cloudAsk') + '</p>'
      + '<div class="row" style="margin-top:10px"><input class="text" id="inCloud" type="text" maxlength="40" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="ABCD-2345" value="' + esc(data.text || '') + '"' + (UI.linking ? ' disabled' : '') + ' style="flex:1">'
      + '<button type="button" class="btn primary" data-act="cloudok"' + (UI.linking ? ' disabled' : '') + '>' + U(UI.linking ? 'checking' : 'connect') + '</button></div>'
      + (data.err ? '<div class="fb no" style="margin-top:10px">' + esc(data.err) + '</div>' : '');
  } else if (c) {
    h += '<p>' + sentences(c.at ? U('savedAt', { d: whenText(c.at) }) : U('notSaved'), c.dirty && !c.err && U('autoSend'), U('sameCode')) + '</p>'
      + (c.err ? '<div class="warn" style="margin-top:10px">' + esc(cloudErr(c.err)) + '</div>' : '')
      + (data.showCode ? '<p style="margin-top:10px">' + U('myCode') + ' <b id="myCode">' + showCloudCode(c.code) + '</b></p>' : '')
      + '<div class="next" style="margin-top:12px"><button type="button" class="btn wide" data-act="cloudnow">' + U('saveNow') + '</button></div>'
      + '<div class="row" style="margin-top:8px;gap:0 10px">' + (data.showCode ? '' : '<button type="button" class="btn ghost" data-act="cloudshow">' + U('showCode') + '</button>')
      + '<button type="button" class="btn ghost" data-act="cloudin">' + U('otherCode') + '</button><button type="button" class="btn ghost danger" data-act="cloudoff">' + U('disconnect') + '</button></div>';
  } else {
    h += '<p>' + U('cloudWhy') + '</p>'
      + '<div class="next" style="margin-top:12px"><button type="button" class="btn wide" data-act="cloudin">' + U('enterCode') + '</button></div>';
  }
  return h + '</div>';
}
// окно «Ученик» открыто, и в нём ничего не вводят
const meSheetIdle = () => !!UI.sheet && UI.sheet.kind === 'me' && !UI.sheet.data.add && !UI.sheet.data.rename && !UI.sheet.data.cloud;
// пришёл ответ облака: обновить то, что на экране, но задание под пальцами не трогать
cloudShown = (changed) => {
  if (meSheetIdle()) refreshSheet();
  if (changed && me() && !UI.view) { const y = window.scrollY; show(); window.scrollTo(0, y); }
};
async function cloudConnect() {
  const p = me(), data = UI.sheet.data;
  if (UI.linking) return;
  data.text = $('#inCloud').value; data.err = '';
  UI.linking = true; refreshSheet();
  let err = '';
  try { err = await cloudLink(p, data.text); } finally { UI.linking = false; }
  const here = UI.sheet && UI.sheet.data === data; // окно могли закрыть, пока шёл запрос
  if (err) { if (here) { data.err = err; refreshSheet(); } else toast(err, 5000); return; }
  if (here) { UI.sheet.data = {}; refreshSheet(); }
  if (me() === p) cloudShown(true);
  toast(U('cloudDone'), 3500);
}

// ---------- отправить прогресс ----------
// Отчёт читает репетитор: он всегда по-русски, при любых языках ученика
function reportText(p) {
  const k = dayKey(), d = p.days[k];
  const t = totals(p);
  const lines = [APP.name + ' — ' + p.name], tasks = (n) => RU('tasksN', { n });
  if (d && d.n) {
    lines.push('Сегодня, ' + dayRu(k) + ': ' + tasks(d.n) + ', верно ' + d.ok + ' (' + pct(d.ok, d.n) + '%), ' + Math.round(d.s / 60) + ' мин.');
    if (d.tp.length) lines.push('Темы: ' + d.tp.map((id) => topicRu(id) + (d.m.includes(id) ? ' (освоена)' : '')).join('; ') + '.');
  } else {
    const last = Object.keys(p.days).filter((x) => p.days[x].n).sort().pop();
    lines.push('Сегодня заданий не было' + (last ? '; последнее занятие — ' + dayRu(last) : '') + '.');
  }
  lines.push('Всего освоено тем: ' + t.m + ' из ' + TOPICS.length + '.');
  lines.push('', 'Код прогресса (вставить в приложении: кнопка «Ученик» → «Вставить код»):', packProfile(p));
  return lines.join('\n');
}
async function shareProgress() {
  const text = reportText(me());
  if (navigator.share) {
    UI.sharing = true; // пока открыто «Поделиться», обновление не включаем
    try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } finally { UI.sharing = false; }
  }
  openSheet('copy', { text });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    let ta = $('#outCode');
    if (!ta) { ta = document.createElement('textarea'); ta.className = 'text'; ta.value = text; $('#sheet').appendChild(ta); setTimeout(() => ta.remove(), 0); } // ссылка на приложение
    if (ta) { ta.focus(); ta.select(); try { return document.execCommand('copy'); } catch (e2) { return false; } }
    return false;
  }
}

// ---------- события ----------
// Второе касание того же места сразу после первого: экран уже сменился, и под пальцем другая кнопка (ответ → «Дальше», «Дальше» → вариант).
// Такое касание пропускаем. Касание в другом месте работает сразу. С клавиатуры «Дальше» ждёт столько же после ответа.
const ECHO_MS = 350, ECHO_PX = 48;
const TAP = { t: -1e9, x: 0, y: 0, answer: -1e9 };
function tapEcho(e, b) {
  const next = UI.answered && !UI.sheet && !!b.closest('.next');
  if (e.detail === 0) return next && e.timeStamp - TAP.answer < ECHO_MS;
  if ((next || b.dataset.opt !== undefined) && e.timeStamp - TAP.t < ECHO_MS && Math.hypot(e.clientX - TAP.x, e.clientY - TAP.y) < ECHO_PX) return true;
  TAP.t = e.timeStamp; TAP.x = e.clientX; TAP.y = e.clientY;
  return false;
}
function onClick(e) {
  const b = e.target.closest('button, [data-act]');
  if (!b || b.disabled || tapEcho(e, b)) return;
  const act = b.dataset.act;
  const p = me();
  if (b.id === 'abBack') {
    if (UI.view === 'mixres') go({ view: null, tab: 'mix', mixRes: null });
    else go({ view: null, task: null, answered: null });
    return;
  }
  if (b.id === 'tF') { openSheet('formulas'); return; }
  if (b.id === 'tSet') { openSheet('settings'); return; }
  if (b.dataset.lang) { pickLang(b.dataset.which, b.dataset.lang); return; }
  if (b.id === 'tMe') { openSheet('me'); return; }
  if (b.dataset.tab) { if (UI.tab !== b.dataset.tab) go({ tab: b.dataset.tab, view: null }); return; }
  if (b.dataset.opt !== undefined) { answer(+b.dataset.opt); return; }
  if (b.dataset.topic) {
    if (b.classList.contains('off')) { toast(U('rootsOff')); return; }
    UI.topic = +b.dataset.topic; UI.view = 'topic'; UI.recent = []; newTask(); go(); return;
  }
  if (b.dataset.cfg) { p.cfg[b.dataset.cfg] = !p.cfg[b.dataset.cfg]; saveDb(); const y = window.scrollY; show(); window.scrollTo(0, y); return; }
  if (b.dataset.mf) { const f = b.dataset.mf; p.mix.f = p.mix.f.includes(f) ? p.mix.f.filter((x) => x !== f) : p.mix.f.concat(f); saveDb(); const y = window.scrollY; show(); window.scrollTo(0, y); return; }
  if (b.dataset.ml) { const l = +b.dataset.ml; p.mix.lv = p.mix.lv.includes(l) ? p.mix.lv.filter((x) => x !== l) : p.mix.lv.concat(l).sort(); saveDb(); const y = window.scrollY; show(); window.scrollTo(0, y); return; }
  if (b.dataset.themeSet) { store.set('theme', b.dataset.themeSet); applyTheme(b.dataset.themeSet); refreshSheet(); return; }
  switch (act) {
    case 'langnext': case 'install': case 'settings': case 'doinstall': case 'copylink': setupAct(act, b); return;
    case 'start': {
      const name = ($('#inName').value || '').trim();
      if (!name) { toast(U('typeName')); $('#inName').focus(); return; }
      addProfile(name); go({ tab: 'prog', view: null }); return;
    }
    case 'next': nextStep(); return;
    case 'goto': UI.topic = +b.dataset.id; UI.recent = []; newTask(); go(); return;
    case 'back': go({ view: null, task: null, answered: null, mixRes: null }); return;
    case 'mixn': p.mix.n = Math.min(100, Math.max(5, p.mix.n + +b.dataset.d)); saveDb(); { const y = window.scrollY; show(); window.scrollTo(0, y); } return;
    case 'mixstart': startMix(); return;
    case 'mixgo': if (mixDone(p.run)) { finishMix(); return; } UI.view = 'mixrun'; newTask(); go(); return;
    case 'mixdrop': finishMix(); return;
    case 'share': shareProgress(); return;
    case 'paste': openSheet('paste'); setTimeout(() => { const t = $('#inCode'); if (t) t.focus(); }, 50); return;
    case 'close': closeSheet(); return;
    case 'copy': copyText(UI.sheet.data.text).then((ok) => toast(U(ok ? 'copied' : 'copyFail'))); return;
    case 'readcode': {
      const text = $('#inCode').value;
      try { UI.sheet.data = { text, prof: unpackCode(text) }; } catch (err) { UI.sheet.data = { text, err: err.message }; }
      refreshSheet(); return;
    }
    case 'addcode': {
      const c = UI.sheet.data.prof;
      if (me()) backup('перед загрузкой кода');
      c.id = newProfile(c.name).id; c.imp = true;
      DB.profiles[c.id] = c; DB.cur = c.id; saveDb();
      closeSheet(); go({ view: null, tab: 'prog' }); toast(U('added', { name: c.name })); return;
    }
    case 'merge': {
      const c = UI.sheet.data.prof, dst = DB.profiles[b.dataset.id];
      backup('перед загрузкой кода');
      mergeProfile(dst, c); cloudPaste(dst, c); DB.cur = dst.id; saveDb();
      if (dst.cloud) cloudSync(dst);
      closeSheet(); go({ view: null, tab: 'prog' }); toast(U('merged')); return;
    }
    case 'switch': if (b.dataset.id !== DB.cur) { DB.cur = b.dataset.id; saveDb(); closeSheet(); go({ view: null, tab: 'prog' }); toast(U('nowIs', { name: me().name })); cloudSync(me()); } return;
    case 'add': UI.sheet.data = { add: true }; refreshSheet(); setTimeout(() => $('#inNew') && $('#inNew').focus(), 30); return;
    case 'addok': { const n = ($('#inNew').value || '').trim(); if (!n) return; addProfile(n); closeSheet(); go({ view: null, tab: 'prog' }); toast(U('added', { name: n })); return; }
    case 'rename': UI.sheet.data = { rename: true }; refreshSheet(); setTimeout(() => $('#inRen') && $('#inRen').focus(), 30); return;
    case 'renok': { const n = ($('#inRen').value || '').trim(); if (!n) return; p.name = n.slice(0, 40); saveDb(); UI.sheet.data = {}; refreshSheet(); show(); return; }
    case 'restore': {
      const bak = store.get('bak', [])[+b.dataset.i];
      if (!bak || !confirm(sentences(U('confirmRestore', { d: dateText(bak.at) }), Object.values(DB.profiles).some((x) => x.cloud) && U('confirmRestoreCloud')))) return;
      backup('перед возвратом копии');
      const was = DB.profiles;
      store.set('db', bak.db); loadDb(); cloudAfterRestore(was); saveDb(); cloudAll('force'); closeSheet(); go({ view: null, tab: 'prog' }); toast(U('restored')); return;
    }
    case 'cloudin': UI.sheet.data = { cloud: true }; refreshSheet(); setTimeout(() => $('#inCloud') && $('#inCloud').focus(), 30); return;
    case 'cloudok': cloudConnect(); return;
    case 'cloudshow': UI.sheet.data = { showCode: true }; refreshSheet(); return;
    case 'cloudnow': cloudSync(p, 'force').then(() => { if (p.cloud) toast(p.cloud.err ? cloudErr(p.cloud.err) : U(p.cloud.dirty ? 'sending' : 'savedCloud'), p.cloud.err ? 5000 : 2600); }); return;
    case 'cloudoff':
      if (!confirm(U('confirmOff', { name: p.name }))) return;
      cloudDrop(p); saveDb(); refreshSheet(); return;
    case 'upd': updManual(); return;
  }
}
function onKey(e) {
  if (UI.sheet) {
    if (e.key === 'Escape') { if (!setupFull(UI.sheet)) closeSheet(); }
    else if (e.key === 'Enter' && e.target.id === 'inCloud') { e.preventDefault(); cloudConnect(); }
    return;
  }
  const a = document.activeElement;
  if (a && a.matches('input, textarea')) { if (e.key === 'Enter' && a.id === 'inName') { e.preventDefault(); $('[data-act="start"]').click(); } return; }
  if (UI.view === 'topic' || UI.view === 'mixrun') {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; } // клавишу держат: ответ и «Дальше» — разные нажатия
    if (!UI.answered && /^[1-6]$/.test(e.key)) { answer(+e.key - 1); e.preventDefault(); }
    else if (UI.answered && e.key === 'Enter' && a === document.body) { const nb = $('#bNext'); if (nb) { nb.click(); e.preventDefault(); } }
  }
}
