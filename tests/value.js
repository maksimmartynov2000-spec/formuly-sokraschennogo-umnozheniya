// Значение того, что видно на экране (HTML) → функция от букв. Свой разборщик, без ядра генератора: для tests/lang.js.
const value = (h) => { let s = h.replace(/&nbsp;/g,'').replace(/<sup>(.*?)<\/sup>/g, '^($1)').replace(/<span class="rt">√<span>(.*?)<\/span><\/span>/g, 'R($1)');
  let p; do { p = s; s = s.replace(/<span class="fr[^"]*"><span>((?:(?!<span|<\/span>).)*)<\/span><span>((?:(?!<span|<\/span>).)*)<\/span><\/span>/g, '{$1:$2}'); } while (s !== p);
  s = s.replace(/<[^>]+>/g, '').replace(/{/g,'((').replace(/:/g,')/(').replace(/}/g,'))').replace(/−/g, '-').replace(/[·×]/g, '*').replace(/,/g, '.').replace(/\s/g, '');
  const T = s.match(/\d+(\.\d+)?|[a-z]|R|[-+*/^()]/g) || []; if (T.join('') !== s) throw Error('не прочитал: ' + h);
  let i = 0; const pk = () => T[i];
  const sum = (E) => { let v = term(E); while (pk() === '+' || pk() === '-') { const o = T[i++], w = term(E); v = o === '+' ? v + w : v - w; } return v; };
  const term = (E) => { let v = un(E); for (;;) { const c = pk(); if (c === '*') { i++; v *= un(E); } else if (c === '/') { i++; v /= un(E); } else if (c && !'+-)^'.includes(c)) v *= pw(E); else return v; } };
  const un = (E) => { if (pk() === '-') { i++; return -un(E); } if (pk() === '+') { i++; return un(E); } return pw(E); };
  const pw = (E) => { let v = at(E); if (pk() === '^') { i++; v = v ** at(E); } return v; };
  const at = (E) => { const c = T[i++]; if (c === '(') { const v = sum(E); if (T[i++] !== ')') throw Error('скобка: ' + h); return v; } if (c === 'R') return Math.sqrt(at(E)); if (/^\d/.test(c)) return +c; if (/[a-z]/.test(c)) { if (E[c] === undefined) throw Error('нет ' + c + ': ' + h); return E[c]; } throw Error('знак ' + c + ': ' + h); };
  return (E) => { i = 0; const v = sum(E); if (i !== T.length) throw Error('хвост ' + h); return v; }; };
const near = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
module.exports = { value, near };
