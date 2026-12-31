'use strict';
const test = require('node:test'), ok = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
for (const f of fs.readdirSync(path.join(root, 'lang'))) require(`../lang/${f}`);
const L = globalThis.TiTo.lang, holes = x => (x.match(/\{\w+\}/g) ?? []).sort().join();

test('every language has every text, with the same gaps to fill', () => {
  for (const [l, words] of Object.entries(L)) for (const [k, en] of Object.entries(L.en)) {
    ok.ok(words[k], `${l}.${k} is missing`);
    if (typeof en === 'string') ok.equal(holes(words[k]), holes(en), `${l}.${k}`);
  }
  for (const w of Object.values(L)) { ok.deepEqual(w.about.sections.map(s => s[1].length), L.en.about.sections.map(s => s[1].length)); ok.deepEqual([w.example.names.length, w.example.notes.length], [4, 4]); }
});
test('the page only asks for words that exist', () => { for (const [, k] of read('js/app.js').matchAll(/\bt\('(\w+)'/g)) ok.ok(L.en[k], k); });
test('offline copy and index.html hold every file', () => {
  const list = [...read('sw.js').match(/FILES = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
  for (const f of list) ok.ok(fs.existsSync(path.join(root, f)), f);
  for (const d of ['js', 'lang', 'css']) for (const f of fs.readdirSync(path.join(root, d))) { ok.ok(list.includes(`${d}/${f}`), `${f} missing in sw.js`); ok.ok(read('index.html').includes(`${d}/${f}`), `${f} missing in index.html`); }
});
test('nothing is fetched from elsewhere', () => { for (const f of ['index.html', 'css/style.css']) ok.ok(!/(src|href)="https?:|url\(["']?https?:/.test(read(f)), f); });
