// ===================== Языки на этом устройстве =====================
// Язык интерфейса и язык заданий выбираются отдельно, выбор общий для устройства (не для профиля):
//   fsu:langUi, fsu:langTask — выбранные языки; fsu:setup — 'new' → 'done' (экраны первого запуска пройдены).
// Тренажёр без языков (APP.langs = false в 29-app.js): всё по-русски, ключей не заводим, выбора нет.
// U(ключ) — фраза на языке интерфейса, T(ключ) — на языке заданий, RU(ключ) — всегда по-русски (отчёт для репетитора).
//
// Задание внутри приложения всегда записано по-русски, как в версии 8: «Решите уравнение», «·», «0,5», «при x = 3», «корней нет».
// В таком виде оно лежит в хранилище и в appScreen, его же проверяет tests/gen.js. На язык заданий переводится только показ:
// taskQ — формулировка, taskX — условие и варианты, taskX2 — вторая строка условия («при x = 3»).
const LANG = (() => {
  if (!APP.langs) return { device: 'ru', first: false, ui: 'ru', task: 'ru', choose() {}, save() {}, done() {} };
  const L = window.L10N, nav = typeof navigator === 'undefined' ? {} : navigator;
  const dev = L.detect(nav.languages && nav.languages.length ? nav.languages : [nav.language || '']);
  let setup = store.get('setup', null);
  if (setup === null) {
    // До версии 9 этих ключей не было. Есть любой другой ключ приложения или страница открылась после обновления в фоне —
    // человек уже занимался: интерфейс и задания русские, экранов первого запуска нет.
    // Проверяется до заставки: она сама пишет ключи.
    let old = false;
    try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(APP.key)) old = true; } catch (e) { /* нет хранилища */ }
    if (old || window.appUpdated) { setup = 'done'; store.set('langUi', 'ru'); store.set('langTask', 'ru'); } else setup = 'new';
    store.set('setup', setup);
  }
  const saved = (k) => { const id = store.get(k, null); return L.has(id) ? id : dev; };
  const S = {
    device: dev, first: setup !== 'done', ui: saved('langUi'), task: saved('langTask'),
    choose(which, id) { S[which] = id; if (!S.first) S.save(); },
    save() { store.set('langUi', S.ui); store.set('langTask', S.task); },
    done() { S.first = false; S.save(); store.set('setup', 'done'); },
  };
  return S;
})();

// Название приложения — на языке интерфейса (решение от 24.12.2026); в отчёте для репетитора — русское (APP.ru).
// На экран «Домой» приложение ставится под коротким названием — в приглашении установить стоит оно.
const appName = (ui) => window.L10N.say(ui, ui, 'appName'), appShort = (ui) => window.L10N.say(ui, ui, 'appShort');
const sayIn = (ui, task, key, p) => window.L10N.say(ui, task, key, Object.assign({ app: key === 'instTitle' ? appShort(ui) : appName(ui), code: CODE_PREFIX, m: MASTER_N }, p));
const U = (key, p) => sayIn(LANG.ui, LANG.task, key, p);
const T = (key, p) => sayIn(LANG.task, LANG.task, key, p);
const RU = (key, p) => sayIn('ru', 'ru', key, p);
const taskLang = () => window.L10N.html(LANG.task);

// ---------- уровни, темы, формулы ----------
const levelName = (lv) => U('lv' + lv);
const topicName = (id) => U('t' + id);
const topicSub = (id) => U('d' + id);
const topicRu = (id) => RU('t' + id);
const formulaName = (f) => U('f' + f);

// ---------- задание на языке заданий ----------
const TASK_Q = {
  'Представьте в виде многочлена': 'qPoly', 'Разложите на множители': 'qFactor', 'Представьте в виде квадрата двучлена': 'qSquare',
  'Какое равенство верное?': 'qTrue', 'В каком равенстве ошибка?': 'qWrong', 'Вычислите, используя формулу': 'qCalc', 'Вычислите удобным способом': 'qQuick',
  'Какой одночлен нужно вставить вместо *, чтобы получился квадрат двучлена?': 'qMono', 'Какое слагаемое нужно вставить вместо *, чтобы получился квадрат двучлена?': 'qTerm',
  'Вставьте пропущенные одночлены (по порядку: 1 и 2)': 'qPair', 'Найдите значение выражения': 'qRoots', 'Какое выражение тождественно равно данному?': 'qSame',
  'Упростите выражение': 'qSimplify', 'Сократите дробь': 'qReduce', 'Решите уравнение': 'qSolve',
};
// x2 — вторая строка условия: значение выражения с буквами (по-китайски это другое слово)
const taskQ = (q, x2) => (TASK_Q[q] ? T(q === 'Найдите значение выражения' && x2 ? 'qValue' : TASK_Q[q]) : q); // незнакомое (задание сохранила другая версия) — как есть
// Числа: десятичный знак и разряды — как в стране. Русская запись — как в версии 8: разряды не отделяются.
function taskNum(s) {
  if (LANG.task === 'ru') return s;
  const r = window.L10N.rules[LANG.task];
  return s.replace(/\d+(?:,\d+)?/g, (m) => {
    const [a, b] = m.split(',');
    return (a.length >= r.groupMin ? a.replace(/\B(?=(\d{3})+$)/g, r.group) : a) + (b ? r.dec + b : '');
  });
}
const NB = '\u00a0';
// Условие или вариант ответа (html из 00-math.js и 10-gen.js): числа, знак умножения, «и» между ответами, «корней нет», «любое число»
function taskX(h) {
  if (LANG.task === 'ru') return h;
  if (h === 'корней нет') return T('xNone');
  const any = /^(<i>\w<\/i>) — любое число$/.exec(h);
  if (any) return T('xAny', { v: any[1] });
  const mul = window.L10N.rules[LANG.task].mul;
  return taskNum(String(h).replace('<span class="sep">и</span>', () => '<span class="sep">' + T('xAnd') + '</span>')).replace(/·/g, mul === '·' ? mul : NB + mul + NB);
}
// «при a = 1,5, b = 2»: запятая между равенствами — с пробелом, десятичная — без
function taskX2(x2) {
  if (LANG.task === 'ru' || !x2 || !x2.startsWith('при ')) return x2;
  const [a, b] = x2.slice(4).split(', ').map(taskX);
  return b ? T('xAt2', { a, b }) : T('xAt', { a });
}

// ---------- даты и проценты ----------
const dateText = (d, opt) => new Date(d).toLocaleString(LANG.ui === 'ru' ? 'ru-RU' : window.L10N.html(LANG.ui), opt);
const whenText = (ms) => dateText(ms, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const pctText = (a, b) => U('pct', { n: pct(a, b) });
const sentences = (...a) => a.filter(Boolean).join(LANG.ui === 'zh' ? '' : ' ');

// Название там, где его не рисует show(): вкладка браузера, заставка, подпись под значком.
// Подпись под значком: apple-mobile-web-app-title — для iPhone и iPad (берёт ли Safari её, когда есть манифест, проверить можно только на устройстве);
// Android и компьютер берут её из манифеста, он один и русский.
function drawName() {
  const name = appName(LANG.ui), short = appShort(LANG.ui);
  document.title = name;
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = short;
  document.querySelector('meta[name="application-name"]').content = short;
  const sp = document.getElementById('spTitle');
  if (!sp || sp.lang === window.L10N.html(LANG.ui)) return;
  sp.lang = window.L10N.html(LANG.ui);
  sp.classList.toggle('one', LANG.ui !== 'ru');
  if (LANG.ui === 'ru') sp.innerHTML = 'Формулы<span class="sp-t2">сокращённого умножения</span>'; else sp.textContent = name;
}
