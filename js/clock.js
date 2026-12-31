'use strict';
// The clock from the logo. Its hands spell T, i, T and the hub is the o.
// At rest it stands at ten past ten, as clocks do in shop windows. Running, it shows the time.
{
const T = globalThis.TiTo ??= {};
const REST = [-32, 58.8, 11.75], R = 419;
const tick = i => { const big = i % 3 === 0, w = big ? 48 : 36, h = big ? 96 : 70; return `<rect class="tick" x="${512 - w / 2}" y="${big ? 128 : 134}" width="${w}" height="${h}" transform="rotate(${i * 30} 512 512)"/>`; };
const teaT = (cls, k) => `<g class="hand ${cls}"><path d="M484 512V${512 - 335 * k}H378V${512 - 384 * k}H646V${512 - 335 * k}H540V512z"/></g>`;
T.clock = () => `<svg class="clock" viewBox="0 0 1024 1024" aria-hidden="true"><circle class="face" cx="512" cy="512" r="480"/><g id="arcs"></g>${Array.from({ length: 12 }, (_, i) => tick(i)).join('')}<circle class="rim" cx="512" cy="512" r="478"/>${teaT('hour', .84)}${teaT('minute', 1)}<g class="hand second"><path d="M482 512V262H542V512zM482 188H542V236H482z"/></g><circle class="hub" cx="512" cy="512" r="76"/></svg>`;

const arc = ({ from, sweep }) => {
  const a = Math.max(sweep, 1.2), p = x => { const r = (x - 90) * Math.PI / 180; return `${(512 + R * Math.cos(r)).toFixed(1)} ${(512 + R * Math.sin(r)).toFixed(1)}`; };
  return `M${p(from)}A${R} ${R} 0 ${a > 180 ? 1 : 0} 1 ${p(from + a)}`;
};
const turned = new WeakMap(); // each hand always takes the short way round
const turn = (el, to) => { const a = turned.get(el) ?? to, b = a + ((to - a) % 360 + 540) % 360 - 180; turned.set(el, b); el.style.transform = `rotate(${b.toFixed(2)}deg)`; };
T.setClock = (svg, entries, now, running, colourOf) => {
  const d = new Date(now), [h, m, s] = ['.hour', '.minute', '.second'].map(c => svg.querySelector(c));
  const to = running ? [T.angle(d), d.getMinutes() * 6 + d.getSeconds() / 10, d.getSeconds() * 6] : REST;
  turn(h, to[0]); turn(m, to[1]); turn(s, to[2]);
  const html = T.dial(entries, now).map(x => `<path d="${arc(x)}" style="stroke:var(--c${colourOf(x.projectId)})"/>`).join(''), g = svg.querySelector('#arcs');
  if (g.dataset.html !== html) { g.innerHTML = html; g.dataset.html = html; }
};
}
