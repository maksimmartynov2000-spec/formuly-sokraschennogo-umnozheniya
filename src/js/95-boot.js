// ===================== Запуск, тема =====================
function applyTheme(t) {
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

// ---------- запуск ----------
function boot() {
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
  $('#veil').addEventListener('click', closeSheet);
  window.addEventListener('scroll', () => $('#appbar').classList.toggle('sc', window.scrollY > 4), { passive: true });
  window.addEventListener('resize', fitTask); // повернули телефон или планшет
  // незаконченный микс: открываем раздел «Микс», там кнопка «Продолжить»
  const p = me();
  if (p && p.run) UI.tab = 'mix';
  show();
  document.addEventListener('visibilitychange', dayTurn);
  window.addEventListener('pageshow', dayTurn);
  setInterval(dayTurn, 30000); // полночь, пока приложение на экране
  cloudStart(); // раньше updStart: при сворачивании сначала отправить прогресс, потом обновляться
  updStart();
  if (saveFail) afterSplash(() => toast('Не получается сохранять прогресс: возможно, включён частный режим браузера', 6000));
}
// для проверок (tools/check.js)
window.__app = { get build() { return BUILD; }, get on() { return UPD_ON; }, get found() { return updNew; }, check: updCheck, busy: isBusy, splashGone: () => splashGone, ui: UI, me, db: () => DB, seed: (n) => seedRnd(n) };
window.__upd = window.__app;
boot();
