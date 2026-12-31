'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

const roles = $$('.role');
const tagsOf = role => role.dataset.tags.split(',');

/* ---------- Timeline: built from the roles in the page, so there is one place to edit ---------- */
const months = s => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; };
const today = new Date();
const first = Math.min(...roles.map(r => months(r.dataset.start)));
const last = Math.max(today.getFullYear() * 12 + today.getMonth() + 1, ...roles.map(r => months(r.dataset.end || r.dataset.start) + 1));
const pct = m => ((m - first) / (last - first)) * 100;
const track = $('#track'), readout = $('#readout');

for (let y = Math.ceil(first / 12); y * 12 < last; y++) {
  const line = el('div', { className: 'year' });
  line.style.left = `${pct(y * 12)}%`;
  line.append(el('span', { textContent: y }));
  track.append(line);
}

const stops = new Map();
function describe(role) {
  readout.replaceChildren(
    el('strong', { textContent: `${role.dataset.short}, ${role.dataset.company}. ` }),
    role.dataset.line,
  );
  stops.forEach((stop, r) => stop.classList.toggle('on', r === role));
}
for (const role of roles) {
  const { start, end, lane, short, company } = role.dataset;
  const from = months(start), to = end ? months(end) + 1 : last;
  const stop = el('a', { className: 'stop', href: `#${role.id}` });
  // The label may run up to the next stop in the same lane; the bar shows the true duration.
  const next = Math.min(last, ...roles.filter(r => r.dataset.lane === lane && months(r.dataset.start) > from).map(r => months(r.dataset.start)));
  const room = pct(next) - pct(from);
  stop.style.cssText = `left:${pct(from)}%;top:${(lane - 1) * 114}px;width:calc(${room}% - 10px);--brand:${role.style.getPropertyValue('--brand')};--d:${(from - first) * 14}ms`;
  const tile = el('span', { className: `tile${$('.logo', role).classList.contains('fill') ? ' fill' : ''}` });
  tile.append(el('img', { src: $('.logo img', role).src, alt: '' }));
  const label = el('span');
  label.append(el('b', { textContent: company }), el('small', { textContent: short }));
  const bar = el('i');
  bar.style.width = `${((to - from) / (next - from)) * 100}%`;
  stop.append(tile, label, bar);
  stop.addEventListener('pointerenter', () => describe(role));
  stop.addEventListener('focus', () => describe(role));
  stop.addEventListener('click', () => {
    if (role.hidden) applyFilter(null);
    role.classList.remove('lit');
    requestAnimationFrame(() => role.classList.add('lit'));
  });
  stops.set(role, stop);
}
// Oldest first, so tab order and the mobile grid follow the career; newest first on small screens.
const compact = matchMedia('(max-width: 1080px)');
const placeStops = () => {
  const list = [...stops.values()];
  track.append(...(compact.matches ? list : list.reverse()));
};
placeStops();
compact.addEventListener('change', placeStops);
$('#career').hidden = false;
$('#career').classList.add('ready');
describe(roles[0]);

/* ---------- Skill filter ---------- */
const counts = {};
roles.forEach(r => tagsOf(r).forEach(t => { counts[t] = (counts[t] || 0) + 1; }));
const chips = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).map(tag => {
  const chip = el('button', { type: 'button', className: 'chip', textContent: tag });
  chip.setAttribute('aria-pressed', 'false');
  chip.addEventListener('click', () => applyFilter(chip.getAttribute('aria-pressed') === 'true' ? null : tag));
  return chip;
});
$('#filter-chips').append(...chips);
$('#filter').hidden = false;

function applyFilter(tag) {
  let shown = 0;
  for (const role of roles) {
    const match = !tag || tagsOf(role).includes(tag);
    role.hidden = !match;
    stops.get(role).classList.toggle('off', !match);
    shown += match;
  }
  chips.forEach(c => c.setAttribute('aria-pressed', String(c.textContent === tag)));
  $('#filter-count').textContent = tag ? `${shown} of ${roles.length} roles. Select ${tag} again to show all.` : `All ${roles.length} roles`;
}
applyFilter(null);

/* ---------- Navigation, PDF, copy ---------- */
const links = $$('.nav nav a');
const spy = new IntersectionObserver(entries => entries.forEach(e => {
  const link = links.find(a => a.hash === `#${e.target.id}`);
  if (link) e.isIntersecting ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current');
}), { rootMargin: '-45% 0px -50% 0px' });
$$('section[id], footer[id]').forEach(s => spy.observe(s));

$('#save').addEventListener('click', () => { applyFilter(null); print(); });
$('#copy').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('youssefsaadlotfy73@gmail.com'); b.textContent = 'Copied'; }
  catch { b.textContent = 'Select and copy it instead'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 2000);
});
