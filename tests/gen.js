// Проверка заданий: каждая тема, все сочетания настроек, тысячи случайных заданий.
// Для каждого задания независимо от генератора пересчитывается точной алгеброй:
//   ровно один верный вариант; он действительно равен условию (или является корнем, или делает равенство верным);
//   остальные варианты неверны и не равны друг другу; запись без мусора («+ −», «1x», «undefined»…).
// Запуск: node tests/gen.js [число заданий на тему и настройку, по умолчанию 300]
const { load } = require('./load');
const G = load();
const N = +(process.argv[2] || 300);
let fails = 0, total = 0;
const bad = (msg) => { fails++; if (fails <= 40) console.log('  ✗ ' + msg); };

const truth = (l, r) => G.req(G.ev(l), G.ev(r));
const deg1 = (p) => G.pterms(p).every((t) => G.pdeg(t) <= 1);
function checkText(h, where) {
  const t = G.plain(h);
  if (/undefined|NaN|null|object|Infinity/.test(t)) return where + ': мусор в записи «' + t + '»';
  if (/[+−-]\s*[+−-]/.test(t)) return where + ': два знака подряд «' + t + '»';
  if (/(^|[^0-9,/\[])1[a-z√(]/.test(t)) return where + ': коэффициент 1 «' + t + '»';
  if (/(^|[^0-9,/\[])0[a-z√(]/.test(t)) return where + ': коэффициент 0 «' + t + '»';
  if (/\^1(?!\d)/.test(t)) return where + ': степень 1 «' + t + '»';
  if (/\(\s*\)/.test(t)) return where + ': пустые скобки';
  return null;
}
function verify(task, label) {
  const o = task.opts;
  if (!o || o.length !== 6) return bad(label + ': вариантов ' + (o && o.length));
  const oks = o.filter((x) => x.ok);
  if (oks.length !== 1) return bad(label + ': верных вариантов ' + oks.length);
  const ok = oks[0];
  const hs = new Set(o.map((x) => x.h));
  if (hs.size !== 6) return bad(label + ': одинаковая запись вариантов');
  for (const h of [task.x, task.x2 || ''].concat(o.map((x) => x.h))) { const e = checkText(h, label); if (e) return bad(e + ' | ' + G.plain(task.x)); }
  const c = task.chk;
  const show = () => G.plain(task.x) + ' ' + G.plain(task.x2 || '') + ' → ' + o.map((x) => (x.ok ? '[' : '') + G.plain(x.h) + (x.ok ? ']' : '')).join(' ; ');
  if (c.t === 'eqv') {
    const cv = G.ev(c.src);
    for (const x of o) {
      const eq = G.req(G.ev(x.n), cv);
      if (eq !== x.ok) return bad(label + (x.ok ? ': верный вариант не равен условию: ' : ': неверный вариант равен условию: ') + show());
    }
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (G.req(G.ev(o[i].n), G.ev(o[j].n))) return bad(label + ': два варианта равны: ' + show());
    if (c.form === 'expanded' && ok.n.k !== 'p') return bad(label + ': ответ не многочлен: ' + show());
    if (c.form === 'square' && !(ok.n.k === 'pow' && ok.n.e === 2)) return bad(label + ': ответ не квадрат: ' + show());
    if (c.form === 'product' && !(ok.n.k === 'mul' && ok.n.it.length === 2)) return bad(label + ': ответ не произведение: ' + show());
    if (c.form === 'reduced') {
      const r = G.ev(ok.n);
      if (!deg1(r.n) || !deg1(r.d)) return bad(label + ': дробь не сокращена до конца: ' + show());
    }
    // в числовых ответах — «хорошие» числа
    const v = G.rpoly(cv);
    if (v && G.pvars(v).length === 0) {
      const q = G.pnum(v);
      if (q && q.d > 9 && !G.isDec(q)) return bad(label + ': некрасивый ответ ' + G.plain(ok.h));
      if (q && Math.abs(q.n / q.d) > 2e6) return bad(label + ': слишком большой ответ ' + G.plain(ok.h));
    }
    // значения: знаменатель условия не ноль (ev бросило бы ошибку) — уже проверено вычислением
  } else if (c.t === 'stmt') {
    for (const x of o) if (truth(x.l, x.r) !== (x.ok ? c.want : !c.want)) return bad(label + ': утверждение «' + G.plain(x.h) + '» ' + (truth(x.l, x.r) ? 'верно' : 'неверно') + ': ' + show());
  } else if (c.t === 'sqb') {
    for (const x of o) if (G.isSqBinom(x.full.p) !== x.ok) return bad(label + ': квадрат двучлена? ' + G.plain(G.render(x.full)) + ': ' + show());
  } else if (c.t === 'eqn') {
    const d = G.rpoly(G.rsub(G.ev(c.L), G.ev(c.R)));
    if (!d || G.pvars(d).some((v) => v !== c.v) || G.pdegIn(d, c.v) > 1) return bad(label + ': уравнение не линейное: ' + show());
    const a1 = G.pnum(G.pcoef(d, c.v, 1)), a0 = G.pnum(G.pcoef(d, c.v, 0));
    const kind = !G.qz(a1) ? 'root' : G.qz(a0) ? 'any' : 'none';
    for (const x of o) {
      let right;
      if (typeof x.val === 'object') right = kind === 'root' && G.pzero(G.psubst(d, c.v, G.pconst(x.val)));
      else right = /любое/.test(x.val) ? kind === 'any' : kind === 'none';
      if (right !== x.ok) return bad(label + ': ответ уравнения: ' + show());
    }
    if (kind === 'root') { const r = ok.val; if (r.d > 5 && !G.isDec(r)) return bad(label + ': некрасивый корень ' + G.plain(ok.h)); }
  } else return bad(label + ': неизвестная проверка ' + c.t);
  total++;
}

// проверка самой проверки «квадрат двучлена»
const { pvar, pconst, padd, pmul, psub, mono, Q } = G;
const x = pvar('x');
const sq = (p) => pmul(p, p);
if (!G.isSqBinom(sq(padd(pmul(pconst(2), x), pconst(3))))) bad('isSqBinom: (2x+3)²');
if (G.isSqBinom(padd(padd(sq(x), pmul(pconst(6), x)), pconst(-9)))) bad('isSqBinom: x²+6x−9');
if (!G.isSqBinom(padd(padd(sq(x), pmul(pconst(-6), x)), pconst(9)))) bad('isSqBinom: x²−6x+9');

const SETS = [];
for (const two of [false, true]) for (const frac of [false, true]) for (const roots of [false, true]) SETS.push({ two, frac, roots });
const FS = [['s', 'd', 'q'], ['s'], ['d'], ['q'], ['s', 'd'], ['s', 'q'], ['d', 'q']];
let seed = 1;
const examples = [];
for (const t of G.TOPICS) {
  let n0 = total, off = 0;
  for (const st of SETS) for (const f of FS) {
    const o = Object.assign({ f }, st);
    if (!G.topicOn(t, o)) { off++; continue; }
    const k = f.length === 3 ? N : Math.ceil(N / 4);
    for (let i = 0; i < k; i++) {
      G.seedRnd(seed++);
      let task;
      try { task = G.genTask(t.id, o, null); } catch (e) { bad(`тема ${t.id} (${JSON.stringify(o)}): ${e.message}`); continue; }
      verify(task, `тема ${t.id}`);
      if (i < 3 && f.length === 3 && st.two && st.frac && st.roots) examples.push(`${t.id}. ${task.q}: ${G.plain(task.x)} ${G.plain(task.x2 || '')} → ${task.opts.map((x) => (x.ok ? '[' : '') + G.plain(x.h) + (x.ok ? ']' : '')).join(' ; ')}`);
    }
  }
  console.log(`  тема ${String(t.id).padStart(2)} ${G.L10N.dict.ru['t' + t.id]}: ${total - n0} заданий${off ? ', выключена при ' + off + ' настройках' : ''}`);
}
// разнообразие: в каждой теме мало повторов
for (const t of G.TOPICS) {
  const o = { f: ['s', 'd', 'q'], two: true, frac: true, roots: true };
  const keys = new Set();
  G.seedRnd(777 + t.id);
  for (let i = 0; i < 200; i++) keys.add(G.genTask(t.id, o, null).key);
  if (keys.size < ([7, 11, 21].includes(t.id) ? 60 : 90)) bad(`тема ${t.id}: мало разных заданий (${keys.size} из 200)`);
}
if (process.argv.includes('--show')) console.log(examples.join('\n'));
console.log(fails ? `\nНе прошло: ${fails} (проверено ${total})` : `\nВсё прошло: проверено ${total} заданий`);
process.exit(fails ? 1 : 0);
