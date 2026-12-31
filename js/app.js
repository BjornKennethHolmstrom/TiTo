'use strict';
// The page: draws the views and listens to the person using them.
{
const T = globalThis.TiTo, S = T.store;
const REPO = 'https://github.com/BjornKennethHolmstrom/TiTo', MORE = 'https://www.bjornkennethholmstrom.org/apps/tito';
const framed = (() => { try { return self !== top; } catch { return true; } })();
const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Settings share the browser's small storage with older versions of TiTo, under the same names.
const mem = {}, get = k => { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } };
const set = (k, v) => { mem[k] = v; try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* not remembered, still works */ } if (v === null) delete mem[k]; };

// ---- Words
const known = l => l && Object.hasOwn(T.lang, l);
const guess = () => { for (const l of navigator.languages ?? []) { const c = l.slice(0, 2).toLowerCase(), k = c === 'sv' ? 'se' : c; if (known(k)) return k; } return 'en'; };
let lang = known(get('titoLanguage')) ? get('titoLanguage') : guess();
const t = (k, v = {}) => (T.lang[lang][k] ?? T.lang.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
const loc = () => T.lang[lang].locale, count = (k, n) => t(k + (n === 1 ? '1' : 'N'), { x: n.toLocaleString(loc()) });
const dateText = (d, o) => new Intl.DateTimeFormat(loc(), o ?? { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }).format(d);
const hoursText = n => n.toLocaleString(loc(), { maximumFractionDigits: 1 });

// ---- State of the page. What is saved lives in the store.
let view = 'time', current = null, page = 1, editing = null, opened = null, opening = false, overallOpen = false, timerMem = null, reached = null, undoing = null, pendingFile = null;
let range = { kind: 'thisWeek', from: null, to: null };
const rep = { type: 'weekly', from: null, to: null, off: new Set(), cols: new Set(T.COLUMNS), page: 1, touched: false };
const sizes = [5, 10, 20, 30];
let perPage = Math.max(0, Math.min(1000, parseInt(get('titoPerPage') ?? '10', 10) || 0)), customSize = perPage > 0 && !sizes.includes(perPage);
const first = () => { const w = get('titoWeekStart'); if (w === '0' || w === '1') return +w; try { const l = new Intl.Locale(navigator.language), d = (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay; return d === 7 ? 0 : 1; } catch { return 1; } };
const goalsOn = () => get('timeGoalsEnabled') !== 'false';

const projects = () => S.projects.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
const project = id => S.projects.find(p => p.id === id);
const entries = () => { const ids = new Set(S.projects.map(p => p.id)); return S.timeEntries.filter(e => T.readable(e) && ids.has(e.projectId)); };
const goalFor = id => S.timeGoals.find(g => id === 'overall' ? g.id === 'overall' : g.projectId === id && g.id !== 'overall');
const goodGoal = g => g && g.hours > 0 && ['daily', 'weekly', 'monthly'].includes(g.period);
const colourOf = id => T.colour(S.projects, project(id));

// ---- The timer is only a note of when it began, so it survives a closed page and a restarted computer.
const timer = () => { let x = timerMem; if (S.mode !== 'example') { try { x = JSON.parse(get('titoTimer')); } catch { x = null; } } return x && Number.isFinite(x.start) && project(x.projectId) ? x : null; };
const setTimer = x => { if (S.mode === 'example') timerMem = x; else set('titoTimer', x && JSON.stringify(x)); };
const running = now => { const x = timer(); return x ? [{ projectId: x.projectId, start: new Date(x.start).toISOString(), end: new Date(Math.max(now, x.start)).toISOString() }] : []; };
const withRunning = (now = Date.now()) => [...entries(), ...running(now)];

// ---- Drawing. Everything is redrawn from the data, and the field being used keeps its place and its text.
const icon = { play: 'M7 4l13 8-13 8z', stop: 'M5 5h14v14H5z', x: 'M5 5l14 14M19 5L5 19', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', pen: 'M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', dots: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', a: 'M18 5l-7 7 7 7M6 5v14', b: 'M15 5l-7 7 7 7', c: 'M9 5l7 7-7 7', d: 'M6 5l7 7-7 7M18 5v14' };
const svg = n => `<svg class="i i-${n}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon[n]}"/></svg>`;
const iconButton = (n, act, label, more = '') => `<button type="button" class="icon" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}" ${more}>${svg(n)}</button>`;
const options = (xs, now) => xs.map(([v, x]) => `<option value="${esc(v)}"${String(v) === String(now) ? ' selected' : ''}>${esc(x)}</option>`).join('');
const dot = id => `<i class="dot" style="background:var(--c${colourOf(id)})"></i>`;
const periods = () => ['daily', 'weekly', 'monthly'].map(p => [p, t(p)]);

const goalBar = (g, es, now) => { const s = T.goalState(g, es, now, first()), text = t('goalOf', { x: hoursText(s.done / T.HOUR), y: hoursText(g.hours), z: t(g.period) }); return `<div class="goal${s.part >= 1 ? ' met' : ''}"><div class="bar" role="progressbar" aria-label="${esc(t('goal'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.floor(s.part * 100))}" aria-valuetext="${esc(text)}"><i style="width:${Math.min(100, s.part * 100).toFixed(1)}%"></i></div><small>${esc(text)}</small></div>`; };
const goalFields = (id, g) => `<div class="fields"><label>${esc(t('goal'))}<span class="unit"><input type="number" min="0" max="744" step="0.5" inputmode="decimal" data-k="goalHours-${id}" value="${g ? esc(g.hours) : ''}"> ${esc(t('hours'))}</span></label><select data-k="goalPeriod-${id}" aria-label="${esc(t('period'))}">${options(periods(), g?.period ?? 'weekly')}</select></div>`;

const projectList = (es, now) => {
  const totals = T.perProject(es, -Infinity, Infinity);
  return projects().map(p => {
    const g = goalFor(p.id), on = p.id === current;
    return `<li class="project${on ? ' on' : ''}" data-id="${p.id}" style="--c:var(--c${colourOf(p.id)})"><div class="line"><button type="button" class="icon grip" data-act="grip" data-k="grip-${p.id}" aria-label="${esc(t('moveProject', { x: p.name }))}" title="${esc(t('moveProject', { x: p.name }))}">${svg('grip')}</button><button type="button" class="pick" data-act="pick" data-k="pick-${p.id}" aria-pressed="${on}">${dot(p.id)}<span class="name">${esc(p.name)}</span><span class="sum">${T.short(totals.get(p.id) ?? 0)}</span></button>${iconButton('pen', 'edit', t('editProject', { x: p.name }), `aria-expanded="${editing === p.id}" data-k="edit-${p.id}"`)}</div>${goalsOn() && goodGoal(g) && editing !== p.id ? goalBar(g, es, now) : ''}${editing === p.id ? `<div class="edit" data-form="project" role="group"><label>${esc(t('projectName'))}<input data-k="name-${p.id}" value="${esc(p.name)}" maxlength="200" required></label><fieldset class="colours"><legend>${esc(t('colour'))}</legend>${Array.from({ length: T.COLOURS }, (_, i) => `<label title="${esc(t('colourN', { x: i + 1 }))}"><input type="radio" name="colour" value="${i}" data-k="colour-${i}" aria-label="${esc(t('colourN', { x: i + 1 }))}"${i === colourOf(p.id) ? ' checked' : ''}><i style="background:var(--c${i})"></i></label>`).join('')}</fieldset>${goalFields(p.id, g)}<div class="row"><button type="button" class="main" data-act="submit">${esc(t('save'))}</button><button type="button" data-act="edit">${esc(t('close'))}</button><button type="button" class="danger" data-act="deleteProject">${svg('bin')}${esc(t('deleteProject'))}</button></div></div>` : ''}</li>`;
  }).join('');
};
const overall = (es, now) => {
  if (!goalsOn()) return '';
  const g = goalFor('overall');
  if (overallOpen) return `<div class="edit overall" data-form="overall" role="group"><b>${esc(t('overallGoal'))}</b>${goalFields('overall', g)}<div class="row"><button type="button" class="main" data-act="submit">${esc(t('save'))}</button><button type="button" data-act="overall">${esc(t('close'))}</button>${g ? `<button type="button" data-act="dropOverall">${esc(t('remove'))}</button>` : ''}</div></div>`;
  return goodGoal(g) ? `<div class="overall"><div class="line"><b>${esc(t('overallGoal'))}</b>${iconButton('pen', 'overall', t('overallGoal'), 'data-k="overall"')}</div>${goalBar(g, es, now)}</div>` : `<button type="button" class="link overall" data-act="overall" data-k="overall">${esc(t('setOverall'))}</button>`;
};

const pager = (n, all, act) => all < 2 ? '' : `<nav class="pager" aria-label="${esc(t('page'))}">${iconButton('a', act, t('first'), `data-to="1" ${n === 1 ? 'disabled' : ''}`)}${iconButton('b', act, t('previous'), `data-to="${n - 1}" ${n === 1 ? 'disabled' : ''}`)}<label>${esc(t('page'))} <input type="number" min="1" max="${all}" value="${n}" data-k="${act}"></label><span>${esc(t('of', { x: all }))}</span>${iconButton('c', act, t('next'), `data-to="${n + 1}" ${n === all ? 'disabled' : ''}`)}${iconButton('d', act, t('last'), `data-to="${all}" ${n === all ? 'disabled' : ''}`)}</nav>`;
const entryRow = e => {
  const late = T.isoDate(e.start) !== T.isoDate(e.end), k = f => `data-k="${f}-${e.id}" data-field="${f}"`;
  return `<li class="entry" data-id="${e.id}"><div class="clocktimes"><input ${k('start')} class="t" value="${T.isoTime(e.start)}" aria-label="${esc(t('start'))}" autocomplete="off"><span>–</span><input ${k('end')} class="t" value="${T.isoTime(e.end)}" aria-label="${esc(t('end'))}" autocomplete="off">${late ? `<small class="late">${esc(t('nextDay', { x: dateText(new Date(e.end), { day: 'numeric', month: 'short' }) }))}</small>` : ''}</div><output>${T.long(T.ms(e))}</output><input ${k('description')} class="what" value="${esc(e.description)}" placeholder="${esc(t('description'))}" aria-label="${esc(t('description'))}">${iconButton('dots', 'open', t('more'), `aria-expanded="${opened === e.id}" data-k="open-${e.id}"`)}${iconButton('bin', 'deleteEntry', t('deleteEntry'), `data-k="bin-${e.id}"`)}${opened === e.id ? `<div class="fields more"><label>${esc(t('startDate'))}<input type="date" ${k('startDate')} value="${T.isoDate(e.start)}"></label><label>${esc(t('endDate'))}<input type="date" ${k('endDate')} value="${T.isoDate(e.end)}"></label><label>${esc(t('project'))}<select ${k('projectId')}>${options(projects().map(p => [p.id, p.name]), e.projectId)}</select></label></div>` : ''}</li>`;
};
const entryPanel = es => {
  const mine = es.filter(e => e.projectId === current).sort(T.newestFirst), pages = perPage ? Math.max(1, Math.ceil(mine.length / perPage)) : 1;
  page = Math.min(Math.max(1, page), pages);
  const shown = perPage ? mine.slice((page - 1) * perPage, page * perPage) : mine, days = new Map();
  for (const e of shown) { const d = T.isoDate(e.start); days.set(d, [...(days.get(d) ?? []), e]); }
  return `<section class="entries"><header class="line"><h1>${dot(current)}${esc(project(current).name)}</h1><button type="button" class="main" data-act="addEntry" data-k="addEntry">${svg('plus')}${esc(t('addEntry'))}</button></header>${shown.length ? [...days].map(([d, xs]) => `<h2 class="line"><span>${esc(dateText(T.fromIso(d)))}</span><span>${T.short(mine.filter(e => T.isoDate(e.start) === d).reduce((n, e) => n + T.ms(e), 0))}</span></h2><ul>${xs.map(entryRow).join('')}</ul>`).join('') : `<p class="empty">${esc(t('noEntries'))}</p>`}${mine.length ? `<footer class="line">${pager(page, pages, 'page') || '<span></span>'}${mine.length > sizes[0] ? `<label class="per">${esc(t('perPage'))} <select data-k="perPage">${options([...sizes.map(n => [n, n]), [0, t('all')], ['custom', t('custom')]], customSize ? 'custom' : perPage)}</select>${customSize ? ` <input type="number" min="1" max="1000" value="${perPage}" data-k="customSize" aria-label="${esc(t('perPage'))}">` : ''}</label>` : ''}<button type="button" class="link" data-act="removeAll">${esc(t('removeAll'))}</button></footer>` : ''}</section>`;
};
const addProject = big => `<div class="add${big ? ' big' : ''}" data-form="add"><input data-k="newProject" placeholder="${esc(t('newProject'))}" aria-label="${esc(t('newProject'))}" maxlength="200" autocomplete="off"><button type="button" class="${big ? 'main' : ''}" data-act="submit">${big ? '' : svg('plus')}${esc(t('add'))}</button></div>`;

const views = {
  time: () => {
    const now = Date.now(), es = withRunning(now);
    if (!S.projects.length) return `<section class="welcome"><h1>${esc(t('welcome'))}</h1><p>${esc(t('welcomeText'))}</p>${addProject(true)}${S.mode === 'example' ? '' : `<button type="button" class="link" data-act="example">${esc(t('tryExample'))}</button>`}</section>`;
    return `<div class="two"><section class="projects"><h1>${esc(t('projects'))}</h1><ul id="plist">${projectList(es, now)}</ul>${addProject()}${overall(es, now)}</section>${entryPanel(entries())}</div>`;
  },
  overview: () => {
    const now = Date.now(), es = withRunning(now), [from, to] = rangeDates(es), end = T.addDays(to, 1), bad = to < from, by = bad ? new Map() : T.perProject(es, from, end), total = [...by.values()].reduce((a, b) => a + b, 0);
    const list = projects().filter(p => by.get(p.id)), max = Math.max(...by.values(), 1), days = Math.round((end - from) / 864e5);
    const slices = list.map(p => ({ id: p.id, name: p.name, n: by.get(p.id) })).sort((a, b) => b.n - a.n);
    if (slices.length > 8) { const rest = slices.splice(7); slices.push({ id: 0, name: t('others'), n: rest.reduce((n, r) => n + r.n, 0) }); }
    return `<h1>${esc(t('overview'))}</h1><div class="ranges"><div class="chips">${['today', 'thisWeek', 'thisMonth', 'last7', 'last30', 'allTime'].map(k => `<button type="button" data-act="range" data-kind="${k}" data-k="range-${k}" aria-pressed="${range.kind === k}">${esc(t(k))}</button>`).join('')}</div><div class="fields"><label>${esc(t('from'))}<input type="date" data-k="rangeFrom" value="${T.isoDate(from)}"></label><label>${esc(t('to'))}<input type="date" data-k="rangeTo" value="${T.isoDate(to)}"></label></div></div>${bad ? `<p class="empty">${esc(t('badRange'))}</p>` : !total ? `<p class="empty">${esc(t('nothingInRange'))}</p>` : `<div class="two charts"><section><h2>${esc(t('distribution'))}</h2>${pie(slices, total)}</section><section><h2>${esc(t('perProject'))}</h2><ol class="bars">${list.map(p => { const n = by.get(p.id); return `<li><span class="name">${esc(p.name)}</span><span class="track"><i style="width:${(n / max * 100).toFixed(2)}%;background:var(--c${colourOf(p.id)})"></i></span><span class="num">${T.short(n)}</span><span class="num part">${percent(n / total)}</span></li>`; }).join('')}<li class="total"><span class="name">${esc(t('totalTime'))}</span><span class="track"></span><span class="num">${T.short(total)}</span><span class="num part"></span></li></ol></section></div>${days <= 31 ? `<section class="days"><h2>${esc(t('daysHeading'))}</h2>${bands(es, from, days)}</section>` : ''}`}`;
  },
  reports: () => {
    const ps = projects(); if (!rep.from) repDates();
    if (!ps.length) return `<h1>${esc(t('reports'))}</h1><p class="empty">${esc(t('noProjectYet'))}</p>`;
    return `<h1>${esc(t('reports'))}</h1><div class="two report"><section class="choose"><fieldset class="chips"><legend>${esc(t('reportType'))}</legend>${[['daily', 'day'], ['weekly', 'week'], ['monthly', 'month']].map(([k, n]) => `<label class="chip"><input type="radio" name="type" value="${k}" data-k="type-${k}"${rep.type === k ? ' checked' : ''}><span>${esc(t(n))}</span></label>`).join('')}</fieldset><div class="fields"><label>${esc(t('from'))}<input type="date" data-k="repFrom" value="${T.isoDate(rep.from)}"></label><label>${esc(t('to'))}<input type="date" data-k="repTo" value="${T.isoDate(rep.to)}"></label></div><fieldset class="chips sweep"><legend>${esc(t('projects'))}</legend>${ps.map(p => `<label class="chip"><input type="checkbox" data-project="${p.id}" data-k="rp-${p.id}"${rep.off.has(p.id) ? '' : ' checked'}><span>${dot(p.id)}${esc(p.name)}</span></label>`).join('')}</fieldset><div class="row"><button type="button" class="link" data-act="repAll">${esc(t('selectAll'))}</button><button type="button" class="link" data-act="repNone">${esc(t('selectNone'))}</button></div><fieldset class="chips"><legend>${esc(t('columns'))}</legend>${T.COLUMNS.map(c => `<label class="chip"><input type="checkbox" data-column="${c}" data-k="col-${c}"${rep.cols.has(c) ? ' checked' : ''}><span>${esc(t(c))}</span></label>`).join('')}</fieldset></section><section class="result">${reportResult()}</section></div>`;
  },
  data: () => {
    const last = get('titoLastExport'), seg = (name, xs, now) => `<div class="chips">${xs.map(([v, x]) => `<label class="chip"><input type="radio" name="${name}" value="${v}" data-k="${name}-${v}"${String(now) === String(v) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>`, sunday = new Date(2024, 0, 7), wd = n => dateText(T.addDays(sunday, n), { weekday: 'long' });
    return `<h1>${esc(t('data'))}</h1><div class="two"><section class="prose"><h2>${esc(t('yourData'))}</h2><p>${esc(t('dataText', { p: count('projects', S.projects.length), e: count('entries', S.timeEntries.length) }))}${last ? ` ${esc(t('lastExport', { x: dateText(new Date(+last)) }))}` : ''}</p>${framed ? `<p class="note">${esc(t('framed'))}</p>` : ''}<div class="row"><button type="button" class="main" data-act="export"${framed || !S.projects.length ? ' disabled' : ''}>${esc(t('export'))}</button><button type="button" data-act="import">${esc(t('import'))}</button><button type="button" class="danger" data-act="clear"${S.projects.length + S.timeEntries.length + S.timeGoals.length ? '' : ' disabled'}>${esc(t('clear'))}</button></div></section><section class="settings"><h2>${esc(t('settings'))}</h2><fieldset><legend>${esc(t('appearance'))}</legend>${seg('look', [['auto', t('auto')], ['false', t('light')], ['true', t('dark')]], get('darkMode') ?? 'auto')}</fieldset><fieldset><legend>${esc(t('weekStart'))}</legend>${seg('weekStart', [[1, wd(1)], [0, wd(0)]], first())}</fieldset><label class="check"><input type="checkbox" data-k="showGoals"${goalsOn() ? ' checked' : ''}> ${esc(t('showGoals'))}</label></section></div>`;
  },
  help: () => { const a = T.lang[lang].about; return `<div class="page"><h1>${esc(t('help'))}</h1><p class="lead">${esc(a.lead)}</p>${a.sections.map(([h, xs]) => `<section><h2>${esc(h)}</h2>${xs.map(x => `<p>${esc(x)}</p>`).join('')}</section>`).join('')}<p class="links"><a href="${MORE}">${esc(a.more)}</a><a href="${REPO}">${esc(a.source)}</a><a href="${REPO}/issues">${esc(a.mistake)}</a></p></div>`; },
};

// ---- Overview
const percent = x => (x > 0 && x < .01 ? '<' : '') + Math.max(x, .01).toLocaleString(loc(), { style: 'percent' });
const rangeDates = es => {
  const now = T.day(new Date()), k = range.kind;
  if (k === 'custom') return [range.from, range.to];
  if (k === 'thisWeek' || k === 'thisMonth') { const [a, b] = T.period(k === 'thisWeek' ? 'weekly' : 'monthly', now, first()); return [a, T.addDays(b, -1)]; }
  if (k === 'last7' || k === 'last30') return [T.addDays(now, k === 'last7' ? -6 : -29), now];
  if (k === 'allTime' && es.length) return [T.day(es.reduce((a, e) => Math.min(a, +new Date(e.start)), Infinity)), T.day(es.reduce((a, e) => Math.max(a, +new Date(e.end)), -Infinity))];
  return [now, now];
};
const pie = (xs, total) => {
  let a = 0; const at = (x, r) => { const v = x * 2 * Math.PI - Math.PI / 2; return `${(200 + r * Math.cos(v)).toFixed(2)} ${(200 + r * Math.sin(v)).toFixed(2)}`; };
  const parts = xs.map(x => { const b = a + x.n / total, d = xs.length === 1 ? 'M200 20A180 180 0 1 1 199.99 20Z' : `M200 200L${at(a, 180)}A180 180 0 ${b - a > .5 ? 1 : 0} 1 ${at(b, 180)}Z`, mid = (a + b) / 2, big = b - a > .07; a = b; const tip = `${x.name}: ${T.short(x.n)}, ${percent(x.n / total)}`; return `<path d="${d}" data-tip="${esc(tip)}" style="fill:${x.id ? `var(--c${colourOf(x.id)})` : 'var(--mute)'}"/>${big ? `<text x="${at(mid, xs.length === 1 ? 0 : 122).split(' ')[0]}" y="${at(mid, xs.length === 1 ? 0 : 122).split(' ')[1]}">${esc(percent(x.n / total))}</text>` : ''}`; });
  return `<figure class="pie"><svg viewBox="0 0 400 400" role="img" aria-label="${esc(xs.map(x => `${x.name} ${percent(x.n / total)}`).join(', '))}"><circle class="rim" cx="200" cy="200" r="192"/>${parts.join('')}</svg><figcaption>${xs.map(x => `<span>${x.id ? dot(x.id) : '<i class="dot" style="background:var(--mute)"></i>'}${esc(x.name)}</span>`).join('')}</figcaption></figure>`;
};
const bands = (es, from, n) => {
  const rows = Array.from({ length: n }, (_, i) => T.addDays(from, i)), today = T.isoDate(new Date());
  return `<div class="bands"><div class="scale" aria-hidden="true"><span></span><span class="hoursrow">${[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => `<i style="left:${h / 24 * 100}%">${h}</i>`).join('')}</span><span></span></div>${rows.map(d => {
    const end = T.addDays(d, 1), len = end - d, xs = es.filter(e => T.within(e, d, end));
    return `<div class="band${T.isoDate(d) === today ? ' today' : ''}"><span class="when">${esc(dateText(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="strip">${xs.map(e => { const a = Math.max(+new Date(e.start), +d), b = Math.min(+new Date(e.end), +end); return `<i data-tip="${esc(`${project(e.projectId).name}, ${T.isoTime(a)}–${b === +end ? '24:00' : T.isoTime(b)}${e.description ? `: ${e.description}` : ''}`)}" style="left:${((a - d) / len * 100).toFixed(3)}%;width:${((b - a) / len * 100).toFixed(3)}%;background:var(--c${colourOf(e.projectId)})"></i>`; }).join('')}</span><span class="num">${xs.length ? T.short(T.sum(xs, d, end)) : ''}</span></div>`;
  }).join('')}</div>`;
};

// ---- Reports
const repDates = () => { const now = T.day(new Date()); rep.from = T.period(rep.type, now, first())[0]; rep.to = now; rep.page = 1; };
const words = () => ({ title: t('reportTitle'), none: t('noDescription'), col: c => t(c), project: id => project(id)?.name ?? '' });
const makeReport = () => ({ data: T.report(entries(), { type: rep.type, from: rep.from, to: rep.to, first: first(), projects: new Set(S.projects.filter(p => !rep.off.has(p.id)).map(p => p.id)) }), cols: T.COLUMNS.filter(c => rep.cols.has(c)) });
const table = (rows, cols) => {
  let last = null; const w = words();
  return `<table><thead><tr>${cols.map(c => `<th scope="col" class="c-${c}">${esc(w.col(c))}</th>`).join('')}</tr></thead><tbody>${rows.map(({ p, r }) => { const fresh = p !== last; last = p; return `<tr${fresh ? ' class="fresh"' : ''}>${cols.map(c => `<td class="c-${c}">${esc(c === 'period' ? (fresh ? T.span(p) : '') : c === 'totalTime' ? (fresh ? T.long(p.total) : '') : c === 'description' ? r.e.description || w.none : c === 'timeSpent' ? T.long(r.ms) : w.project(r.e.projectId))}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
};
const reportResult = () => {
  const say = k => `<p class="empty">${esc(t(k))}</p>`;
  if (rep.to < rep.from) return say('badRange'); if (S.projects.every(p => rep.off.has(p.id))) return say('chooseProject'); if (!rep.cols.size) return say('chooseColumn');
  const { data, cols } = makeReport(); if (!data.length) return say('nothingInRange');
  const rows = data.flatMap(p => p.rows.map(r => ({ p, r }))), pages = Math.ceil(rows.length / 20); rep.page = Math.min(Math.max(1, rep.page), pages);
  return `<div class="line top"><p class="grand">${esc(t('totalTime'))} <b>${T.long(data.reduce((n, p) => n + p.total, 0))}</b></p><div class="row"><button type="button" data-act="csv"${framed ? ' disabled' : ''}>${esc(t('saveAs', { x: 'CSV' }))}</button><button type="button" data-act="md"${framed ? ' disabled' : ''}>${esc(t('saveAs', { x: 'Markdown' }))}</button><button type="button" data-act="print"${framed ? ' disabled' : ''}>${esc(t('printPdf'))}</button></div></div>${framed ? `<p class="note">${esc(t('framed'))}</p>` : ''}<div class="scroll" tabindex="0" role="region" aria-label="${esc(t('reportTitle'))}">${table(rows.slice((rep.page - 1) * 20, rep.page * 20), cols)}</div>${pager(rep.page, pages, 'repPage')}`;
};
const download = (text, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
const repName = () => `tito-${T.isoDate(rep.from)}-${T.isoDate(rep.to)}`;

// ---- Putting it on the page
const nav = () => ['time', 'overview', 'reports', 'data'].map(v => `<a href="#${v}"${v === view ? ' aria-current="page"' : ''}>${esc(t(v))}</a>`).join('');
let drawn = 0;
const draw = () => { clearTimeout(drawn); drawn = setTimeout(drawNow); };
const drawNow = () => {
  clearTimeout(drawn);
  const f = document.activeElement, k = f?.dataset?.k, was = k && 'value' in f && f.type !== 'radio' && f.type !== 'checkbox' && f.dataset.dirty ? f.value : null; let sel = null; try { sel = [f.selectionStart, f.selectionEnd]; } catch { /* not a text field */ }
  if (!project(current)) current = timer()?.projectId ?? (project(+get('titoProject')) ? +get('titoProject') : projects()[0]?.id ?? null);
  document.documentElement.lang = lang === 'se' ? 'sv' : lang; document.body.dataset.view = view;
  $('skip').textContent = t('skip'); $('nav').setAttribute('aria-label', t('views')); $('nav').innerHTML = nav();
  $('note').innerHTML = S.mode === 'example' ? `<p>${esc(t('exampleOn'))} <button type="button" data-act="leave">${esc(t('leaveExample'))}</button></p>` : S.mode === 'memory' && S.projects.length ? `<p>${esc(t('notSaved'))}</p>` : '';
  $('foot').innerHTML = `<a href="#help"${view === 'help' ? ' aria-current="page"' : ''}>${esc(t('help'))}</a>`;
  $('lang').setAttribute('aria-label', t('language')); $('lang').innerHTML = options(Object.keys(T.lang).map(l => [l, T.lang[l].name]), lang);
  $('main').innerHTML = views[view]();
  rail();
  if (k) { const n = document.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); if (was !== null) { n.value = was; n.dataset.dirty = 1; } if (sel?.[0] != null) try { n.setSelectionRange(...sel); } catch { /* fine */ } } }
};
// The blue panel with the clock.
const rail = () => {
  const x = timer(), ps = projects(), p = $('timerProject');
  p.innerHTML = ps.length ? options(ps.map(p => [p.id, p.name]), x?.projectId ?? current) : ''; p.hidden = !!x || !ps.length;
  $('timerLabel').textContent = !ps.length ? t('noProjectYet') : x ? project(x.projectId).name : t('timerFor'); $('timerLabel').classList.toggle('running', !!x);
  $('go').setAttribute('aria-label', `${t(x ? 'stopTimer' : 'startTimer')}${ps.length ? `: ${project(x?.projectId ?? current).name}` : ''}`); $('go').disabled = !ps.length;
  $('goText').innerHTML = `${svg(x ? 'stop' : 'play')}${esc(t(x ? 'stopTimer' : 'startTimer'))}`; document.body.classList.toggle('ticking', !!x);
  const d = $('doing'); d.hidden = !x; d.placeholder = t('whatNow'); d.setAttribute('aria-label', t('whatNow')); if (x && d !== document.activeElement) d.value = x.description ?? '';
  tick();
};
let minute = 0, wasRunning = null;
const tick = () => {
  const now = Date.now(), x = timer();
  if (!!x !== wasRunning && wasRunning !== null) { wasRunning = !!x; return draw(); } wasRunning = !!x; // started or stopped in another tab
  const long = x ? T.long(now - x.start) : '00:00:00'; $('elapsed').textContent = long;
  $('since').textContent = x ? t('since', { x: T.isoDate(x.start) === T.isoDate(now) ? T.isoTime(x.start) : dateText(new Date(x.start), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }) : '';
  document.title = x ? `${long} ${project(x.projectId).name}` : 'TiTo Time Tracker';
  T.setClock($('clock').firstElementChild, withRunning(now), now, !!x, colourOf);
  if (x) goalsReached(now);
  // Once a minute the sums and bars follow the clock, unless something is being written or dragged.
  const m = Math.floor(now / 60000); if (m !== minute) { minute = m; if (x && (view === 'time' || view === 'overview') && !dragging && !document.activeElement?.closest?.('main input, main select')) draw(); }
};
// Ticks on the timer's own seconds.
const ticking = () => { tick(); setTimeout(ticking, 1005 - Math.max(0, Date.now() - (timer()?.start ?? 0)) % 1000); };
const goalsReached = (now = Date.now(), quiet) => {
  const es = withRunning(now), met = new Map();
  for (const g of S.timeGoals) if (goodGoal(g) && (g.id === 'overall' || project(g.projectId))) { const s = T.goalState(g, es, now, first()); if (s.part >= 1) met.set(`${g.id}|${g.hours}|${g.period}|${+s.from}`, g); }
  if (reached && !quiet && goalsOn()) for (const [k, g] of met) if (!reached.has(k)) toast(t('goalReached', { x: `${g.id === 'overall' ? t('overallGoal') : project(g.projectId).name}, ${hoursText(g.hours)} ${t('hours')} ${t(g.period)}` }));
  reached = new Set(met.keys());
};

// ---- Messages, with a way back
let toastT = 0;
const toast = (text, undo) => { clearTimeout(toastT); undoing = undo ?? null; $('toast').innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button" data-act="undo">${esc(t('undo'))}</button>` : ''}${iconButton('x', 'hush', t('close'))}`; $('toast').className = 'show'; toastT = setTimeout(hush, undo ? 15000 : 6000); };
const hush = () => { if ($('toast').contains(document.activeElement) || $('toast').matches(':hover')) { toastT = setTimeout(hush, 4000); return; } $('toast').className = ''; $('toast').innerHTML = ''; undoing = null; };
// Does the steps, says what happened and offers to undo it.
const act = async (steps, said, back, quiet) => {
  try { const r = await S.run(steps); const undo = said ? async () => { await S.run(r.undo); await back?.(); } : null; if (said) toast(said, undo); goalsReached(Date.now(), quiet); draw(); return r; }
  catch { toast(t('couldNotSave')); draw(); return null; }
};
const ask = (text, buttons) => new Promise(ok => { const d = $('ask'); d.innerHTML = `<p>${esc(text)}</p><div class="row">${buttons.map(([v, x, c]) => `<button type="button" value="${v}" class="${c ?? ''}">${esc(x)}</button>`).join('')}</div>`; d.returnValue = ''; d.onclick = e => { const b = e.target.closest('button'); if (b) d.close(b.value); }; d.onclose = () => ok(d.returnValue); d.showModal(); });

// ---- What the buttons do
const newProject = async input => {
  const name = input.value.trim(); if (!name) return input.focus();
  if (S.projects.some(p => p.name === name)) return toast(t('nameTaken'));
  input.value = ''; delete input.dataset.dirty; const r = await act([['put', 'projects', { name, order: S.projects.reduce((n, p) => Math.max(n, (p.order ?? 0) + 1), 0), color: T.freeColour(S.projects) }]]);
  if (r) { current = r.ids[0]; set('titoProject', String(current)); page = 1; }
};
const goalSteps = (id, root) => {
  const h = parseFloat(String(root.querySelector(`[data-k="goalHours-${id}"]`).value).replace(',', '.')), period = root.querySelector(`[data-k="goalPeriod-${id}"]`).value, g = goalFor(id);
  if (!(h > 0)) return g ? [['del', 'timeGoals', g.id]] : [];
  return [['put', 'timeGoals', { ...g, ...(id === 'overall' ? { id } : { projectId: id }), hours: h, period }]];
};
const saveOrder = ids => act(ids.map((id, i) => [id, i]).filter(([id, i]) => project(id).order !== i).map(([id, i]) => ['put', 'projects', { ...project(id), order: i }]));
const startStop = async () => {
  const x = timer();
  if (!x) { if (!project(current)) return; setTimer({ projectId: current, start: Date.now(), description: '' }); wasRunning = true; page = 1; if (!framed && S.mode === 'saved') navigator.storage?.persist?.().catch(() => {}); draw(); return; }
  const now = Math.max(Date.now(), x.start), row = { projectId: x.projectId, start: new Date(x.start).toISOString(), end: new Date(now).toISOString(), duration: now - x.start, description: $('doing').value.trim() };
  const r = await act([['put', 'timeEntries', row]], t('saved', { x: `${project(x.projectId).name}, ${T.long(row.duration)}` }), () => setTimer(x)); if (!r) return;
  setTimer(null); wasRunning = false; $('doing').value = ''; current = x.projectId; page = 1; draw();
};
const changeEntry = (e, field, input) => {
  let n = null;
  if (field === 'description') n = { ...e, description: input.value };
  else if (field === 'projectId') n = { ...e, projectId: +input.value };
  else if (field === 'start' || field === 'end') { const hm = T.parseTime(input.value); if (!hm) { toast(t('badTime')); input.value = T.isoTime(e[field]); return; } if (T.isoTime(e[field]) === `${String(hm[0]).padStart(2, '0')}:${String(hm[1]).padStart(2, '0')}`) { input.value = T.isoTime(e[field]); return; } n = T.setTime(e, field, hm); }
  else { const d = T.fromIso(input.value); if (d) n = T.setDate(e, field === 'startDate' ? 'start' : 'end', d); }
  if (!n) { toast(t('endFirst')); return draw(); }
  if (field === 'projectId') { opened = null; act([['put', 'timeEntries', n]], t('saved', { x: project(n.projectId).name })); } else act([['put', 'timeEntries', n]]);
};
const importSteps = (f, how) => {
  if (how === 'replace') return [...['projects', 'timeEntries', 'timeGoals'].map(n => ['clear', n]), ...f.projects.map(p => ['put', 'projects', p]), ...f.timeEntries.map(e => ['put', 'timeEntries', e]), ...f.timeGoals.map(g => ['put', 'timeGoals', g])];
  const x = T.newInFile(S, f), ids = new Map(f.projects.map(p => [p.id, x.idOf(p)])); let next = S.projects.reduce((n, p) => Math.max(n, p.id), 0) + 1, order = S.projects.reduce((n, p) => Math.max(n, (p.order ?? 0) + 1), 0); const steps = [];
  for (const p of x.projects) { ids.set(p.id, next); steps.push(['put', 'projects', { ...p, id: next++, order: order++ }]); }
  for (const { id, ...e } of x.entries) steps.push(['put', 'timeEntries', { ...e, projectId: ids.get(e.projectId) }]);
  for (const { id, ...g } of f.timeGoals) { const to = id === 'overall' ? 'overall' : ids.get(g.projectId); if (!goalFor(to)) steps.push(['put', 'timeGoals', id === 'overall' ? { ...g, id } : { ...g, projectId: to }]); }
  return steps;
};
const readImport = async file => {
  const f = T.readFile(await file.text()); if (!f) return toast(t('badFile'));
  const p = count('projects', f.projects.length), e = count('entries', f.timeEntries.length);
  if (S.mode === 'example') { await S.leaveExample(); timerMem = null; current = null; draw(); }
  const how = S.projects.length || S.timeEntries.length ? await ask(t('importAsk', { p, e }), [['merge', t('merge'), 'main'], ['replace', t('replace')], ['', t('cancel')]]) : 'replace'; if (!how) return;
  f.projects = T.withColours(f.projects); const steps = importSteps(f, how), n = s => steps.filter(x => x[0] === 'put' && x[1] === s).length, x = timer();
  const r = await act(steps, `${t('imported', { p: count('projects', n('projects')), e: count('entries', n('timeEntries')) })}${f.skipped ? ` ${t('skipped', { x: f.skipped })}` : ''}`, () => how === 'replace' && setTimer(x), true);
  if (r) { if (how === 'replace' && x) setTimer(null); current = null; page = 1; view = 'time'; go('time'); }
};
const go = v => { if (location.hash !== `#${v}`) { try { location.hash = v; } catch { /* preview */ } } view = v; draw(); };

const clicks = {
  pick: b => { current = +b.closest('li').dataset.id; set('titoProject', String(current)); page = 1; opened = null; draw(); },
  edit: b => { const id = +b.closest('li').dataset.id; editing = editing === id ? null : id; draw(); if (editing) setTimeout(() => document.querySelector(`[data-k="name-${id}"]`)?.focus()); },
  overall: () => { overallOpen = !overallOpen; draw(); if (overallOpen) setTimeout(() => document.querySelector('[data-k="goalHours-overall"]')?.focus()); },
  dropOverall: () => { overallOpen = false; act([['del', 'timeGoals', 'overall']]); },
  deleteProject: b => {
    const p = project(+b.closest('li').dataset.id), mine = S.timeEntries.filter(e => e.projectId === p.id), x = timer(), hit = x?.projectId === p.id;
    editing = null; if (hit) { setTimer(null); wasRunning = false; }
    act([['del', 'projects', p.id], ...mine.map(e => ['del', 'timeEntries', e.id]), ...S.timeGoals.filter(g => g.projectId === p.id).map(g => ['del', 'timeGoals', g.id])], t('projectDeleted', { x: p.name, n: count('entries', mine.length) }), () => { current = p.id; if (hit) setTimer(x); });
  },
  addEntry: async () => { const now = new Date(); now.setSeconds(0, 0); const iso = now.toISOString(), r = await act([['put', 'timeEntries', { projectId: current, start: iso, end: iso, duration: 0, description: '' }]]); if (!r) return; page = 1; opened = r.ids[0]; drawNow(); const i = document.querySelector(`[data-k="start-${opened}"]`); i?.focus(); i?.select(); },
  open: b => { const id = +b.closest('li').dataset.id; opened = opened === id ? null : id; draw(); },
  deleteEntry: b => act([['del', 'timeEntries', +b.closest('li').dataset.id]], t('entryDeleted')),
  removeAll: () => { const mine = S.timeEntries.filter(e => e.projectId === current); act(mine.map(e => ['del', 'timeEntries', e.id]), t('allRemoved', { n: count('entries', mine.length) })); },
  page: b => { page = +b.dataset.to; draw(); }, repPage: b => { rep.page = +b.dataset.to; draw(); },
  range: b => { range = { kind: b.dataset.kind }; draw(); },
  repAll: () => { rep.off.clear(); rep.page = 1; draw(); }, repNone: () => { rep.off = new Set(S.projects.map(p => p.id)); draw(); },
  csv: () => { const { data, cols } = makeReport(); download(T.csv(data, cols, words()), `${repName()}.csv`, 'text/csv;charset=utf-8'); },
  md: () => { const { data, cols } = makeReport(); download(T.markdown(data, cols, words()), `${repName()}.md`, 'text/markdown;charset=utf-8'); },
  print: () => {
    const { data, cols } = makeReport(), was = document.title;
    $('paper').innerHTML = `<h1>${esc(t('reportTitle'))}</h1><p>${T.isoDate(rep.from)} – ${T.isoDate(rep.to)}. ${esc(t('totalTime'))}: <b>${T.long(data.reduce((n, p) => n + p.total, 0))}</b></p>${table(data.flatMap(p => p.rows.map(r => ({ p, r }))), cols)}`;
    document.title = repName(); addEventListener('afterprint', () => { document.title = was; $('paper').innerHTML = ''; }, { once: true }); print();
  },
  export: () => { download(T.writeFile(S), `tito-${T.isoDate(new Date())}.json`, 'application/json'); if (S.mode !== 'example') set('titoLastExport', String(Date.now())); draw(); },
  import: () => $('file').click(),
  clear: async () => { if (await ask(t('clearAsk'), [['', t('cancel')], ['yes', t('clear'), 'danger']]) !== 'yes') return; const x = timer(); const r = await act(['projects', 'timeEntries', 'timeGoals'].map(n => ['clear', n]), t('cleared'), () => setTimer(x), true); if (r) { setTimer(null); wasRunning = false; current = null; draw(); } },
  example: () => { S.example(T.example(T.lang[lang].example.names, T.lang[lang].example.notes)); current = null; page = 1; goalsReached(Date.now(), true); draw(); },
  leave: async () => { await S.leaveExample(); timerMem = null; current = null; wasRunning = !!timer(); rep.off.clear(); goalsReached(Date.now(), true); go('time'); },
  undo: async () => { const u = undoing; undoing = null; $('toast').className = ''; $('toast').innerHTML = ''; try { await u?.(); toast(t('undone')); } catch { toast(t('couldNotSave')); } wasRunning = !!timer(); goalsReached(Date.now(), true); draw(); },
  hush: () => { $('toast').className = ''; $('toast').innerHTML = ''; undoing = null; },
  grip: () => {},
};
document.addEventListener('click', e => { const b = e.target.closest?.('[data-act]'); if (b && !b.disabled) clicks[b.dataset.act]?.(b); });
$('go').addEventListener('click', startStop);
// Not real forms, because a page shown inside another page isn't always allowed to send one.
const submit = el => {
  const box = el.closest('[data-form]'), f = box.dataset.form;
  if (f === 'add') return newProject(box.querySelector('input'));
  if (f === 'overall') { overallOpen = false; return act(goalSteps('overall', box)); }
  const id = +box.closest('li').dataset.id, p = project(id), name = box.querySelector(`[data-k="name-${id}"]`).value.trim();
  if (!name) return; if (S.projects.some(x => x.id !== id && x.name === name)) return toast(t('nameTaken'));
  editing = null; act([['put', 'projects', { ...p, name, color: +(box.querySelector('[name="colour"]:checked')?.value ?? colourOf(id)) }], ...goalSteps(id, box)]);
};
clicks.submit = submit;
document.addEventListener('input', e => { e.target.dataset.dirty = 1; if (e.target.id === 'doing') { const x = timer(); if (x) setTimer({ ...x, description: e.target.value }); } });
document.addEventListener('change', e => {
  const i = e.target, k = i.dataset.k ?? ''; delete i.dataset.dirty;
  if (i.id === 'lang') { lang = i.value; set('titoLanguage', lang); return draw(); }
  if (i.id === 'timerProject') { current = +i.value; set('titoProject', String(current)); page = 1; return draw(); }
  if (i.id === 'file') { const f = i.files[0]; i.value = ''; return f && readImport(f); }
  if (i.dataset.field) { const x = S.timeEntries.find(x => x.id === +i.closest('li').dataset.id); return x && changeEntry(x, i.dataset.field, i); }
  if (k === 'page') { page = parseInt(i.value, 10) || page; return draw(); } if (k === 'repPage') { rep.page = parseInt(i.value, 10) || rep.page; return draw(); }
  if (k === 'perPage') { customSize = i.value === 'custom'; if (!customSize) perPage = +i.value; else perPage ||= 50; set('titoPerPage', String(perPage)); page = 1; return draw(); }
  if (k === 'customSize') { perPage = Math.max(1, Math.min(1000, parseInt(i.value, 10) || perPage)); set('titoPerPage', String(perPage)); page = 1; return draw(); }
  if (k === 'rangeFrom' || k === 'rangeTo') { const d = T.fromIso(i.value); if (d) { const [a, b] = rangeDates(withRunning()); range = k === 'rangeFrom' ? { kind: 'custom', from: d, to: b } : { kind: 'custom', from: a, to: d }; } return draw(); }
  if (k === 'repFrom' || k === 'repTo') { const d = T.fromIso(i.value); if (d) { rep[k === 'repFrom' ? 'from' : 'to'] = d; rep.touched = true; rep.page = 1; } return draw(); }
  if (i.name === 'type') { rep.type = i.value; repDates(); return draw(); }
  if (i.dataset.project) { i.checked ? rep.off.delete(+i.dataset.project) : rep.off.add(+i.dataset.project); rep.page = 1; return draw(); }
  if (i.dataset.column) { i.checked ? rep.cols.add(i.dataset.column) : rep.cols.delete(i.dataset.column); return draw(); }
  if (i.name === 'look') { set('darkMode', i.value === 'auto' ? null : i.value); return look(); }
  if (i.name === 'weekStart') { set('titoWeekStart', i.value); rep.from = null; return draw(); }
  if (k === 'showGoals') { set('timeGoalsEnabled', String(i.checked)); return draw(); }
});
document.addEventListener('focusin', e => { if (e.target.matches?.('.t')) e.target.select(); });

// ---- Keys: arrows move between projects, or move the project when its handle has the focus. Escape closes what is open.
document.addEventListener('keydown', e => {
  const up = e.key === 'ArrowUp', down = e.key === 'ArrowDown', li = e.target.closest?.('#plist li');
  if (e.key === 'Enter' && e.target.dataset?.field) { e.target.blur(); e.target.focus?.(); return; }
  if (e.key === 'Enter' && !e.isComposing && e.target.matches?.('[data-form] input')) { e.preventDefault(); return submit(e.target); }
  if (e.key === 'Escape' && !$('ask').open) { if (editing || overallOpen || opened) { const back = editing ? `edit-${editing}` : overallOpen ? 'overall' : `open-${opened}`; editing = opened = null; overallOpen = false; drawNow(); document.querySelector(`[data-k="${back}"]`)?.focus(); } return; }
  if (e.key === 'F2' && li && !editing) { e.preventDefault(); return clicks.edit(li.querySelector('.pick')); }
  if (!li || !(up || down)) return;
  const act = e.target.closest('[data-act]')?.dataset.act; if (act !== 'grip' && act !== 'pick') return; e.preventDefault();
  const ids = projects().map(p => p.id), i = ids.indexOf(+li.dataset.id), j = i + (up ? -1 : 1); if (j < 0 || j >= ids.length) return;
  if (act === 'grip' || e.altKey) { [ids[i], ids[j]] = [ids[j], ids[i]]; saveOrder(ids); } else document.querySelector(`[data-k="pick-${ids[j]}"]`)?.focus();
});
// ---- Dragging: a project by its handle, or across the project boxes in a report to choose many at once.
let dragging = null;
document.addEventListener('pointerdown', e => {
  if (e.button) return; const g = e.target.closest?.('.grip');
  if (g) { const li = g.closest('li'); dragging = { li, id: e.pointerId, moved: false }; g.setPointerCapture(e.pointerId); return; }
  const chip = e.pointerType === 'mouse' && e.target.closest?.('.sweep .chip'); if (chip) dragging = { sweep: !chip.firstElementChild.checked, start: chip, on: false };
});
document.addEventListener('pointermove', e => {
  if (!dragging) return;
  if (dragging.li) { const over = [...$('plist').children].find(x => { const r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY < r.bottom; }); dragging.li.classList.add('dragged'); if (over && over !== dragging.li) { const r = over.getBoundingClientRect(), after = over.compareDocumentPosition(dragging.li) & Node.DOCUMENT_POSITION_PRECEDING; if (after ? e.clientY > r.top + r.height / 2 : e.clientY < r.top + r.height / 2) { over[after ? 'after' : 'before'](dragging.li); dragging.moved = true; } } return; }
  const chip = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.sweep .chip'); if (!chip || (chip === dragging.start && !dragging.on)) return;
  if (!dragging.on) { dragging.on = true; mark(dragging.start); } mark(chip);
});
const mark = chip => { const i = chip.firstElementChild, id = +i.dataset.project; i.checked = dragging.sweep; dragging.sweep ? rep.off.delete(id) : rep.off.add(id); };
const drop = () => { const d = dragging; dragging = null; if (!d) return; if (d.li) { d.li.classList.remove('dragged'); if (d.moved) saveOrder([...$('plist').children].map(x => +x.dataset.id)); } else if (d.on) { rep.page = 1; document.addEventListener('click', e => e.preventDefault(), { capture: true, once: true }); setTimeout(draw, 30); } };
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
document.addEventListener('selectstart', e => { if (dragging) e.preventDefault(); });
// ---- A small label for the charts
document.addEventListener('pointerover', e => { const x = e.target.closest?.('[data-tip]'), tip = $('tip'); tip.hidden = !x; if (x) tip.textContent = x.dataset.tip; });
document.addEventListener('pointermove', e => { const tip = $('tip'); if (tip.hidden) return; tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 18 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 18}px`; });

const look = () => { const d = get('darkMode'); if (d === 'true') document.documentElement.dataset.look = 'dark'; else if (d === 'false') document.documentElement.dataset.look = 'light'; else delete document.documentElement.dataset.look; };
const fromHash = () => { const h = location.hash.slice(1), v = views[h] && Object.hasOwn(views, h) ? h : 'time', moved = v !== view; view = v; drawNow(); if (moved) { $('main').focus({ preventScroll: true }); scrollTo(0, 0); } };
addEventListener('hashchange', fromHash);
addEventListener('storage', e => { if (e.key === 'titoTimer') { wasRunning = !!timer(); draw(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

look(); $('clock').innerHTML = T.clock();
S.open(draw).then(async () => {
  if (S.projects.some(p => !Number.isInteger(p.color))) { const ps = T.withColours(S.projects), old = S.projects; try { await S.run(ps.filter((p, i) => old[i].color !== p.color).map(p => ['put', 'projects', p])); } catch { S.projects = ps; } }
  if (framed && !S.projects.length) S.example(T.example(T.lang[lang].example.names, T.lang[lang].example.notes));
  goalsReached(Date.now(), true); wasRunning = !!timer(); view = ''; fromHash(); ticking();
});
if (!framed && location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js').catch(() => {});
}
