'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c;
}

/* ---------- Retina ---------- */
const N = 640, R = N / 2 - 4, C = N / 2;

function growVessels(rand) {
  const disc = { x: C + R * 0.48, y: C + (rand() - 0.5) * 30 };
  const segs = [], queue = [];
  const add = (x, y, a, w, bend, t, vein, depth) => queue.push({ x, y, a, w, bend, t, vein, depth });
  // Four arcades leave the optic disc; each has an artery and a wider, darker vein.
  for (const up of [-1, 1]) {
    for (const vein of [false, true]) {
      const off = vein ? 0.16 : -0.1;
      add(disc.x, disc.y, up * (Math.PI / 2 + 0.22 + off + rand() * 0.15), vein ? 8.5 : 6, up * 0.0165, 0, vein, 0);
      add(disc.x, disc.y, up * (Math.PI / 2 - 0.65 + off + rand() * 0.2), vein ? 6 : 4.5, up * -0.008, 0, vein, 0);
    }
  }
  add(disc.x, disc.y, Math.PI + 0.35, 2.6, -0.004, 0, false, 1);
  add(disc.x, disc.y, Math.PI - 0.4, 2.6, 0.004, 0, true, 1);

  while (queue.length && segs.length < 9000) {
    const v = queue.shift();
    let { x, y, a, w, t } = v, wobble = 0, since = 0;
    while (w > 0.75) {
      wobble = wobble * 0.85 + (rand() - 0.5) * (v.depth ? 0.05 : 0.028);
      a += v.bend * (v.depth ? 0.5 : 1) + wobble;
      const nx = x + Math.cos(a) * 5, ny = y + Math.sin(a) * 5;
      if (Math.hypot(nx - C, ny - C) > R) break;
      // Real retinas keep the fovea free of vessels.
      if (Math.hypot(nx - (C - R * 0.16), ny - C) < 42) break;
      segs.push({ x, y, nx, ny, w, t, vein: v.vein });
      x = nx; y = ny; t++; since++;
      w *= v.depth ? 0.984 : 0.991;
      if (since > 7 && v.depth < 4 && rand() < 0.13) {
        const side = rand() < 0.5 ? -1 : 1;
        add(x, y, a + side * (0.5 + rand() * 0.5), w * (0.5 + rand() * 0.22), -side * 0.006, t, v.vein, v.depth + 1);
        w *= 0.95; since = 0;
      }
    }
  }
  segs.sort((p, q) => p.t - q.t);
  return { segs, disc };
}

function paintGround(ctx, disc, rand) {
  ctx.clearRect(0, 0, N, N);
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.clip();
  const spot = (x, y, r, stops) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
  };
  spot(C + 40, C, R * 1.12, [[0, '#ee7a34'], [0.6, '#db5a22'], [1, '#a93512']]);
  for (let i = 0; i < 70; i++) {
    const x = rand() * N, y = rand() * N, r = 25 + rand() * 60;
    spot(x, y, r, [[0, rand() < 0.5 ? 'rgba(255,170,90,.07)' : 'rgba(110,20,5,.06)'], [1, 'rgba(0,0,0,0)']]);
  }
  spot(C - R * 0.16, C, 95, [[0, 'rgba(110,25,5,.55)'], [0.4, 'rgba(120,30,8,.25)'], [1, 'rgba(120,30,8,0)']]);
  spot(disc.x, disc.y, 54, [[0, '#fff0b8'], [0.45, '#ffd57a'], [0.78, 'rgba(255,190,90,.85)'], [1, 'rgba(255,160,70,0)']]);
  ctx.restore();
}
function paintSeg(ctx, s) {
  ctx.strokeStyle = s.vein ? 'rgba(112,18,8,.85)' : 'rgba(158,34,14,.85)';
  ctx.lineWidth = s.w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.nx, s.ny); ctx.stroke();
}

function boxMean(src, n, r) { // mean filter through an integral image
  const I = new Float64Array((n + 1) * (n + 1)), out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    let row = 0;
    for (let x = 0; x < n; x++) {
      row += src[y * n + x];
      I[(y + 1) * (n + 1) + x + 1] = I[y * (n + 1) + x + 1] + row;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(n, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(n, y + r + 1);
    out[y * n + x] = (I[y1 * (n + 1) + x1] - I[y0 * (n + 1) + x1] - I[y1 * (n + 1) + x0] + I[y0 * (n + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/* Vessels are darker than their surroundings in the green channel, so local mean
   minus pixel lights them up. Draws the result into `out`. */
function vesselMap(green, n, out, radius) {
  const c = n / 2, rim = (R / N) * n - 3;
  const inside = new Uint8Array(n * n);
  let sum = 0, count = 0;
  for (let i = 0; i < n * n; i++) {
    inside[i] = Math.hypot(i % n - c, Math.floor(i / n) - c) < rim ? 1 : 0;
    if (inside[i]) { sum += green[i]; count++; }
  }
  const filled = Float32Array.from(green, (v, i) => (inside[i] ? v : sum / count));
  const wide = boxMean(filled, n, radius), fine = boxMean(filled, n, 1);
  const ctx = out.getContext('2d'), img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const edge = clamp((rim - Math.hypot(i % n - c, Math.floor(i / n) - c)) / 12, 0, 1);
    const v = clamp((wide[i] - fine[i] - 5) / 13, 0, 1) * edge;
    img.data[i * 4] = 16 + v * 239;
    img.data[i * 4 + 1] = 48 + v * 184;
    img.data[i * 4 + 2] = 43 + v * 130;
    img.data[i * 4 + 3] = inside[i] ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
}
function greenOf(canvas) {
  const n = canvas.width, d = canvas.getContext('2d').getImageData(0, 0, n, n).data;
  const g = new Float32Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1];
  return g;
}

const fundus = $('#fundus'), fctx = fundus.getContext('2d');
const base = makeCanvas(N), map = makeCanvas(N);
const bctx = base.getContext('2d', { willReadFrequently: true });
const lens = { x: C - 60, y: C - 130, r: 98 };
let growth = 0;

function drawFundus() {
  fctx.clearRect(0, 0, N, N);
  fctx.drawImage(base, 0, 0);
  fctx.save();
  fctx.beginPath(); fctx.arc(C, C, R, 0, 7); fctx.clip();
  fctx.beginPath(); fctx.arc(lens.x, lens.y, lens.r, 0, 7); fctx.clip();
  fctx.fillStyle = '#10302b'; fctx.fillRect(0, 0, N, N);
  fctx.drawImage(map, 0, 0);
  fctx.restore();
  fctx.lineWidth = 7; fctx.strokeStyle = '#dcebe5';
  fctx.beginPath(); fctx.arc(lens.x, lens.y, lens.r, 0, 7); fctx.stroke();
}
function newEye(seed) {
  cancelAnimationFrame(growth);
  const rand = rng(seed), { segs, disc } = growVessels(rand);
  paintGround(bctx, disc, rand);
  map.getContext('2d').clearRect(0, 0, N, N);
  let i = 0;
  const last = segs[segs.length - 1].t, start = performance.now();
  const step = now => {
    const t = calm ? last : ((now - start) / 1500) * last;
    while (i < segs.length && segs[i].t <= t) paintSeg(bctx, segs[i++]);
    if (i < segs.length) growth = requestAnimationFrame(step);
    else { vesselMap(greenOf(base), N, map, 11); refreshContrast(); }
    drawFundus();
  };
  step(start);
}
function moveLens(x, y) {
  const d = Math.hypot(x - C, y - C), k = d > R - 20 ? (R - 20) / d : 1;
  lens.x = C + (x - C) * k; lens.y = C + (y - C) * k;
  drawFundus();
}
function lensFromPointer(e) {
  const b = fundus.getBoundingClientRect();
  moveLens(((e.clientX - b.left) / b.width) * N, ((e.clientY - b.top) / b.height) * N);
}
fundus.addEventListener('pointermove', lensFromPointer);
fundus.addEventListener('pointerdown', lensFromPointer);
fundus.addEventListener('keydown', e => {
  const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
  if (!d) return;
  e.preventDefault();
  moveLens(lens.x + d[0], lens.y + d[1]);
});
$('#regrow').addEventListener('click', () => newEye((Math.random() * 1e9) | 0));

/* ---------- Contrast experiment ----------
   Numbers: results/summary.json in retinal-vessel-segmentation-classical-vs-unet. */
const LEVELS = [1, 0.7, 0.5, 0.35, 0.25, 0.15, 0.1];
const RESULTS = [
  { name: 'Classical filters', dice: [0.7681, 0.7619, 0.7504, 0.7265, 0.6842, 0.5802, 0.4785], thin: [0.468, 0.456, 0.4361, 0.4079, 0.3775, 0.3252, 0.2923] },
  { name: 'U-Net, standard training', dice: [0.8068, 0.7774, 0.6946, 0.4719, 0.2192, 0.0403, 0.0107], thin: [0.5218, 0.4433, 0.3148, 0.1523, 0.0482, 0.0068, 0.0015] },
  { name: 'U-Net, trained on degraded images', dice: [0.8238, 0.8222, 0.819, 0.8118, 0.8009, 0.7718, 0.7332], thin: [0.6282, 0.6236, 0.61, 0.5785, 0.5229, 0.395, 0.2698] },
];
const slider = $('#contrast');
let metric = 'dice';
const bars = RESULTS.map(r => {
  const el = document.createElement('div');
  el.className = 'bar';
  el.innerHTML = `<div class="bar-head"><span>${r.name}</span><b></b></div><div class="bar-track"><i></i></div>`;
  $('#bars').append(el);
  return el;
});
function refreshBars() {
  const i = +slider.value, vals = RESULTS.map(r => r[metric][i]), best = Math.max(...vals);
  bars.forEach((el, k) => {
    $('b', el).textContent = metric === 'dice' ? vals[k].toFixed(2) : `${(vals[k] * 100).toFixed(1)}%`;
    $('i', el).style.width = `${vals[k] * 100}%`;
    el.classList.toggle('best', vals[k] === best);
  });
  const pct = `${Math.round(LEVELS[i] * 100)}%`;
  $('#contrast-out').textContent = pct;
  slider.setAttribute('aria-valuetext', pct);
}
function refreshContrast() {
  const n = 240, small = makeCanvas(n), alpha = LEVELS[+slider.value], rand = rng(7);
  small.getContext('2d').drawImage(base, 0, 0, n, n);
  const g = greenOf(small);
  let mean = 0, count = 0;
  g.forEach(v => { if (v) { mean += v; count++; } });
  mean /= count || 1;
  const ctx = $('#lowc').getContext('2d'), img = ctx.createImageData(n, n);
  for (let i = 0; i < g.length; i++) {
    const inside = Math.hypot(i % n - n / 2, Math.floor(i / n) - n / 2) < n / 2 - 2;
    g[i] = Math.round(mean + (g[i] - mean) * alpha + (rand() - 0.5) * 5);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = g[i];
    img.data[i * 4 + 3] = inside ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  vesselMap(g, n, $('#lowc-map'), 5);
}
slider.addEventListener('input', () => { refreshBars(); refreshContrast(); });
$$('[data-metric]').forEach(b => b.addEventListener('click', () => {
  metric = b.dataset.metric;
  $$('[data-metric]').forEach(o => o.setAttribute('aria-pressed', o === b));
  refreshBars();
}));
refreshBars();
newEye(73);

/* ---------- Eyes Up ---------- */
const driver = $('#driver'), mirror = $('#mirror');
const irises = $$('.iris', mirror), lids = $$('.lid', mirror), brows = $$('.brow', mirror);
const LINES = {
  attentive: ['Eyes on the road. Lovely.', 'Alert and looking sharp.', 'Good driving. Ten and two.'],
  distracted: ['The road is over here, you know.', 'Whatever is up there, it can wait.', 'Looking for the radio? Look at the road.'],
  drowsy: ['You seem sleepy. What did you have for lunch?', 'Blinking slowly is still blinking, but...', 'Shall we talk about signal processing?'],
  asleep: ['WAKE UP! Please pull over and get some rest.', 'Hello? HELLO? This car needs a driver.'],
};
const NAMES = { attentive: 'Attentive', distracted: 'Distracted', drowsy: 'Drowsy', asleep: 'Asleep' };
let pointer = null, lastMove = performance.now(), state = '', gx = 0, gy = 0, running = false, blinkAt = 0, lineNo = 0;

function setState(s) {
  if (s === state) return;
  const first = state === '';
  state = s;
  driver.classList.toggle('asleep', s === 'asleep');
  driver.classList.toggle('drowsy', s === 'drowsy');
  $('#driver-state').textContent = NAMES[s];
  if (!first) $('#speech').textContent = LINES[s][lineNo++ % LINES[s].length];
}
function driverFrame(now) {
  if (!running) return;
  const idle = (now - lastMove) / 1000;
  const alert = 1 - clamp((idle - 3) / 6, 0, 1);
  let tx = 0, ty = 0, away = false;
  if (pointer) {
    const b = mirror.getBoundingClientRect(), d = driver.getBoundingClientRect();
    tx = clamp((pointer.x - (b.left + b.width / 2)) / 260, -1, 1);
    ty = clamp((pointer.y - (b.top + b.height * 0.57)) / 220, -1, 1);
    away = pointer.x < d.left - 60 || pointer.x > d.right + 60 || pointer.y < d.top - 60 || pointer.y > d.bottom + 60;
  }
  gx += (tx - gx) * 0.14; gy += (ty * alert - gy) * 0.14;
  if (now > blinkAt + 160) blinkAt = now + 2200 + Math.random() * 2600;
  const blinking = now > blinkAt && !calm;
  const open = blinking ? 0.05 : alert;
  irises.forEach(g => g.setAttribute('transform', `translate(${(gx * 29).toFixed(1)} ${(gy * 15).toFixed(1)})`));
  lids.forEach(l => l.setAttribute('transform', `translate(0 ${(12 + (1 - open) * 74).toFixed(1)})`));
  brows.forEach(p => p.setAttribute('transform', `translate(0 ${((1 - alert) * 9).toFixed(1)})`));
  $('#alertness').style.transform = `scaleX(${alert.toFixed(3)})`;
  setState(alert === 0 ? 'asleep' : alert < 0.75 ? 'drowsy' : away ? 'distracted' : 'attentive');
  requestAnimationFrame(driverFrame);
}
const stir = () => { lastMove = performance.now(); };
addEventListener('pointermove', e => { pointer = { x: e.clientX, y: e.clientY }; stir(); });
addEventListener('pointerdown', e => { pointer = { x: e.clientX, y: e.clientY }; stir(); });
$('#wake').addEventListener('click', () => {
  stir();
  setState('attentive'); // settle the state first so its line doesn't replace this one
  $('#speech').textContent = ['BEEP. I was resting my eyes!', 'HONK. Fine, fine, I\'m up.', 'Beep beep. Coffee noted.'][lineNo++ % 3];
});
new IntersectionObserver(([e]) => {
  if (e.isIntersecting && !running) { running = true; stir(); requestAnimationFrame(driverFrame); }
  else if (!e.isIntersecting) running = false;
}, { threshold: 0.3 }).observe(driver);

/* ---------- Image toolbox ---------- */
const P = 256;
// Modified Shepp-Logan ellipses: value, semi-axes, centre, angle in degrees
const ELLIPSES = [
  [1, .69, .92, 0, 0, 0], [-.8, .6624, .874, 0, -.0184, 0], [-.2, .11, .31, .22, 0, -18], [-.2, .16, .41, -.22, 0, 18],
  [.1, .21, .25, 0, .35, 0], [.1, .046, .046, 0, .1, 0], [.1, .046, .046, 0, -.1, 0], [.1, .046, .023, -.08, -.605, 0],
  [.1, .023, .023, 0, -.606, 0], [.1, .023, .046, .06, -.605, 0],
];
function phantom() {
  const out = new Float32Array(P * P);
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
    const x = (i - P / 2) / (P / 2), y = (P / 2 - j) / (P / 2);
    let v = 0;
    for (const [val, a, b, cx, cy, deg] of ELLIPSES) {
      const t = (deg * Math.PI) / 180, dx = x - cx, dy = y - cy;
      const u = (dx * Math.cos(t) + dy * Math.sin(t)) / a, w = (dy * Math.cos(t) - dx * Math.sin(t)) / b;
      if (u * u + w * w <= 1) v += val;
    }
    out[j * P + i] = Math.round(85 + clamp(v, 0, 1) * 70); // squeezed into a narrow grey range
  }
  return out;
}
const at = (a, x, y) => a[clamp(y, 0, P - 1) * P + clamp(x, 0, P - 1)];
const perPixel = f => Float32Array.from({ length: P * P }, (_, i) => f(i % P, Math.floor(i / P)));
const histogram = a => { const h = new Uint32Array(256); a.forEach(v => h[clamp(Math.round(v), 0, 255)]++); return h; };

const OPS = {
  equalize(a) {
    const h = histogram(a), cdf = new Float64Array(256);
    let sum = 0, min = 0;
    h.forEach((c, i) => { sum += c; cdf[i] = sum; if (!min && c) min = sum; });
    return a.map(v => (P * P === min ? v : ((cdf[clamp(Math.round(v), 0, 255)] - min) / (P * P - min)) * 255));
  },
  noise: a => a.map(v => { const r = Math.random(); return r < 0.04 ? 0 : r > 0.96 ? 255 : v; }),
  median: a => perPixel((x, y) => {
    const w = [];
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) w.push(at(a, x + i, y + j));
    return w.sort((p, q) => p - q)[4];
  }),
  blur(a) {
    const k = [1, 4, 6, 4, 1];
    const pass = (s, dx, dy) => perPixel((x, y) => k.reduce((t, w, i) => t + w * at(s, x + (i - 2) * dx, y + (i - 2) * dy), 0) / 16);
    return pass(pass(a, 1, 0), 0, 1);
  },
  edges: a => perPixel((x, y) => {
    const p = (i, j) => at(a, x + i, y + j);
    const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
    const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
    return Math.min(255, Math.hypot(gx, gy));
  }),
  rotate(a) {
    const c = Math.cos(Math.PI / 12), s = Math.sin(Math.PI / 12), m = P / 2;
    return perPixel((x, y) => {
      const u = c * (x - m) + s * (y - m) + m, v = -s * (x - m) + c * (y - m) + m;
      const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
      return (at(a, i, j) * (1 - f) + at(a, i + 1, j) * f) * (1 - g) + (at(a, i, j + 1) * (1 - f) + at(a, i + 1, j + 1) * f) * g;
    });
  },
};
const LABELS = { equalize: 'equalize', noise: 'noise', median: 'median', blur: 'blur', edges: 'edges', rotate: 'rotate' };
let image = phantom(), log = [];
function drawPhantom() {
  const ctx = $('#phantom').getContext('2d'), img = ctx.createImageData(P, P);
  image.forEach((v, i) => { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; });
  ctx.putImageData(img, 0, 0);
  const h = $('#hist').getContext('2d'), counts = histogram(image);
  h.fillStyle = '#dcebe5'; h.fillRect(0, 0, P, P);
  // Log scale, otherwise the flat background hides every other bar.
  const top = Math.log1p(Math.max(...counts));
  h.fillStyle = '#d9531e';
  counts.forEach((c, i) => { const b = (Math.log1p(c) / top) * (P - 16); h.fillRect(i, P - b, 1, b); });
  $('#op-log').textContent = log.length ? `Your pipeline: ${log.slice(-8).join(', ')}` : 'No edits yet.';
}
$$('[data-op]').forEach(b => b.addEventListener('click', () => {
  const op = b.dataset.op;
  if (op === 'reset') { image = phantom(); log = []; }
  else { image = OPS[op](image); log.push(LABELS[op]); }
  drawPhantom();
}));
drawPhantom();

/* ---------- Contact ---------- */
$('#copy').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText('youssefsaadlotfy73@gmail.com'); b.textContent = 'Copied'; }
  catch { b.textContent = 'Select and copy it instead'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 2000);
});
