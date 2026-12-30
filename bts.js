// Private, never in public-build: the behind-the-scenes desk over the running machine. One engine feeds the show, the stage panel and the laptop.
let LIVE = false, WALL = new URLSearchParams(location.search).has('wall'); // master view: LIVE on the page, WALL alone for the offline render
const M = window.machine, $ = id => document.getElementById(id), view = $('view'); let H = 1920, W = 1080; // the desk, in its own pixels
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0), ((s ^ s >>> 14) >>> 0) / 4294967296);
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const cv = make(1080, 1920), screenX = cv.getContext('2d'), self = make(540, 960), lap = make(480, 270), ALONE = location.hash === '#master', on = { desk: true, bw: false, me: true };
let x = screenX, E, a, steps, home, quads, comfy, takes = [], mine;
const PASS = ['clay', 'horses', 'skull', 'wheel'], ME = ['side', 'over', 'front', 'top'];
const REELS = { side: [800, 450], front: [480, 600], over: [540, 960], top: [540, 540], ...Object.fromEntries(PASS.map(k => [k, [480, 266]])), strip: [1920, 266], self: [540, 960], node: [760, 480], wire: [560, 520] };
const ORDER = ['self', 'node', 'horses', 'top', 'wire', 'side', 'strip', 'over', 'skull', 'side', 'horses', 'node', 'self', 'skull', 'wire', 'clay', 'front', 'wheel'], STAGE = 2;
// The show is the main event: few small windows, parked in a band at the top or the bottom so the middle stays open.
const park = (y, h) => { const [lo, hi] = [[H * .052, H * .27], [H * .73, H * .953]][+(y + h / 2 > H / 2)]; return clamp(y, lo, Math.max(lo, hi - h)); };
const RIG = [[.27, .04, .46, .66], [.02, .14, .15, .56], [.83, .14, .15, .56], [.19, .04, .04, .92], [.77, .04, .04, .92], [.33, .78, .34, .18]];
const lay = () => { home = [[.93 * W - 200, 130, 200, 212], [.06 * W, H - 230, 300, 124], [W - 750, H - 500, 690, 254], ...[['side', .06 * W, 120, 380], ['over', .06 * W, H - 510, 140]].map(([k, X, y, w]) => [X, y, w, Math.round(w * REELS[k][1] / REELS[k][0]) + 24, k])]; steps = script(a.dur); };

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
function screen(q, c = lap, X = 0, Y = 0, CW = c.width, CH = c.height) { // the live show, bent onto the laptop in the shot; the shot itself is drawn over it with a hole where the screen is
  const [A, B, C, D] = q, sx = A[0] - B[0] + C[0] - D[0], sy = A[1] - B[1] + C[1] - D[1], dx1 = B[0] - C[0], dx2 = D[0] - C[0], dy1 = B[1] - C[1], dy2 = D[1] - C[1], det = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const at = (u, v) => { const z = g * u + h * v + 1; return [((B[0] - A[0] + g * B[0]) * u + (D[0] - A[0] + h * D[0]) * v + A[0]) / z, ((B[1] - A[1] + g * B[1]) * u + (D[1] - A[1] + h * D[1]) * v + A[1]) / z]; }, M = 10, N = 6, cw = CW / M, ch = CH / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const p = at(i / M, j / N), r = at((i + 1) / M, j / N), s = at(i / M, (j + 1) / N); x.save(); x.transform((r[0] - p[0]) / cw, (r[1] - p[1]) / cw, (s[0] - p[0]) / ch, (s[1] - p[1]) / ch, p[0], p[1]); x.drawImage(c, X + i * cw, Y + j * ch, cw, ch, 0, 0, cw + 3, ch + 3); x.restore(); }
}

const cover = (x, c, X, Y, w, h) => { const k = Math.min(c.width / w, c.height / h); x.drawImage(c, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k, X, Y, w, h); };
// Shots stay packed; only the next few frames of the open ones are unpacked, so a phone can hold them.
const packs = {}, open = {}, at = t => { const v = (t - a.phase) / a.p / 8, n = Math.floor((v % 1 + 1) % 1 * 74); return WALL && Math.floor(v) & 1 ? 73 - n : n; };
function shot(k, t) {
  if (LIVE) { // there and back: unpack ahead in the direction he moves, and hold the last picture until the next is ready
    const o = open[k] ||= new Map(), P = packs[k]; if (!P) return null; const want = [0, 1, 2, 3, 4].map(i => at(t + i * a.p * 8 / 74)), hit = o.get(want[0]);
    for (const m of want) if (!o.has(m)) { o.set(m, null); createImageBitmap(P[m]).then(b => o.set(m, b), () => o.delete(m)); }
    if (hit) o.last = want[0]; for (const [m, b] of o) if (b && m !== o.last && !want.includes(m)) { if (o.last == null || !o.get(o.last)) o.last = m; else { b.close(); o.delete(m); } }
    return o.get(o.last) ? [o.get(o.last), o.last] : null;
  }
  const n = at(t), o = open[k] ||= new Map(), P = packs[k]; if (!P) return null;
  for (let i = 0; i < 6; i++) { const m = (n + i) % 74; if (!o.has(m)) { o.set(m, null); createImageBitmap(P[m]).then(b => o.has(m) ? o.set(m, b) : b.close(), () => o.delete(m)); } }
  let last = null; for (let i = 0; i < 6 && !last; i++) { const m = (n - i + 74) % 74, b = o.get(m); if (b) last = [b, m]; }
  for (const [m, b] of o) if ((m - n + 74) % 74 > 5 && m !== last?.[1]) { b?.close(); o.delete(m); } return last;
}
// The real ComfyUI graphs behind the clips, running: a node lights on the beat, its wires carry it on, the view follows.
const WIRE = { MODEL: '#b39ddb', CLIP: '#ffd500', VAE: '#ff6e6e', LATENT: '#ff9cf9', IMAGE: '#64b5f6', MASK: '#81c784', CONDITIONING: '#ffa931', AUDIO: '#4dd0e1', SIGMAS: '#cdffcd', VIDEO: '#e57373' };
function graph(k, w, h, t) {
  const b = Math.max(0, (t - a.phase) / a.p), wide = k === 'node', hold = wide ? 4 : 2, G = comfy[(Math.floor(b / 32) + (wide ? 0 : 1)) % comfy.length], run = G.run ||= G.n.map((_, i) => i).sort((p, q) => G.n[p][6] - G.n[q][6] || p - q);
  const wired = G.wired ||= run.filter(i => G.l.filter(l => l[0] === i || l[2] === i).length > 2), node = n => wired[(Math.floor(n) * 5 % wired.length + wired.length) % wired.length], mid = i => [G.n[i][0] + G.n[i][2] / 2, G.n[i][1] + Math.min(G.n[i][3], 300) / 2], n = Math.floor(b / hold), e = 1 - (1 - clamp((b / hold - n) * hold / .7)) ** 3, p = mid(node(n - 1)), q = mid(node(n)), z = w / (wide ? 1500 : 720);
  const X = p[0] + (q[0] - p[0]) * e - w / 2 / z, Y = p[1] + (q[1] - p[1]) * e - h / 2 / z, lit = node(n), beat = b % 1, seen = (l, u, r, d) => r > X && l < X + w / z && d > Y && u < Y + h / z;
  x.fillStyle = '#18181b'; x.fillRect(0, 0, w, h); x.save(); x.scale(z, z); x.translate(-X, -Y); x.fillStyle = '#34343a'; for (let i = Math.floor(X / 60) * 60; i < X + w / z; i += 60) for (let j = Math.floor(Y / 60) * 60; j < Y + h / z; j += 60) x.fillRect(i, j, 4, 4);
  for (const [i, o, j, v, kind] of G.l) {
    const A = G.n[i], B = G.n[j], x1 = A[0] + A[2], y1 = Math.min(A[1] + 44 + o * 20, A[1] + A[3] - 8), x2 = B[0], y2 = Math.min(B[1] + 44 + v * 20, B[1] + B[3] - 8), c = Math.max(40, Math.abs(x2 - x1) / 2); if (!seen(Math.min(x1, x2) - c, Math.min(y1, y2), Math.max(x1, x2) + c, Math.max(y1, y2))) continue;
    const hot = i === lit || j === lit; x.strokeStyle = WIRE[kind] || '#9a9aa2'; x.globalAlpha = hot ? 1 : .85; x.lineWidth = hot ? 11 : 6; x.beginPath(); x.moveTo(x1, y1); x.bezierCurveTo(x1 + c, y1, x2 - c, y2, x2, y2); x.stroke();
    if (hot) { const u = beat, m = 1 - u, at = (a0, a1, a2, a3) => m * m * m * a0 + 3 * m * m * u * a1 + 3 * m * u * u * a2 + u * u * u * a3; x.fillStyle = '#fff'; x.beginPath(); x.arc(at(x1, x1 + c, x2 - c, x2), at(y1, y1, y2, y2), 15, 0, 7); x.fill(); }
  }
  x.globalAlpha = 1; x.font = '500 17px -apple-system, system-ui, sans-serif'; x.textBaseline = 'middle';
  G.n.forEach(([l, u, W1, H1, name, pic], i) => {
    if (!seen(l, u, l + W1, u + H1)) return; x.fillStyle = '#3b3b43'; x.beginPath(); x.roundRect(l, u, W1, H1, 10); x.fill(); x.save(); x.clip(); x.fillStyle = '#54545e'; x.fillRect(l, u, W1, 30);
    x.fillStyle = '#e6e6ea'; x.fillText(name, l + 28, u + 16, W1 - 36); x.fillStyle = i === lit ? '#4ade80' : '#77777f'; x.beginPath(); x.arc(l + 15, u + 15, 5, 0, 7); x.fill();
    if (pic && H1 > 170) cover(x, self, l + 12, u + 90, W1 - 24, H1 - 102); else { x.fillStyle = '#26262c'; for (let y = u + 84; y < u + H1 - 24; y += 28) x.fillRect(l + 14, y, W1 - 28, 20); } x.restore();
    if (i === lit) { x.strokeStyle = '#4ade80'; x.lineWidth = 5 + 5 * (1 - beat); x.beginPath(); x.roundRect(l, u, W1, H1, 10); x.stroke(); x.fillStyle = '#4ade80'; x.fillRect(l, u + 30, W1 * (b / hold - n), 5); }
  }); x.restore();
}
function reel(k, w, h, t) {
  if (k === 'node' || k === 'wire') return comfy && graph(k, w, h, t);
  if (k === 'self') return x.drawImage(self, 0, 0, w, h);
  if (k === 'strip') { PASS.forEach((p, i) => { x.save(); x.translate(w * i / PASS.length, 0); reel(p, w / PASS.length + 1, h, t); x.restore(); }); return; }
  const s = shot(k, t); if (!s) return; if (quads?.[k] && k !== 'front') { cover(lap.getContext('2d'), LIVE ? small : E.canvas, 0, 0, 480, 270); screen(quads[k][s[1]].map(([u, v]) => [u * w, v * h])); } x.drawImage(s[0], 0, 0, w, h);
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
  if (E.sung(t)) return [1, W / 2, H / 2]; // a sung word gets the whole frame, never cropped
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
// Master view (?wall): every view in its own slice, always on. [x, y, w, h, what]
const SLICES = [[0, 0, 1080, 610, 'main'], [0, 610, 600, 350, 'side'], [600, 610, 240, 175, 'over'], [840, 610, 240, 175, 'front'], [600, 785, 240, 175, 'words'], [840, 785, 240, 175, 'shots'],
  [0, 960, 420, 190, 'node'], [0, 1150, 420, 160, 'wire'], [420, 960, 660, 350, 'edit'], [0, 1310, 160, 140, 0], [160, 1310, 310, 140, 1], [470, 1310, 380, 140, 2], [850, 1310, 230, 140, 3],
  [0, 1450, 460, 280, 'venue', 0], [460, 1450, 336, 280, 'venue', .62], /* the other formats: 16:9 over 9:16, 4:5 and 1:1, which tile exactly */ [796, 1450, 284, 160, 'crop'], [796, 1610, 68, 120, 'crop'], [864, 1610, 96, 120, 'crop'], [960, 1610, 120, 120, 'crop'], ...['clay', 'horses', 'skull', 'wheel'].map((k, i) => [270 * i, 1730, 270, 190, k])], swatch = [];
const FOCUS = { side: [.49, .42], over: [.5, .42], top: [.45, .5], front: [.5, .3] }; // what a crop keeps
// The preview tries other treatments on: a new one wipes in every few beats, in a shuffled order (swaps).
const LOOK9 = ['film', 'print', 'trace', 'thermal', 'night', 'bit', 'bw', 'red', 'bone'], wiper = {};
function wipes(t) {
  const c = wiper.c ||= make(720, 413), g = wiper.g ||= c.getContext('webgl2', { preserveDrawingBuffer: true }); if (!wiper.p) {
    const p = wiper.p = g.createProgram(), sh = (k, src) => { const o = g.createShader(k); g.shaderSource(o, src); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); };
    sh(g.VERTEX_SHADER, `#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0,1); }`);
    sh(g.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D s; uniform float k,b,seed; uniform int A,B,W; const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.949,.929,.89); const vec2 R=vec2(720.,413.);
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } vec3 S(vec2 u){ return texture(s,u).rgb; } float l(vec2 u){ vec3 c=S(u); return max(c.r*.72,dot(c,vec3(.4,.4,.2))); }
float edge(vec2 u){ vec2 e=1.6/R; return length(vec2(l(u+vec2(e.x,0))-l(u-vec2(e.x,0)),l(u+vec2(0,e.y))-l(u-vec2(0,e.y)))); }
vec3 T(int n,vec2 u){ vec2 px=u*R; float q=l(u);
  float e=edge(u); mat2 M=mat2(.92,-.39,.39,.92); vec2 g=fract(M*px/6.)-.5; float ink=step(length(g),sqrt(clamp(q*1.3,0.,1.))*.68);
  if(n==0) return mix(BONE*smoothstep(.12,.85,q),RED,smoothstep(.55,.62,q)*step(.12,e)); // film
  if(n==1) return RED*max(ink*step(.12,q),smoothstep(.6,.8,q)); // print
  if(n==2) return mix(BONE,RED,smoothstep(.06,.4,e)*.95+.22*q); // trace
  if(n==3) return mix(vec3(.05,0,0),RED,smoothstep(.05,.5,q))+vec3(.12,.32,.2)*smoothstep(.6,1.,q)+RED*.6*smoothstep(.1,.5,e); // thermal
  if(n==4) return mix(vec3(.0,.05,.01),vec3(.1,.72,.2),smoothstep(.04,.55,q))+vec3(.75,.25,.7)*smoothstep(.62,.95,q)+vec3(.4,.6,.4)*smoothstep(.2,.6,e); // night
  if(n==5){ vec2 z=floor(px/8.); float w=l((z+.5)*8./R),d=mod(z.x+z.y,2.); return w>.62?BONE:w>.2+.22*d?RED:vec3(.02,0,0); } // bit
  if(n==6) return mix(BONE*1.03,vec3(.04),max(step(.6,q)*step(.25,fract(px.y/5.)),smoothstep(.3,.5,e))); // bw
  if(n==7) return mix(RED,vec3(.03,0,0),max(smoothstep(.45,.2,q)*.0+step(.5,1.-q)*step(.02,.5-length(g)+.1*(1.-q)),smoothstep(.25,.5,e))); // red
  return BONE*smoothstep(.08,.8,q); } // bone
void main(){ vec2 u=v,c=(u-.5)*vec2(R.x/R.y,1.); float d=W==0?u.x:W==1?1.-u.y:W==2?(u.x+u.y)*.5:W==3?length(c)/1.01:W==4?fract(u.x*7.)*.5+u.x*.5:W==5?(floor(u.y*9.)*.05+u.x)*.7143:1.-u.x;
  float e=k*1.04-.02-d; vec3 a=T(e>0.?B:A,u); if(k>0.&&k<1.&&abs(e)<.006) a=vec3(1.); o=vec4(a,1.); }`);
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); g.useProgram(p); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.viewport(0, 0, 720, 413);
  }
  const b = Math.max(0, (t - a.phase) / a.p), S = swaps(), n = Math.max(0, S.findLastIndex(q => q.b <= b)), now = S[n], was = S[n - 1] || now;
  const F = (k, z) => g.uniform1f(g.getUniformLocation(wiper.p, k), z), I = (k, z) => g.uniform1i(g.getUniformLocation(wiper.p, k), z), u = n ? clamp((b - now.b) / (now.d || .9)) : 1, src = now.z === undefined ? (hold.at = null, E.canvas) : freeze(now.z, b, t);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src); F('k', u * u * (3 - 2 * u)); F('b', b); I('A', was.k); I('B', wiper.now = now.k); I('W', now.w); g.drawArrays(g.TRIANGLES, 0, 3); return c;
}
// Every so often the filter panel stops on one good frame and runs filters over it back to back. A flat or empty frame is passed over, for up to two beats; one with a sung word on it always is.
const hold = { at: null, c: make(960, 540), tiny: make(48, 27) };
function detail(c) { // how much there is to see: contrast times edges
  const g = hold.tiny.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data, v = i => d[i * 4] * .5 + d[i * 4 + 1] * .3 + d[i * 4 + 2] * .2; let m = 0, q = 0, e = 0; for (let i = 0; i < 1296; i++) { const l = v(i); m += l; q += l * l; if (i % 48) e += Math.abs(l - v(i - 1)); }
  m /= 1296; return Math.sqrt(Math.max(0, q / 1296 - m * m)) * e / 1296;
}
function freeze(z, b, t) { if (hold.at !== z) { if (E.sung(t) || b - z < 2 && (hold.score = detail(E.canvas)) < 700) return E.canvas; hold.at = z; hold.t = t; hold.c.getContext('2d').drawImage(E.canvas, 0, 0, 960, 540); } return hold.c; }
const title = f => f.replace(/^f-/, '').replace(/^me-/, 'zak-'), shots = { img: new Image(), names: [] };
function sheet(w, h, t) { // every shot there is, a box on the one playing; the view slides after it
  const { img, names } = shots, n = E.cuts.findLastIndex(q => q.t <= t + .001), z = .42, CW = 452, CH = 82, spot = c => { const i = names.indexOf(title(E.scenes[c.s]?.file || '')); return i < 0 ? null : [i % 4 * CW, Math.floor(i / 4) * CH]; }; if (!img.naturalWidth || n < 0) return;
  let at = null, now = null; for (let i = Math.max(0, n - 12); i <= n; i++) { const p = spot(E.cuts[i]); if (i === n) now = p; if (!p) continue; at ||= p; const k = Math.exp(-((i === n ? t : E.cuts[i + 1].t) - E.cuts[i].t) / .13); at = at.map((v, d) => p[d] + (v - p[d]) * k); } if (!at) return;
  const vw = w / z, vh = h / z, p = now || at, keep = (v, lo, hi, max) => clamp(clamp(v, lo, hi), 0, max), X = keep(at[0] + CW / 2 - vw / 2, p[0] + CW + 6 - vw, p[0] - 10, img.naturalWidth - vw), Y = keep(at[1] + CH / 2 - vh / 2, p[1] + CH + 8 - vh, p[1] - 8, img.naturalHeight - vh); // the box never leaves the slot
  x.drawImage(img, X, Y, vw, vh, 0, 0, w, h);
  if (!now) return; const [l, u, bw, bh] = [(now[0] - X) * z, (now[1] - Y) * z, (CW - 3) * z, (CH - 1) * z]; x.fillStyle = '#0005'; x.beginPath(); x.rect(0, 0, w, h); x.rect(l, u, bw, bh); x.fill('evenodd'); x.strokeStyle = '#f2ede3'; x.lineWidth = 2.5; x.strokeRect(l, u, bw, bh);
}
const seen = document.createElement('canvas'); seen.width = 960; seen.height = 540; // the finished main panel, for the stages
const bricks = new Image(), BRICKS = { 1: [0, 20], 2: [20, 4], 3: [24, 4], 7: [32, 16], 8: [30, 2] }; // which cells of tiles.png each kind of brick uses, see BRICK in engine.js
function words(w, h, t) { // the bricks: a box only while the show is really built from them, moving to another one in use every beat. Otherwise the sheet drifts by, dim
  if (!bricks.naturalWidth) return; const z = .4, CW = 256, CH = 144, b = (t - a.phase) / a.p, n = Math.floor(b), use = BRICKS[E.brickNow], vw = w / z, vh = h / z; let X = (2048 - vw) * (.5 - .5 * Math.cos(t * .11)), Y = (864 - vh) * (.5 - .5 * Math.cos(t * .17)), p;
  if (use) { const pick = n => { const [from, many] = use, i = from + ((n * 7 % many) + many) % many; return [i % 8 * CW, Math.floor(i / 8) * CH]; }, q = pick(n - 1), k = Math.exp(-(b - n) * a.p / .07), view = (d, c, v, full) => clamp(clamp(p[d] + (q[d] - p[d]) * k + c / 2 - v / 2, p[d] + c + 8 - v, p[d] - 8), 0, full - v); p = pick(n); X = view(0, CW, vw, 2048); Y = view(1, CH, vh, 864); }
  x.drawImage(bricks, X, Y, vw, vh, 0, 0, w, h); [0, 1].forEach(i => x.drawImage(bricks, (4 + i) * CW, 2 * CH, CW, CH, ((4 + i) * CW - X) * z, (3 * CH - Y) * z, CW * z, CH * z)); // no eyeballs here: pills in their two cells
  x.fillStyle = '#0009'; x.beginPath(); x.rect(0, 0, w, h); if (!p) return x.fill(); const [l, u, bw, bh] = [(p[0] - X) * z, (p[1] - Y) * z, CW * z, CH * z]; x.rect(l, u, bw, bh); x.fill('evenodd'); x.strokeStyle = '#f2ede3'; x.lineWidth = 2.5; x.strokeRect(l, u, bw, bh);
}
let plan;
function swaps() { // when the next look wipes in, which one and how: uneven gaps on the beat, all nine shuffled before one comes back
  if (plan?.a === a) return plan.list; const r = rng(913), list = []; let bag = [], b = 0, k = -1, w = -1; r();
  let wait = 12; const next = () => { if (!bag.length) { bag = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(v => [r(), v]).sort((p, q) => p[0] - q[0]).map(p => p[1]); if (bag[0] === k) bag.push(bag.shift()); } k = bag.shift(); w = (w + 1 + Math.floor(r() * 6)) % 7; };
  for (const end = (a.dur - a.phase) / a.p; b < end;) {
    if (b >= wait) { const z = b; for (const d of [1, 1, 1, 1, .5, .5, .5, .5, .5, .5, .5, .5]) { next(); list.push({ b, k, w, d, z }); b += d; } wait = b + 12 + Math.floor(r() * 12); } // a frozen frame: eight beats, one filter wiping in as the last one lands, then twice as fast
    next(); list.push({ b, k, w }); const hot = a.blocks.findLast(q => q.t <= a.phase + b * a.p + .01)?.level === 2; b += (hot ? [2, 3, 4, 4, 6] : [4, 5, 6, 8])[Math.floor(r() * (hot ? 5 : 4))];
  }
  plan = { a, list }; return list;
}
function venue(w, h, yaw, g = E.canvas) { // the panels on stage, seen from the floor, straight on or from the side
  const c = Math.cos(yaw), s = Math.sin(yaw), f = w * (yaw ? 1.06 : .97), eye = h * .8;
  const at = (X, Y, Z) => { const u = X * c + Z * s, z = 1.12 - X * s + Z * c; return [w * (yaw ? .44 : .5) + u * f / z, eye - (Y - .06) * f / z]; };
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  for (const up of [-1, 1]) { for (const [p, q, u, v] of RIG) {
    const Z = u < .1 ? -.12 : u < .2 ? -.06 : v < .2 ? -.1 : 0, top = (1 - q) * .42, low = (1 - q - v) * .42, L = p - .5, R = p + u - .5, Q = [at(L, up * top, Z), at(R, up * top, Z), at(R, up * low, Z), at(L, up * low, Z)];
    screen(Q, g, p * g.width, q * g.height, u * g.width, v * g.height); if (up > 0) line([...Q, Q[0]], '#e10600', 1.5); }
    if (up < 0) { x.fillStyle = '#000000d6'; x.fillRect(0, 0, w, h); } // the floor only half remembers
  }
}
const small = make(960, 540); let sharp = 1, slow = 0, seenAt = 0; // live, the laptops and the stage read one small copy of the show; a phone that can not keep up gets fewer pixels
// Strobe around a drop, on the show only, under the windows: once a beat through the last bar, half a beat of black, a white hit on the drop, then once a beat for two bars.
function flash(t) {
  const d = a.blocks.find(b => b.drop && t >= b.t - 4 * a.p && t < b.t + 8 * a.p); if (!d) return; const b = (t - d.t) / a.p, f = b - Math.floor(b), out = b >= -.5 && b < 0;
  x.globalAlpha = out ? 1 : Math.max(0, b >= 0 && b < 1 ? 1 - f / .5 : .85 * (1 - f / .3)); x.fillStyle = out ? '#000' : '#f2ede3'; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
}
function wall(t, take) {
  const s = LIVE ? sharp : 1, g = LIVE ? small : E.canvas; if (LIVE) { const d = performance.now() - seenAt; seenAt += d; slow = d > 400 ? 0 : Math.max(0, slow + (d > 45 ? 1 : -1)); if (slow > 90 && sharp === 1) { sharp = 2 / 3; E.resize(); } } if (cv.width !== 1080 * s) { cv.width = 1080 * s; cv.height = 1920 * s; } if (LIVE) small.getContext('2d').drawImage(E.canvas, 0, 0, 960, 540);
  const i0 = clamp(Math.floor(t * a.rate) - N / 2, 0, a.L.length - N); x = screenX; x.setTransform(s, 0, 0, s, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, 1080, 1920);
  const tried = wipes(t);
  for (const [X, Y, w, h, k, yaw] of SLICES) {
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.translate(X, Y);
    if (k === 'main') { x.scale(h / H, h / H); desktop(t, take); }
    else if (k === 'shots') sheet(w, h, t);
    else if (k === 'words') words(w, h, t);
    else if (k === 'node' || k === 'wire') comfy && graph(k, w, h, t);
    else if (k === 'edit') { cover(x, tried, 0, 0, w, h); swatch.forEach((m, i) => { // every look in a row, the one being wiped in is outlined
      const lit = i === wiper.now, c = w / 9, l = i * c, u = h - c; x.fillStyle = '#000'; x.fillRect(l, u, c + 1, c); x.globalAlpha = lit ? 1 : .55; x.drawImage(m, l, u, c, c); x.globalAlpha = 1; if (lit) { x.strokeStyle = '#f2ede3'; x.lineWidth = 3; x.strokeRect(l + 1.5, u + 1.5, c - 3, c - 3); } }); const at = hold.at === null ? t : hold.t, shown = E.scenes[E.cuts.findLast(q => q.t <= at + .001)?.s]?.file; if (shown) { // which shot this is
        const name = title(shown); x.font = '500 17px "Barlow Condensed"'; const l = w - x.measureText(name).width - 14; x.fillStyle = '#000'; x.fillRect(l, 0, w - l, 25); x.fillStyle = '#f2ede3'; x.fillText(name, l + 7, 18); } }
    else if (k === 'crop') { const r = Math.min(540 / w, 305 / h); x.drawImage(self, (540 - w * r) / 2, 328 + (305 - h * r) / 2, w * r, h * r, 0, 0, w, h); } // the finished main panel, windows and all
    else if (k === 'venue') venue(w, h, yaw, seen); else if (scope[k]) { x.translate(8, 8); scope[k](w - 16, h - 16, i0); }
    else { const [A, B] = REELS[k], z = k === 'clay' || k === 'horses' ? .67 : Math.max(w / A, h / B), [u, v] = FOCUS[k] || [.5, .5], W1 = A * z, H1 = B * z; x.translate(H1 < h ? (w - W1) / 2 : clamp(w / 2 - u * W1, w - W1, 0), H1 < h ? (h - H1) / 2 : clamp(h / 2 - v * H1, h - H1, 0)); reel(k, W1, H1, t); }
    x.restore();
  }
  x.fillStyle = '#f2ede3'; for (const [X, Y, w, h] of SLICES) { if (X) x.fillRect(X - 1, Y, 2, h); if (Y) x.fillRect(X, Y - 1, w, 2); }
}
function draw(t, take) {
  const tall = WALL ? 1420 : 1920; if (tall !== H) { H = tall; W = 0; } // bigger windows in the small top slice
  if (WALL) return wall(t, take);
  const g = E.canvas; if (cv.width !== g.width || cv.height !== g.height) { cv.width = g.width; cv.height = g.height; } const s = cv.height / H;
  x = screenX; x.setTransform(s, 0, 0, s, 0, 0); desktop(t, take);
}
// Autopsy: a 3D piece is pinned up and wired to the same thing in the picture, only while that thing is on screen: [piece, from, to (how far into the shot), x, y].
const SAME = (() => { const car = [['clay', 0, 1, .5, .5]], wheel = [['wheel', 0, 1, .5, .5]], hub = [['wheel', .15, 1, .5, .5]], ribs = [['skull', 0, 1, .5, .5]], run = [['horses', 0, 1, .5, .5]], hearse = [['clay', 0, .5, .3, .5], ['horses', .5, 1, .7, .5]];
  return { 'f-car-lora': car, 'f-car-skin': car, 'f-car-sweep': car, 'f-car-swarm': car, 'f-car-ouroboros': car, 'f-lora-carouroboros': car, 'f-car-hub': hub, 'f-lora-carhub': hub, 'f-car-hearse': hearse, 'f-car-lights': [['clay', .6, 1, .5, .5]], 'f-ribwings-xraycar': [['clay', .6, 1, .5, .5]],
    wheel, 'f-rosewheel-vinylwheel': wheel, 'f-vinylwheel-toothrecord': [['wheel', 0, .35, .5, .5]], 'f-tootheye-rosewheel': [['wheel', .65, 1, .5, .5]], 'f-rosewheel-spinerose': [['wheel', 0, .4, .5, .5]],
    horse: run, 'f-3d-gallop': run, 'f-lora-gallop': run, 'f-rider-wolves': [['horses', 0, .4, .5, .5]], 'f-wolves-stampede': [['horses', .6, 1, .5, .5]], 'f-3d-ribs': ribs, 'f-lora-ribs': ribs, 'f-skin-horse': ribs }; })();
function exhibit(t, [z, cx, cy]) { // z, cx, cy: where the camera over the desk is, so the box keeps its place on screen
  const beat = (t - a.phase) / a.p; if (E.away?.parts?.some(p => beat >= p.at && beat < p.at + p.len)) return; // pills cover everything
  const c = E.cuts.findLast(q => q.t <= t + .001), u = c && (t - c.t) / c.len, m = c && SAME[E.scenes[c.s]?.file]?.find(q => u >= q[1] && u < q[2]); if (!m || E.brickNow) return;
  const r = rng(Math.floor(c.t * 97) + 23 + m[1] * 50); r(); const k = m[0], w0 = W * (.2 + .1 * r()), h0 = w0 * 266 / 480, w = w0 / z, h = h0 / z, left = m[3] === .5 ? r() < .5 : m[3] < .5, X = cx + ((left ? W * (.04 + .04 * r()) : W * (.96 - .04 * r()) - w0) - W / 2) / z, Y = cy + ((r() < .5 ? H * .06 : H * .94 - h0) - H / 2) / z, P = [W * m[3], H * m[4]], q = W / 90 / z;
  x.save(); x.strokeStyle = '#f2ede3'; x.lineWidth = W / 900; x.beginPath(); x.moveTo(left ? X + w : X, Y + h / 2); x.lineTo(...P); x.rect(P[0] - q, P[1] - q, q * 2, q * 2); x.stroke(); x.beginPath(); x.rect(X, Y, w, h); x.fillStyle = '#000'; x.fill(); x.save(); x.clip(); x.translate(X, Y); reel(k, w, h, t); x.restore(); x.strokeRect(X, Y, w, h); x.restore();
}
function desktop(t, take) { // the show with the windows and the hand over it, H tall
  const g = E.canvas, w = Math.round(H * g.width / g.height); if (w !== W) { W = w; lay(); }
  const show = on.desk && !take?.bare && Math.floor((t - a.phase) / a.p / 8) % 3 !== 2; // every third pair of bars the desk clears
  x.save(); if (show) { const [z, X, Y] = camera(t); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-X, -Y); }
  x.drawImage(g, 0, 0, W, H); if (on.bw) { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; } // Safari has no canvas filter
  if (WALL) { flash(t); if (on.desk && !take) exhibit(t, show ? camera(t) : [1, W / 2, H / 2]); } if (show) windows(t); x.restore(); const p = self.getContext('2d'); p.fillStyle = '#000'; p.fillRect(0, 0, 540, 960); if (WALL) { p.drawImage(cv, 0, 0, cv.width, cv.width * 610 / 1080, 0, 328, 540, 305); seen.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.width * 610 / 1080, 0, 0, 960, 540); } else cover(p, cv, 0, 0, 540, 960);
}
// ---------- hook into the page ----------
const live = () => (WALL || on.desk || on.bw || on.me) && !E.stage, place = () => { const r = view.getBoundingClientRect(), o = $('stage').getBoundingClientRect(), q = view.width / view.height, fit = view.dataset.shape && view.dataset.shape !== '16:9' || document.fullscreenElement; Object.assign(cv.style, { left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px', objectFit: fit ? 'contain' : 'cover', background: '#000' }); cv.hidden = !live(); };
const wait = async f => { while (!f()) { if (M.error) throw new Error(M.error); await new Promise(r => setTimeout(r, 60)); } };
// #master on the link: only the panels, filling the page. Tap plays and pauses; after the song it goes round again with a new cut.
function stage() {
  document.head.append(Object.assign(document.createElement('style'), { textContent: `html,body{overflow:hidden;height:100%}main>*:not(#stage){position:fixed!important;visibility:hidden}footer,#msg,#stage #pads,#unfill{display:none!important}#stage{position:fixed!important;inset:0}#stage #view{width:100%!important;height:100%!important;min-height:0!important;object-fit:contain;background:#000}#go{position:absolute;inset:0;margin:auto;width:96px;height:96px;fill:#f2ede3;filter:drop-shadow(0 0 18px #000);pointer-events:none}` }));
  view.after(cv); cv.insertAdjacentHTML('afterend', '<svg id="go" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2l14 8-14 8z"/></svg>'); view.setAttribute('aria-label', 'Play or pause');
  const drop = a.blocks.find(b => b.level === 2); M.seek(drop ? drop.t - 16 * a.p : 0); let tapped = false, lock;
  const awake = () => tapped && navigator.wakeLock?.request('screen').then(l => { lock = l; }, () => {}); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && awake());
  view.addEventListener('click', () => { tapped = !tapped; $('go').style.display = tapped ? 'none' : ''; if (tapped) awake(); else lock?.release(); });
  new MutationObserver(() => { if (tapped && $('play').getAttribute('aria-label') === 'Play') setTimeout(() => { if (tapped && $('play').getAttribute('aria-label') === 'Play') { $('play').click(); } }, 300); }).observe($('play'), { attributes: true, attributeFilter: ['aria-label'] });
  place();
}
addEventListener('hashchange', () => (location.hash === '#master') !== ALONE && location.reload());
(async () => {
  await wait(() => M.engine && M.a && M.engine.cuts.length); E = M.engine; a = M.a; lay();
  cv.style.cssText = 'position:absolute;pointer-events:none'; cv.setAttribute('aria-hidden', 'true'); view.after(cv); new ResizeObserver(place).observe(view); document.addEventListener('fullscreenchange', place);
  const load = E.load.bind(E), render = E.render.bind(E), rec = view.captureStream?.bind(view);
  E.load = (...v) => { E.scenes = E.scenes.filter(s => !mine?.includes(s)); load(...v); if (a !== E.a) { a = E.a; lay(); } takes = []; if (on.me && E.cuts.length) invade(); };
  // Master view: Autopsy in black and red, and of the 3D only the pills (storm 1, rain 10), nothing shatters. The way in and out has to be a form that lands on the flat picture.
  const WHOLE = { 'f-lora-shatter-cathedral': 'f-cathedral-organ', 'f-lora-shatter-ribs': 'f-ribwings-sworddove', 'f-lora-pump-shatter': 'f-lora-beat' };
  const only = () => { if (!LIVE) E.set.look = 1; if (!E.cuts.whole) { E.cuts.whole = true; for (const c of E.cuts) { const f = WHOLE[E.scenes[c.s]?.file], i = f ? E.scenes.findIndex(s => s.file === f) : -1; if (i >= 0) c.s = i; } } const w = E.away; if (w?.parts && !w.mine) { w.mine = true; w.parts.forEach((p, i) => { p.form = p.first || p.last || i % 2 ? 1 : 10; }); w.parts.forEach((p, i) => { p.next = p.last ? -1 : w.parts[i + 1].form; }); } };
  E.render = t => { E.whole = WALL; if (E.solid) E.solid.trick.still = WALL; if (WALL) only(); const k = taken(t); if (k) { const s = mine[k.m]; x = s.c.getContext('2d'); x.clearRect(0, 0, s.c.width, s.c.height); reel(s.m, s.c.width, s.c.height, t); x = screenX; E.upload(s.tex, s.c); } render(t); if (live()) draw(t, k); if (cv.hidden === live()) place(); };
  // Offline render: every shot on screen is unpacked before the frame is drawn, so nothing depends on speed.
  M.shot = async (t, q = .94) => { // q 1 keeps full colour (4:4:4)
    const k = taken(t), names = [...(WALL ? SLICES.map(s => s[4]) : []), ...(on.desk ? desk(t).pos.map(p => p[4]) : []), k && mine[k.m].m].flatMap(n => n === 'strip' ? PASS : packs[n] ? [n] : []);
    await E.prepare(t, 0); for (const n of new Set(names)) while (shot(n, t)?.[1] !== at(t)) await new Promise(r => setTimeout(r)); E.render(t); return (live() ? cv : view).toDataURL('image/jpeg', q);
  };
  if (rec) view.captureStream = n => live() ? cv.captureStream(n) : rec(n);
  const set = Object.assign(document.createElement('div'), { className: 'set' }); set.setAttribute('role', 'group'); set.setAttribute('aria-label', 'Behind the scenes');
  for (const [k, name] of [['desk', 'BTS'], ['me', 'Zak'], ['bw', 'B/W']]) { const b = Object.assign(document.createElement('button'), { textContent: name, onclick: () => { on[k] = !on[k]; b.setAttribute('aria-pressed', on[k]); if (k === 'me') document.querySelector('[data-dir][aria-pressed=true]').click(); else again(); } }); b.dataset.k = k; b.setAttribute('aria-pressed', on[k]); set.append(b); }
  const again = () => E.lastT >= 0 && E.render(E.lastT); $('play').after(set);
  // The last frame shape: every panel at once. It opens in Autopsy, black and red; any other shape puts back what was there.
  const swatches = async () => { if (swatch.length) return; const l = await Promise.all(LOOK9.map(async n => { const m = new Image(); m.src = `media/look-${n}.jpg`; await m.decode(); return m; })); if (!swatch.length) swatch.push(...l); };
  const size = E.resize.bind(E), tap = s => document.querySelector(s)?.click(), settle = () => { for (const ms of [50, 300, 900]) setTimeout(() => $('play').getAttribute('aria-label') === 'Play' && again(), ms); }; let before = null;
  E.resize = (w, h) => LIVE ? size(...(sharp === 1 ? [1080, 610] : [864, 488])) : size(w, h);
  const toggle = want => { for (const b of set.children) if (on[b.dataset.k] !== want[b.dataset.k]) b.click(); }, wipeShots = () => { for (const k in open) delete open[k]; };
  const mb = Object.assign(document.createElement('button'), { title: 'Master view', onclick: () => master() }), icon = document.createElement('i'); mb.setAttribute('aria-label', 'Master view'); mb.setAttribute('aria-pressed', false);
  icon.style.cssText = 'width:12px;height:20px;background:linear-gradient(currentColor 0 0) 0 5px/100% 2px no-repeat,linear-gradient(currentColor 0 0) 0 10px/100% 2px no-repeat,linear-gradient(currentColor 0 0) 50% 100%/2px 5px no-repeat'; mb.append(icon); $('shape').append(mb);
  function master() {
    if (LIVE) return; tap('#shape [data-k="9:16"]'); before = { on: { ...on }, look: document.querySelector('#looks [aria-pressed=true]')?.title || 'Auto' }; LIVE = WALL = true; wipeShots(); swatches().then(settle);
    toggle({ desk: true, bw: false, me: true }); tap('#looks [title=print]'); E.away = null; E.resize(); for (const b of $('shape').children) b.setAttribute('aria-pressed', b === mb); place(); again(); settle();
  }
  $('shape').addEventListener('click', e => { const b = e.target.closest('button'); if (!LIVE || !b || b === mb || $('rec').getAttribute('aria-pressed') === 'true') return; LIVE = WALL = false; wipeShots(); mb.setAttribute('aria-pressed', false); E.away = null; toggle(before.on); tap(`#looks [title="${before.look}"]`); settle(); }, true); // before the shape itself changes
  document.querySelector('#shape [data-k="9:16"]').click(); document.querySelector('#looks [title=Auto]').click(); document.querySelector('[data-dir=autopsy]').click(); place(); M.bts = { on, graph: (k, c, t) => { x = c.getContext('2d'); graph(k, c.width, c.height, t); x = screenX; }, get takes() { return takes; }, cv };
  quads = await fetch('media/desk-quads.json').then(r => r.json());
  comfy = await fetch('media/comfy.json').then(r => r.json());
  shots.names = await fetch('media/shots.json').then(r => r.json()); shots.img.src = 'media/shots.webp'; await shots.img.decode(); bricks.src = 'media/tiles.png'; await bricks.decode();
  if (ALONE) { master(); stage(); }
  for (const k of [...ME, ...PASS]) packs[k] = (await fetch(`media/bts-${k}.json`).then(r => r.json())).frames.map(f => new Blob([Uint8Array.from(atob(f), c => c.charCodeAt(0))], { type: 'image/webp' }));
  if (WALL) await swatches();
  M.btsReady = true; again(); if (ALONE) for (const ms of [200, 600, 1500]) setTimeout(() => $('play').getAttribute('aria-label') === 'Play' && again(), ms); // the still picture waits for its shots
})().catch(e => { M.btsError = e.message; console.error('bts', e); });
