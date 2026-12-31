'use strict';
process.env.TZ = 'Europe/Stockholm';
const test = require('node:test'), eq = require('node:assert').deepStrictEqual, ok = require('node:assert');
require('../js/model.js'); require('../js/text.js');
const T = globalThis.TiTo, H = T.HOUR, d = (...a) => new Date(...a);
const E = (a, b, projectId = 1, more = {}) => ({ id: +a, projectId, start: a.toISOString(), end: b.toISOString(), duration: b - a, description: '', ...more });
const R = (es, type, from, to, first = 1) => T.report(es, { type, from, to, first, projects: new Set(es.map(e => e.projectId)) });

test('hours past midnight are shared between the days, not counted twice', () => {
  const r = R([E(d(2025, 2, 10, 23), d(2025, 2, 11, 1))], 'daily', d(2025, 2, 10), d(2025, 2, 11));
  eq(r.map(p => p.total / H), [1, 1]);
});
test('monthly report that starts on the 31st leaves no month out', () => {
  const es = [E(d(2025, 0, 31, 10), d(2025, 0, 31, 11)), E(d(2025, 1, 10, 10), d(2025, 1, 10, 13))];
  eq(R(es, 'monthly', d(2025, 0, 31), d(2025, 2, 31)).map(p => [T.span(p), p.total / H]), [['2025-01-31', 1], ['2025-02-01 – 2025-02-28', 3]]);
});
test('weekly report reaches the last day, with either start of the week', () => {
  const es = [E(d(2025, 0, 13, 10), d(2025, 0, 13, 15)), E(d(2025, 0, 12, 10), d(2025, 0, 12, 11))];
  eq(R(es, 'weekly', d(2025, 0, 1), d(2025, 0, 14)).map(p => T.span(p)), ['2025-01-06 – 2025-01-12', '2025-01-13 – 2025-01-14']);
  eq(R(es, 'weekly', d(2025, 0, 1), d(2025, 0, 14), 0).map(p => [T.span(p), p.total / H]), [['2025-01-12 – 2025-01-14', 6]]);
});
test('a report never has more or less time than the entries, whatever the cut', () => {
  let s = 3; const rnd = n => (s = s * 16807 % 2147483647) % n, es = [];
  for (let i = 0; i < 400; i++) { const a = d(2025, 0, 1, 0, rnd(365 * 1440)); es.push(E(a, new Date(+a + rnd(40 * 60) * 60000 + 1000))); }
  const [from, to] = [d(2025, 1, 3), d(2025, 10, 8)], want = T.sum(es, from, T.addDays(to, 1));
  for (const type of ['daily', 'weekly', 'monthly']) for (const first of [0, 1]) eq(R(es, type, from, to, first).reduce((n, p) => n + p.total, 0), want);
});
test('days with a clock change have 23 and 25 hours', () => {
  eq([[2, 30], [9, 26]].map(([m, x]) => { const [a, b] = T.period('daily', d(2025, m, x, 12)); return (b - a) / H; }), [23, 25]);
  eq(T.isoDate(T.week(d(2025, 2, 30, 12), 1)), '2025-03-24');
});
test('clock times are understood in many ways', () => {
  eq(['9', '930', '9.30', '09:30', '2145', '9:15 pm', '12 am', '24:00', '9:60', 'x', ''].map(T.parseTime), [[9, 0], [9, 30], [9, 30], [9, 30], [21, 45], [21, 15], [0, 0], null, null, null, null]);
});
test('changing times keeps the end after the start', () => {
  const e = E(d(2025, 4, 1, 9), d(2025, 4, 1, 10)), a = T.setTime(e, 'start', [14, 0]), b = T.setTime(a, 'end', [15, 0]);
  eq([T.isoDate(a.end), T.isoDate(b.end), T.ms(b) / H], ['2025-05-02', '2025-05-01', 1]);
  eq(T.ms(T.setTime(e, 'end', [0, 30])) / H, 15.5);
  eq(T.ms(T.setTime(E(d(2025, 4, 1, 9, 0, 30), d(2025, 4, 1, 10)), 'end', [9, 0])), 0);
  eq(T.setTime(E(d(2025, 4, 1, 9), d(2025, 4, 3, 10)), 'end', [8, 0]).duration / H, 47);
});
test('a new start date moves the entry, a new end date only the end', () => {
  const e = E(d(2025, 4, 1, 22), d(2025, 4, 2, 1)), a = T.setDate(e, 'start', d(2025, 3, 20));
  eq([T.isoDate(a.start), T.isoDate(a.end), T.ms(a) / H], ['2025-04-20', '2025-04-21', 3]);
  eq(T.setDate(e, 'end', d(2025, 3, 30)), null);
});
test('goals count only their own period and project', () => {
  const now = d(2025, 4, 14, 12), es = [E(d(2025, 4, 12, 9), d(2025, 4, 12, 14)), E(d(2025, 4, 11, 9), d(2025, 4, 11, 14)), E(d(2025, 4, 13, 9), d(2025, 4, 13, 10), 2)];
  eq(T.goalState({ id: 1, projectId: 1, hours: 10, period: 'weekly' }, es, now, 1).part, .5);
  eq(T.goalState({ id: 'overall', hours: 11, period: 'monthly' }, es, now, 1).part, 1);
});
test('the clock shows the last twelve hours', () => {
  const now = d(2025, 4, 1, 15); const [x, ...rest] = T.dial([E(d(2025, 4, 1, 14), d(2025, 4, 1, 15)), E(d(2025, 3, 30, 14), d(2025, 3, 30, 15))], now); eq([x, rest], [{ projectId: 1, from: 60, sweep: 30 }, []]);
});
test('old files are read, and what cannot be understood is counted', () => {
  const f = T.readFile(JSON.stringify({ projects: [{ id: 1, name: 'A', order: 0 }, { id: 2, name: 'A' }, { id: 2, name: 'B' }, null], timeEntries: [{ id: 5, projectId: 1, start: '2024-08-10T09:00:00.000Z', end: '2024-08-10T11:30:00.000Z', duration: 9000000, description: 'x', order: 0 }, { projectId: 2, start: '2024-08-10T09:00:00.000Z', end: '2024-08-10T10:00:00.000Z' }, { projectId: 9, start: 1, end: 2 }, { projectId: 1, start: 'no', end: 'no' }] }));
  eq([f.projects.map(p => p.name), f.timeEntries.map(e => [e.id, e.duration]), f.timeGoals, f.skipped], [['A', 'A (2)'], [[5, 9000000], [undefined, 3600000]], [], 4]);
  eq([T.readFile('nope'), T.readFile('{}'), T.readFile('[]')], [null, null, null]);
});
test('what is written can be read again unchanged', () => {
  const x = T.example(['A', 'B', 'C', 'D'], [['a'], ['b'], ['c'], ['d']], d(2025, 5, 15, 12)), f = T.readFile(T.writeFile(x));
  eq([f.projects, f.timeEntries, f.skipped], [x.projects, x.timeEntries, 0]); eq(f.timeGoals.map(g => [g.projectId ?? g.id, g.hours, g.period]), [[1, 10, 'weekly'], ['overall', 120, 'monthly']]);
  const n = T.newInFile(x, f); eq([n.projects.length, n.entries.length], [0, 0]);
});
test('csv and markdown survive quotes, bars and line breaks', () => {
  const r = R([E(d(2025, 0, 1, 9), d(2025, 0, 1, 10), 1, { description: 'a "b" | c\nd, e' })], 'daily', d(2025, 0, 1), d(2025, 0, 1)), w = { title: 'R', none: '-', col: c => c, project: () => 'P' };
  eq(T.csv(r, T.COLUMNS, w), '\ufeff"period","totalTime","description","timeSpent","project"\r\n"2025-01-01","01:00:00","a ""b"" | c\nd, e","01:00:00","P"\r\n');
  ok(T.markdown(r, T.COLUMNS, w).includes('a "b" \\| c d, e'));
});
