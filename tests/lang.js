// Проверка языков без браузера: словари полны, чужих букв нет, общий файл ничего не знает про формулы,
// каждое задание показывается на каждом языке без потерь, среди неверных вариантов нет равных верному. Запуск: node tests/lang.js
const fs = require('fs');
const path = require('path');
const { load } = require('./load');
const G = load(['taskQ', 'taskX', 'taskX2', 'topicName', 'topicSub', 'LANG', 'U', 'T', 'RU'], true);
const L = G.L10N, IDS = L.ids;
let fails = 0;
const ok = (cond, what) => { if (!cond) fails++; console.log((cond ? '  ✓ ' : '  ✗ ') + what); };
const list = (a) => (a.length ? ' — ' + a.slice(0, 8).join('; ') : '');
const SRC = path.join(__dirname, '..', 'src', 'js');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const forms = (v) => (typeof v === 'string' ? [v] : Object.values(v));
const holes = (v) => [...new Set(forms(v).join(' ').match(/\{\w+\}|\[(?:share|plus|dotsv?)\]/g) || [])].sort().join(' ');

// ---------- словари ----------
const ru = L.dict.ru, keys = Object.keys(ru), bad = { miss: [], holes: [], forms: [], alien: [], marks: [] };
for (const id of IDS) {
  const d = L.dict[id];
  for (const k of keys) {
    if (d[k] === undefined) { bad.miss.push(id + ' ' + k); continue; }
    if (holes(d[k]) !== holes(ru[k])) bad.holes.push(`${id} ${k}: ${holes(d[k])} вместо ${holes(ru[k])}`);
    if (typeof d[k] !== 'string') for (const n of [0, 1, 2, 5, 11, 21, 22, 100]) if (d[k][L.rules[id].plural(n)] === undefined) bad.forms.push(`${id} ${k} (${n})`);
    if (typeof d[k] !== typeof ru[k]) bad.forms.push(id + ' ' + k);
    const text = forms(d[k]).join(' ');
    if ((id !== 'ru' && /[а-яё]/i.test(text)) || (id !== 'zh' && /[\u3400-\u9fff]/.test(text)) || (id === 'zh' && !/[\u3400-\u9fff]/.test(text) && !/^[{}\w%/：\s=²()+]*$/.test(text))) bad.alien.push(id + ' ' + k);
    if (/'|"/.test(text.replace(/<[^>]*>/g, '')) || (id === 'fr' && / [:;?!»]/.test(text)) || /\s\s|^\s|\s$/.test(text)) bad.marks.push(id + ' ' + k);
  }
  for (const k of Object.keys(d)) if (ru[k] === undefined) bad.miss.push('ru ' + k);
}
ok(keys.length > 200 && !bad.miss.length, `все фразы (${keys.length}) есть на всех ${IDS.length} языках` + list(bad.miss));
ok(!bad.holes.length, 'подстановки и значки те же, что в русском' + list(bad.holes));
ok(!bad.forms.length, 'формы слова по числу есть для любого числа' + list(bad.forms));
ok(!bad.alien.length, 'кириллица только в русском, иероглифы только в китайском' + list(bad.alien));
ok(!bad.marks.length, 'кавычки и апострофы типографские, во французском пробелы перед знаками неразрывные' + list(bad.marks));
ok(IDS.every((id) => id === 'ru' || !Object.values(L.dict[id]).some((v) => /OGE|ОГЭ/.test(forms(v).join()))), '«ОГЭ» — только в русском');

// каждый ключ из кода есть в словаре, каждая фраза где-то нужна
const code = fs.readdirSync(SRC).filter((f) => !/^0[2-5]/.test(f)).map(read).join('\n');
const used = [...code.matchAll(/\b(?:U|T|RU|accSay)\('(\w+)'/g)].map((m) => m[1]).filter((k) => !/^(ls|lv|t|d|f|acc)$/.test(k));
ok(!used.filter((k) => ru[k] === undefined).length, 'все ключи из кода есть в словаре' + list(used.filter((k) => ru[k] === undefined)));
// общий файл 04-words-shared.js не меняем: его фразы нужны и тренажёрам, где окна ещё прежние
const keysOf = (f) => { const x = { ids: IDS, dict: {}, add: (id, d) => { x.dict[id] = Object.assign(x.dict[id] || {}, d); } }; new Function('window', read(f))({ L10N: x }); return Object.keys(x.dict.ru).concat(...IDS.map((id) => Object.keys(x.dict[id] || {}))).filter((k, i, a) => a.indexOf(k) === i); };
const K = { shared: keysOf('04-words-shared.js'), acc: keysOf('04-words-accounts.js'), own: keysOf('05-words.js') };
const dead = K.acc.concat(K.own).filter((k) => !/^((ls|lv|t|d|acc)\d+|f[sdq])$/.test(k) && !code.includes("'" + k + "'"));
ok(!dead.length, 'лишних фраз в словаре нет' + list(dead));
const OWN = ['splashLoading', 'instTitle']; // свои вместо общих: многословное название приложения — в кавычках
const twice = K.acc.filter((k) => K.shared.includes(k) || K.own.includes(k)).concat(K.own.filter((k) => K.shared.includes(k) && !OWN.includes(k)));
ok(!twice.length && K.acc.every((k) => /^(acc|en|me|set|whyMove)/.test(k)), 'ни один ключ не записан в двух файлах, у фраз аккаунтов и окон свои приставки' + list(twice));

// общие файлы тренажёров
const shared = read('04-words-accounts.js').split('(function (L) {')[1] + read('04-words-shared.js').split('(function (L) {')[1] + read('02-l10n.js').split('window.L10N =')[1];
ok(!/algebra|exponent|формул|квадрат|binom|formula|公式|FSU1|ALG1|EXP1|FRC1|averages/i.test(shared), 'в общих файлах нет ни слова про формулы и нет названия приложения');

// ---------- язык устройства ----------
const det = [[['ru-RU'], 'ru'], [['en-AU'], 'en-GB'], [['en-US'], 'en-US'], [['de-CH'], 'de'], [['fr-CA'], 'fr'], [['es-419'], 'es'], [['zh-TW'], 'zh'], [['id-ID', 'en-US'], 'en-US'], [['id-ID'], 'en-GB'], [[], 'en-GB']];
ok(det.every(([a, b]) => L.detect(a) === b), 'язык устройства определяется, незнакомый — English (UK)');

// ---------- запись чисел: образцы ----------
const pl = (h) => G.plain(h).replace(/[\u00a0\u202f]/g, ' ');
const show = (id, h) => { G.LANG.task = id; return pl(G.taskX(h)); };
const SAMPLES = { // 38·42; 39600; 6,5625; −1073,5
  'ru': ['38·42', '39600', '6,5625', '−1073,5'], 'en-GB': ['38 × 42', '39,600', '6.5625', '−1,073.5'], 'en-US': ['38 × 42', '39,600', '6.5625', '−1,073.5'],
  'de': ['38·42', '39.600', '6,5625', '−1.073,5'], 'fr': ['38 × 42', '39 600', '6,5625', '−1 073,5'], 'es': ['38·42', '39 600', '6,5625', '−1073,5'], 'zh': ['38 × 42', '39600', '6.5625', '−1073.5'],
};
const off = IDS.filter((id) => SAMPLES.ru.some((h, i) => show(id, h) !== SAMPLES[id][i]));
ok(!off.length, 'числа и знак умножения — как в стране, русская запись — как в версии 8' + list(off));

// ---------- задания: показ на каждом языке ----------
// Показанное читается обратно в ту же запись, что внутри: значит, ни число, ни знак, ни порядок не изменились.
const N = +(process.argv[2] || 150), wrong = [], seen = {}, twins = {}, whole = {};
const back = (id, h) => { // показ → русская запись
  const r = L.rules[id], d = L.dict[id];
  if (h === d.xNone) return 'корней нет';
  const any = d.xAny.split('{v}');
  if (h.startsWith(any[0] + '<i>') && h.endsWith(any[1])) return h.slice(any[0].length, h.length - any[1].length) + ' — любое число';
  h = h.replace('<span class="sep">' + d.xAnd + '</span>', '<span class="sep">и</span>').replace(/\u00a0×\u00a0/g, '·');
  if (r.group) h = h.replace(/\d[\d.,\u00a0\u202f]*\d/g, (m) => m.split(r.group).join(''));
  return r.dec === '.' ? h.replace(/(\d)\.(\d)/g, '$1,$2') : h;
};
// значение записи в трёх точках — своим разборщиком, без ядра генератора (tests/value.js)
const { value, near } = require('./value');
const POINTS = [0.7, 1.9, -2.3].map((k) => Object.fromEntries('abcdefghijklmnopqrstuvwxyz'.split('').map((l, i) => [l, k + i * 0.37 * (k < 0 ? -1 : 1) + (i * i % 7) * 0.11])));
const equal = (a, b, pts) => pts.every((E) => near(value(a)(E), value(b)(E)));
const SETS = [{ two: true, frac: true, roots: true }, { two: false, frac: false, roots: true }, { two: true, frac: false, roots: true }];
let n = 0;
for (const t of G.TOPICS) for (let i = 0; i < N; i++) {
  G.seedRnd(1000 * t.id + i);
  const task = G.genTask(t.id, Object.assign({ f: ['s', 'd', 'q'] }, SETS[i % 3]), null);
  const key = t.id;
  // неверный вариант, равный верному по значению (темы 6, 14 — равенства, 10 — вставка, 20 — корни: там верность проверяет tests/gen.js)
  if (![6, 10, 14, 20].includes(t.id)) {
    twins[key] = twins[key] || 0;
    const right = task.opts.find((o) => o.ok).h;
    let pts = POINTS;
    if (task.x2) pts = [Object.fromEntries(task.x2.slice(4).split(', ').map((s) => { const [a, b] = s.split('<i class="o">=</i>'); return [G.plain(a), value(b)({})]; }))];
    if (!equal(task.x, right, pts)) wrong.push(`тема ${t.id}: верный вариант не равен условию: ${G.plain(task.x)}`);
    if (task.opts.some((o) => !o.ok && equal(o.h, right, pts))) twins[key]++;
  }
  // «разложите», а в скобках остался общий множитель: ответ по формуле, но не до конца
  if (task.q === 'Разложите на множители') { const m = (G.plain(task.x).match(/\d+(?=[a-z−]|$)/g) || []).map(Number), g = (a, b) => (b ? g(b, a % b) : a); whole[key] = whole[key] || [0, 0]; whole[key][0]++; if (!/\[/.test(G.plain(task.x)) && G.pterms(G.rpoly(G.ev(task.chk.src))).map((x) => Math.abs(x.c.n)).reduce(g) > 1) whole[key][1]++; }
  for (const id of IDS) {
    G.LANG.task = id;
    const q = G.taskQ(task.q, task.x2), all = [task.x, ...task.opts.map((o) => o.h)];
    (seen[id] = seen[id] || new Set()).add(q); n++;
    if (id === 'ru' ? q !== task.q || G.taskX2(task.x2) !== task.x2 || all.some((h) => G.taskX(h) !== h) : q === task.q || /[а-яё]/i.test(q)) wrong.push(`${id}: формулировка «${q}»`);
    if (/[[\]{}]/.test(q)) wrong.push(`${id}: дыра в «${q}»`);
    if (id === 'ru') continue;
    const shown = all.map(G.taskX);
    shown.forEach((h, k) => { if (/[а-яё]/i.test(h)) wrong.push(`${id} тема ${t.id}: кириллица ${G.plain(h)}`); if (back(id, h) !== all[k]) wrong.push(`${id} тема ${t.id}: ${G.plain(all[k])} → ${G.plain(h)} → ${G.plain(back(id, h))}`); });
    if (new Set(shown).size !== new Set(all).size) wrong.push(`${id} тема ${t.id}: варианты совпали`);
    if (task.x2) {
      const s = G.taskX2(task.x2), eqs = task.x2.slice(4).split(', ').map(G.taskX);
      if (/[а-яё{}]/i.test(s) || !eqs.every((e) => s.includes(e))) wrong.push(`${id} тема ${t.id}: ${G.plain(task.x2)} → ${G.plain(s)}`);
    }
  }
}
ok(!wrong.length, `задания на всех языках: ${n} показов читаются обратно без потерь` + list([...new Set(wrong)]));
ok(Object.values(twins).every((v) => !v), 'неверных вариантов, равных верному, нет (темы 6, 10, 14, 20 проверяет tests/gen.js): ' + JSON.stringify(twins));
ok(Object.values(whole).every((v) => !v[1]), 'в «Разложите на множители» в скобках не остаётся общего множителя, [всего, таких]: ' + JSON.stringify(whole));
ok(['Разложите на множители', 'Factorise', 'Factor', 'Faktorisiere', 'Factorise', 'Factoriza', '分解因式'].every((q, i) => L.dict[['ru', 'en-GB', 'en-US', 'de', 'fr', 'es', 'zh'][i]].qFactor === q), '«Разложите на множители» — обычная формулировка на каждом языке');
ok(IDS.every((id) => ['d4', 't9'].every((k) => /множител|разложение|factori|factor|faktorisier|分解/i.test(L.dict[id][k]))), 'названия и пояснения тем 4 и 9 говорят о том же');
const qs = new Set([...read('10-gen.js').matchAll(/\bq(?::| =) (?:lv === 3 \? |wantTrue \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean).concat([...read('10-gen.js').matchAll(/exprTask\('([^']+)'/g)].map((m) => m[1])));
G.LANG.task = 'de';
const lost = [...qs].filter((q) => G.taskQ(q) === q);
ok(qs.size >= 14 && !lost.length, `все формулировки из генератора (${qs.size}) переведены` + list(lost));

// ---------- темы: 49 пар ----------
const tb = [];
for (const ui of IDS) for (const task of IDS) {
  G.LANG.ui = ui; G.LANG.task = task;
  for (const t of G.TOPICS) for (const s of [G.topicName(t.id), G.topicSub(t.id)]) if (!s || /[[\]{}×÷]/.test(s)) tb.push(`${ui}/${task} ${t.id}: ${s}`);
}
ok(!tb.length, 'названия тем во всех 49 парах без дыр' + list(tb));
ok(!L.missing.length, 'ни одна фраза не потерялась' + list([...L.missing]));

// ---------- таблица фраз ----------
const P = require('../tools/phrases');
ok(fs.existsSync(P.FILE) && fs.readFileSync(P.FILE, 'utf8') === P.table(), 'docs/phrases.md свежая (обновить: node tools/phrases.js)');

console.log(fails ? `\nНе прошло: ${fails}` : '\nВсё прошло');
process.exit(fails ? 1 : 0);
