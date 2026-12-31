'use strict';
// Reports as files. Each takes the report's periods, the chosen columns and the words in the current language.
{
const T = globalThis.TiTo ??= {};
T.COLUMNS = ['period', 'totalTime', 'description', 'timeSpent', 'project'];
T.span = p => { const a = T.isoDate(p.from), b = T.isoDate(p.to); return a === b ? a : `${a} – ${b}`; };
const cell = (c, p, r, w) => ({ period: T.span(p), totalTime: T.long(p.total), description: r.e.description || w.none, timeSpent: T.long(r.ms), project: w.project(r.e.projectId) })[c];

T.csv = (rep, cols, w) => '\ufeff' + [cols.map(c => w.col(c)), ...rep.flatMap(p => p.rows.map(r => cols.map(c => cell(c, p, r, w))))].map(row => row.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';

T.markdown = (rep, cols, w) => {
  const inner = cols.filter(c => c !== 'period' && c !== 'totalTime'), clean = x => String(x).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
  return `# ${w.title}\n\n` + rep.map(p => {
    let out = `## ${T.span(p)}\n\n`;
    if (cols.includes('totalTime')) out += `**${w.col('totalTime')}:** ${T.long(p.total)}\n\n`;
    if (inner.length) {
      const rows = [inner.map(c => w.col(c)), ...p.rows.map(r => inner.map(c => clean(cell(c, p, r, w))))], wide = inner.map((_, i) => Math.max(3, ...rows.map(r => r[i].length)));
      const line = r => `| ${r.map((x, i) => x.padEnd(wide[i])).join(' | ')} |\n`;
      out += line(rows[0]) + `| ${wide.map(n => '-'.repeat(n)).join(' | ')} |\n` + rows.slice(1).map(line).join('') + '\n';
    }
    return out;
  }).join('') + `**${w.col('totalTime')}:** ${T.long(rep.reduce((n, p) => n + p.total, 0))}\n`;
};
}
