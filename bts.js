// Private, never in public-build: the behind-the-scenes desk over the running machine. One engine feeds the show, the stage panel and the laptop.
const M = window.machine, $ = id => document.getElementById(id), view = $('view'), H = 1920; let W = 1080;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0), ((s ^ s >>> 14) >>> 0) / 4294967296);
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const cv = make(1080, 1920), screenX = cv.getContext('2d'), self = make(540, 960), lap = make(480, 270), on = { desk: true, bw: true, me: true };
let x = screenX, E, a, steps, home, quads, takes = [], mine;
const PASS = ['clay', 'horses', 'skull', 'wheel', 'king'], ME = ['side', 'over', 'hands', 'front', 'top'];
const REELS = { side: [800, 450], front: [480, 600], over: [540, 960], hands: [700, 300], top: [540, 540], ...Object.fromEntries(PASS.map(k => [k, [480, 266]])), strip: [2400, 266], self: [540, 960] };
const ORDER = ['self', 'king', 'top', 'side', 'strip', 'over', 'hands', 'skull', 'side', 'horses', 'self', 'top', 'clay', 'hands', 'front', 'wheel'], STAGE = 2;
// The show is the main event: few small windows, parked in a band at the top or the bottom so the middle stays open.
const BAND = [[100, 520], [1400, 1830]], park = (y, h) => { const [lo, hi] = BAND[+(y + h / 2 > H / 2)]; return clamp(y, lo, Math.max(lo, hi - h)); };
const RIG = [[.27, .04, .46, .66], [.02, .14, .15, .56], [.83, .14, .15, .56], [.19, .04, .04, .92], [.77, .04, .04, .92], [.33, .78, .34, .18]];
const lay = () => { home = [[.93 * W - 200, 130, 200, 212], [.06 * W, 1690, 300, 124], [W - 750, 1420, 690, 254], ...[['side', .06 * W, 120, 380], ['over', .06 * W, 1410, 140]].map(([k, X, y, w]) => [X, y, w, Math.round(w * REELS[k][1] / REELS[k][0]) + 24, k])]; steps = script(a.dur); };

// The hand: reach, grab, drag, let go, think.
function script(dur) {
  const r = rng(41), out = [], pos = home.map(p => [...p]); let t = .6, at = [W / 2, 900], last = -1, next = 0; r();
  const go = (to, d, o) => { out.push({ t, d, a: at, b: to, bow: (r() - .5) * (o ? 60 : 90), ...o }); t += d; at = to; }, far = q => Math.hypot(q[0] - at[0], q[1] - at[1]);
  const half = a.p / 2, grid = v => a.phase + Math.ceil((v - a.phase) / half - .02) * half;
  while (t < dur) {
    let i; do i = r() < .07 ? STAGE : r() < .6 ? 3 + Math.floor(r() * 2) : Math.floor(r() * 2); while (i === last); last = i; const p = pos[i], bts = i > STAGE, act = r();
    if (bts && act < .42) { // the red dot, and another shot opens
      const dot = [p[0] + 15, p[1] + 12]; { const d = .22 + far(dot) / 2600; t = grid(t + d) - d; go(dot, d); } let k; do k = ORDER[next++ % ORDER.length]; while (pos.some(p => p[4] === k)); const [w, h] = REELS[k], W1 = Math.min(700, Math.sqrt(w / h * (45000 + 35000 * r()))) | 0, H1 = Math.round(W1 * h / w) + 24, was = [...p];
      pos[i] = [clamp(r() * (W - W1), 20, W - W1 - 20), park(r() * H, H1), W1, H1, k].map((v, n) => n < 4 ? Math.round(v) : v); out.push({ t, d: half, a: at, b: at, bow: 0, win: i, was, now: [...pos[i]], swap: true }); t += half * 1.2; continue;
    }
    const size = i !== STAGE && act > .82, grab = size ? [p[2] - 5, p[3] - 5] : [p[2] * (.2 + .6 * r()), 12], to = [p[0] + grab[0], p[1] + grab[1]]; { const d = .22 + far(to) / 2600; t = grid(t + d) - d; go(to, d); } t += .04;
    for (let n = r() < .3 ? 2 : 1; n--;) { // hesitates halfway through some drags
      const was = [...p]; if (size) { const z = Math.min(clamp(.7 + .7 * r(), 180 / p[2], Math.max(400, p[2]) / p[2]), 380 / p[3]); p[2] = Math.round(p[2] * z); p[3] = Math.round((p[3] - 24) * z) + 24; } else if (i === STAGE) { p[0] = clamp(p[0] + (r() - .5) * W / 2, 20, W - 710); p[1] = park(p[1] + (r() - .5) * 300, p[3]); } else { p[0] = clamp(p[0] + (r() - .5) * W, -60, W - p[2] + 60); p[1] = park(p[1] + (r() - .5) * 2200, p[3]); }
      const end = size ? [p[0] + p[2] - 5, p[1] + p[3] - 5] : [p[0] + grab[0], p[1] + grab[1]]; go(end, .3 + far(end) / 1500, { win: i, was, now: [...p], size }); t += .05 + .1 * r();
    }
    t += r() < .22 ? .6 + 1.1 * r() : .3 * r();
  }
  return out;
}
const ease = k => { const u = clamp(k); return u < .82 ? 1.025 * (1 - (1 - u / .82) ** 3) * (u / .82) ** .6 : 1.025 - .025 * (u - .82) / .18; }; // arrives a touch too far, settles
function desk(t) { // where every window and the hand are at t
  const pos = home.map(p => [...p]), top = home.map((_, i) => i); let hand = [W / 2, 900], down = false;
  for (const s of steps) { if (s.t > t) break; const k = (t - s.t) / s.d, e = ease(k), dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l = Math.hypot(dx, dy) || 1, w = Math.sin(clamp(k) * Math.PI) * s.bow; hand = [s.a[0] + dx * e - dy / l * w, s.a[1] + dy * e + dx / l * w]; down = false;
    if (s.swap) { top.splice(top.indexOf(s.win), 1); if (k >= 1) top.push(s.win); const z = .88 + .12 * clamp((t - s.t - s.d) / .07), [X, Y, w, h, c] = s.now; pos[s.win] = [X + w * (1 - z) / 2, Y + h * (1 - z) / 2, w * z, h * z, c]; down = k < .2; }
    else if (s.win != null) { down = k < 1; { const n = top.indexOf(s.win); if (n >= 0) top.splice(n, 1); top.push(s.win); } pos[s.win] = k >= 1 ? s.now : s.size ? [s.was[0], s.was[1], s.was[2] + (s.now[2] - s.was[2]) * e, s.was[3] + (s.now[3] - s.was[3]) * e, s.was[4]] : [s.was[0] + hand[0] - s.a[0], s.was[1] + hand[1] - s.a[1], s.was[2], s.was[3], s.was[4]]; } }
  return { pos, top, hand, down };
}
function frame([X, Y, w, h], body, bar = 24) {
  x.save(); x.shadowColor = '#000c'; x.shadowBlur = 46; x.shadowOffsetY = 18; x.fillStyle = '#0b0b0c'; x.beginPath(); x.roundRect(X, Y, w, h, 11); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(X, Y, w, h, 11); x.clip(); x.translate(X, Y + bar); body(w, h - bar); x.translate(0, -bar);
  if (bar) { x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, w, bar); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(15 + i * 17, bar / 2, 5, 0, 7); x.fill(); }); } x.restore();
  x.strokeStyle = '#ffffff30'; x.lineWidth = 1; x.beginPath(); x.roundRect(X + .5, Y + .5, w - 1, h - 1, 11); x.stroke();
}
const line = (P, c = '#f2ede3', w = 1.4) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke(); };
const N = 2048, bands = (ch, i0, M) => Array.from({ length: M }, (_, j) => { // same tilt as the machine's own spectrum, 35 Hz to 14 kHz
  const c = 2 * Math.cos(2 * Math.PI * 35 * 400 ** (j / (M - 1)) / a.rate); let u = 0, v = 0; for (let k = 0; k < N; k++) { const z = (ch[i0 + k] || 0) * (.5 - .5 * Math.cos(k * 2 * Math.PI / N)) + c * u - v; v = u; u = z; }
  return clamp((10 * Math.log10((u * u + v * v - c * u * v) / (N * N / 16) + 1e-12) + 26 * j / (M - 1) + 52) / 58); });
const scope = [
  (w, h, i0) => { const g = '#e1060066'; line([[0, 0], [w, h]], g, 1); line([[w, 0], [0, h]], g, 1); line(Array.from({ length: 700 }, (_, k) => { const l = a.L[i0 + k * 3] || 0, r = a.R[i0 + k * 3] || 0; return [w * clamp(.5 + (r - l) * .7, .02, .98), h * clamp(.5 - (l + r) * .25, .02, .98)]; }), '#f2ede3', 1); },
  (w, h, i0) => { for (let k = 1; k < 6; k++) line([[w * k / 6, 0], [w * k / 6, h]], '#e1060044', 1); [[a.R, '#e10600'], [a.L, '#f2ede3']].forEach(([ch, c]) => line(bands(ch, i0, 72).map((v, j) => [w * j / 71, h * (.97 - .9 * v)]), c, 1.6)); },
  (w, h, i0) => [a.L, a.R].forEach((ch, s) => { const m = h * (.27 + .46 * s); line([[0, m], [w, m]], '#e1060066', 1); line(Array.from({ length: 420 }, (_, k) => [w * k / 419, m - h * .2 * clamp(ch[i0 + Math.floor(k * N / 420)] || 0, -1, 1)]), '#f2ede3', 1.3); }),
  (w, h, i0) => { line([[w / 2, 0], [w / 2, h]], '#e1060088', 1); [a.L, a.R].forEach((ch, s) => bands(ch, i0, 40).forEach((v, j) => { const y = h * (.98 - .96 * (j + .5) / 40); line([[w / 2 + (s ? 3 : -3), y], [w / 2 + (s ? 3 : -3) + (s ? 1 : -1) * v * w * .46, y]], '#f2ede3', 2.4); })); }];
function screen(q) { // the live show, bent onto the laptop in the shot; the shot itself is drawn over it with a hole where the screen is
  const [A, B, C, D] = q, sx = A[0] - B[0] + C[0] - D[0], sy = A[1] - B[1] + C[1] - D[1], dx1 = B[0] - C[0], dx2 = D[0] - C[0], dy1 = B[1] - C[1], dy2 = D[1] - C[1], det = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const at = (u, v) => { const z = g * u + h * v + 1; return [((B[0] - A[0] + g * B[0]) * u + (D[0] - A[0] + h * D[0]) * v + A[0]) / z, ((B[1] - A[1] + g * B[1]) * u + (D[1] - A[1] + h * D[1]) * v + A[1]) / z]; }, c = lap, M = 10, N = 6, cw = c.width / M, ch = c.height / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const p = at(i / M, j / N), r = at((i + 1) / M, j / N), s = at(i / M, (j + 1) / N); x.save(); x.transform((r[0] - p[0]) / cw, (r[1] - p[1]) / cw, (s[0] - p[0]) / ch, (s[1] - p[1]) / ch, p[0], p[1]); x.drawImage(c, i * cw, j * ch, cw, ch, 0, 0, cw + 3, ch + 3); x.restore(); }
}

const cover = (x, c, X, Y, w, h) => { const k = Math.min(c.width / w, c.height / h); x.drawImage(c, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k, X, Y, w, h); };
// Shots stay packed; only the next few frames of the open ones are unpacked, so a phone can hold them.
const packs = {}, open = {}, at = t => Math.floor(((t - a.phase) / a.p / 8 % 1 + 1) % 1 * 74);
function shot(k, t) {
  const n = at(t), o = open[k] ||= new Map(), P = packs[k]; if (!P) return null;
  for (let i = 0; i < 6; i++) { const m = (n + i) % 74; if (!o.has(m)) { o.set(m, null); createImageBitmap(P[m]).then(b => o.has(m) ? o.set(m, b) : b.close(), () => o.delete(m)); } }
  let last = null; for (let i = 0; i < 6 && !last; i++) { const m = (n - i + 74) % 74, b = o.get(m); if (b) last = [b, m]; }
  for (const [m, b] of o) if ((m - n + 74) % 74 > 5 && m !== last?.[1]) { b?.close(); o.delete(m); } return last;
}
function reel(k, w, h, t) {
  if (k === 'self') return x.drawImage(self, 0, 0, w, h);
  if (k === 'strip') { PASS.forEach((p, i) => { x.save(); x.translate(w * i / PASS.length, 0); reel(p, w / PASS.length + 1, h, t); x.restore(); }); return; }
  const s = shot(k, t); if (!s) return; if (quads?.[k] && k !== 'front') { cover(lap.getContext('2d'), E.canvas, 0, 0, 480, 270); screen(quads[k][s[1]].map(([u, v]) => [u * w, v * h])); } x.drawImage(s[0], 0, 0, w, h);
}
// The avatar glitches in as the whole picture: a few quarter-beat flashes, then two to eight beats, treated like any other scene.
function invade() {
  const r = rng(77), LOOK = [6, 2, 0, 6, 11, 3, 8], at0 = E.scenes.length; let b = 10, k = 0, l = 0; r(); takes = [];
  if (!mine) { const keep = E.scenes; E.scenes = []; mine = ME.map(m => { const c = make(...REELS[m]); return Object.assign(E.add({ src: c, file: 'me-' + m, name: 'me', bw: true }), { c, m }); }); E.scenes = keep; }
  E.scenes = [...E.scenes, ...mine];
  for (const end = (a.dur - a.phase) / a.p - 12; b < end; b += 18 + Math.floor(r() * 20)) {
    const m = k++ % ME.length, len = [2, 3, 4, 4, 6, 8][Math.floor(r() * 6)], put = (n, d) => takes.push({ t: a.phase + n * a.p, len: d * a.p, m, look: LOOK[l++ % LOOK.length], look2: LOOK[(l + 3) % LOOK.length], tr: d < 1 ? 0 : 1 + Math.floor(r() * 4), split: r() < .35 ? 1 + Math.floor(r() * 3) : 0, bare: d < 1 || r() < .75 });
    if (r() < .8) put(b - 1.5, .25); put(b - .75, .25); if (r() < .6) put(b - .25, .125);
    for (let q = 0; q < len;) { const d = Math.min(len - q, [1, 1, 2][Math.floor(r() * 3)]); put(b + q, d); q += d; } put(b + len + .25, .25);
  }
  for (const k of takes) { // cut a hole in the show for each one
    const out = []; for (const c of E.cuts) { const e = c.t + c.len; if (e <= k.t + .001 || c.t >= k.t + k.len - .001) { out.push(c); continue; }
      if (c.t < k.t - .02) out.push({ ...c, len: k.t - c.t }); if (k.t >= c.t - .001 && k.t < e) out.push({ ...c, t: k.t, len: k.len, s: at0 + k.m, look: k.look, look2: k.look2, split: k.split, tr: k.tr, seed: k.t % 97, flow: false, join: false, tile: 0, him: false, trip: 0, melt: 0, drop: false, boxes: true });
      if (e > k.t + k.len + .02) out.push({ ...c, t: k.t + k.len, len: e - k.t - k.len, join: false, tr: 0, melt: 0, drop: false }); }
    E.cuts = out.sort((p, q) => p.t - q.t);
  }
}
function camera(t) { // punches in on the hand in some bars, a small push on every kick
  const b = (t - a.phase) / a.p, n = Math.floor(b / 4), r = rng(n * 733 + 19), hot = a.blocks.findLast(k => k.t <= t + .01)?.level === 2; r(); const plan = r() < (hot ? .6 : .35) ? [[1, 1.1, 1.2, 1.35], [1.25, 1.25, 1, 1], [1, 1, 1.3, 1.15], [1.35, 1.2, 1.1, 1]][Math.floor(r() * 4)] : [1, 1, 1, 1];
  const q = Math.floor(b), i = q - n * 4, into = (b - q) * a.p, was = i > 0 ? plan[i - 1] : 1, e = 1 - (1 - clamp(into / .1)) ** 3, z = (was + (plan[Math.max(0, i)] - was) * e) * (1 + .018 * Math.exp(-into * 11)), h = desk(a.phase + n * 4 * a.p + a.p).hand;
  return [z, clamp(h[0], W / 2 / z, W - W / 2 / z), clamp(h[1], H / 2 / z, H - H / 2 / z)];
}
const taken = t => on.me ? takes.find(k => t >= k.t && t < k.t + k.len) : null;
function windows(t) {
  const d = desk(t), i0 = clamp(Math.floor(t * a.rate) - N / 2, 0, a.L.length - N), g = E.canvas;
  for (const i of d.top) frame(d.pos[i], (w, h) => {
    if (i < STAGE) return scope[i](w, h, i0); if (i > STAGE) return reel(d.pos[i][4], w, h, t);
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const k = Math.min(g.width / w, g.height / h), ox = (g.width - w * k) / 2, oy = (g.height - h * k) / 2;
    for (const [p, q, u, v] of RIG) { x.drawImage(g, ox + p * w * k, oy + q * h * k, u * w * k, v * h * k, p * w, q * h, u * w, v * h); x.strokeStyle = '#e10600'; x.lineWidth = 1; x.strokeRect(p * w + .5, q * h + .5, u * w, v * h); }
  });
  const [X, Y] = d.hand; x.save(); x.translate(X, Y); x.scale(1.8, 1.8); x.beginPath(); [[0, 0], [0, 16.5], [3.8, 13], [6.4, 19], [9, 17.9], [6.5, 12], [11.6, 12]].forEach(p => x.lineTo(...p)); x.closePath(); x.fillStyle = '#000'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.3; x.lineJoin = 'round'; x.stroke(); x.restore();
}
function draw(t, take) {
  const g = E.canvas, w = Math.round(H * g.width / g.height); if (cv.width !== g.width || cv.height !== g.height) { cv.width = g.width; cv.height = g.height; } if (w !== W) { W = w; lay(); }
  const show = on.desk && !take?.bare && Math.floor((t - a.phase) / a.p / 8) % 3 !== 2, s = cv.height / H; // every third pair of bars the desk clears
  x = screenX; x.setTransform(s, 0, 0, s, 0, 0); x.save(); if (show) { const [z, X, Y] = camera(t); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-X, -Y); }
  x.drawImage(g, 0, 0, W, H); if (on.bw) { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; } // Safari has no canvas filter
  if (show) windows(t); x.restore(); const p = self.getContext('2d'); p.fillStyle = '#000'; p.fillRect(0, 0, 540, 960); cover(p, cv, 0, 0, 540, 960);
}
// ---------- hook into the page ----------
const live = () => (on.desk || on.bw || on.me) && !E.stage, place = () => { const r = view.getBoundingClientRect(), o = $('stage').getBoundingClientRect(), q = view.width / view.height, fit = view.dataset.shape && view.dataset.shape !== '16:9' || document.fullscreenElement; Object.assign(cv.style, { left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px', objectFit: fit ? 'contain' : 'cover', background: '#000' }); cv.hidden = !live(); };
const wait = async f => { while (!f()) { if (M.error) throw new Error(M.error); await new Promise(r => setTimeout(r, 60)); } };
(async () => {
  await wait(() => M.engine && M.a && M.engine.cuts.length); E = M.engine; a = M.a; lay();
  cv.style.cssText = 'position:absolute;pointer-events:none'; cv.setAttribute('aria-hidden', 'true'); view.after(cv); new ResizeObserver(place).observe(view); document.addEventListener('fullscreenchange', place);
  const load = E.load.bind(E), render = E.render.bind(E), rec = view.captureStream?.bind(view);
  E.load = (...v) => { E.scenes = E.scenes.filter(s => !mine?.includes(s)); load(...v); if (a !== E.a) { a = E.a; lay(); } takes = []; if (on.me && E.cuts.length) invade(); };
  E.render = t => { const k = taken(t); if (k) { const s = mine[k.m]; x = s.c.getContext('2d'); x.clearRect(0, 0, s.c.width, s.c.height); reel(s.m, s.c.width, s.c.height, t); x = screenX; E.upload(s.tex, s.c); } render(t); if (live()) draw(t, k); if (cv.hidden === live()) place(); };
  // Offline render: every shot on screen is unpacked before the frame is drawn, so nothing depends on speed.
  M.shot = async t => {
    const k = taken(t), names = [...(on.desk ? desk(t).pos.map(p => p[4]) : []), k && mine[k.m].m].flatMap(n => n === 'strip' ? PASS : n && n !== 'self' ? [n] : []);
    await E.prepare(t, 0); for (const n of new Set(names)) { shot(n, t); while (!open[n].get(at(t))) await new Promise(r => setTimeout(r)); } E.render(t); return (live() ? cv : view).toDataURL('image/jpeg', .94);
  };
  if (rec) view.captureStream = n => live() ? cv.captureStream(n) : rec(n);
  const set = Object.assign(document.createElement('div'), { className: 'set' }); set.setAttribute('role', 'group'); set.setAttribute('aria-label', 'Behind the scenes');
  for (const [k, name] of [['desk', 'BTS'], ['me', 'Zak'], ['bw', 'B/W']]) { const b = Object.assign(document.createElement('button'), { textContent: name, onclick: () => { on[k] = !on[k]; b.setAttribute('aria-pressed', on[k]); if (k === 'me') document.querySelector('[data-dir][aria-pressed=true]').click(); else again(); } }); b.setAttribute('aria-pressed', on[k]); set.append(b); }
  const again = () => E.lastT >= 0 && E.render(E.lastT); $('play').after(set);
  document.querySelector('#shape [data-k="9:16"]').click(); document.querySelector('#looks [title=Auto]').click(); document.querySelector('[data-dir=autopsy]').click(); place(); M.bts = { on, get takes() { return takes; }, cv };
  quads = await fetch('media/desk-quads.json').then(r => r.json());
  for (const k of [...ME, ...PASS]) packs[k] = (await fetch(`media/bts-${k}.json`).then(r => r.json())).frames.map(f => new Blob([Uint8Array.from(atob(f), c => c.charCodeAt(0))], { type: 'image/webp' }));
  M.btsReady = true; again();
})().catch(e => { M.btsError = e.message; console.error('bts', e); });
