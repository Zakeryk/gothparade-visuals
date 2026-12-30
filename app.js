import { Solid } from './solid.js';
import { doubts, Engine, analyse, DIRECTIONS, LOOKS, SCREENS, GLASS } from './engine.js';
import { SCENES, CHAINS, CLIPS, BOARD, MOOD, DIRS, WORDS, SIGNS, EXTRA, DOUBTS, SHADE, VOX, PHASE } from './show.js';
const $ = id => document.getElementById(id), say = s => { $('msg').textContent = s; };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const q = new URLSearchParams(location.search), hd = q.has('hd') ? 'hd/' : '';
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + src)); i.src = src; });
const M = window.machine = { ready: false };
let E, song, a, all = [], dir = 'shuffle', shade = true, seed = 1 + Math.floor(Math.random() * 9971), ac, node, playing = false, t0 = 0, at = 0, rec;

// ---------- page ----------
$('mood').append(...MOOD.map(([s, alt]) => el('img', { src: `media/${s}.jpg`, alt, loading: 'lazy' })));
const pickDir = k => { dir = k; document.querySelectorAll('[data-dir]').forEach(b => b.setAttribute('aria-pressed', b.dataset.dir === k)); if (E && a) { load(); drawLine(); still(); } };
$('dirset').append(el('button', { onclick: () => pickDir('shuffle') }, 'Shuffle')); $('dirset').firstChild.dataset.dir = 'shuffle';
for (const [k, d] of Object.entries(DIRECTIONS)) {
  const mk = (...kids) => { const b = el('button', { onclick: () => { pickDir(k); if (kids.length > 1) scrollTo(0, 0); } }, ...kids); b.dataset.dir = k; return b; };
  $('dirset').append(mk(d.name)); $('dirs').append(mk(el('img', { src: `media/dir-${k}.jpg`, alt: '', loading: 'lazy' }), el('b', {}, d.name), el('span', {}, DIRS[k])));
}
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
$('board').append(...BOARD.map(b => {
  const copy = b.prompt && el('button', { className: 'c', textContent: 'Copy prompt', onclick: async () => { try { await navigator.clipboard.writeText(b.prompt); copy.textContent = 'Copied'; } catch { copy.replaceWith(el('p', {}, b.prompt)); } setTimeout(() => copy.textContent = 'Copy prompt', 1500); } });
  const shot = el('button', { className: 'shot', onclick: () => { look(-1); if (dir !== 'riot') pickDir('riot'); seek(b.at ?? b.t); scrollTo(0, 0); } }, el('img', { src: `media/${b.img}.jpg`, alt: '', loading: 'lazy' }), el('b', {}, mmss(b.t))); shot.setAttribute('aria-label', `Jump to ${mmss(b.t)}`);
  return el('li', {}, shot, el('p', {}, b.note), ...(copy ? [copy] : []));
}));

// The storyboard is real: on his track, the lead direction lands these pictures at these times.
function load() {
  E.load(a, dir, seed, shade); if (dir !== 'riot' || a !== M.a || shade) return;
  const used = new Set(), short = c => c.len > 1.5 * a.p && !c.flow && !used.has(c), near = (l, t) => l.sort((m, n) => Math.abs(m.t - t) - Math.abs(n.t - t))[0];
  BOARD.forEach((b, i) => {
    // a picture that a morph starts or ends on is found there, any other takes over the nearest still
    const s = E.scenes.findIndex(x => x.file === b.img && !x.pack), spots = E.cuts.filter(c => c.flow).flatMap(c => E.scenes[c.s].name.split('-').map((n, k) => n === b.img && { t: k ? c.t + c.len - .1 : c.t + .03 }).filter(Boolean)), c = near(E.cuts.filter(short), b.t), m = near(spots, b.t);
    if (m && (!c || Math.abs(m.t - b.t) <= Math.abs(c.t - b.t))) b.at = m.t;
    else if (c) { used.add(c); b.at = c.t + .03; if (b.img === 'him') { c.him = true; c.look = 7; c.split = 0; } else if (s >= 0) { const x = E.scenes[s]; Object.assign(c, { s, him: false, trip: 0, split: 0, look: LOOKS.indexOf(x.bw ? 'bone' : x.red ? 'red' : 'print') }); } }
    const tag = $('board').children[i].querySelector('b'); tag.textContent = mmss(b.at ?? b.t); tag.parentElement.setAttribute('aria-label', `Jump to ${tag.textContent}`);
  });
}

// ---------- transport ----------
const now = () => playing ? Math.min(song.duration, ac.currentTime - t0 - (ac.outputLatency || 0)) : at;
function stop() { if (node) { node.onended = null; node.stop(); node = null; } at = Math.max(0, now()); playing = false; $('pi').setAttribute('d', 'M4 2l14 8-14 8z'); $('play').setAttribute('aria-label', 'Play'); }
async function play() {
  if (!song) return; ac ||= new AudioContext(); await ac.resume(); if (at >= song.duration - .1) at = 0;
  M.out ||= Object.assign(ac.createGain(), {}); M.out.connect(ac.destination);
  node = ac.createBufferSource(); node.buffer = song; node.connect(M.out); node.start(0, at); t0 = ac.currentTime - at; playing = true;
  node.onended = () => { stop(); at = 0; if (rec) rec.stop(); else reseed(); }; $('pi').setAttribute('d', 'M3 2h5v16H3zm9 0h5v16h-5z'); $('play').setAttribute('aria-label', 'Pause');
  all.forEach(s => s.src.tagName === 'VIDEO' && s.src.play().catch(() => {}));
}
const toggle = () => playing ? stop() : play().catch(e => say(e.message));
function seek(t) { const p = playing; if (p) stop(); at = Math.min(Math.max(0, t), (song?.duration || 1) - .2); if (p) play(); else still(); drawHead(); }
M.seek = seek;
const still = async () => { if (!E?.cuts.length || playing) return; const t = at; await E.prepare(t, 0); if (t === at && !playing) { E.render(Math.max(0, t - .02)); E.render(t); } };
$('play').onclick = $('view').onclick = toggle;
const reseed = () => { seed = 1 + Math.floor(Math.random() * 9971); pickDir(dir); }; $('seed').onclick = reseed;
// iPhones only let videos go fullscreen, and a frame can forbid it: then the stage covers the page and the picture is recomposed to fit it.
const fit = () => { if (shape === 'Stage') return still(); const w = innerWidth, h = innerHeight, u = 720 / Math.min(w, h); E.resize(Math.round(w * u / 2) * 2, Math.round(h * u / 2) * 2); still(); };
const fill = v => { if (!E || rec) return; $('stage').classList.toggle('fill', v); document.documentElement.classList.toggle('filled', v); $('unfill').hidden = !v; if (v) { pads.hidden = true; fit(); } else reshape(); };
$('stage').append(el('button', { id: 'unfill', hidden: true, onclick: () => fill(false) }, '\u00d7')); $('unfill').setAttribute('aria-label', 'Leave fullscreen');
addEventListener('resize', () => $('stage').classList.contains('fill') && fit()); addEventListener('keydown', e => e.key === 'Escape' && $('stage').classList.contains('fill') && fill(false));
$('full').onclick = () => { const p = $('stage').requestFullscreen?.(); p ? p.catch(() => fill(true)) : fill(true); };
addEventListener('keydown', e => { if (/INPUT|BUTTON|SUMMARY/.test(e.target.tagName) && e.key !== 'f') return; if (e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'ArrowRight') seek(now() + 8 * a.p); if (e.key === 'ArrowLeft') seek(now() - 8 * a.p); if (e.key === 'f') $('full').click(); if (/^[0-9]$/.test(e.key)) look(+e.key - 1); });

// ---------- timeline: energy, one tick per cut ----------
const L = $('line'), base = document.createElement('canvas');
function drawLine() {
  const w = base.width = L.width = L.clientWidth * devicePixelRatio | 0, h = base.height = L.height = 56 * devicePixelRatio | 0, x = base.getContext('2d'), N = a.low.length;
  for (let i = 0; i < w; i++) { const f = i / w * N | 0; let v = 0; for (let k = f; k < f + N / w; k++) v = Math.max(v, a.low[k] || 0); const lv = E.cuts[E.at(f / 60)]?.level; x.fillStyle = lv === 2 ? '#e10600' : lv ? '#8a0704' : '#38f24c55'; x.fillRect(i, h * (1 - v * .85), 1, h); }
  x.fillStyle = '#000'; for (const c of E.cuts) x.fillRect(c.t / a.dur * w, h * .82, 1, h); drawHead();
}
function drawHead() { if (!a) return; const x = L.getContext('2d'), p = now() / a.dur; x.drawImage(base, 0, 0); x.fillStyle = '#f2ede3'; x.fillRect(p * L.width - 1, 0, 3, L.height); L.setAttribute('aria-valuenow', Math.round(p * 100)); L.setAttribute('aria-valuetext', mmss(now())); }
L.onpointerdown = e => { L.setPointerCapture(e.pointerId); seek(e.offsetX / L.clientWidth * a.dur); }; L.onpointermove = e => e.buttons && seek(e.offsetX / L.clientWidth * a.dur);
addEventListener('resize', () => a && drawLine());

// ---------- controls ----------
const look = k => { const was = shade; shade = k === -2; E.set.look = Math.max(-1, k); [...$('looks').children].forEach((b, i) => b.setAttribute('aria-pressed', i - 2 === k)); if (a && shade !== was) { load(); drawLine(); } still(); }; // -2 any medium on any cut, -1 the direction picks
[['Shuffle', -2], ['Auto', -1], ...LOOKS.map((n, i) => [n, i])].forEach(([n, i]) => { const b = el('button', { onclick: () => look(i), title: n, textContent: i < 0 ? n : '' }); b.setAttribute('aria-label', n + ' look'); if (i >= 0) b.style.backgroundImage = `url(media/look-${n}.jpg)`; $('looks').append(b); });
const glass = k => { E.set.screen = k; [...$('screens').children].forEach((b, i) => b.setAttribute('aria-pressed', i === k)); const q = E.set.glass[k];
  $('glass').replaceChildren(...q.map((v, i) => { const s = el('input', { type: 'range', min: i === 6 ? .5 : 0, max: i === 6 ? 3 : 2, step: .05, value: v, oninput: () => { q[i] = +s.value; still(); } }); return el('label', {}, GLASS[i], s); })); still(); };
SCREENS.forEach((n, i) => $('screens').append(el('button', { onclick: () => glass(i), textContent: n })));
const KNOBS = { motion: ['Kick', 0, 2], bloom: ['Glow', 0, 2], strobe: ['Strobe', 0, 1], boxes: ['Scanner', 0, 1, 1], edge: ['Edges', 0, 2], grain: ['Grain', 0, 1.5], logo: ['Logo', 0, 1, 1], vocal: ['Vocals', 0, 1, 1], words: ['Words', 0, 1, 1], solid: ['3D', 0, 1, 1], him: ['Him', 0, 1, 1], ai: ['Machine', 0, 1] };
function tray() { $('tray').replaceChildren(...all.map(s => { const b = el('button', { onclick: () => { if (s.on && all.filter(x => x.on).length < 2) return; s.on = !s.on; mix(); } }); b.style.backgroundImage = `url("${s.thumb}")`; b.setAttribute('aria-pressed', s.on); b.setAttribute('aria-label', s.name); return b; })); }
function mix() { E.scenes = all.filter(s => s.on); load(); tray(); drawLine(); still(); }

// ---------- your own song, images, clips ----------
async function take(files) {
  for (const f of files) try {
    const url = URL.createObjectURL(f);
    if (f.type.startsWith('audio')) { say('Reading the beat'); stop(); at = 0; song = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await f.arrayBuffer()); a = await analyse(song); say(`${a.bpm} BPM`); setTimeout(() => say(''), 2500); }
    else if (f.type.startsWith('video')) { const v = Object.assign(document.createElement('video'), { src: url, muted: true, loop: true, playsInline: true }); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(`${f.name}: this browser can't play it.`)); }); const c = el('canvas', { width: 224, height: 128 }); c.getContext('2d').drawImage(v, 0, 0, 224, 128); if (playing) v.play(); all.push(Object.assign(E.add({ name: f.name, src: v }), { on: true, thumb: c.toDataURL('image/jpeg') })); }
    else if (f.type.startsWith('image')) all.push(Object.assign(E.add({ name: f.name, shade: true, src: await img(url) }), { on: true, thumb: url }));
  } catch (e) { say(e.message || `Couldn't read ${f.name}`); }
  $('more').open = true; mix();
}
$('files').onchange = e => { take([...e.target.files]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); take([...e.dataTransfer.files]); });

// ---------- record what is playing ----------
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const saver = local ? { save: async ({ filename, data }) => el('a', { href: URL.createObjectURL(data), download: filename }).click() } : null;
if (local) { // show laptop only: the booth camera replaces his recorded footage
  const cam = el('button', { textContent: 'Camera', onclick: async () => { try { if (E.feed.cam) { E.feed.cam.srcObject.getTracks().forEach(t => t.stop()); E.feed.cam = null; } else { const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }) }); await v.play(); E.feed.cam = v; } cam.setAttribute('aria-pressed', !!E.feed.cam); } catch (e) { say('Camera: ' + e.message); } } });
  cam.setAttribute('aria-pressed', false); $('files').parentElement.before(cam); }
// ---------- frame shape ----------
const SHAPES = { '16:9': [16, 9], '9:16': [9, 16], '4:5': [4, 5], '1:1': [1, 1], Stage: [3, 1] }; let shape = '16:9';
// Stage: the screens of a real club as [left, top, width, height], 0 to 1. This starting rig is made up; drag it to match the room
const RIG = [[.27, .04, .46, .66], [.02, .14, .15, .56], [.83, .14, .15, .56], [.19, .04, .04, .92], [.77, .04, .04, .92], [.33, .78, .34, .18]]; let rig = RIG.map(p => [...p]); try { rig = JSON.parse(localStorage.rig) || rig; } catch {}
const pads = el('div', { id: 'pads', hidden: true }); $('stage').append(pads);
const keep = () => { E.stage = rig; try { localStorage.rig = JSON.stringify(rig); } catch {} if (a) still(); };
function lay() { // one handle per screen: drag to move, corner to size, arrow keys too, double-click to remove, double-click an empty spot to add
  const v = $('view'), W = v.clientWidth, H = v.clientHeight, q = v.width / v.height, w = Math.min(W, H * q), hh = w / q; Object.assign(pads.style, { left: v.offsetLeft + (W - w) / 2 + 'px', top: v.offsetTop + (H - hh) / 2 + 'px', width: w + 'px', height: hh + 'px' });
  pads.replaceChildren(...rig.map((p, i) => { const b = el('div', { tabIndex: 0 }), c = el('i'), put = () => Object.assign(b.style, { left: p[0] * 100 + '%', top: p[1] * 100 + '%', width: p[2] * 100 + '%', height: p[3] * 100 + '%' }), fix = () => { p[2] = Math.min(1, Math.max(.02, p[2])); p[3] = Math.min(1, Math.max(.04, p[3])); p[0] = Math.min(1 - p[2], Math.max(0, p[0])); p[1] = Math.min(1 - p[3], Math.max(0, p[1])); put(); }; b.setAttribute('role', 'group'); b.setAttribute('aria-label', `Screen ${i + 1}`); b.append(c); put();
    b.onpointerdown = e => { e.stopPropagation(); b.setPointerCapture(e.pointerId); const o = [...p], size = e.target === c, r = pads.getBoundingClientRect(); b.onpointermove = m => { const x = (m.clientX - e.clientX) / r.width, y = (m.clientY - e.clientY) / r.height; if (size) { p[2] = Math.min(1 - p[0], o[2] + x); p[3] = Math.min(1 - p[1], o[3] + y); } else { p[0] = o[0] + x; p[1] = o[1] + y; } fix(); keep(); }; b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; }; };
    const drop = () => { if (rig.length > 1) { rig.splice(i, 1); keep(); lay(); } }; b.ondblclick = e => { e.stopPropagation(); drop(); };
    b.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const j = e.shiftKey ? 2 : 0; p[j] += d[0] * .005; p[j + 1] += d[1] * .015; fix(); keep(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(); } }; return b; })); }
pads.ondblclick = e => { if (rig.length >= 24) return; const r = pads.getBoundingClientRect(); rig.push([Math.min(.88, Math.max(0, (e.clientX - r.left) / r.width - .06)), Math.min(.7, Math.max(0, (e.clientY - r.top) / r.height - .15)), .12, .3]); keep(); lay(); };
addEventListener('resize', () => shape === 'Stage' && lay());
function reshape(k = shape, short = 720) { // the picture is recomposed for the shape, so this can be hit mid-set
  shape = k; const [x, y] = SHAPES[k], u = short / Math.min(x, y); E.resize(Math.round(x * u / 2) * 2, Math.round(y * u / 2) * 2); $('view').dataset.shape = k; E.stage = k === 'Stage' ? rig : null; pads.hidden = k !== 'Stage'; if (!pads.hidden) lay();
  for (const b of $('shape').children) b.setAttribute('aria-pressed', b.dataset.k === k); if (a) still(); }
for (const [k, [x, y]] of Object.entries(SHAPES)) { const b = el('button', { title: k, onclick: () => rec || reshape(k) }), m = 20 / Math.max(x, y), i = el('i'); b.dataset.k = k; b.setAttribute('aria-label', k); b.setAttribute('aria-pressed', k === shape); Object.assign(i.style, { width: x * m + 'px', height: y * m + 'px' }); if (k === 'Stage') { i.style.cssText = 'display:flex;gap:2px;border:0;height:12px'; i.append(...[4, 12, 4].map(w => { const s = el('i'); s.style.cssText = `width:${w}px;height:${w > 4 ? 12 : 8}px`; return s; })); } b.append(i); $('shape').append(b); }
const canRec = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream;
Promise.resolve(saver || window.claude?.use?.('downloads')).then(d => { if (!d || !canRec) return; $('rec').hidden = false; $('rec').onclick = async () => {
  if (rec) return rec.stop();
  await play().catch(() => {}); if (!playing) return; reshape(shape, 1080); const dst = ac.createMediaStreamDestination(); M.out.connect(dst);
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), parts = [];
  rec = new MediaRecorder(new MediaStream([...$('view').captureStream(60).getVideoTracks(), ...dst.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 16e6 });
  rec.ondataavailable = e => parts.push(e.data); rec.onstop = async () => { rec = null; $('rec').setAttribute('aria-pressed', false); M.out.disconnect(dst); stop(); reshape(); try { await d.save({ filename: type.includes('mp4') ? `bass-attack-${shape.replace(':', 'x')}.mp4` : `bass-attack-${shape.replace(':', 'x')}.webm`, data: new Blob(parts, { type: type.split(';')[0] }) }); } catch (e) { say('Not saved: ' + (e.message || 'declined')); } };
  rec.start(1000); $('rec').setAttribute('aria-pressed', true); }; }).catch(() => {});

// ---------- boot ----------
const blobs = f => f.map(b => new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: b.startsWith('UklG') ? 'image/webp' : 'image/jpeg' }));
const unpack = async s => { const r = await fetch(`media/${hd}${s.file}.json`); if (!r.ok) throw new Error(s.file); const j = await r.json(); s.curve = j.curve; s.pack = blobs(j.frames); const b = await createImageBitmap(s.pack[0]); E.upload(s.tex, b); b.close(); s.thumb = URL.createObjectURL(s.pack[0]); };
const loop = () => { requestAnimationFrame(loop); if (!playing) return; const t = now(); E.prepare(t); E.render(t); drawHead(); };
M.offline = async (w, h, k, s, screens) => { stop(); await M.packs; await M.warm?.catch(() => {}); E.stage = screens || null; dir = k; seed = s; shade = k === 'shuffle'; E.set.look = -1; E.resize(w, h); load(); return `${a.bpm} BPM, phase ${a.phase.toFixed(3)}s, ${E.cuts.length} cuts, ${E.scenes.filter(x => x.pack?.length).length} morphs`; };
M.shot = async t => { await E.prepare(t, 0); E.render(t); return $('view').toDataURL('image/jpeg', .94); };
(async () => {
  say('Loading'); E = M.engine = new Engine($('view'));
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) Object.assign(E.set, { motion: .4, strobe: 0 });
  for (const [k, [n, lo, hi, st]] of Object.entries(KNOBS)) { const i = el('input', { type: 'range', id: 'k-' + k, min: lo, max: hi, step: st || .01, value: E.set[k], oninput: () => { E.set[k] = +i.value; still(); } }); $('knobs').append(el('label', {}, n, i)); }
  const packs = [...CHAINS.flatMap(({ links, ...o }, chain) => links.flatMap((l, link) => l.map(n => ({ ...o, name: n, file: 'f-' + n, chain, link, poster: n.split('-')[0] })))), ...CLIPS.map(c => ({ ...c, own: !c.bw && !c.red, poster: c.file }))];
  const [buf, stills, posters, logo] = await Promise.all([fetch('media/song.mp3').then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(2, 1, 44100).decodeAudioData(b)), Promise.all(SCENES.map(s => img(`media/${s.file}.jpg`))), Promise.all(packs.map(p => img(`media/${p.poster}.jpg`).catch(() => null))), img('media/logo.png')]);
  song = buf; a = M.a = await analyse(song);
  SCENES.forEach((s, i) => all.push(Object.assign(E.add({ ...s, src: stills[i] }), { on: true, thumb: `media/${s.thumb || s.file}.jpg` })));
  packs.forEach((p, i) => { if (posters[i] || p.chain != null) all.push(Object.assign(E.add({ ...p, src: posters[i] || el('canvas', { width: 960, height: 540 }), pack: [] }), { on: true, thumb: `media/${p.poster}.jpg` })); }); // a clip without a poster is not there yet
  E.scenes.forEach(s => { s.shade = SHADE.has(s.file); });
  const lc = el('canvas', { width: 1953, height: 543 }); lc.getContext('2d').drawImage(logo, 0, 0, 1953, 543); E.upload(E.logo, lc);
  M.warm = Promise.all([fetch('media/solids.json').then(r => r.json()), img('media/ball.jpg'), fetch('media/pills.json').then(r => r.json())]).then(([j, w, pills]) => { const g = E.gl, tex = E.texture(), o = new Solid(g, E.prog); E.upload(tex, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.generateMipmap(g.TEXTURE_2D); o.ball = tex; o.load(j); o.trick.load(pills); o.warm({ tiles: E.logo, field: () => o.skin }); E.solid = o; M.solids = true; }); M.warm.catch(e => console.warn('3d', e.message));
  img('media/tiles.png').then(w => { const g = E.gl, tex = E.texture(); g.bindTexture(g.TEXTURE_2D, tex); g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, w); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.generateMipmap(g.TEXTURE_2D); E.tiles = tex; }).catch(() => {}); // the bricks shadows are built from
  img('media/words.png').then(w => { const g = E.gl, tex = E.texture(); g.bindTexture(g.TEXTURE_2D, tex); g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, w); E.words = { tex, list: WORDS, signs: SIGNS.length, doubts: doubts(WORDS, SIGNS, EXTRA, DOUBTS), rows: Math.ceil((WORDS.flat().length + 2 * SIGNS.length + EXTRA.length) / 8) }; }).catch(() => {});
  img('media/voice.png').then(w => { const g = E.gl, tex = E.texture(); g.bindTexture(g.TEXTURE_2D, tex); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, w); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); E.speak(VOX, a, PHASE, tex); }).catch(() => {});
  img('media/brain.jpg').then(b => { const g = E.gl, t = E.texture(); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); E.upload(t, b); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.generateMipmap(g.TEXTURE_2D); E.brain = t; }).catch(() => {}); // the node graphs it was made with, for the scans
  at = 163.2; look(-2); glass(E.set.screen); mix(); pickDir(dir); loop();
  M.packs = (async () => { const fj = await fetch('media/feed.json').then(r => r.json()); E.feed.takes = fj.takes.map(t => ({ raw: t.raw, pack: blobs(t.frames), bmp: new Map(), busy: new Map() })); const f = all.filter(s => s.pack); for (const [i, s] of f.entries()) { say(`Loading morphs ${i + 1}/${f.length}`); await unpack(s).catch(e => { all.splice(all.indexOf(s), 1); console.warn('skipped', e.message); }); } mix(); say(''); })();
  await M.packs; M.ready = true;
})().catch(e => { M.error = e.message; console.error(e); say(e.message); });
