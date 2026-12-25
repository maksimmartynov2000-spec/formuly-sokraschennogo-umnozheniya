// Таблица всех фраз на семи языках: docs/phrases.md. Запуск: node tools/phrases.js  (tests/lang.js проверяет, что она свежая)
const fs = require('fs');
const path = require('path');
const { load } = require('../tests/load');
const FILE = path.join(__dirname, '..', 'docs', 'phrases.md');
function table() {
  const { L10N } = load(), src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8');
  const cell = (v) => (v === undefined ? '' : typeof v === 'string' ? v : Object.entries(v).map(([k, x]) => k + ': ' + x).join('<br>')).replace(/\|/g, '\\|').replace(/<(\/?)b>/g, '**').replace(/[\u00a0\u202f]/g, ' ');
  const part = (title, note, keys) => '## ' + title + '\n\n' + note + '\n\n| Ключ | ' + L10N.list.map((l) => l.name).join(' | ') + ' |\n|' + '---|'.repeat(L10N.list.length + 1) + '\n'
    + keys.map((k) => '| `' + k + '` | ' + L10N.ids.map((id) => cell(L10N.dict[id][k])).join(' | ') + ' |').join('\n') + '\n';
  const all = Object.keys(L10N.dict.ru), from = (f) => all.filter((k) => new RegExp('\\b' + k + ': ').test(src(f))), own = from('05-words.js'), acc = from('04-words-accounts.js'), task = own.filter((k) => /^(q[A-Z]|x[A-Z]|splash$)/.test(k));
  return '# Фразы «Формул сокращённого умножения» на семи языках\n\nСобрано командой `node tools/phrases.js` из `src/js/04-words-shared.js`, `src/js/04-words-accounts.js` и `src/js/05-words.js` — руками не править.\nВ фигурных скобках — подстановки; `one / few / many / other` — формы слова по числу; `[share]`, `[plus]`, `[dots]`, `[dotsv]` — значки в инструкциях.\n\n'
    + part('Задания', 'Показываются на языке заданий.', task) + '\n'
    + part('Формулы, темы и уровни', 'На языке интерфейса.', own.filter((k) => !task.includes(k))) + '\n'
    + part('Аккаунты, вход, «Ученик» и «Настройки»', 'На языке интерфейса; отчёт для репетитора — всегда по-русски. Файл `04-words-accounts.js` переносится в другие тренажёры без правок.', acc) + '\n'
    + part('Общие для тренажёров', 'На языке интерфейса; файл `04-words-shared.js` переносится в другие тренажёры без правок.', all.filter((k) => !own.includes(k) && !acc.includes(k)));
}
module.exports = { table, FILE };
if (require.main === module) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, table()); console.log('docs/phrases.md'); }
