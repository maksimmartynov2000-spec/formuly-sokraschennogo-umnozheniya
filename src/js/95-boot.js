// ===================== Запуск, тема =====================
function applyTheme(t) {
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

// ---------- запуск ----------
function boot() {
  drawLang(); drawName();
  if (window.appUpdated) { // человек возвращается туда, где был: заставку не показываем (в разметке её прячет класс upd)
    splashGone = true;
    const el = document.getElementById('splash');
    if (el) el.remove();
  } else { splashStart(); splashHide(); }
  applyTheme(store.get('theme', 'auto'));
  loadDb();
  dailyBackup();
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  document.addEventListener('input', (e) => { entryInput(e.target); sheetInput(e.target); });
  $('#veil').addEventListener('click', closeSheet);
  window.addEventListener('scroll', () => $('#appbar').classList.toggle('sc', window.scrollY > 4), { passive: true });
  window.addEventListener('resize', () => { fitTitle(); fitTask(); }); // повернули телефон или планшет
  // незаконченный микс: открываем раздел «Микс», там кнопка «Продолжить»
  const p = me();
  if (p && p.run) UI.tab = 'mix';
  show();
  document.addEventListener('visibilitychange', dayTurn);
  window.addEventListener('pageshow', dayTurn);
  setInterval(dayTurn, 30000); // полночь, пока приложение на экране
  entryFresh();
  cloudStart(); // раньше updStart: при сворачивании сначала отправить прогресс, потом обновляться
  updStart();
  if (saveFail) afterSplash(() => toast(U('saveFail'), 6000));
}
// для проверок (tools/check.js)
window.__app = { get build() { return BUILD; }, get on() { return UPD_ON; }, get found() { return updNew; }, check: updCheck, busy: isBusy, waiting: () => entryWait || meWait, splashGone: () => splashGone, ui: UI, me, db: () => DB, seed: (n) => seedRnd(n),
  lang: LANG, setLang: (ui, task) => { pickLang('ui', ui); pickLang('task', task); }, missing: window.L10N.missing, device: deviceOf, installHtml, gen: genTask, taskQ, taskX, show, openSheet, closeSheet, report: () => reportText(me()) };
window.__upd = window.__app;
boot();
