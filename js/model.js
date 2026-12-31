'use strict';
// All the arithmetic: time, periods, goals, reports, files. Knows nothing about the page or the database.
{
const T = globalThis.TiTo ??= {};
const HOUR = 3600000, COLOURS = 8;
const t = x => new Date(x).getTime();

// ---- Days, weeks, months. Built with the calendar, never by adding 24 hours, so summer time comes out right.
const day = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const week = (d, first = 1) => { d = day(d); return addDays(d, -((d.getDay() - first + 7) % 7)); };
const month = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), 1); };
const two = n => String(n).padStart(2, '0');
const isoDate = d => { d = new Date(d); return `${String(d.getFullYear()).padStart(4, '0')}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const isoTime = d => { d = new Date(d); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const fromIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s ?? ''); if (!m) return null; const d = new Date(+m[1], m[2] - 1, +m[3]); return isoDate(d) === s ? d : null; };
// The whole period that holds `now`: from its start up to, not including, the start of the next.
const period = (kind, now, first = 1) => {
  if (kind === 'daily') return [day(now), addDays(day(now), 1)];
  if (kind === 'weekly') { const w = week(now, first); return [w, addDays(w, 7)]; }
  const m = month(now); return [m, new Date(m.getFullYear(), m.getMonth() + 1, 1)];
};

// ---- Entries
const readable = e => e && Number.isFinite(t(e.start)) && Number.isFinite(t(e.end)) && e.start != null && e.end != null;
const ms = e => Math.max(0, t(e.end) - t(e.start));
// Only the part of an entry that lies within the period, so that no hour is counted twice.
const within = (e, from, to) => Math.max(0, Math.min(t(e.end), +to) - Math.max(t(e.start), +from));
const sum = (es, from = -Infinity, to = Infinity) => es.reduce((n, e) => n + within(e, from, to), 0);
const perProject = (es, from, to) => { const m = new Map(); for (const e of es) { const n = within(e, from, to); if (n) m.set(e.projectId, (m.get(e.projectId) ?? 0) + n); } return m; };
const newestFirst = (a, b) => t(b.start) - t(a.start) || (b.id ?? 0) - (a.id ?? 0);

const long = n => { const s = Math.floor(Math.max(0, n) / 1000); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const short = n => { const m = Math.round(Math.max(0, n) / 60000); return `${Math.floor(m / 60)}:${two(m % 60)}`; };

// Reads what people type: 9, 930, 9.30, 09:30, 21:15, 9:15 pm. Gives [hour, minute] or null.
const parseTime = s => {
  const m = /^(\d{1,2})(?:[:.,h ]?(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i.exec(String(s ?? '').trim()); if (!m) return null;
  let h = +m[1]; const min = +(m[2] ?? 0), half = m[3]?.[0].toLowerCase();
  if (half) { if (h < 1 || h > 12) return null; h = h % 12 + (half === 'p' ? 12 : 0); }
  return h < 24 && min < 60 ? [h, min] : null;
};
const at = (d, [h, m]) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
const times = (e, s, z) => ({ ...e, start: s.toISOString(), end: z.toISOString(), duration: Math.max(0, z - s) });
// New clock times for an entry. An end before the start means that it went past midnight.
const setTime = (e, which, hm) => {
  let s = new Date(e.start), z = new Date(e.end); const longer = z - s >= 24 * HOUR;
  if (which === 'start') s = at(s, hm); else z = at(z, hm);
  if (!longer) {
    z = new Date(s.getFullYear(), s.getMonth(), s.getDate(), z.getHours(), z.getMinutes(), z.getSeconds(), z.getMilliseconds());
    if (z < s) z = isoTime(z) === isoTime(s) ? new Date(s) : new Date(z.getFullYear(), z.getMonth(), z.getDate() + 1, z.getHours(), z.getMinutes(), z.getSeconds());
  } else if (z < s) return null;
  return times(e, s, z);
};
// A new start date moves the whole entry. A new end date moves only the end. Null if the end would come first.
const setDate = (e, which, d) => {
  const move = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n, x.getHours(), x.getMinutes(), x.getSeconds(), x.getMilliseconds());
  const s = new Date(e.start), z = new Date(e.end), old = which === 'start' ? s : z, n = Math.round((d - day(old)) / (24 * HOUR));
  const a = which === 'start' ? move(s, n) : s, b = move(z, n);
  return b < a ? null : times(e, a, b);
};

// ---- Goals
const goalState = (g, es, now, first) => { const [from, to] = period(g.period, now, first), done = sum(g.id === 'overall' ? es : es.filter(e => e.projectId === g.projectId), from, to), all = g.hours * HOUR; return { from, done, all, part: all > 0 ? done / all : 0 }; };

// ---- Reports: the range cut into days, weeks or months, each with its entries and its total. Empty periods are left out.
const report = (es, { type, from, to, projects, first = 1 }) => {
  const end = addDays(to, 1), mine = es.filter(e => projects.has(e.projectId) && within(e, from, end) > 0).sort((a, b) => t(a.start) - t(b.start)), out = [];
  for (let a = from; a < end;) {
    const next = period(type, a, first)[1], b = next < end ? next : end;
    const rows = mine.map(e => ({ e, ms: within(e, a, b) })).filter(r => r.ms);
    if (rows.length) out.push({ from: a, to: addDays(b, -1), total: rows.reduce((n, r) => n + r.ms, 0), rows });
    a = b;
  }
  return out;
};

// ---- The clock face: what was tracked in the last twelve hours, as angles from the top.
const angle = x => { const d = new Date(x); return (d.getHours() % 12 + d.getMinutes() / 60 + d.getSeconds() / 3600) * 30; };
const dial = (es, now) => { const from = +now - 11.75 * HOUR; return es.filter(e => within(e, from, now) > 0).map(e => { const a = Math.max(t(e.start), from), b = Math.min(t(e.end), +now); return { projectId: e.projectId, from: angle(a), sweep: (b - a) / HOUR * 30 }; }); };

// ---- Colours belong to the project, not to its place in the list.
const colour = (ps, p) => Number.isInteger(p?.color) ? ((p.color % COLOURS) + COLOURS) % COLOURS : 0;
const freeColour = ps => { const n = Array(COLOURS).fill(0); for (const p of ps) if (Number.isInteger(p.color)) n[colour(ps, p)]++; return n.indexOf(Math.min(...n)); };
const withColours = ps => { const out = ps.map(p => ({ ...p })); for (const p of out.slice().sort((a, b) => a.id - b.id)) if (!Number.isInteger(p.color)) p.color = freeColour(out); return out; };

// ---- Files. Reads every file that TiTo has ever written, and leaves out what can't be understood.
const readFile = text => {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (!d || !Array.isArray(d.projects) || !Array.isArray(d.timeEntries)) return null;
  const names = new Set(), ids = new Set(), projects = []; let skipped = 0;
  for (const p of d.projects) {
    const id = Number(p?.id), name = String(p?.name ?? '').trim();
    if (!Number.isInteger(id) || id < 1 || ids.has(id) || !name) { skipped++; continue; }
    let n = name; for (let i = 2; names.has(n); i++) n = `${name} (${i})`;
    names.add(n); ids.add(id); projects.push({ ...p, id, name: n, order: Number.isFinite(p.order) ? p.order : projects.length });
  }
  const seen = new Set(), timeEntries = [];
  for (const e of d.timeEntries) {
    const projectId = Number(e?.projectId);
    if (!readable(e) || !ids.has(projectId)) { skipped++; continue; }
    const id = Number.isInteger(e.id) && e.id > 0 && !seen.has(e.id) ? e.id : undefined; if (id) seen.add(id);
    const row = { ...e, projectId, start: new Date(e.start).toISOString(), end: new Date(e.end).toISOString(), description: String(e.description ?? '') };
    row.duration = ms(row); if (id) row.id = id; else delete row.id; timeEntries.push(row);
  }
  timeEntries.sort((a, b) => !a.id - !b.id); // rows with a number first, so that a new number never lands on theirs
  const goals = new Map();
  for (const g of Array.isArray(d.timeGoals) ? d.timeGoals : []) {
    const overall = g?.id === 'overall', projectId = Number(g?.projectId), hours = Number(g?.hours);
    if (!(hours > 0) || !['daily', 'weekly', 'monthly'].includes(g.period) || !(overall || ids.has(projectId))) { skipped++; continue; }
    goals.set(overall ? 'overall' : projectId, overall ? { id: 'overall', hours, period: g.period } : { projectId, hours, period: g.period });
  }
  return { projects, timeEntries, timeGoals: [...goals.values()], skipped };
};
const writeFile = s => JSON.stringify({ projects: s.projects, timeEntries: s.timeEntries, timeGoals: s.timeGoals }, null, 2);
// Adding a file to what is already here: projects meet by name, and entries that are already here are left out.
const newInFile = (s, f) => {
  const same = new Map(s.projects.map(p => [p.name, p.id])), key = (p, e) => `${p}|${t(e.start)}|${t(e.end)}|${e.description ?? ''}`;
  const here = new Set(s.timeEntries.map(e => key(e.projectId, e)));
  return { projects: f.projects.filter(p => !same.has(p.name)), idOf: p => same.get(p.name), entries: f.timeEntries.filter(e => { const p = f.projects.find(x => x.id === e.projectId), id = same.get(p.name); return id === undefined || !here.has(key(id, e)); }) };
};

// ---- Made-up examples, for looking around before you have anything of your own.
const example = (names, notes, now = new Date()) => {
  const projects = names.map((name, i) => ({ id: i + 1, name, order: i, color: i })), timeEntries = []; let id = 1, seed = 7;
  const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let back = 34; back >= 0; back--) {
    const d = addDays(now, -back), free = d.getDay() === 0 || d.getDay() === 6;
    let m = (free ? 10 : 8) * 60 + rnd(5) * 15;
    for (let k = free ? rnd(2) : 2 + rnd(3); k > 0; k--) {
      const p = rnd(9) % 4, len = 30 + rnd(9) * 15, s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m), z = new Date(+s + len * 60000);
      if (z < now) timeEntries.push({ id: id++, projectId: p + 1, start: s.toISOString(), end: z.toISOString(), duration: z - s, description: notes[p][rnd(notes[p].length)] });
      m += len + 15 + rnd(5) * 15;
    }
  }
  return { projects, timeEntries, timeGoals: [{ id: 1, projectId: 1, hours: 10, period: 'weekly' }, { id: 'overall', hours: 120, period: 'monthly' }] };
};

Object.assign(T, { HOUR, COLOURS, day, addDays, week, month, period, isoDate, isoTime, fromIso, readable, ms, within, sum, perProject, newestFirst, long, short, parseTime, setTime, setDate, goalState, report, angle, dial, colour, freeColour, withColours, readFile, writeFile, newInFile, example });
}
