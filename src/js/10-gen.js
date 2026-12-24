// ===================== Генераторы заданий =====================
// Тема — тип задания одного уровня. У темы несколько вариантов (variants): у каждого свои формулы
// (f: 's' — квадрат суммы, 'd' — квадрат разности, 'q' — разность квадратов) и, может быть, требование
// настройки (need: 'roots'). Генератор возвращает задание:
//   { q: формулировка, x: выражение (html), x2: дополнение («при a = …»), opts: [6 вариантов {h, ok, …}], chk: данные для теста }
// Все варианты проверяются точной алгеброй (00-math.js): верный ровно один, остальные не равны ни ему, ни друг другу.

// ---------- случайные числа ----------
let RND = Math.random;
function seedRnd(seed) { // mulberry32 — для тестов и для примеров в списке тем
  let a = seed >>> 0;
  RND = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ri = (a, b) => a + Math.floor(RND() * (b - a + 1));
const pick = (arr) => arr[Math.floor(RND() * arr.length)];
const chance = (p) => RND() < p;
function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RND() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sgn = () => (chance(0.5) ? 1 : -1);

// ---------- строительные блоки ----------
const C = (n, d) => pconst(Q(n, d));
const M = (c, v, e) => mono(c, { [v]: e || 1 });
const VAR1 = ['x', 'x', 'x', 'a', 'a', 'y', 'b', 'm', 'c'];
const VAR2 = [['a', 'b'], ['x', 'y'], ['m', 'n'], ['a', 'b']];
const SQFREE = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 23];
const P = A.p;
const sqP = (p) => pmul(p, p);
// одночлен с тем же коэффициентом, но степенями вдвое больше: «забыл возвести коэффициент в квадрат» (3x)² → 3x²
function nsq(p) {
  const ts = pterms(p);
  if (ts.length !== 1 || ts[0].r !== 1) return null;
  const t = ts[0], e = {};
  for (const v of Object.keys(t.e)) e[v] = t.e[v] * 2;
  if (!Object.keys(e).length) return null;
  return pfrom([{ c: t.c, e, r: 1 }]);
}
// одночлен с коэффициентом в квадрате, но прежней степенью: «свернул 4x² в (4x)»
function sqc(p) {
  const t = pterms(p)[0];
  return pfrom([{ c: qmul(t.c, t.c), e: t.e, r: t.r }]);
}
function shiftCoef(p, d) { const t = pterms(p)[0]; const c = qadd(t.c, Q(d)); return qz(c) ? null : pfrom([{ c, e: t.e, r: t.r }]); }
const pabs = (p) => { const t = pterms(p)[0]; return t && t.c.n < 0 ? pneg(p) : p; };

// двучлен для формулы: U — с переменной, V — число или второй одночлен (оба «положительные»)
function pickUV(lv, o) {
  const v = pick(VAR1);
  const forms = lv === 1 ? ['x+n', 'x+n', 'kx+n'] : ['kx+n', 'kx+n', 'x+n', 'x2+n'];
  if (o.two) forms.push(lv === 1 ? 'a+kb' : 'ka+mb', lv === 1 ? 'a+kb' : 'ka+mb');
  if (o.frac) forms.push(lv === 1 ? 'x+f' : 'fx+n', lv === 1 ? 'x+f' : 'kx+f');
  const f = pick(forms);
  let U, V;
  switch (f) {
    case 'x+n': U = M(1, v); V = C(ri(1, 15)); break;
    case 'kx+n': U = M(ri(2, lv === 1 ? 7 : 9), v); V = C(ri(1, lv === 1 ? 10 : 12)); break;
    case 'x2+n': U = M(1, v, 2); V = C(ri(1, 9)); break;
    case 'a+kb': { const [a, b] = pick(VAR2); U = M(1, a); V = M(ri(2, 5), b); break; }
    case 'ka+mb': {
      const [a, b] = pick(VAR2);
      const k = ri(1, 7); let m = ri(1, 7); if (m === k) m = k === 7 ? 5 : k + 1;
      U = M(k, a); V = M(m, b); break;
    }
    case 'x+f': U = M(1, v); V = pick([C(1, 2), C(1, 3), C(1, 4), C(3, 2), C(1, 5)]); break;
    case 'fx+n': { // (p/q·x + n)²: 2·p/q·n — целое
      const [p, qd] = pick([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5], [3, 2]]);
      const step = qd / gcd(2 * p, qd);
      U = mono(Q(p, qd), { [v]: 1 }); V = C(step * ri(1, Math.max(1, Math.floor(12 / step)))); break;
    }
    case 'kx+f': { // (k·x + 1/d)²: d делит 2k, чтобы среднее слагаемое было целым
      const k = ri(2, 6);
      const ds = []; for (let d = 2; d <= 2 * k; d++) if ((2 * k) % d === 0) ds.push(d);
      U = M(k, v); V = C(1, pick(ds)); break;
    }
  }
  // иногда число впереди: (5 − 2y)²
  if (lv >= 2 && pnum(V) && chance(0.25)) return { U: V, V: U };
  return { U, V };
}
const isNum = (p) => !!pnum(p);

// ---------- выбор шести вариантов ----------
// same(a, b) — одинаковы ли варианты по смыслу; cands — типичные ошибки (берутся первыми), fill() — запасные варианты
function sixOptions(correct, cands, fill, same) {
  const opts = [correct];
  const hs = new Set([render(correct.n)]);
  const tryAdd = (c) => {
    if (opts.length >= 6 || !c || !c.n) return;
    let h;
    try { h = render(c.n); if (hs.has(h) || opts.some((o) => same(o, c))) return; } catch (e) { return; }
    hs.add(h); opts.push(c);
  };
  shuffle(cands.filter(Boolean)).forEach(tryAdd);
  for (let i = 0; opts.length < 6 && i < 400; i++) { let c = null; try { c = fill(); } catch (e) { c = null; } tryAdd(c); }
  if (opts.length < 6) throw new Error('не набралось шести вариантов');
  correct.ok = true;
  return shuffle(opts).map((o) => Object.assign(o, { h: render(o.n), ok: !!o.ok }));
}
const sameExpr = (a, b) => { try { return req(ev(a.n), ev(b.n)); } catch (e) { return true; } };
const sameVal = (a, b) => (a.val !== undefined && b.val !== undefined ? (typeof a.val === 'string' || typeof b.val === 'string' ? a.val === b.val : qeq(a.val, b.val)) : sameExpr(a, b));
const opt = (n, extra) => Object.assign({ n }, extra || {});

// запасной вариант для многочлена: немного изменить один коэффициент
function perturb(p) {
  const ts = psorted(p);
  if (!ts.length) return C(ri(1, 9) * sgn());
  const i = Math.floor(RND() * ts.length), t = ts[i];
  const r = RND();
  let c;
  if (r < 0.35) c = qadd(t.c, Q(sgn() * ri(1, 2)));
  else if (r < 0.55) c = qmul(t.c, Q(2));
  else if (r < 0.75) c = qneg(t.c);
  else if (r < 0.85 && ts.length > 1) return pfrom(ts.filter((_, j) => j !== i));
  else c = qadd(t.c, Q(sgn() * ri(1, 4)));
  return pfrom(ts.map((s, j) => (j === i ? { c, e: s.e, r: s.r } : s)));
}

// ---------- типичные ошибки при вычислении выражения ----------
// Вычисление как ev, но с «ошибкой ученика»: modes — набор из
//  no2ab: (u+v)² = u² + v²;  half: u² + uv + v²;  flip: знак 2uv наоборот;  lastneg: u² + 2uv − v²;
//  minus: минус перед скобкой меняет знак только у первого слагаемого;  dsqplus: (u−v)(u+v) = u² + v²;  dsqsq: = u² − 2uv + v²;  dsqrev: = v² − u²
function twoTerms(node, modes, st) {
  if (node.k === 'add' && node.it.length === 2) return node.it.map(([s, x]) => { const v = eve(x, modes, st); return s < 0 ? rsub(rf(new Map()), v) : v; });
  if (node.k === 'p' && node.p.size === 2) return psorted(node.p).map((t) => rf(pfrom([t])));
  return null;
}
function eve(node, modes, st) {
  switch (node.k) {
    case 'p': return rf(node.p);
    case 'add': return node.it.reduce((acc, [s, x]) => {
      const v = eve(x, modes, st);
      if (s < 0 && modes.has('minus') && x.k !== 'p') {
        const p = rpoly(v);
        if (p && p.size > 1) { st.hit = true; const ts = psorted(p); return radd(rsub(acc, rf(pfrom([ts[0]]))), rf(pfrom(ts.slice(1)))); }
      }
      return (s < 0 ? rsub : radd)(acc, v);
    }, rf(new Map()));
    case 'mul': {
      if (node.it.length === 2 && (modes.has('dsqplus') || modes.has('dsqsq') || modes.has('dsqrev'))) {
        const a = twoTerms(node.it[0], modes, st), b = twoTerms(node.it[1], modes, st);
        if (a && b) {
          // сопряжённые: одно слагаемое общее, другое с разными знаками
          let u = null, w = null;
          if (req(a[0], b[0]) && req(a[1], rsub(rf(new Map()), b[1]))) { u = a[0]; w = a[1]; }
          else if (req(a[1], b[1]) && req(a[0], rsub(rf(new Map()), b[0]))) { u = a[1]; w = a[0]; }
          if (u) {
            st.hit = true;
            const u2 = rmul(u, u), w2 = rmul(w, w);
            if (modes.has('dsqplus')) return radd(u2, w2);
            if (modes.has('dsqsq')) return radd(rsub(u2, rmul(rf(pconst(2)), rmul(u, rf(pabs(rpoly(w) || w.n))))), w2);
            return rsub(w2, u2);
          }
        }
      }
      return node.it.reduce((acc, x) => rmul(acc, eve(x, modes, st)), rf(pconst(1)));
    }
    case 'pow': {
      if (node.e === 2) {
        const t = twoTerms(node.b, modes, st);
        if (t && ['no2ab', 'half', 'flip', 'lastneg'].some((m) => modes.has(m))) {
          st.hit = true;
          const [u, w] = t, u2 = rmul(u, u), w2 = rmul(w, w), uw = rmul(u, w), two = rf(pconst(2));
          if (modes.has('no2ab')) return radd(u2, w2);
          if (modes.has('half')) return radd(radd(u2, uw), w2);
          if (modes.has('flip')) return radd(rsub(u2, rmul(two, uw)), w2);
          return rsub(radd(u2, rmul(two, uw)), w2);
        }
      }
      return rpow(eve(node.b, modes, st), node.e);
    }
    case 'frac': return rdiv(eve(node.n, modes, st), eve(node.d, modes, st));
  }
  throw new Error('eve: ' + node.k);
}
const ERR_SETS = [['no2ab'], ['half'], ['flip'], ['lastneg'], ['minus'], ['dsqplus'], ['dsqsq'], ['dsqrev'], ['minus', 'no2ab'], ['minus', 'flip'], ['minus', 'dsqplus']];
// все «ошибочные» значения выражения (дроби из многочленов), отличные от верного
function errValues(node) {
  const out = [];
  for (const s of ERR_SETS) {
    const st = { hit: false };
    try { const v = eve(node, new Set(s), st); if (st.hit) out.push(v); } catch (e) { /* ошибка не применима */ }
  }
  return out;
}

// ---------- числовые ответы ----------
// конечная десятичная дробь пишется через запятую, остальное — обыкновенной дробью
function isDec(q) { let d = q.d; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; return d === 1 && q.d <= 1000; }
function hnum(q) {
  if (q.d === 1 || !isDec(q)) return null;
  const neg = q.n < 0, n = Math.abs(q.n);
  let k = 0, d = q.d; while (d > 1 && 10 ** k % q.d !== 0) k++;
  const scaled = n * (10 ** k / q.d);
  const s = String(scaled).padStart(k + 1, '0');
  return (neg ? MINUS : '') + s.slice(0, -k) + ',' + s.slice(-k);
}
// узел-число: десятичная дробь, если возможно
function N(q) {
  q = Q(q);
  const h = hnum(q);
  return h ? Object.assign(A.p(pconst(q)), { dec: h }) : A.p(pconst(q));
}
function numOpt(q) { q = Q(q); return opt(N(q), { val: q }); }
// варианты-числа рядом с верным
function nearNums(q, big) {
  const v = Q(q), out = [];
  const steps = big ? [1, 10, 100, 2, 20, 200] : [1, 2, 3, 4, 5];
  for (const s of steps) { out.push(qadd(v, Q(s))); out.push(qsub(v, Q(s))); }
  out.push(qneg(v)); out.push(qmul(v, Q(2)));
  return out;
}

// значение выражения с корнем (многочлен без переменных) → узел; в варианты идут и с корнями
const valOpt = (p) => { const q = pnum(p); return q ? numOpt(q) : opt(P(p)); };

// ---------- общий конструктор задания-выражения ----------
// src — выражение из условия; correct — верный вариант (узел); cands — узлы-ошибки; form — что проверить в тесте
function exprTask(q, src, correct, cands, form, extra) {
  const cv = ev(src);
  const fill = () => { const p = rpoly(ev(correct)); return p ? opt(P(perturb(p))) : null; };
  const all = cands.map((c) => (c && c.k ? opt(c) : c));
  const opts = sixOptions(opt(correct), all, fill, sameExpr);
  return Object.assign({ q, x: render(src), opts, chk: { t: 'eqv', src, form, cv } }, extra || {});
}
// ошибки → многочлены → узлы
const errNodes = (src) => errValues(src).map((v) => { const p = rpoly(v); return p ? P(p) : null; });

// ---------- 1–3, 8: представить в виде многочлена ----------
function genExpand(kind, lv, o) {
  const { U, V } = pickUV(lv, o);
  const s = kind === 'd' ? -1 : 1;
  let src;
  if (kind === 'q') {
    const f1 = A.bin(U, V, -1), f2 = A.bin(U, V, 1);
    src = chance(0.5) ? A.mul(f1, f2) : A.mul(f2, f1);
    if (lv >= 2 && chance(0.25)) src = A.mul(A.bin(U, V, -1), A.bin(V, U, 1)); // (x − 5)(5 + x)
  } else {
    src = A.sq(A.bin(U, V, s));
    if (lv >= 2 && chance(0.2)) src = A.sq(A.bin(pneg(U), V, -s)); // (−x − 3)², (−x + 3)²
  }
  const correct = P(evp(src));
  const W = pscale(V, s);
  const u2 = sqP(U), w2 = sqP(V), uw = pmul(U, W);
  const cands = errNodes(src);
  if (kind === 'q') {
    cands.push(P(psub(u2, V)), P(psub(nsq(U) || u2, w2)), P(psub(u2, nsq(V) || pscale(V, 2))), P(padd(psub(u2, w2), pscale(pmul(U, V), 2))));
  } else {
    cands.push(P(padd(padd(nsq(U) || u2, pscale(uw, 2)), w2)), P(padd(padd(u2, pscale(uw, 2)), nsq(V) || pscale(pabs(V), 2))),
      P(padd(padd(u2, pscale(uw, 4)), w2)), P(psub(u2, w2)), P(padd(padd(u2, pscale(uw, 2)), pscale(V, 2))));
  }
  return exprTask('Представьте в виде многочлена', src, correct, cands, 'expanded');
}

// ---------- 5, 9: свернуть в квадрат двучлена / разложить разность квадратов ----------
function genFold(kind, lv, o) {
  const { U, V } = pickUV(lv, o);
  if (kind === 'q') {
    const src = P(psub(sqP(U), sqP(V)));
    const correct = A.mul(A.bin(U, V, -1), A.bin(U, V, 1));
    const cands = [A.sq(A.bin(U, V, -1)), A.sq(A.bin(U, V, 1)), A.mul(A.bin(sqc(U), sqc(V), -1), A.bin(sqc(U), sqc(V), 1)),
      A.mul(A.bin(V, U, -1), A.bin(V, U, 1)), A.mul(A.bin(U, sqc(V), -1), A.bin(U, sqc(V), 1)), A.mul(A.bin(U, pscale(V, 2), -1), A.bin(U, pscale(V, 2), 1)),
      A.mul(A.bin(sqc(U), V, -1), A.bin(sqc(U), V, 1))];
    const fill = () => { const V2 = shiftCoef(V, sgn() * ri(1, 2)); return V2 && pterms(V2)[0].c.n > 0 ? opt(A.mul(A.bin(U, V2, -1), A.bin(U, V2, 1))) : null; };
    return { q: 'Разложите на множители', x: render(src), opts: sixOptions(opt(correct), cands.map((c) => opt(c)), fill, sameExpr), chk: { t: 'eqv', src, form: 'product' } };
  }
  const s = kind === 'd' ? -1 : 1;
  const sq0 = A.sq(A.bin(U, V, s));
  const src = P(evp(sq0));
  const correct = sq0;
  const cands = [A.sq(A.bin(U, V, -s)), A.sq(A.bin(U, sqc(V), s)), A.sq(A.bin(U, pscale(V, 2), s)), A.sq(A.bin(sqc(U), V, s)),
    A.mul(A.bin(U, V, -1), A.bin(U, V, 1)), A.sq(A.bin(sqc(U), sqc(V), s)), A.sq(A.bin(pscale(U, 2), V, s))];
  const fill = () => {
    const r = RND();
    if (r < 0.5) { const V2 = shiftCoef(V, sgn() * ri(1, 2)); return V2 && pterms(V2)[0].c.n > 0 ? opt(A.sq(A.bin(U, V2, s))) : null; }
    const U2 = shiftCoef(U, ri(1, 2));
    return U2 ? opt(A.sq(A.bin(U2, V, chance(0.5) ? s : -s))) : null;
  };
  return { q: 'Представьте в виде квадрата двучлена', x: render(src), opts: sixOptions(opt(correct), cands.map((c) => opt(c)), fill, sameExpr), chk: { t: 'eqv', src, form: 'square' } };
}

// ---------- 6, 14: какое равенство верное / в каком ошибка ----------
// утверждения о формулах: [левая часть, правая часть], правда или нет — по замыслу; тест проверяет алгеброй
function stmtPool(lv, o) {
  const T = [], F = [];
  const uv = () => { const r = pickUV(Math.min(lv, 2), Object.assign({}, o, { frac: false })); return pnum(r.U) ? { U: r.V, V: r.U } : r; };
  const add = (list, f, l, r) => list.push({ f, l, r });
  for (let i = 0; i < 3; i++) {
    let { U, V } = uv();
    const u2 = sqP(U), v2 = sqP(V), uv2 = pscale(pmul(U, V), 2), uv1 = pmul(U, V);
    add(T, 's', A.sq(A.bin(U, V, 1)), P(padd(padd(u2, uv2), v2)));
    add(T, 'd', A.sq(A.bin(U, V, -1)), P(padd(psub(u2, uv2), v2)));
    add(T, 'q', A.mul(A.bin(U, V, -1), A.bin(U, V, 1)), P(psub(u2, v2)));
    add(T, 'q', P(psub(u2, v2)), A.mul(A.bin(U, V, 1), A.bin(U, V, -1)));
    add(F, 's', A.sq(A.bin(U, V, 1)), P(padd(u2, v2)));
    add(F, 's', A.sq(A.bin(U, V, 1)), P(padd(padd(u2, uv1), v2)));
    add(F, 'd', A.sq(A.bin(U, V, -1)), P(psub(u2, v2)));
    add(F, 'd', A.sq(A.bin(U, V, -1)), P(psub(psub(u2, uv2), v2)));
    add(F, 'd', A.sq(A.bin(U, V, -1)), P(padd(padd(u2, uv2), v2)));
    add(F, 'q', A.mul(A.bin(U, V, -1), A.bin(U, V, 1)), P(padd(psub(u2, uv2), v2)));
    add(F, 'q', A.mul(A.bin(U, V, -1), A.bin(U, V, 1)), P(padd(u2, v2)));
    add(F, 'q', P(psub(u2, v2)), A.sq(A.bin(U, V, -1)));
    if (nsq(U) && !peq(nsq(U), u2)) add(F, 's', A.sq(A.bin(U, V, 1)), P(padd(padd(nsq(U), uv2), v2)));
    if (lv >= 2) {
      // «замаскированные» формулы
      add(T, 'd', A.sq(A.bin(V, U, -1)), A.sq(A.bin(U, V, -1)));
      add(T, 's', A.sq(A.bin(pneg(U), V, -1)), A.sq(A.bin(U, V, 1)));
      add(T, 'q', A.mul(A.bin(V, U, -1), A.bin(V, U, 1)), P(psub(v2, u2)));
      add(T, 'd', A.sq(A.bin(pneg(U), V, 1)), P(padd(psub(u2, uv2), v2)));
      add(T, 'd', A.add([-1, A.sq(A.bin(U, V, -1))]), P(psub(psub(uv2, u2), v2)));
      add(T, 'q', A.mul(A.bin(U, V, -1), A.p(padd(V, U))), P(psub(u2, v2)));
      add(F, 'd', A.sq(A.bin(V, U, -1)), A.add([-1, A.sq(A.bin(U, V, -1))]));
      add(F, 's', A.sq(A.bin(pneg(U), V, -1)), A.add([-1, A.sq(A.bin(U, V, 1))]));
      add(F, 'q', A.mul(A.bin(V, U, -1), A.bin(V, U, 1)), P(psub(u2, v2)));
      add(F, 'd', A.sq(A.bin(pneg(U), V, 1)), P(padd(padd(u2, uv2), v2)));
      add(F, 'd', A.add([-1, A.sq(A.bin(U, V, -1))]), P(padd(psub(pneg(u2), uv2), v2)));
      add(F, 's', A.sq(A.bin(pneg(U), V, -1)), P(padd(psub(u2, uv2), v2)));
    }
  }
  return { T, F };
}
function genStmt(lv, o, wantTrue) {
  const { T, F } = stmtPool(lv, o);
  const ok = (x) => o.f.includes(x.f);
  const truth = (x) => req(ev(x.l), ev(x.r));
  const good = shuffle((wantTrue ? T : F).filter(ok)).filter((x) => truth(x) === wantTrue);
  const bad = shuffle((wantTrue ? F : T).filter(ok)).filter((x) => truth(x) !== wantTrue);
  const one = good[0];
  const seen = new Set(), others = [];
  const hEq = (x) => render(x.l) + '=' + render(x.r);
  seen.add(hEq(one));
  // не больше двух утверждений с одной и той же левой частью — иначе ответ угадывается сравнением
  const lhsCount = {};
  for (const x of bad) {
    const h = hEq(x), lh = render(x.l);
    if (seen.has(h) || (lhsCount[lh] || 0) >= 2) continue;
    seen.add(h); lhsCount[lh] = (lhsCount[lh] || 0) + 1; others.push(x);
    if (others.length === 5) break;
  }
  if (others.length < 5) throw new Error('мало утверждений');
  const opts = shuffle([one, ...others]).map((x) => ({ n: null, l: x.l, r: x.r, ok: x === one, h: render(x.l) + OP('=') + render(x.r) }));
  return { q: wantTrue ? 'Какое равенство верное?' : 'В каком равенстве ошибка?', x: '', opts, wide: true, chk: { t: 'stmt', want: wantTrue } };
}

// ---------- 10: пропущенный одночлен ----------
// является ли многочлен квадратом двучлена
function sqrtMono(t) {
  if (t.r !== 1) return null;
  const c = qsqrt(t.c);
  if (!c) return null;
  const e = {};
  for (const v of Object.keys(t.e)) { if (t.e[v] % 2) return null; e[v] = t.e[v] / 2; }
  return pfrom([{ c, e, r: 1 }]);
}
function isSqBinom(p) {
  const ts = pterms(p);
  if (ts.length !== 3) return false;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i === j) continue;
    const a = sqrtMono(ts[i]), b = sqrtMono(ts[j]);
    if (!a || !b) continue;
    if (peq(p, sqP(padd(a, b))) || peq(p, sqP(psub(a, b)))) return true;
  }
  return false;
}
const BOX = (i) => A.txt('<span class="bx">' + (i || '') + '</span>');
const STAR = A.txt('<span class="bx">*</span>');
function genMissing(lv, o, f) {
  const { U: U0, V: V0 } = pickUV(lv, Object.assign({}, o, { frac: false }));
  const [U, V] = pnum(U0) ? [V0, U0] : [U0, V0]; // переменная — первой
  const s = f === 'd' ? -1 : 1;
  const u2 = sqP(U), v2 = sqP(V), uv2 = pscale(pmul(U, V), 2), uv = pmul(U, V);
  const sumWith = (a, mid, c) => A.add([1, a], [s, mid], [1, c]);
  const type = pick(lv >= 2 ? ['box1', 'box2', 'box3', 'star', 'star', 'last', 'first'] : ['star', 'last', 'box1', 'box3']);
  if (type === 'star' || type === 'last' || type === 'first') {
    let shown, correct, cands, q;
    if (type === 'star') {
      shown = sumWith(P(u2), STAR, P(v2)); correct = uv2;
      cands = [uv, pscale(uv, 4), pmul(u2, v2), pscale(uv, 3), shiftCoef(uv2, 1), shiftCoef(uv2, -2)];
      q = 'Какой одночлен нужно вставить вместо *, чтобы получился квадрат двучлена?';
    } else if (type === 'last') {
      shown = sumWith(P(u2), P(uv2), STAR); correct = v2;
      cands = [V, pscale(V, 2), pscale(v2, 2), pscale(v2, 4), sqP(uv2), shiftCoef(v2, 1), pscale(V, 4)];
      q = 'Какое слагаемое нужно вставить вместо *, чтобы получился квадрат двучлена?';
    } else {
      shown = sumWith(STAR, P(uv2), P(v2)); correct = u2;
      cands = [U, pscale(U, 2), pscale(u2, 2), pscale(u2, 4), nsq(U) || pscale(u2, 3), sqc(U)];
      q = 'Какое слагаемое нужно вставить вместо *, чтобы получился квадрат двучлена?';
    }
    const mk = (m) => { if (!m || pzero(m) || pterms(m)[0].c.n < 0) return null; const n = P(m); /* только положительные: знак уже стоит в условии */ return opt(n, { full: P(type === 'star' ? padd(padd(u2, pscale(m, s)), v2) : type === 'last' ? padd(padd(u2, pscale(uv2, s)), m) : padd(padd(m, pscale(uv2, s)), v2)) }); };
    const fill = () => mk(perturb(correct));
    const sameM = (a, b) => peq(a.n.p, b.n.p);
    const opts = sixOptions(mk(correct), cands.map(mk), fill, sameM);
    return { q, x: render(shown), opts, chk: { t: 'sqb' } };
  }
  // квадратики в формуле: (□ + 3)² = 4x² + □ + 9
  const W = pscale(V, s);
  let lhs, rhs, pair, wrong;
  if (type === 'box1') {
    lhs = (X) => A.sq(A.add([1, X], [s, P(V)]));
    rhs = (Y) => A.add([1, P(u2)], [s, Y], [1, P(v2)]);
    pair = [U, uv2];
    wrong = [[U, uv], [sqc(U), uv2], [u2, uv2], [U, pscale(uv, 4)], [pscale(U, 2), uv2], [U, pmul(u2, v2)], [sqc(U), uv]];
  } else if (type === 'box2') {
    lhs = (X) => A.sq(A.add([1, P(U)], [s, X]));
    rhs = (Y) => A.add([1, P(u2)], [s, Y], [1, P(v2)]);
    pair = [V, uv2];
    wrong = [[V, uv], [v2, uv2], [sqc(V), uv2], [V, pscale(uv, 4)], [pscale(V, 2), uv2], [sqc(V), uv]];
  } else {
    lhs = () => A.sq(A.bin(U, V, s));
    rhs = (X, Y) => A.add([1, X], [s, P(uv2)], [1, Y]);
    pair = [u2, v2];
    wrong = [[U, V], [u2, pscale(V, 2)], [nsq(U) || pscale(u2, 2), v2], [U, v2], [u2, V], [pscale(U, 2), pscale(V, 2)], [sqc(U), v2]];
  }
  const mk = (pr) => {
    if (!pr || !pr[0] || !pr[1] || pzero(pr[0]) || pzero(pr[1])) return null;
    const [X, Y] = pr.map(P);
    const l = type === 'box3' ? lhs() : lhs(X);
    const r = type === 'box3' ? rhs(X, Y) : rhs(Y);
    return { n: A.txt(render(X) + '<span class="sep">и</span>' + render(Y)), l, r, key: render(X) + '|' + render(Y) };
  };
  const xh = type === 'box1' ? render(lhs(BOX(1))) + OP('=') + render(rhs(BOX(2)))
    : type === 'box2' ? render(lhs(BOX(1))) + OP('=') + render(rhs(BOX(2)))
      : render(lhs()) + OP('=') + render(rhs(BOX(1), BOX(2)));
  const truth = (x) => req(ev(x.l), ev(x.r));
  const fill = () => {
    const i = ri(0, 1), p2 = pair.slice(); p2[i] = perturb(pair[i]); return mk(p2);
  };
  const sameP = (a, b) => a.key === b.key || truth(a) === true && truth(b) === true;
  const opts = sixOptions(mk(pair), wrong.map(mk), fill, sameP);
  return { q: 'Вставьте пропущенные одночлены (по порядку: 1 и 2)', x: xh, opts, chk: { t: 'stmt', want: true } };
}

// ---------- 7, 11, 21: вычисления ----------
function genCalc(lv, f) {
  let src, extra = [];
  const sq = (n) => A.sq(A.n(n));
  if (lv === 1) {
    if (f === 's') { const a = pick([20, 30, 40, 50, 60, 70, 80, 90, 100, 200]), b = a >= 100 ? ri(1, 3) : ri(1, 3); src = sq(a + b); extra = [a * a + b * b, a * a + a * b + b * b, (a - b) * (a - b) + 0, a * a + 2 * a * b]; }
    else if (f === 'd') { const a = pick([20, 30, 40, 50, 60, 70, 80, 90, 100, 200]), b = ri(1, 3); src = sq(a - b); extra = [a * a - b * b, a * a - 2 * a * b - b * b, a * a + b * b, a * a - a * b + b * b]; }
    else { const a = pick([20, 30, 40, 50, 60, 70, 80, 90, 100]), b = ri(1, 4); src = A.mul(A.n(a - b), A.n(a + b)); extra = [a * a + b * b, a * a - 2 * b, a * a - b, (a - b) * (a - b)]; }
  } else if (lv === 2) {
    const r = pick(f === 'q' ? ['dsq', 'prod'] : f === 's' ? ['big+', 'fold+'] : ['big-', 'fold-']);
    if (r === 'dsq') { // 73² − 27²: сумма — круглое число
      const s = pick([50, 100, 100, 150, 200]); let a = ri(Math.ceil(s / 2) + 1, s - 3); const b = s - a;
      src = A.add([1, sq(a)], [-1, sq(b)]); extra = [(a - b) * (a - b), (a - b) * s + 100, (a - b) * 10, a * a - b];
    } else if (r === 'prod') { const a = pick([40, 50, 60, 70, 80, 90, 100, 200, 300]), b = ri(1, 9); src = A.mul(A.n(a - b), A.n(a + b)); extra = [a * a + b * b, a * a - 2 * a * b, a * a - b, a * a - 10 * b]; }
    else if (r === 'big+' || r === 'big-') { const a = pick([100, 200, 300, 500, 1000]), b = ri(1, 5) * (r === 'big+' ? 1 : -1); src = sq(a + b); extra = [a * a + b * b, a * a - b * b, a * a + a * b + b * b, a * a + 2 * a * b]; }
    else { // 37² + 2·37·63 + 63²  или  87² − 2·87·37 + 37²
      const plus = r === 'fold+';
      const s = plus ? pick([50, 100, 100, 200]) : pick([10, 20, 30, 40, 50, 100]);
      let a, b;
      if (plus) { a = ri(11, s - 11); b = s - a; } else { b = ri(11, 69); a = b + s; }
      src = A.add([1, sq(a)], [plus ? 1 : -1, A.mul(A.n(2), A.n(a), A.n(b))], [1, sq(b)]);
      extra = [a * a + b * b, plus ? (a - b) * (a - b) : (a + b) * (a + b), s * s * 2, s * 100];
    }
  } else {
    const r = pick(f === 'q' ? ['frac-q', 'frac-q2', 'ratio'] : f === 's' ? ['fold+div'] : ['fold-div']);
    if (r === 'frac-q') { // (79² − 21²) / 58
      const s = pick([100, 100, 200, 50]); const a = ri(s / 2 + 2, s - 5), b = s - a;
      src = A.frac(A.add([1, sq(a)], [-1, sq(b)]), A.n(a - b)); extra = [a - b, s * (a - b), s / 10, (a - b) * (a - b)];
    } else if (r === 'frac-q2') { // (101² − 99²) / 400 и подобные
      const a = pick([51, 101, 201, 102, 52, 61, 71]), d = pick([1, 2, 3]); const b = a - 2 * d;
      const den = pick([(a + b), 2 * (a + b), (a - b) * (a + b) / 2]);
      src = A.frac(A.add([1, sq(a)], [-1, sq(b)]), A.n(den)); extra = [(a - b), 2 * d * 2, (a - b) * (a - b), 1, 4];
    } else if (r === 'ratio') { // (59² − 41²) / (68² − 32²): суммы равны, отношение разностей — «хорошее» число
      const s = pick([100, 100, 50, 60, 80]);
      let a, b, c, d;
      for (let i = 0; i < 50; i++) {
        const d2 = ri(1, Math.floor((s - 12) / 2)) * 2 - (s % 2 ? 1 : 0) + (s % 2 ? 0 : 0); // та же чётность, что у s
        const k = pick([Q(2), Q(3), Q(4), Q(1, 2), Q(1, 4), Q(3, 2), Q(5, 2), Q(2, 5)]);
        const d1 = qmul(Q(d2), k);
        if (d1.d !== 1 || d1.n % 2 !== s % 2 || d1.n >= s - 10 || d1.n === d2) continue;
        a = (s + d1.n) / 2; b = s - a; c = (s + d2) / 2; d = s - c; break;
      }
      if (!a) return genCalc(lv, f);
      src = A.frac(A.add([1, sq(a)], [-1, sq(b)]), A.add([1, sq(c)], [-1, sq(d)])); extra = [Q(c - d, a - b), Q(a - b, s), Q((a - b) * (a - b), (c - d) * (c - d))];
    } else { // (37² + 2·37·13 + 13²) / 50
      const plus = r === 'fold+div';
      const s = plus ? pick([50, 100, 40, 60, 80]) : pick([10, 20, 30, 40, 50]);
      let a, b; if (plus) { a = ri(11, s - 11); b = s - a; } else { b = ri(11, 49); a = b + s; }
      src = A.frac(A.add([1, sq(a)], [plus ? 1 : -1, A.mul(A.n(2), A.n(a), A.n(b))], [1, sq(b)]), A.n(s));
      extra = [s * s, a * a + b * b, 2 * s, s / 2];
    }
  }
  const val = pnum(evp(src));
  const cands = extra.map((x) => numOpt(Q(x))).concat(errValues(src).map((v) => { const p = rpoly(v); return p && pnum(p) ? numOpt(pnum(p)) : null; }));
  const near = nearNums(val, Math.abs(qval(val)) > 1000);
  const fill = () => numOpt(pick(near));
  return { q: lv === 3 ? 'Вычислите удобным способом' : 'Вычислите, используя формулу', x: render(src), opts: sixOptions(numOpt(val), cands, fill, sameVal), chk: { t: 'eqv', src } };
}

// ---------- 12, 17: выражения с корнями ----------
function genRoots(lv, f) {
  const n = pick(SQFREE), k = ri(1, 6);
  const R = (c, r) => mono(c, {}, r);
  let src;
  if (lv === 2) {
    if (f === 'q') {
      const t = pick(['a', 'b', 'c']);
      if (t === 'a') src = A.mul(A.bin(R(1, n), C(k), -1), A.bin(R(1, n), C(k), 1));
      else if (t === 'b') { const c = ri(2, 4); src = A.mul(A.bin(R(c, n), C(k), -1), A.bin(R(c, n), C(k), 1)); }
      else { let m = pick(SQFREE); if (m === n) m = n === 2 ? 3 : 2; src = A.mul(A.bin(R(1, Math.max(n, m)), R(1, Math.min(n, m)), -1), A.bin(R(1, Math.max(n, m)), R(1, Math.min(n, m)), 1)); }
    } else {
      const s = f === 'd' ? -1 : 1;
      const t = pick(['a', 'a', 'b', 'c']);
      if (t === 'a') src = chance(0.5) ? A.sq(A.bin(R(1, n), C(k), s)) : A.sq(A.bin(C(k), R(1, n), s));
      else if (t === 'b') { const c = ri(2, 3); src = A.sq(A.bin(R(c, n), C(k), s)); }
      else { let m = pick([2, 3, 5, 7]); if (m === n) m = n === 2 ? 3 : 2; src = A.sq(A.bin(R(1, Math.max(n, m)), R(1, Math.min(n, m)), s)); }
    }
  } else {
    const t = f === 'q' ? pick(['qq', 'qmix']) : f === 's' ? pick(['s-2', 'sum2']) : pick(['d+2', 'sum2d']);
    const kk = ri(1, 5);
    if (t === 's-2') src = A.add([1, A.sq(A.bin(R(1, n), C(kk), 1))], [-1, P(R(2 * kk, n))]); // (√n + k)² − 2k√n
    else if (t === 'd+2') src = A.add([1, A.sq(A.bin(C(kk), R(1, n), -1))], [1, P(R(2 * kk, n))]); // (k − √n)² + 2k√n
    else if (t === 'sum2') src = A.add([1, A.sq(A.bin(R(1, n), C(kk), 1))], [1, A.sq(A.bin(R(1, n), C(kk), -1))]); // (√n + k)² + (√n − k)²
    else if (t === 'sum2d') src = A.add([1, A.sq(A.bin(R(1, n), C(kk), 1))], [-1, A.sq(A.bin(R(1, n), C(kk), -1))]); // (√n + k)² − (√n − k)² = 4k√n
    else if (t === 'qq') { const c = ri(2, 3); src = A.add([1, A.mul(A.bin(R(c, n), C(kk), -1), A.bin(R(c, n), C(kk), 1))], [-1, P(C(c * c * n - 2 * kk * kk))]); }
    else src = A.add([1, A.mul(A.bin(R(1, n), C(kk), -1), A.bin(R(1, n), C(kk), 1))], [1, A.mul(A.bin(C(kk + 1), R(1, n), -1), A.bin(C(kk + 1), R(1, n), 1))]);
  }
  const val = evp(src);
  const cands = errValues(src).map((v) => { const p = rpoly(v); return p ? valOpt(p) : null; });
  const fill = () => valOpt(perturb(val));
  return { q: 'Найдите значение выражения', x: render(src), opts: sixOptions(valOpt(val), cands, fill, sameExpr), chk: { t: 'eqv', src } };
}

// ---------- 13: значение выражения при заданном значении переменной ----------
function genValue(f, o) {
  const v = pick(['a', 'x', 'b', 'y', 'c']);
  const X = pvar(v);
  let expr, val, vals;
  const t = pick({ s: ['s1', 's3'], d: ['d1', 'd3'], q: ['q1', 'q2'], sd: ['sd1'] }[f]);
  if (t === 's1' || t === 'd1') { // (a ± p)² − a(a ± q) = (±2p − q)·a + p²
    const s = t === 's1' ? 1 : -1;
    const p = ri(1, 9);
    const zero = chance(0.35); // a сокращается: ответ не зависит от a — ОГЭ любит давать «неудобное» a
    let qq = zero ? 2 * p * s : ri(1, 12) * sgn(); if (!zero && qq === 2 * p * s) qq += 1;
    expr = A.add([1, A.sq(A.bin(X, C(p), s))], [-1, A.mul(A.v(v), A.bin(X, C(Math.abs(qq)), qq < 0 ? -1 : 1))]);
    const coef = pnum(pcoef(evp(expr), v, 1));
    if (zero) val = o.roots && chance(0.6) ? null : Q(ri(1, 40) * sgn(), pick([7, 9, 11, 13, 17, 19]));
    else val = qdiv(Q(ri(1, 9) * sgn()), coef); // значение подбираем так, чтобы ответ был целым
  } else if (t === 's3' || t === 'd3') { // (ka ± b)² − ka(ka ± 2b) = b², при «неудобном» a
    const s = t === 's3' ? 1 : -1; const k = ri(2, 4);
    const Y = pick(['b', 'y', 'c'].filter((z) => z !== v));
    expr = A.add([1, A.sq(A.bin(M(k, v), pvar(Y), s))], [-1, A.mul(A.m(k, { [v]: 1 }), A.bin(M(k, v), M(2, Y), s))]);
    vals = { [v]: Q(ri(1, 30) * sgn(), pick([7, 9, 11, 13, 17])), [Y]: Q(ri(2, 9) * sgn()) };
  } else if (t === 'q1') { // (a − p)(a + p) − a(a − q) = q·a − p²
    const p = ri(1, 9), qq = ri(1, 9) * sgn();
    expr = A.add([1, A.mul(A.bin(X, C(p), -1), A.bin(X, C(p), 1))], [-1, A.mul(A.v(v), A.bin(X, C(Math.abs(qq)), qq < 0 ? -1 : 1))]);
    val = qdiv(Q(ri(1, 9) * sgn()), Q(-qq));
  } else if (t === 'q2') { // (a − p)(a + p) − (a − r)² = 2r·a − p² − r²
    const p = ri(1, 9), r = ri(1, 6);
    expr = A.add([1, A.mul(A.bin(X, C(p), -1), A.bin(X, C(p), 1))], [-1, A.sq(A.bin(X, C(r), -1))]);
    val = Q(ri(1, 9) * sgn(), 2 * r);
  } else { // (a + b)² − (a − b)² = 4ab
    const Y = pick(['b', 'y', 'c'].filter((z) => z !== v));
    expr = A.add([1, A.sq(A.bin(X, pvar(Y), 1))], [-1, A.sq(A.bin(X, pvar(Y), -1))]);
    const bb = ri(2, 9) * sgn(); vals = { [v]: Q(ri(1, 9) * sgn(), 4 * Math.abs(bb)), [Y]: Q(bb) };
  }
  let src = expr, x2;
  if (vals) {
    for (const k of Object.keys(vals)) src = subst(src, k, pconst(vals[k]));
    x2 = 'при ' + Object.keys(vals).map((k) => '<i>' + k + '</i>' + OP('=') + render(N(vals[k]))).join(', ');
  } else if (val) {
    src = subst(expr, v, pconst(val));
    x2 = 'при <i>' + v + '</i>' + OP('=') + render(N(val));
  } else { // a = √n: выражение от a не зависит
    const n = pick(SQFREE);
    src = subst(expr, v, prad(n));
    x2 = 'при <i>' + v + '</i>' + OP('=') + render(P(prad(n)));
  }
  const ans = evp(src);
  const cands = errValues(src).map((w) => { const p = rpoly(w); return p ? valOpt(p) : null; });
  // ошибка «подставил без упрощения неверно»: потерял минус перед скобкой
  const fill = () => { const q = pnum(ans); return q ? numOpt(pick(nearNums(q))) : valOpt(perturb(ans)); };
  return { q: 'Найдите значение выражения', x: render(expr), x2, opts: sixOptions(valOpt(ans), cands, fill, sameExpr), chk: { t: 'eqv', src } };
}

// ---------- 15: замаскированные формулы ----------
function genMasked(f, o) {
  const { U: U0, V: V0 } = pickUV(2, Object.assign({}, o, { frac: false }));
  const [U, V] = pnum(U0) ? [V0, U0] : [U0, V0];
  const u2 = sqP(U), v2 = sqP(V), uv2 = pscale(pmul(U, V), 2);
  let src, correct, cands;
  const neg = (n) => A.add([-1, n]);
  const t = pick({ s: ['ss1', 'ss2'], d: ['dd1', 'dd2'], q: ['qq1', 'qq2', 'qq3'] }[f]);
  if (t === 'ss1') { src = A.sq(A.bin(pneg(U), V, -1)); correct = A.sq(A.bin(U, V, 1)); cands = [neg(A.sq(A.bin(U, V, 1))), A.sq(A.bin(U, V, -1)), neg(A.sq(A.bin(U, V, -1))), P(psub(pneg(u2), v2)), P(psub(u2, v2)), P(padd(u2, v2)), P(psub(psub(pneg(u2), uv2), v2))]; }
  else if (t === 'ss2') { src = A.sq(A.bin(pneg(U), V, -1)); correct = P(padd(padd(u2, uv2), v2)); cands = [P(psub(psub(pneg(u2), uv2), v2)), P(padd(psub(u2, uv2), v2)), P(psub(u2, v2)), P(psub(padd(pneg(u2), uv2), v2)), P(padd(u2, v2)), neg(A.sq(A.bin(U, V, 1)))]; }
  else if (t === 'dd1') { src = A.sq(A.bin(V, U, -1)); correct = A.sq(A.bin(U, V, -1)); cands = [neg(A.sq(A.bin(U, V, -1))), A.sq(A.bin(U, V, 1)), P(psub(v2, u2)), P(psub(u2, v2)), neg(A.sq(A.bin(U, V, 1))), P(padd(padd(v2, uv2), u2))]; }
  else if (t === 'dd2') { src = A.sq(A.bin(pneg(U), V, 1)); correct = P(padd(psub(u2, uv2), v2)); cands = [P(padd(padd(u2, uv2), v2)), P(psub(pneg(u2), v2)), P(padd(psub(pneg(u2), uv2), v2)), P(psub(u2, v2)), neg(A.sq(A.bin(U, V, -1))), P(psub(v2, u2))]; }
  else if (t === 'qq1') { src = A.mul(A.bin(V, U, -1), A.p(padd(U, V))); correct = P(psub(v2, u2)); cands = [P(psub(u2, v2)), P(padd(u2, v2)), P(psub(pneg(u2), v2)), P(padd(psub(v2, uv2), u2)), A.sq(A.bin(V, U, -1)), P(psub(v2, pscale(U, 2)))]; }
  else if (t === 'qq2') { // 25 − (x + 1)² = (4 − x)(6 + x)
    const k = ri(3, 12), m = ri(1, k - 1), x = pvar(pick(['x', 'a', 'y']));
    src = A.add([1, P(C(k * k))], [-1, A.sq(A.bin(x, C(m), 1))]);
    correct = A.mul(A.bin(C(k - m), x, -1), A.bin(C(k + m), x, 1));
    cands = [A.mul(A.bin(C(k - m), x, -1), A.bin(C(k - m), x, 1)), A.mul(A.bin(C(k + m), x, -1), A.bin(C(k - m), x, 1)), A.mul(A.bin(C(k), x, -1), A.bin(C(k), x, 1)),
      A.mul(A.bin(C(k - m), x, 1), A.bin(C(k + m), x, -1)), A.mul(A.bin(x, C(k - m), -1), A.bin(x, C(k + m), 1)), A.sq(A.bin(C(k - m), x, -1))];
  } else { // (x − 3)² − 16 = (x − 7)(x + 1)
    const k = ri(2, 9), m = ri(1, 9), x = pvar(pick(['x', 'a', 'y'])); const s = sgn();
    src = A.add([1, A.sq(A.bin(x, C(m), s))], [-1, P(C(k * k))]);
    const r1 = s * m - k, r2 = s * m + k; // (x + sm − k)(x + sm + k)
    const lin = (c) => A.p(padd(x, C(c)));
    if (r1 === 0 || r2 === 0) return genMasked(f, o);
    correct = A.mul(lin(r1), lin(r2));
    cands = [A.mul(lin(-r1), lin(-r2)), A.mul(lin(s * m - k * k), lin(s * m + k * k)), A.mul(lin(s * m), lin(-s * m)), A.sq(lin(r1)), A.mul(lin(r1 + 1), lin(r2 - 1)), A.mul(lin(k - s * m), lin(r2))];
  }
  const fill = () => { const p = rpoly(ev(correct)); return opt(P(perturb(p))); };
  return { q: 'Какое выражение тождественно равно данному?', x: render(src), opts: sixOptions(opt(correct), cands.map((c) => opt(c)), fill, sameExpr), chk: { t: 'eqv', src } };
}

// ---------- 16: упростить выражение ----------
function genSimplify(f, o) {
  const v = pick(['x', 'a', 'y', 'b', 'm']); const X = pvar(v);
  const p = ri(1, 9), qq = ri(1, 9), k = ri(2, 5);
  const lin = (c, s, n) => A.bin(M(c, v), C(n), s);
  const two = o.two && chance(0.35);
  const [a, b] = two ? pick(VAR2) : [v, null];
  let src;
  const t = pick({ s: ['s1', 's2'], d: ['d1', 'd2', 'd3'], q: ['q1', 'q2'], sd: ['sd1', 'sd2', 'sd3'], sq: ['sq1', 'sq2'], dq: ['dq1', 'dq2'] }[f]);
  switch (t) {
    case 's1': src = A.add([1, A.sq(lin(1, 1, p))], [-1, A.mul(A.v(v), lin(1, 1, 2 * p + qq))]); break; // (x + p)² − x(x + 2p + q)
    case 's2': src = A.add([1, A.sq(lin(k, 1, p))], [-1, A.mul(A.m(k * k, { [v]: 1 }), lin(1, 1, qq))]); break; // (kx + p)² − k²x(x + q)
    case 'd1': src = A.add([1, A.sq(lin(1, -1, p))], [-1, A.mul(A.v(v), lin(1, -1, qq))]); break; // (x − p)² − x(x − q)
    case 'd2': src = A.add([1, A.mul(A.n(k), A.sq(lin(1, -1, p)))], [-1, A.mul(A.m(k, { [v]: 1 }), lin(1, -1, 2 * p))]); break; // k(x − p)² − kx(x − 2p) = kp²
    case 'd3': src = A.add([1, A.sq(lin(k, -1, p))], [1, A.m(2 * k * p, { [v]: 1 })]); break; // (kx − p)² + 2kpx
    case 'q1': src = A.add([1, A.mul(lin(1, -1, p), lin(1, 1, p))], [-1, A.mul(A.v(v), lin(1, 1, qq))]); break; // (x − p)(x + p) − x(x + q)
    case 'q2': src = A.add([1, A.mul(lin(k, 1, p), lin(k, -1, p))], [-1, A.mul(A.m(k * k, { [v]: 1 }), lin(1, -1, qq))]); break;
    case 'sd1': src = two ? A.add([1, A.sq(A.bin(M(1, a), M(k, b), 1))], [-1, A.sq(A.bin(M(1, a), M(k, b), -1))]) : A.add([1, A.sq(lin(1, 1, p))], [-1, A.sq(lin(1, -1, p))]); break; // (a + b)² − (a − b)²
    case 'sd2': src = A.add([1, A.sq(lin(k, 1, p))], [1, A.sq(lin(k, -1, p))]); break; // (kx + p)² + (kx − p)²
    case 'sd3': src = two ? A.add([1, A.sq(A.bin(M(k, a), pvar(b), -1))], [-1, A.mul(A.m(2 * k, { [a]: 1 }), A.bin(M(k, a), pvar(b), -1))]) : A.add([1, A.sq(lin(1, 1, p))], [-1, A.sq(lin(1, 1, qq === p ? p + 1 : qq))]); break;
    case 'sq1': src = A.add([1, A.sq(lin(1, 1, p))], [-1, A.mul(lin(1, -1, qq), lin(1, 1, qq))]); break; // (x + p)² − (x − q)(x + q)
    case 'sq2': src = A.add([1, A.mul(lin(k, -1, p), lin(k, 1, p))], [-1, A.sq(lin(k, 1, qq))]); break;
    case 'dq1': src = A.add([1, A.mul(lin(k, -1, p), lin(k, 1, p))], [-1, A.sq(lin(k, -1, p))]); break; // (kx − p)(kx + p) − (kx − p)²
    case 'dq2': src = two ? A.add([1, A.mul(A.bin(M(1, a), M(k, b), -1), A.bin(M(1, a), M(k, b), 1))], [1, A.sq(A.bin(M(k, b), M(1, a), -1))]) : A.add([1, A.mul(lin(1, -1, p), lin(1, 1, p))], [-1, A.sq(lin(1, -1, qq))]); break;
  }
  const correct = P(evp(src));
  return exprTask('Упростите выражение', src, correct, errNodes(src), 'expanded');
}

// ---------- 18, 19: дроби ----------
function fracTemplate(f, o, forValue) {
  const v = pick(['x', 'a', 'y', 'b']); const X = pvar(v);
  const p = ri(1, 9), k = ri(2, 6);
  const L = (s, c) => A.bin(X, C(c), s);
  const lst = { q: ['D3', 'D4', 'D7'], sq: ['D2', 'D6'], dq: ['D1', 'D5'] }[f].filter((t) => !(forValue && (t === 'D6')) && (t !== 'D6' || o.two));
  const t = pick(lst.length ? lst : ['D3']);
  let num, den, correct, wrong = [];
  const sq = (s) => P(evp(A.sq(L(s, p))));
  const dsq = P(psub(sqP(X), C(p * p)));
  switch (t) {
    case 'D1': num = dsq; den = sq(-1); correct = A.frac(L(1, p), L(-1, p)); wrong = [A.frac(L(-1, p), L(1, p)), A.n(1), A.frac(A.n(1), L(-1, p)), A.frac(A.n(-p * p), P(padd(M(-2 * p, v), C(p * p)))), A.frac(L(1, p), L(1, p)), A.frac(L(1, p), A.bin(C(p), X, -1))]; break;
    case 'D2': num = sq(1); den = dsq; correct = A.frac(L(1, p), L(-1, p)); wrong = [A.frac(L(-1, p), L(1, p)), A.frac(L(1, p), A.bin(C(p), X, -1)), A.n(1), A.frac(P(padd(M(2 * p, v), C(p * p))), A.n(-p * p)), L(1, p), A.frac(A.n(1), L(-1, p))]; break;
    case 'D3': num = dsq; den = P(padd(M(p, v), C(p * p))); correct = A.frac(L(-1, p), A.n(p)); wrong = [A.frac(L(1, p), A.n(p)), L(-1, p), A.frac(A.p(psub(X, C(p * p))), A.n(p)), A.frac(L(-1, p), A.n(p * p)), A.frac(A.n(p), L(-1, p)), A.frac(L(1, p), A.n(-p))]; break;
    case 'D4': num = P(padd(M(k, v), C(k * p))); den = dsq; correct = A.frac(A.n(k), L(-1, p)); wrong = [A.frac(A.n(k), L(1, p)), A.frac(L(-1, p), A.n(k)), A.frac(A.n(1), L(-1, p)), A.frac(A.n(k * p), L(-1, p)), A.frac(A.n(k), A.bin(C(p), X, -1)), A.frac(A.n(k), A.p(psub(X, C(p * p))))]; break;
    case 'D5': num = sq(-1); den = P(psub(C(p * p), sqP(X))); correct = A.frac(A.bin(C(p), X, -1), A.bin(X, C(p), 1)); wrong = [A.frac(L(-1, p), L(1, p)), A.frac(L(1, p), L(-1, p)), A.n(-1), A.frac(A.bin(C(p), X, 1), L(-1, p)), A.n(1), A.frac(L(-1, p), A.bin(C(p), X, -1))]; break;
    case 'D6': { const [a, b] = pick(VAR2); const A1 = pvar(a), B1 = M(k, b);
      num = P(psub(sqP(A1), sqP(B1))); den = P(evp(A.sq(A.bin(A1, B1, 1)))); correct = A.frac(A.bin(A1, B1, -1), A.bin(A1, B1, 1));
      wrong = [A.frac(A.bin(A1, B1, 1), A.bin(A1, B1, -1)), A.frac(A.n(1), A.bin(A1, B1, 1)), A.frac(A.bin(A1, B1, -1), A.p(padd(A1, M(k * k, b)))), A.n(-1), A.frac(A.bin(B1, A1, -1), A.bin(A1, B1, 1)), A.frac(A.n(-k * k), A.n(2 * k))]; break; }
    case 'D7': { const U = M(k, v); num = P(psub(sqP(U), C(p * p))); den = A.bin(U, C(p), -1); correct = A.bin(U, C(p), 1);
      wrong = [A.bin(U, C(p), -1), A.bin(X, C(p), 1), A.p(padd(sqc(U), C(p))), A.bin(U, C(p * p), 1), A.p(padd(X, C(p))), A.n(1)]; break; }
  }
  return { v, src: A.frac(num, den), correct, wrong, t, p, k };
}
function genFrac(f, o) {
  const { src, correct, wrong } = fracTemplate(f, o, false);
  const fill = () => { const n = pick(wrong); return n && n.k === 'frac' ? opt(A.frac(n.d, n.n)) : null; };
  return { q: 'Сократите дробь', x: render(src), opts: sixOptions(opt(correct), wrong.map((c) => opt(c)), fill, sameExpr), chk: { t: 'eqv', src, form: 'reduced' } };
}
function genFracValue(f, o) {
  const T = fracTemplate(f, o, true);
  const { v, src, t, p, k } = T;
  let val;
  // значение подбираем так, чтобы после сокращения ответ был целым или «хорошей» десятичной дробью
  if (t === 'D1' || t === 'D2') val = qadd(Q(p), Q(1, pick([2, 4, 5, 10, 3, 7])) );
  else if (t === 'D5') val = qsub(Q(1, pick([2, 4, 5, 10])), Q(p));
  else if (t === 'D3') val = Q(p * ri(2, 9) * sgn() + p);
  else if (t === 'D4') val = qadd(Q(p), Q(k, pick([1, 2, 5, 10]) * sgn()));
  else val = Q(ri(-30, 30), pick([1, 2, 4, 5, 10]));
  // знаменатель не должен обращаться в ноль
  const den = rpoly(ev(src.d)) || ev(src.d).n;
  const dv = pnum(psubst(den, v, pconst(val)));
  if (!dv || qz(dv)) return genFracValue(f, o);
  const s2 = subst(src, v, pconst(val));
  const ans = pnum(evp(s2));
  if (!ans || (!isDec(ans) && ans.d > 9)) return genFracValue(f, o);
  const cands = T.wrong.map((w) => { try { const pp = rpoly(ev(subst(w, v, pconst(val)))); const q = pp && pnum(pp); return q ? numOpt(q) : null; } catch (e) { return null; } });
  const fill = () => numOpt(pick(nearNums(ans)));
  return { q: 'Найдите значение выражения', x: render(src), x2: 'при <i>' + v + '</i>' + OP('=') + render(N(val)), opts: sixOptions(numOpt(ans), cands, fill, sameVal), chk: { t: 'eqv', src: s2 } };
}

// ---------- 20: уравнения, которые после формул становятся линейными ----------
function genEquation(f, o) {
  const v = pick(['x', 'x', 'x', 'y', 'a']); const X = pvar(v);
  const lin = (c, s, n) => A.bin(M(c, v), C(n), s);
  const p = ri(1, 9), k = ri(2, 4);
  let qq = ri(1, 9); if (qq === p) qq = p === 9 ? 8 : p + 1;
  const special = chance(0.12);
  let r = chance(0.8) ? Q(ri(-9, 9)) : Q(ri(1, 9) * sgn(), pick([2, 3, 4, 5]));
  let L, Rf; // Rf(c) — правая часть с числом c
  const t = pick({ s: ['E1s'], d: ['E1d', 'E2', 'E5', 'E7'], q: ['E3', 'E6'], sd: ['E4', 'E9'], sq: ['E8', 'E10'], dq: ['E6', 'E11'] }[f]);
  switch (t) {
    case 'E1s': L = A.add([1, A.sq(lin(1, 1, p))], [-1, A.sq(lin(1, 1, qq))]); Rf = (c) => N(c); break; // (x + p)² − (x + q)² = c
    case 'E1d': L = A.add([1, A.sq(lin(1, -1, p))], [-1, A.sq(lin(1, -1, qq))]); Rf = (c) => N(c); break;
    case 'E2': L = A.sq(lin(1, -1, p)); Rf = (c) => A.p(padd(sqP(X), pconst(c))); break; // (x − p)² = x² + c
    case 'E3': L = A.mul(lin(k, -1, p), lin(k, 1, p)); { const m = ri(1, 9) * sgn(); Rf = (c) => A.p(padd(padd(M(k * k, v, 2), M(m, v)), pconst(c))); } break; // (kx − p)(kx + p) = k²x² + mx + c
    case 'E4': L = A.sq(lin(1, 1, p)); Rf = () => A.sq(lin(1, -1, qq)); break; // (x + p)² = (x − q)²
    case 'E5': L = A.add([1, A.mul(A.v(v), lin(1, 1, qq))], [-1, A.sq(lin(1, -1, p))]); Rf = (c) => N(c); break; // x(x + q) − (x − p)² = c
    case 'E6': L = A.add([1, A.mul(lin(1, 1, p), lin(1, -1, p))], [-1, A.mul(A.v(v), lin(1, sgn(), qq))]); Rf = (c) => N(c); break; // (x + p)(x − p) − x(x ± q) = c
    case 'E7': L = A.add([1, A.sq(lin(2, -1, p))], [-1, A.mul(A.m(4, { [v]: 1 }), lin(1, -1, qq))]); Rf = (c) => N(c); break; // (2x − p)² − 4x(x − q) = c
    case 'E8': L = A.add([1, A.sq(lin(1, 1, p))], [-1, P(C(qq))]); Rf = () => A.mul(lin(1, -1, k), lin(1, 1, k)); break; // (x + p)² − q = (x − k)(x + k)
    case 'E9': L = A.add([1, A.sq(lin(k, 1, p))], [-1, A.sq(lin(k, -1, qq))]); Rf = (c) => N(c); break; // (kx + p)² − (kx − q)² = c
    case 'E10': L = A.add([1, A.mul(lin(k, -1, qq), lin(k, 1, qq))], [-1, A.sq(lin(k, 1, p))]); Rf = (c) => N(c); break;
    case 'E11': L = A.add([1, A.sq(lin(1, -1, p))], [-1, A.mul(lin(1, -1, qq), lin(1, 1, qq))]); Rf = (c) => N(c); break;
  }
  // правая часть: подбираем число так, чтобы корень был r; для «особых» — так, чтобы x сократился
  let R, kind = 'root';
  if (Rf.length === 0) R = Rf();
  else {
    const diff0 = rpoly(rsub(ev(L), ev(Rf(q0)))); // L − R при c = 0; R(c) = R(0) + c
    if (pdegIn(diff0, v) > 1) throw new Error('уравнение не линейное: ' + t);
    const a1 = pnum(pcoef(diff0, v, 1)), a0 = pnum(pcoef(diff0, v, 0));
    if (special && a1 && !qz(a1)) {
      // «особое» уравнение: справа то же слагаемое с x, и x сокращается — любое число или корней нет
      const c = chance(0.4) ? a0 : qadd(a0, Q(ri(1, 9) * sgn()));
      R = P(padd(evp(Rf(c)), mono(a1, { [v]: 1 })));
    } else R = Rf(qadd(qmul(a1 || q0, r), a0)); // a1·r + a0 − c = 0
  }
  const diff = rpoly(rsub(ev(L), ev(R)));
  if (pdegIn(diff, v) > 1) throw new Error('уравнение не линейное: ' + t);
  const a1 = pnum(pcoef(diff, v, 1)), a0 = pnum(pcoef(diff, v, 0));
  if (a1 && !qz(a1)) { r = qneg(qdiv(a0, a1)); kind = 'root'; } else kind = qz(a0) ? 'any' : 'none';
  if (kind === 'root' && !isDec(r) && r.d > 5) return genEquation(f, o);
  const NONE = 'корней нет', ANY = '<i>' + v + '</i> — любое число';
  // вариант «x = 2» означает «единственный корень 2»
  const rootOpt = (q) => opt(A.txt('<i>' + v + '</i>' + OP('=') + render(N(q))), { val: Q(q) });
  const sp = (x) => opt(A.txt(x), { val: x });
  const correct = kind === 'root' ? rootOpt(r) : sp(kind === 'any' ? ANY : NONE);
  const cands = [];
  // корни «ошибочных» уравнений
  for (const s of ERR_SETS) {
    const st = { hit: false };
    try {
      const d = rpoly(rsub(eve(L, new Set(s), st), eve(R, new Set(s), st)));
      if (!st.hit || !d || pdegIn(d, v) > 1) continue;
      const b1 = pnum(pcoef(d, v, 1)), b0 = pnum(pcoef(d, v, 0));
      if (b1 && !qz(b1)) cands.push(rootOpt(qneg(qdiv(b0, b1))));
    } catch (e) { /* пропускаем */ }
  }
  if (kind === 'root') cands.push(rootOpt(qneg(r)), chance(0.5) ? sp(NONE) : sp(ANY), rootOpt(qadd(r, Q(1))));
  else { cands.push(sp(kind === 'any' ? NONE : ANY), rootOpt(q0), rootOpt(Q(1))); }
  const fill = () => rootOpt(kind === 'root' ? pick(nearNums(r)) : Q(ri(-9, 9)));
  return { q: 'Решите уравнение', x: render(L) + OP('=') + render(R), opts: sixOptions(correct, cands, fill, sameVal), chk: { t: 'eqn', L, R, v } };
}

// ---------- темы ----------
// id — постоянный номер (по нему в коде прогресса узнаётся тема): только дописывать, не менять.
// lv: 1 — база, 2 — ОГЭ, первая часть, 3 — ОГЭ, вторая часть.
const LEVELS = [
  { lv: 1, name: 'База', sub: 'Формулы в чистом виде' },
  { lv: 2, name: 'ОГЭ · первая часть', sub: 'Сложнее коэффициенты, две переменные, корни, «замаскированные» формулы' },
  { lv: 3, name: 'ОГЭ · вторая часть', sub: 'Упрощение, дроби, уравнения' },
];
const VT = (f, g, need) => ({ f, g, need });
const TOPICS = [
  { id: 1, lv: 1, t: 'Квадрат суммы', d: 'Раскрыть скобки', vs: [VT(['s'], (o) => genExpand('s', 1, o))] },
  { id: 2, lv: 1, t: 'Квадрат разности', d: 'Раскрыть скобки', vs: [VT(['d'], (o) => genExpand('d', 1, o))] },
  { id: 3, lv: 1, t: 'Разность квадратов: умножение', d: 'Перемножить скобки', vs: [VT(['q'], (o) => genExpand('q', 1, o))] },
  { id: 4, lv: 1, t: 'Разность квадратов: разложение', d: 'Разложить на множители', vs: [VT(['q'], (o) => genFold('q', 1, o))] },
  { id: 5, lv: 1, t: 'Свернуть в квадрат', d: 'Трёхчлен → квадрат двучлена', vs: [VT(['s'], (o) => genFold('s', 1, o)), VT(['d'], (o) => genFold('d', 1, o))] },
  { id: 6, lv: 1, t: 'Какое равенство верное', d: 'Найти верную формулу среди ошибок', vs: [VT(['*'], (o) => genStmt(1, o, true))] },
  { id: 7, lv: 1, t: 'Устный счёт', d: 'Считать в уме по формулам', vs: [VT(['s'], () => genCalc(1, 's')), VT(['d'], () => genCalc(1, 'd')), VT(['q'], () => genCalc(1, 'q'))] },
  { id: 8, lv: 2, t: 'Многочлен: сложные случаи', d: 'Две переменные, дроби, минус впереди', vs: [VT(['s'], (o) => genExpand('s', 2, o)), VT(['d'], (o) => genExpand('d', 2, o)), VT(['q'], (o) => genExpand('q', 2, o))] },
  { id: 9, lv: 2, t: 'Разложение: сложные случаи', d: 'Квадрат двучлена и разность квадратов', vs: [VT(['s'], (o) => genFold('s', 2, o)), VT(['d'], (o) => genFold('d', 2, o)), VT(['q'], (o) => genFold('q', 2, o))] },
  { id: 10, lv: 2, t: 'Пропущенный одночлен', d: 'Дополнить до квадрата двучлена', vs: [VT(['s'], (o) => genMissing(2, o, 's')), VT(['d'], (o) => genMissing(2, o, 'd'))] },
  { id: 11, lv: 2, t: 'Устный счёт · ОГЭ', d: 'Большие числа — по формулам', vs: [VT(['s'], () => genCalc(2, 's')), VT(['d'], () => genCalc(2, 'd')), VT(['q'], () => genCalc(2, 'q'))] },
  { id: 12, lv: 2, t: 'Выражения с корнями', d: 'Значение выражения с корнями', vs: [VT(['s'], () => genRoots(2, 's'), 'roots'), VT(['d'], () => genRoots(2, 'd'), 'roots'), VT(['q'], () => genRoots(2, 'q'), 'roots')] },
  { id: 13, lv: 2, t: 'Значение выражения', d: 'Сначала упростить, потом подставить', vs: [VT(['s'], (o) => genValue('s', o)), VT(['d'], (o) => genValue('d', o)), VT(['q'], (o) => genValue('q', o)), VT(['s', 'd'], (o) => genValue('sd', o))] },
  { id: 14, lv: 2, t: 'Найди ошибку', d: 'В каком равенстве ошибка', vs: [VT(['*'], (o) => genStmt(2, o, false))] },
  { id: 15, lv: 2, t: '«Замаскированные» формулы', d: 'Формулы в непривычной записи', vs: [VT(['s'], (o) => genMasked('s', o)), VT(['d'], (o) => genMasked('d', o)), VT(['q'], (o) => genMasked('q', o))] },
  { id: 16, lv: 3, t: 'Упростите выражение', d: 'Раскрыть скобки и привести подобные', vs: ['s', 'd', 'q', 'sd', 'sq', 'dq'].map((f) => VT(f.split(''), (o) => genSimplify(f, o))) },
  { id: 17, lv: 3, t: 'Упростите выражение с корнями', d: 'Корни и формулы вместе', vs: [VT(['s'], () => genRoots(3, 's'), 'roots'), VT(['d'], () => genRoots(3, 'd'), 'roots'), VT(['q'], () => genRoots(3, 'q'), 'roots')] },
  { id: 18, lv: 3, t: 'Сократите дробь', d: 'Разложить и сократить', vs: ['q', 'sq', 'dq'].map((f) => VT(f.split(''), (o) => genFrac(f, o))) },
  { id: 19, lv: 3, t: 'Значение дроби', d: 'Сократить, потом подставить', vs: ['q', 'sq', 'dq'].map((f) => VT(f.split(''), (o) => genFracValue(f, o))) },
  { id: 20, lv: 3, t: 'Уравнения', d: 'После формул — линейное уравнение', vs: ['s', 'd', 'q', 'sd', 'sq', 'dq'].map((f) => VT(f.split(''), (o) => genEquation(f, o))) },
  { id: 21, lv: 3, t: 'Вычислите удобным способом', d: 'Дроби из больших чисел', vs: [VT(['s'], () => genCalc(3, 's')), VT(['d'], () => genCalc(3, 'd')), VT(['q'], () => genCalc(3, 'q'))] },
];
const TOPIC = {}; TOPICS.forEach((t) => { TOPIC[t.id] = t; });
const FORMULAS = [
  { f: 's', name: 'Квадрат суммы', l: A.sq(A.bin(pvar('a'), pvar('b'), 1)), r: P(evp(A.sq(A.bin(pvar('a'), pvar('b'), 1)))) },
  { f: 'd', name: 'Квадрат разности', l: A.sq(A.bin(pvar('a'), pvar('b'), -1)), r: P(evp(A.sq(A.bin(pvar('a'), pvar('b'), -1)))) },
  { f: 'q', name: 'Разность квадратов', l: P(psub(sqP(pvar('a')), sqP(pvar('b')))), r: A.mul(A.bin(pvar('a'), pvar('b'), -1), A.bin(pvar('a'), pvar('b'), 1)) },
];

// какие варианты темы доступны при настройках o = {two, frac, roots, f: ['s','d','q']}
function variantsOf(topic, o) {
  return topic.vs.filter((x) => (!x.need || o[x.need]) && (x.f[0] === '*' ? o.f.length > 0 : x.f.every((ff) => o.f.includes(ff))));
}
const topicOn = (topic, o) => variantsOf(topic, o).length > 0;

// одно задание по теме; recent — тексты последних заданий, чтобы не повторяться
function genTask(topicId, o, recent) {
  const topic = TOPIC[topicId];
  const vs = variantsOf(topic, o);
  if (!vs.length) throw new Error('тема выключена настройками');
  let task = null;
  for (let i = 0; i < 30; i++) {
    try {
      task = vs[Math.floor(RND() * vs.length)].g(o);
    } catch (e) {
      if (i === 29) throw e;
      continue;
    }
    const key = task.q + '|' + task.x + '|' + (task.x2 || '') + (task.x ? '' : '|' + task.opts.map((x) => x.h).sort().join('|'));
    task.key = key;
    if (!recent || !recent.includes(key)) break;
  }
  task.topic = topicId;
  task.wide = task.wide || task.opts.some((x) => plain(x.h).length > 12);
  return task;
}
