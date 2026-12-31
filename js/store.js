'use strict';
// Keeps everything in the browser's own database: the same one, with the same shape, as every TiTo since 2024.
{
const T = globalThis.TiTo ??= {};
const STORES = ['projects', 'timeEntries', 'timeGoals'];
const s = T.store = { projects: [], timeEntries: [], timeGoals: [], mode: 'memory' };
let db = null, tell = null;
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('TimeTrackerDB', 2);
  r.onupgradeneeded = () => {
    const d = r.result, make = (n, ...ix) => { if (!d.objectStoreNames.contains(n)) { const o = d.createObjectStore(n, { keyPath: 'id', autoIncrement: true }); for (const [k, unique] of ix) o.createIndex(k, k, { unique }); } };
    make('projects', ['name', true]); make('timeEntries', ['projectId', false], ['description', false]); make('timeGoals', ['projectId', false]);
  };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const load = async () => { const tx = db.transaction(STORES); await Promise.all(STORES.map(async n => { s[n] = await done(tx.objectStore(n).getAll()); })); };

// Opens the database. If the browser won't lend one, TiTo works anyway but remembers nothing.
s.open = async onChange => {
  try {
    db = await open(); await load(); s.mode = 'saved'; db.onversionchange = () => db.close();
    try { const ch = new BroadcastChannel('tito'); ch.onmessage = async () => { if (s.mode === 'saved') { await load(); onChange(); } }; tell = () => ch.postMessage(1); } catch { tell = null; }
  } catch { db = null; s.mode = 'memory'; }
};

// Does a list of steps, all or none: ['put', store, row], ['del', store, id], ['clear', store].
// Returns the ids of the rows that were put, and the steps that undo it all.
s.run = async steps => {
  const old = (n, id) => s[n].find(r => r.id === id), undo = [], ids = [];
  if (s.mode === 'saved') {
    const tx = db.transaction(STORES, 'readwrite'), end = new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => no(tx.error); });
    const asked = [];
    for (const [what, n, x] of steps) { const o = tx.objectStore(n); asked.push(what === 'put' ? done(o.put(x)) : (what === 'del' ? o.delete(x) : o.clear(), null)); }
    const got = Promise.all(asked); got.catch(() => {}); await end; ids.push(...await got);
  } else for (const [what, n, x] of steps) ids.push(what !== 'put' ? null : x.id ?? Math.max(0, ...s[n].map(r => r.id).filter(Number.isFinite), ...ids.filter(Number.isFinite)) + 1);
  steps.forEach(([what, n, x], i) => {
    if (what === 'put') { const id = ids[i], was = old(n, id), row = { ...x, id }; undo.unshift(was ? ['put', n, was] : ['del', n, id]); s[n] = was ? s[n].map(r => r.id === id ? row : r) : [...s[n], row]; }
    if (what === 'del') { const was = old(n, x); if (was) undo.unshift(['put', n, was]); s[n] = s[n].filter(r => r.id !== x); }
    if (what === 'clear') { undo.unshift(...s[n].map(r => ['put', n, r])); s[n] = []; }
  });
  if (s.mode === 'saved') tell?.();
  return { ids, undo };
};
// Examples live in memory only. Leaving them brings back what is saved.
s.example = d => { Object.assign(s, structuredClone(d), { mode: 'example' }); };
s.leaveExample = async () => { if (db) { await load(); s.mode = 'saved'; } else Object.assign(s, { projects: [], timeEntries: [], timeGoals: [], mode: 'memory' }); };
}
