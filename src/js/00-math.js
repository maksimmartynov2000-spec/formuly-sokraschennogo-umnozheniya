'use strict';
// ===================== Точная алгебра =====================
// Рациональные числа {n, d}, многочлены от нескольких переменных с рациональными коэффициентами
// и квадратными корнями из целых чисел (√5, 2√3), дроби из многочленов.
// Условие и все варианты ответа строятся как дерево выражения (AST): из одного и того же дерева
// получается и запись на экране (render), и точное значение (ev). Поэтому проверка «вариант равен условию»
// не зависит от того, как генератор задумывал ответ.

// ---------- рациональные числа ----------
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
function Q(n, d) {
  if (d === undefined) d = 1;
  if (typeof n === 'object') return n;
  if (d === 0) throw new Error('деление на ноль');
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new Error('слишком большое число');
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return { n: n / g + 0, d: d / g };
}
const q0 = Q(0), q1 = Q(1);
const qadd = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
const qsub = (a, b) => Q(a.n * b.d - b.n * a.d, a.d * b.d);
const qmul = (a, b) => Q(a.n * b.n, a.d * b.d);
const qdiv = (a, b) => Q(a.n * b.d, a.d * b.n);
const qneg = (a) => Q(-a.n, a.d);
const qz = (a) => a.n === 0;
const qeq = (a, b) => a.n === b.n && a.d === b.d;
const qval = (a) => a.n / a.d;
function qpow(a, k) { let r = q1; for (let i = 0; i < k; i++) r = qmul(r, a); return r; }
// квадратный корень из рационального числа, если он рациональный; иначе null
function qsqrt(a) {
  if (a.n < 0) return null;
  const sn = Math.round(Math.sqrt(a.n)), sd = Math.round(Math.sqrt(a.d));
  return sn * sn === a.n && sd * sd === a.d ? Q(sn, sd) : null;
}

// ---------- многочлены ----------
// Многочлен — Map: ключ одночлена → {c: Q, e: {x: 2, …}, r: целое без квадратов (1 — корня нет)}.
// Одночлен с r > 1 означает c·√r·x^….
const VORD = 'abcdmnpqtxyz'; // порядок переменных в записи
function vcmp(u, v) { return VORD.indexOf(u) - VORD.indexOf(v); }
function mkey(e, r) {
  return Object.keys(e).filter((v) => e[v]).sort(vcmp).map((v) => v + e[v]).join('') + '|' + r;
}
function pfrom(terms) {
  const p = new Map();
  for (const t of terms) {
    if (qz(t.c)) continue;
    const e = {};
    for (const v of Object.keys(t.e)) if (t.e[v]) e[v] = t.e[v];
    const k = mkey(e, t.r);
    const old = p.get(k);
    const c = old ? qadd(old.c, t.c) : t.c;
    if (qz(c)) p.delete(k); else p.set(k, { c, e, r: t.r });
  }
  return p;
}
const pterms = (p) => [...p.values()];
const pconst = (c) => pfrom([{ c: Q(c), e: {}, r: 1 }]);
// одночлен: c·√r·(переменные), например mono(3, {x: 2}) = 3x², mono(2, {}, 5) = 2√5
function mono(c, e, r) { return pmul(pfrom([{ c: Q(c), e: e || {}, r: 1 }]), prad(r || 1)); }
// √n в виде c·√r: √12 = 2√3
function prad(n) {
  if (n < 0) throw new Error('корень из отрицательного');
  if (n === 0) return new Map();
  let s = 1;
  for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (n % (k * k) === 0) { s = k; break; }
  return pfrom([{ c: Q(s), e: {}, r: n / (s * s) }]);
}
const pvar = (v, c) => pfrom([{ c: Q(c === undefined ? 1 : c), e: { [v]: 1 }, r: 1 }]);
function padd(a, b) { return pfrom(pterms(a).concat(pterms(b))); }
function pneg(a) { return pfrom(pterms(a).map((t) => ({ c: qneg(t.c), e: t.e, r: t.r }))); }
function psub(a, b) { return padd(a, pneg(b)); }
function pmul(a, b) {
  const out = [];
  for (const s of pterms(a)) for (const t of pterms(b)) {
    const e = Object.assign({}, s.e);
    for (const v of Object.keys(t.e)) e[v] = (e[v] || 0) + t.e[v];
    // √r1·√r2 = g·√(r1/g · r2/g), g = НОД: оба числа без квадратов, поэтому результат тоже без квадратов
    const g = gcd(s.r, t.r);
    out.push({ c: qmul(qmul(s.c, t.c), Q(g)), e, r: (s.r / g) * (t.r / g) });
  }
  return pfrom(out);
}
function ppow(a, k) { let r = pconst(1); for (let i = 0; i < k; i++) r = pmul(r, a); return r; }
const pscale = (a, c) => pmul(a, pconst(c));
const pzero = (a) => a.size === 0;
const peq = (a, b) => pzero(psub(a, b));
const pvars = (a) => { const s = new Set(); for (const t of pterms(a)) for (const v of Object.keys(t.e)) s.add(v); return [...s].sort(vcmp); };
const pdeg = (t) => Object.values(t.e).reduce((x, y) => x + y, 0);
function pdegIn(a, v) { let d = 0; for (const t of pterms(a)) d = Math.max(d, t.e[v] || 0); return d; }
// коэффициент при v^k (многочлен от остальных переменных)
function pcoef(a, v, k) {
  return pfrom(pterms(a).filter((t) => (t.e[v] || 0) === k).map((t) => { const e = Object.assign({}, t.e); delete e[v]; return { c: t.c, e, r: t.r }; }));
}
// подставить вместо переменной v многочлен val
function psubst(a, v, val) {
  let out = new Map();
  for (const t of pterms(a)) {
    const k = t.e[v] || 0;
    const e = Object.assign({}, t.e); delete e[v];
    out = padd(out, pmul(pfrom([{ c: t.c, e, r: t.r }]), ppow(val, k)));
  }
  return out;
}
// число без переменных и корней → Q, иначе null
function pnum(a) {
  if (a.size === 0) return q0;
  if (a.size > 1) return null;
  const t = pterms(a)[0];
  return Object.keys(t.e).length || t.r !== 1 ? null : t.c;
}
// порядок одночленов в записи: по первой переменной (степень по убыванию), потом по следующей…;
// числа — в конце, сначала рациональное, потом с корнем: 6 + 2√5, x² − 6x + 9, 9a² − 12ab + 4b²
function psorted(a) {
  return pterms(a).sort((s, t) => {
    const ds = pdeg(s), dt = pdeg(t);
    if ((ds === 0) !== (dt === 0)) return ds === 0 ? 1 : -1;
    for (const v of VORD) { const x = (t.e[v] || 0) - (s.e[v] || 0); if (x) return x; }
    return s.r - t.r;
  });
}

// ---------- дроби из многочленов ----------
const rf = (n, d) => ({ n, d: d || pconst(1) });
function radd(a, b) { return rf(padd(pmul(a.n, b.d), pmul(b.n, a.d)), pmul(a.d, b.d)); }
function rsub(a, b) { return rf(psub(pmul(a.n, b.d), pmul(b.n, a.d)), pmul(a.d, b.d)); }
function rmul(a, b) { return rf(pmul(a.n, b.n), pmul(a.d, b.d)); }
function rdiv(a, b) { if (pzero(b.n)) throw new Error('деление на ноль'); return rf(pmul(a.n, b.d), pmul(a.d, b.n)); }
function rpow(a, k) { return rf(ppow(a.n, k), ppow(a.d, k)); }
const req = (a, b) => peq(pmul(a.n, b.d), pmul(b.n, a.d));
// дробь → многочлен, если знаменатель — число (рациональное)
function rpoly(a) {
  const d = pnum(a.d);
  if (d) return pscale(a.n, qdiv(q1, d));
  // знаменатель с корнем или переменными: попробуем поделить, если числитель кратен знаменателю
  return null;
}
function rsubst(a, v, val) { return rf(psubst(a.n, v, val), psubst(a.d, v, val)); }

// ---------- дерево выражения ----------
// {k:'p', p} — многочлен (в записи раскрыт);  {k:'add', it:[[знак, узел], …]};  {k:'mul', it:[узел, …]};
// {k:'pow', b, e};  {k:'frac', n, d};  {k:'txt', h} — особый ответ («корней нет»), не вычисляется.
const A = {
  p: (p) => ({ k: 'p', p }),
  n: (c, d) => ({ k: 'p', p: pconst(Q(c, d)) }),
  v: (v, c) => ({ k: 'p', p: pvar(v, c) }),
  m: (c, e, r) => ({ k: 'p', p: mono(c, e, r) }),
  add: (...it) => ({ k: 'add', it }),
  mul: (...it) => ({ k: 'mul', it }),
  pow: (b, e) => ({ k: 'pow', b, e }),
  sq: (b) => ({ k: 'pow', b, e: 2 }),
  frac: (n, d) => ({ k: 'frac', n, d }),
  txt: (h) => ({ k: 'txt', h }),
  // двучлен u ± v из многочленов-одночленов (знак второго можно задать и знаком коэффициента)
  bin: (u, v, s) => ({ k: 'add', it: [[1, { k: 'p', p: u }], [s || 1, { k: 'p', p: v }]] }),
};

function ev(node) {
  switch (node.k) {
    case 'p': return rf(node.p);
    case 'add': return node.it.reduce((acc, [s, x]) => (s < 0 ? rsub : radd)(acc, ev(x)), rf(new Map()));
    case 'mul': return node.it.reduce((acc, x) => rmul(acc, ev(x)), rf(pconst(1)));
    case 'pow': return rpow(ev(node.b), node.e);
    case 'frac': return rdiv(ev(node.n), ev(node.d));
    default: throw new Error('не вычисляется: ' + node.k);
  }
}
// значение-многочлен (если выражение — многочлен)
function evp(node) { const r = rpoly(ev(node)); if (!r) throw new Error('не многочлен'); return r; }
function subst(node, v, valPoly) {
  switch (node.k) {
    case 'p': return { k: 'p', p: psubst(node.p, v, valPoly) };
    case 'add': return { k: 'add', it: node.it.map(([s, x]) => [s, subst(x, v, valPoly)]) };
    case 'mul': return { k: 'mul', it: node.it.map((x) => subst(x, v, valPoly)) };
    case 'pow': return { k: 'pow', b: subst(node.b, v, valPoly), e: node.e };
    case 'frac': return { k: 'frac', n: subst(node.n, v, valPoly), d: subst(node.d, v, valPoly) };
    default: return node;
  }
}

// ---------- запись на экране ----------
const MINUS = '−';
const OP = (s) => '<i class="o">' + s + '</i>';
function hq(c, small) { // положительное рациональное; small — коэффициент при переменной или корне (½x)
  return c.d === 1 ? String(c.n) : '<span class="fr' + (small ? ' s' : '') + '"><span>' + c.n + '</span><span>' + c.d + '</span></span>';
}
const hrad = (r) => '<span class="rt">√<span>' + r + '</span></span>';
const hvar = (v, e) => '<i>' + v + '</i>' + (e > 1 ? '<sup>' + e + '</sup>' : '');
function hterm(t) { // одночлен без знака
  const c = { n: Math.abs(t.c.n), d: t.c.d };
  const vars = Object.keys(t.e).sort(vcmp);
  let h = '';
  if (!(c.n === 1 && c.d === 1) || (!vars.length && t.r === 1)) h += hq(c, vars.length > 0 || t.r !== 1);
  if (t.r !== 1) h += hrad(t.r);
  for (const v of vars) h += hvar(v, t.e[v]);
  return h;
}
// r(node) → {neg, h, kind, simple, num}: h — без ведущего минуса; kind: atom | sum | prod | pow | frac
function rn(node) {
  switch (node.k) {
    case 'txt': return { neg: false, h: node.h, kind: 'atom' };
    case 'p': {
      if (node.dec) { const neg = node.dec[0] === MINUS; return { neg, h: neg ? node.dec.slice(1) : node.dec, kind: 'atom', simple: !neg && !node.dec.includes(','), num: true }; }
      const ts = psorted(node.p);
      // минус впереди не ставим, если есть положительный член: 81 − y², а не −y² + 81
      if (ts.length > 1 && ts[0].c.n < 0) { const i = ts.findIndex((t) => t.c.n > 0); if (i > 0) ts.unshift(ts.splice(i, 1)[0]); }
      if (!ts.length) return { neg: false, h: '0', kind: 'atom', simple: true, num: true };
      let h = '';
      ts.forEach((t, i) => {
        if (i) h += OP(t.c.n < 0 ? MINUS : '+');
        h += hterm(t);
      });
      const t0 = ts[0];
      const one = ts.length === 1;
      const nv = Object.keys(t0.e).length;
      const simple = one && t0.c.n > 0 && t0.r === 1 && ((t0.c.d === 1 && nv === 0) || (qeq(t0.c, q1) && nv === 1 && pdeg(t0) === 1));
      return { neg: t0.c.n < 0, h, kind: one ? 'atom' : 'sum', simple, num: one && nv === 0 && t0.r === 1, fr: one && t0.c.d !== 1 };
    }
    case 'add': {
      let h = '', neg = false;
      node.it.forEach(([s, x], i) => {
        const r = rn(x);
        let sign, body;
        if (s < 0 && r.kind === 'sum') { sign = -1; body = '(' + (r.neg ? MINUS : '') + r.h + ')'; }
        else { sign = s * (r.neg ? -1 : 1); body = r.h; }
        if (i === 0) { neg = sign < 0; h += body; } else h += OP(sign < 0 ? MINUS : '+') + body;
      });
      return { neg, h, kind: node.it.length > 1 ? 'sum' : 'atom' };
    }
    case 'mul': {
      let h = '', neg = false;
      node.it.forEach((x, i) => {
        const r = rn(x);
        let body;
        if (r.kind === 'sum' || (i > 0 && r.neg)) body = '(' + (r.neg ? MINUS : '') + r.h + ')';
        else { body = r.h; if (i === 0 && r.neg) neg = true; }
        // точка нужна, если следующий множитель начинается с цифры: 2·37·63, 2·37²
        if (i > 0 && body === r.h && (r.num || (r.kind === 'pow' && rn(x.b).num))) h += '·';
        h += body;
      });
      return { neg, h, kind: 'prod' };
    }
    case 'pow': {
      const r = rn(node.b);
      const base = r.simple ? r.h : '(' + (r.neg ? MINUS : '') + r.h + ')';
      return { neg: false, h: base + '<sup>' + node.e + '</sup>', kind: 'pow' };
    }
    case 'frac': {
      const a = render(node.n), b = render(node.d);
      return { neg: false, h: '<span class="fr"><span>' + a + '</span><span>' + b + '</span></span>', kind: 'frac' };
    }
  }
  throw new Error('неизвестный узел ' + node.k);
}
function render(node) { const r = rn(node); return (r.neg ? MINUS : '') + r.h; }
// текст без разметки (для проверок и для повтора заданий)
function plain(html) {
  return html.replace(/<sup>(\d+)<\/sup>/g, '^$1').replace(/<span class="fr[^"]*"><span>/g, '[').replace(/<\/span><span>/g, '/').replace(/<[^>]+>/g, '');
}
