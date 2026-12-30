// Beat-synced visual engine. render(t) depends only on t (plus frame feedback), so live
// playback and the offline frame-by-frame render use the same code.
const FPS = 60, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
import { Solid, FORMS, plan, leave } from './solid.js';
const SLABBED = FORMS.indexOf('slab'), DIVE = FORMS.indexOf('dive');
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0), ((s ^ s >>> 14) >>> 0) / 4294967296);
// What the finished picture is shown on. Goes over any look.
// what each screen can be turned up or down in, and where it starts: scanlines, depth of the glass, colour, glow, noise, wobble, size of its grid
export const GLASS = ['Scanlines', 'Depth', 'Colour', 'Glow', 'Noise', 'Wobble', 'Size'], GLASS0 = [[], [1, 1, 1, 1, 0, 0, 1], [1, 0, 1, 0, 1, 1, 1], [0, 0, 1, 1, 0, 0, 1], [0, 0, 1, 1, 0, 0, 1], [1, 0, 1, 0, 1, 1, 1]];
export const SCREENS = ['Clean', 'CRT', 'VHS', 'LCD', 'LED', 'Signal'];
export const LOOKS = ['film', 'print', 'trace', 'thermal', 'night', 'bit', 'bw', 'red', 'bone'];

// ---------- audio ----------
export async function analyse(buf) {
  const band = async (type, f, type2, f2) => {
    const ctx = new OfflineAudioContext(1, Math.ceil(buf.duration * 22050), 22050), src = ctx.createBufferSource();
    src.buffer = buf; let n = src;
    for (const [ty, fr] of [[type, f], [type2, f2]]) if (ty) { const q = ctx.createBiquadFilter(); q.type = ty; q.frequency.value = fr; n.connect(q); n = q; }
    n.connect(ctx.destination); src.start();
    const d = (await ctx.startRendering()).getChannelData(0), N = Math.floor(buf.duration * FPS), out = new Float32Array(N), hop = 22050 / FPS;
    for (let i = 0; i < N; i++) { let s = 0, a = Math.floor(i * hop), b = Math.floor(a + hop); for (let k = a; k < b; k++) s += d[k] * d[k]; out[i] = Math.sqrt(s / (b - a)); }
    const top = out.slice().sort()[Math.floor(N * .98)] || 1;
    return out.map(v => clamp(v / top));
  };
  const low = await band('lowpass', 130), mid = await band('highpass', 200, 'lowpass', 2500), hi = await band('highpass', 5000), punch = await band('highpass', 130, 'lowpass', 300);
  return Object.assign(structure(low, mid, hi, punch, buf.duration), { L: buf.getChannelData(0), R: buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0), rate: buf.sampleRate });
}

export function structure(low, mid, hi, punch, dur) {
  const N = low.length, on = new Float32Array(N);
  const rise = (e, i) => Math.max(0, Math.log((e[i] + .02) / (e[i - 1] + .02)));
  for (let i = 1; i < N; i++) on[i] = rise(punch, i) * (.4 + .6 * punch[i]) + rise(hi, i) * (.4 + .6 * hi[i]);
  // one constant tempo: strongest periodicity of the low-end attacks
  let best = [0, 150, 0];
  for (let bpm = 120; bpm < 185; bpm += .05) {
    const w = 2 * Math.PI * bpm / 60 / FPS; let c = 0, s = 0;
    for (let i = 0; i < N; i++) if (on[i] > .02) { c += on[i] * Math.cos(w * i); s += on[i] * Math.sin(w * i); }
    const m = c * c + s * s; if (m > best[0]) best = [m, bpm, Math.atan2(s, c)];
  }
  const bpm = Math.round(best[1] * 10) / 10, p = 60 / bpm, phase = ((best[2] / (2 * Math.PI) * p) % p + p) % p;
  // Attack envelope with a fast tail. The kick smears over a few frames around the grid line, so its strength is gathered there
  // and struck once, on the frame of the beat, together with the flips. Hits between beats count for little, so the grid stays readable.
  const kick = new Float32Array(N), pk = on.slice().sort()[Math.floor(N * .985)] || 1, hit = new Float32Array(N); let k = 0;
  for (let i = 0; i < N; i++) { const b = Math.round((i / FPS - phase) / p), g = Math.ceil((phase + b * p) * FPS), near = Math.abs(i / FPS - phase - b * p) < .06, at = near && g >= 0 && g < N ? g : i; hit[at] = Math.max(hit[at], clamp(on[i] / pk) * (near ? 1 : .18)); }
  for (let i = 0; i < N; i++) kick[i] = k = Math.max(k * .78, hit[i]);
  // energy per 4 bars -> 0 break, 1 mid, 2 full
  const block = p * 16, blocks = [];
  for (let a = phase; a < dur; a += block) {
    let s = 0, n = 0; for (let i = Math.floor(a * FPS); i < Math.min(N, (a + block) * FPS); i++) { s += low[i]; n++; }
    if (n) blocks.push({ t: a, e: s / n });
  }
  const top = Math.max(...blocks.map(b => b.e)) || 1;
  blocks.forEach((b, i) => { b.e /= top; b.level = b.e > .74 ? 2 : b.e > .45 ? 1 : 0; });
  blocks.forEach((b, i) => { b.drop = i > 0 && b.level === 2 && blocks[i - 1].level < 2 && (blocks[i - 1].level === 0 || (blocks[i - 2] || b).level === 0); });
  // drive = playhead of the morphs. A lurch on the hit, near-stillness between hits.
  const drive = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) drive[i + 1] = drive[i] + .08 + 3.4 * Math.pow(kick[Math.min(N - 1, i + 1)], 1.7);
  return { bpm, p, phase, dur, low, mid, hi, kick, drive, blocks };
}

// ---------- director: whole song cut list, fixed by seed ----------
// run: beats of morphs before a break of stills. link: beats per morph.
export const DIRECTIONS = {
  riot: { name: 'Ink', cut: [8, 4, 2], run: 24, link: 8, looks: [['print', 'red', 'red'], ['print', 'red', 'trace', 'bw'], ['print', 'red', 'bw', 'print', 'thermal', 'red', 'trace']], melt: 0, boxes: .85, warp: .3, him: [.6, .55, .5], trip: [.2, .12, .15], split: [.1, .2, .25], wild: 1 },
  autopsy: { name: 'Autopsy', cut: [16, 8, 4], run: 32, link: 8, looks: [['trace', 'film'], ['film', 'trace', 'bw'], ['film', 'thermal', 'bw', 'trace', 'bw']], melt: .6, boxes: 1, warp: .5, him: [.5, .5, .5], trip: [.1, .1, .1], split: [.3, .4, .4], wild: .8 },
  toner: { name: 'Toner', cut: [8, 4, 2], run: 24, link: 8, looks: [['poster'], ['poster'], ['poster', 'poster', 'poster', 'poster', 'bw']], melt: 0, boxes: .35, warp: .22, him: [.3, .3, .3], trip: [.1, .1, .15], split: [.3, .45, .5], wild: .9 },
  shadow: { name: 'Shadow', cut: [8, 8, 4], run: Infinity, link: 8, looks: [['bw'], ['bw'], ['bw']], melt: 0, boxes: 0, warp: 0, him: [0, 0, 0], trip: [0, 0, 0], split: [0, 0, 0], wild: 0 },
  mass: { name: 'Black Mass', cut: [16, 16, 8], run: Infinity, link: 16, looks: [['red', 'film'], ['film', 'trace'], ['film', 'film', 'film', 'thermal']], melt: 1, boxes: .3, warp: .75, him: [.4, .2, .2], trip: [0, 0, 0], split: [0, .1, .1], wild: .3 },
};
// Media past the ones in LOOKS: only for flips, splits and insets.
const TOPO = 9, DOTS = 10, XRAY = 11, POSTER = 13, L = k => k === 'poster' ? POSTER : LOOKS.indexOf(k), any = (r, l) => l[Math.floor(r() * l.length)];

// Morphs that belong together. A chain is a run of links, a link a list of interchangeable takes (scene indexes).
// A link with no take loaded splits its chain in two, so nothing ever jumps over a gap.
export function chains(scenes) {
  const by = new Map(), out = [];
  scenes.forEach((s, i) => { if (s.pack) { const k = s.chain ?? 'clip' + i; if (!by.has(k)) by.set(k, []); (by.get(k)[s.link || 0] ||= []).push(i); } });
  for (const links of by.values()) { let run = []; for (let l = 0; l <= links.length; l++) if (links[l]) run.push(links[l]); else if (run.length) { out.push(run); run = []; } }
  return out;
}

let SHOW = 7; // the seed of the show on screen: glitches and scans follow it, so no two shows share their hits
export function direct(a, scenes, key, seed = 7) {
  SHOW = seed;
  const d = DIRECTIONS[key], r = rng(seed * 9973 + key.length * 131), cuts = [], bags = {}, units = [], ALL = scenes.map((s, i) => i), OK = key === 'shadow' && scenes.some(s => s.shade) ? i => scenes[i].shade : i => scenes[i].only !== 'shadow', bag = [], turns = new Map(), opened = new Map(); let last;
  const t0 = a.blocks[0]?.t || 0, total = Math.floor((a.dur - t0) / a.p), block = b => a.blocks[Math.min(a.blocks.length - 1, b >> 4)], shuffle = l => l.map(v => [r(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
  const put = (b, len, s, o) => { const B = block(b); cuts.push({ t: t0 + b * a.p, len: len * a.p, s, level: B.level, melt: 0, boxes: r() < d.boxes, seed: r() * 100, drop: B.drop && b % 16 === 0, trip: 0, him: false, ...o }); };
  units.push(...chains(scenes).flatMap(u => u.every(l => l.every(OK)) ? [u] : u.map(l => l.filter(OK)).filter(l => l.length).map(l => [l])));
  const still = level => {
    const loose = ALL.filter(i => !scenes[i].pack && OK(i)), pool = loose.filter(i => !scenes[i].e || scenes[i].e.includes(level)), B = bags[level] ||= [];
    if (!loose.length) return any(r, ALL.filter(OK));
    if (!B.length) B.push(...shuffle(pool.length ? pool : loose));
    return B.splice(Math.max(0, B.findIndex(v => v !== cuts.at(-1)?.s)), 1)[0];
  };
  const lens = (u, b) => { const k = rng(seed * 311 + b * 17), slow = d.link === 16 || block(b).level === 0; k(); return u.map(() => { const L = slow ? [16, 8, 12, 6] : u.length > 1 ? [8, 4, 6, 8, 3] : [4, 8, 6, 12, 3, 8]; return L[Math.floor(k() * L.length)]; }); }; // odd lengths, the same each time it is asked about one beat
  // A chain only starts if all of it fits before the next drop, so it is always seen whole and drops always open something new.
  const chain = (b, room, level) => {
    const car = u => u.some(l => l.some(i => /car/.test(scenes[i].file || scenes[i].name))), ok = u => u !== last && !(b < 48 && car(u)) && !(b === 0 && u.length < 2 && !scenes[u[0][0]].print) && lens(u, b).reduce((x, y) => x + y) <= room && u.some(l => l.some(i => !scenes[i].e || scenes[i].e.includes(level)));
    if (block(b).drop && b % 16 === 0) { const big = units.filter(u => u.length > 1 && ok(u)).sort((x, y) => (opened.get(x) || 0) - (opened.get(y) || 0) || y.length - x.length)[0]; if (big) { opened.set(big, (opened.get(big) || 0) + 1); return big; } } // a drop opens with the longest chain that fits, a different one each time
    if (!bag.length) bag.push(...shuffle(units.flatMap(u => u.length > 1 || scenes[u[0][0]].print ? [u, u] : [u])));
    const j = bag.findIndex(ok); if (j >= 0) return bag.splice(j, 1)[0];
    const fit = units.filter(ok); return fit.length ? any(r, fit) : null;
  };
  const dress = (s, level) => { // one medium for the whole chain, so links join without a jump
    if (key === 'toner' || s.print) return POSTER;
    if (s.bw) return L(r() < .7 ? 'bone' : 'bw'); if (s.red) return L(r() < .8 ? 'red' : 'bw');
    if (s.own) return r() < .8 ? 0 : L('bone');
    return key === 'riot' ? L(any(r, level ? ['print', 'print', 'red', 'red', 'red'] : ['red', 'print'])) : r() < .6 ? L('red') : L(any(r, d.looks[level]));
  };
  for (let b = 0, since = 0, run = d.run; b < total;) {
    if (block(b).drop && b % 16 === 0) since = 0; // never a break of stills on a drop
    const B = block(b), nd = a.blocks.findIndex((x, i) => x.drop && i * 16 > b), room = (nd < 0 ? total : Math.min(total, nd * 16)) - b, u = since < run && chain(b, room, B.level);
    if (u) {
      last = u; const look = dress(scenes[u[0][0]], B.level), split = r() < d.split[B.level] ? 1 + Math.floor(r() * 3) : 0, look2 = any(r, [TOPO, 3, 8, 2, TOPO].filter(k => k !== look));
      lens(u, b).forEach((n, i) => {
        const takes = u[i], k = turns.get(takes[0]) ?? Math.floor(r() * takes.length); turns.set(takes[0], k + 1); // takes rotate, so two passes in a row never match
        put(b, n, takes[k % takes.length], { look, look2, split: i === u.length - 1 ? split : 0, flow: true, join: i > 0, melt: i ? 0 : d.melt }); b += n; since += n; });
      continue;
    }
    const end = b + Math.min(any(r, [8, 4, 2, 6, 12, 3]), room), next = a.blocks[(b >> 4) + 1], turn = next && next.level !== B.level && B.level;
    since = 0; run = d.run * (.3 + r());
    while (b < end) {
      const len = turn && b % 16 >= 12 ? 1 : Math.min(Math.max(1, d.cut[B.level] * any(r, [.25, .5, 1, 1, 1.5])) | 0, end - b, turn && b % 16 < 12 ? 12 - b % 16 : 99), s = still(B.level), x = scenes[s];
      let look = L(any(r, d.looks[B.level])); if (key === 'toner') ; else if (x.bw && r() < .75) look = L(r() < .7 ? 'bone' : 'bw'); if (x.red && r() < .75) look = L(r() < .75 ? 'red' : 'bw');
      put(b, len, s, { look, look2: any(r, [TOPO, 7, 6, 2, 3].filter(k => k !== look)), split: r() < d.split[B.level] ? 1 + Math.floor(r() * 3) : 0, melt: len > 2 ? d.melt : 0, trip: r() < d.trip[B.level] ? (r() < .5 ? 1 : 2) : 0, him: len > 1 && r() < d.him[B.level] });
      b += len;
    }
  }
  // how each picture takes over from the last. A morph is only ever moshed or burned into; links of a chain are left alone.
  const r2 = rng(seed * 7577 + 11); let was = 0;
  cuts.forEach((c, i) => { const roll = r2(), k = c.flow ? (r2() < .5 ? 1 : 4) : 1 + Math.floor(r2() * 4); c.tr = !i || c.join || c.melt || roll > .85 * d.wild ? 0 : c.flow ? k : was = k >= was ? k + 1 : k; });
  let k = 0; for (const c of cuts) { c.take = k; c.stage = [0, 1, 4, 2, 0, 3][k % 6]; if (c.him) k++; } // every appearance is the next take, staged differently
  // shadows: the picture as a bare silhouette, built from bricks. The whole show in Shadow, now and then a whole chain elsewhere. Never one brick twice running
  const r3 = rng(seed * 4241 + 3), kinds = []; r3(); let on = false, had = 0;
  cuts.forEach((c, i) => { if (!c.join) { let j = i; while (cuts[j + 1]?.join) j++; on = key === 'shadow' || c.flow && cuts.slice(i, j + 1).every(x => scenes[x.s].shade) && r3() < .42; } if (!on) return;
    if (!kinds.length) kinds.push(...KINDS.map(v => [r3(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1])); const k = Math.max(0, kinds.findIndex(v => v !== had)); had = c.tile = kinds.splice(k, 1)[0]; Object.assign(c, { trip: 0, split: 0, him: false, tr: 0, melt: 0 }); });
  let fx = seed - 1; for (const c of cuts) { if (!c.join) fx++; c.fx = fx % 3; } // a chain keeps one plate from start to end
  if (cuts.length) cuts[0].t = 0;
  return cuts;
}

// Shuffle: the show changes direction every 2 to 4 phrases, always on a phrase, never the same one twice running.
export function shuffled(a, scenes, seed) {
  const r = rng(seed * 3571 + 19), keys = Object.keys(DIRECTIONS), all = keys.map(k => direct(a, scenes, k, seed)), out = [], B = a.blocks, tiny = a.p * 1.5; r(); let was = -1;
  for (let i = 0; i < B.length;) {
    const j = Math.min(B.length, i + 2 + Math.floor(r() * 3)), t0 = i ? B[i].t : 0, t1 = j < B.length ? B[j].t : Infinity; let k; do k = Math.floor(r() * keys.length); while (k === was); was = k; i = j;
    const part = all[k].map(c => ({ ...c, dir: keys[k] })).filter(c => c.t + c.len > t0 + .01 && c.t < t1 - .01); if (!part.length) continue;
    for (const c of part) { const end = Math.min(c.t + c.len, t1); c.t = Math.max(c.t, t0); c.len = end - c.t; }
    if (part.length > 1 && part[0].len < tiny) { const [x] = part.splice(0, 1); part[0].len += part[0].t - x.t; part[0].t = x.t; } // no scraps where two directions meet
    if (part.length > 1 && part.at(-1).len < tiny) { const x = part.pop(); part.at(-1).len += x.len; }
    Object.assign(part[0], { join: false, melt: 0 }); out.push(...part);
  }
  // half the directions barely show him, so he is owed a cut whenever he has been gone for 40 beats
  let gone = 0, k = 0; for (const c of out) { if (!c.him && !c.tile && gone > 40 * a.p && c.len > a.p * 1.9 && c.len < a.p * 9) Object.assign(c, { him: true, trip: 0, split: 0 }); gone = c.him ? 0 : gone + c.len; c.take = k; c.stage = [0, 1, 4, 2, 0, 3][k % 6]; if (c.him) k++; }
  return out;
}
// Any medium on any picture. A third keep the one their direction chose; a morph may change medium where two links meet.
export function reshade(cuts, seed) {
  const r = rng(seed * 6151 + 29), pool = [...LOOKS.keys(), POSTER]; r(); let look = -1;
  for (const c of cuts) { if (c.join && r() < .6) { c.look = look; continue; } c.look = look = r() < .34 ? c.look : any(r, pool.filter(k => k !== look)); if (c.look2 === look) c.look2 = look === TOPO ? 3 : TOPO; }
}

// ---------- the machine's temper ----------
// At most one takeover of the whole picture per beat (2.6 a second here). Kick brightness and bursts come on top, so this is no
// promise of a photosensitivity-safe show: check.py screens renders. Mostly a flip: 2 to 5 frames in another medium, right on the hit.
// Longer ones, rare on morphs: 1 relief, 2 rebuilt from dots, 3 pixels dragged, 4 shattered into media, 5 scan beam, 6 picture in picture, 7 crash zoom, 8 mirror, 9 fractal, 10 breeding copies, 11 infection, 12 the pack (wolves only)
// Words only ever break into a shadow: a few sixteenths, anywhere in the bar, at any size, at times in the ground instead of the figure.
export function slip(beat, level) { // elsewhere the picture drops into a shadow for a moment, on an eighth, about once in two bars
  const n = Math.floor(beat / 8), r = rng(n * 263 + 19 + SHOW * 37); r(); if (r() > [.45, .6, .65][level]) return 0;
  const x = beat - n * 8 - Math.floor(r() * 13) / 2, len = [.5, .75, 1, 1.5, 2, 3][Math.floor(r() * 6)]; return x >= 0 && x < len ? KINDS[Math.floor(r() * KINDS.length)] : 0;
}
export function outburst(beat) {
  const n = Math.floor(beat / 4), r = rng(n * 197 + 41 + SHOW * 83); r(); if (r() > .3) return null;
  const at = Math.floor(r() * 13) / 4, len = [.25, .25, .5, .5, .75, 1][Math.floor(r() * 6)], x = beat - n * 4 - at; if (x < 0 || x >= len) return null;
  const k = Math.floor(x * 4), q = rng(n * 53 + k * 7 + 3); q(); return { size: [.5, 1, 2, 3][Math.floor(q() * 4)], seed: Math.floor(q() * 4096), flip: r() < .3 };
}
const KINDS = [2, 2, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10];
// Which strobe frame shows on this beat: 0 none, 1 negative, 2 blackout, 3 red plate. Never more than two a beat, so 5 a second at 155 BPM.
export function strobe(beat, drop, level) {
  const n = Math.floor(beat / 4), r = rng(n * 131 + 29 + SHOW * 59); r();
  const len = drop ? 4 : r() < [.12, .4, .7][level] ? [1, 2, 2, 4][Math.floor(r() * 4)] : 0, kind = 1 + Math.floor(r() * 4), x = beat - n * 4; // runs end on the bar line, so they pull into the next one
  return x < 4 - len || beat * 2 % 1 >= .28 ? 0 : kind > 3 ? 1 + Math.floor(beat * 2 + 1e-6) % 3 : kind;
}
// Finds the drawn words a doubt is made of. The answer uses another drawing of the same word where there is one, so it sounds like another voice.
export function doubts(words, signs, extra, list) {
  const W = words.flat(), base = W.length + 2 * signs.length, all = w => [...W.flatMap((v, i) => v === w ? [i] : []), ...extra.flatMap((v, i) => v === w ? [base + i] : [])];
  return list.map(([a, b]) => ({ turn: a.split(' ').length, cells: [...a.split(' ').map(w => all(w)[0]), ...b.split(' ').map(w => all(w).at(-1))] })).filter(q => q.cells.every(i => i >= 0));
}
// Words. A phrase is said one word every half beat and ends on the bar line, so its last word hits right before the one. Between phrases,
// one stray word. Rare on purpose: about nine times out of ten, two bars pass with nothing. A word is up for BLINK beats, 35 ms here: two frames, felt more than read. 5 a second at most, same as strobe(), and never both.
// kind 1 is buried in the picture, 2 to 6 are loud.
const BLINK = .09;
export function whisper(beat, list, level, doom, signs = 0, qs = []) { // doom: 1 to 3, the phrase that has to be said before this drop
  const n = Math.floor(beat / 8), r = rng(n * 613 + 41 + SHOW * 97); r(); const x = beat - n * 8, off = i => list.slice(0, i).reduce((s, p) => s + p.length, 0);
  const G = Math.floor(beat / 32), g = rng(G * 251 + 19 + SHOW * 43); g(); const on = g() < .15, y = beat - G * 32 - [4, 12, 20][Math.floor(g() * 3)], first = Math.floor(rng(SHOW * 37 + 3)() * signs) + G * 2; // the glasses: order, answer, order, answer
  if (signs && !doom && on && y >= 0 && y < 4) { const back = Math.floor(y) % 2, s = (first + (y >> 1)) % signs; // every pair once before one comes back
     return { kind: y % 1 < BLINK ? 7 + back : 0, loud: true, shades: !back, cell: off(list.length) + back * signs + s }; }
  let bag = list.map((_, i) => i), o = rng(Math.floor(n / list.length) * 17 + SHOW * 5 + 9); o(); for (let i = bag.length; i > 1;) { const j = Math.floor(o() * i--); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  const i = doom ? doom - 1 : bag[((n % list.length) + list.length) % list.length], p = list[i], roll = doom ? 0 : r() / .11, kind = doom ? 5 : 1 + Math.floor(r() * 6), at = Math.floor(r() * 14) / 2 + .25, odd = Math.floor(r() * p.length);
  if (qs.length && !doom && roll < .3) { const q = qs[(n + Math.floor(rng(SHOW * 53 + 1)() * qs.length)) % qs.length], k = Math.floor((x - 8 + q.cells.length / 2) * 2 + 1e-6); return k >= 0 && (x * 2 + 1e-6) % 1 < BLINK * 2 ? { kind: k < q.turn ? 4 : 5, loud: true, cell: q.cells[k] } : null; }
  if (roll < .7) { const k = Math.floor((x - 8 + p.length / 2) * 2 + 1e-6), into = (x * 2 + 1e-6) % 1; if (k < 0) return null; const K = kind === 5 && k < p.length - 1 ? 4 + k % 2 : kind; return into < BLINK * 2 ? { kind: K, loud: K > 1, cell: off(i) + k } : null; }
  return roll < 1 && x >= at && x < at + BLINK ? { kind: 2 + Math.floor(r() * 5), loud: true, cell: off(i) + odd } : null;
}
// The logo: which filter it wears on this beat, 0 when it is away. A rare flash, half a beat to three, at any half beat. Windows of 23 beats
// never line up with the bars or the drops, so nobody can wait for it.
export function mark(beat) {
  const n = Math.floor(beat / 23), r = rng(n * 401 + 7 + SHOW * 23); r();
  const hit = r() < .34, at = Math.floor(r() * 40) / 2, len = [.5, .5, 1, 1, 2, 3][Math.floor(r() * 6)], x = beat - n * 23 - at + 1e-6; if (!hit || x < 0 || x >= len) return 0;
  return 1 + ((Math.floor(beat * 2 + 1e-6) * (n % 2 ? 5 : 3) + n * 7 + SHOW) % 8 + 8) % 8; // a new filter every half beat, all eight before one comes back
}
// A jump lasts about three frames and overshoots a hair. s is seconds since it left.
const snap = s => 1 - Math.exp(-s * 62) * Math.cos(s * 48);
// The jumps of one shot, in beats: [when, how close, which spot]. Some shots are only stared at.
export function saccades(c, len, ride) {
  const r = rng(Math.floor(c.seed * 9973) + SHOW * 17), end = len - (ride ? 1.5 : .25), out = [], add = (at, z, spot, axis) => out.push({ at, z, spot, axis }); r();
  if (len < 2 || c.trip || r() > (c.flow ? .35 : .85)) return out;
  let t = (len < 4 ? .5 : 1) + Math.floor(r() * 3) / 4, s = 0, was = -1;
  while (t < end - .5) {
    let kind = Math.floor(r() * 4); if (kind === was) kind = (kind + 1) % 4; was = kind;
    if (kind === 0) { for (const z of [1.6, 2.3, 3.2]) { add(t, z, s, 1); t += .25; } t += .25 + Math.floor(r() * 3) / 4; s += 2; }
    else if (kind === 1) { const z = [1.8, 2.3, 2.8][Math.floor(r() * 3)]; for (let n = 4 + Math.floor(r() * 5); n--; s++) { add(t, z * (n % 3 ? 1 : 1.25), s); t += [.25, .25, .25, .5, .75][Math.floor(r() * 5)]; } s += s % 2; }
    else if (kind === 2) { for (let n = 0; n < 6; n++) { add(t, n > 3 ? 3.2 : 2.2, s + n % 2); t += n > 3 ? .5 : .25; } s += 2; }
    else { t = Math.ceil(t); for (const z of [1.3, 1.7, 2.2, 2.9]) { add(t, z, s, 1); t += 1; } s += 2; }
    add(t, 1); t += 1 + Math.floor(r() * 5) / 2;
  }
  while (out.length && out[out.length - 1].at >= end) out.pop(); if (out.length && out[out.length - 1].z > 1) add(end, 1); // always back to the whole picture before the cut
  return out;
}
// Wolves multiply, for two beats: as they arrive, as they lead off, or halfway through a still.
export const pack = (file, at, len, join) => { const from = /-wolves$/.test(file) ? len - 2 : /^f-wolves-/.test(file) ? (join ? 1e9 : 0) : file === 'wolves' && len >= 2 ? Math.floor(len / 2) : 1e9, p = (at - Math.max(0, from)) / 2; return from < 1e9 && p >= 0 && p < 1 ? p : -1; };
export function temper(beat, level, wild, c = {}, own) {
  const n = Math.floor(beat), bf = beat - n, r = rng(n * 7919 + 101 + SHOW * 1009); r(); r();
  const x = r(), act = x < .3 ? .3 : x < .7 ? .8 : 1.4, bagged = l => { const q = rng(Math.floor(n / l.length) * 613 + 5 + SHOW * 31); q(); return l.map(k => [q(), k]).sort((a, b) => a[0] - b[0])[n % l.length][1]; };
  const roll = r() / (wild || 1e-9), long = c.flow ? (own ? 0 : .1) : [.15, .3, .4][level], flip = long + [.2, .55, .85][level] * (own ? .6 : 1), seed = r() * 50, out = { act: act * (.4 + .6 * wild), kind: 0, flip: 0, p: 0, seed };
  if (n < 0 || roll > flip) return out;
  if (roll > long) return { ...out, flip: bagged([1, 3, TOPO, DOTS, XRAY, 3, TOPO, 12]), frames: 2 + Math.floor(r() * 4) };
  const start = c.flow ? 0 : [0, 0, 0, .5][Math.floor(r() * 4)], len = c.flow ? .5 : Math.min(1 - start, [.35, .5, .75][Math.floor(r() * 3)]), p = (bf - start) / len;
  return p >= 0 && p < 1 ? { ...out, kind: bagged(c.flow ? [3, 5, 7, 11] : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), p } : out;
}

// The machine getting loose: 0 = under control, 1 = about to crash. Builds over the 6 beats before a drop and the last 4 of some loud blocks, then cuts dead.
export function runaway(a, t, seed = 0) {
  const i = a.blocks.findLastIndex(b => b.t <= t), b = a.blocks[i]; if (!b) return { g: 0, id: 0 };
  const x = (t - b.t) / a.p, r = rng(i * 331 + 17 + seed); r(); const from = a.blocks[i + 1]?.drop ? 10 : b.level === 2 && r() < .15 ? 12 : 99;
  return { g: x > from ? clamp((x - from) / (16 - from)) : 0, id: i };
}

// ---------- shaders ----------
const VS = `#version 300 es
in vec2 p; uniform vec4 uRect; out vec2 v; void main(){ v=p; vec2 q=uRect.xy+p*uRect.zw; gl_Position=vec4(q*2.-1.,0.,1.);} `;
const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}`;
const SCENE = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uA,uA2,uB,uPrev,uFeed; uniform float uFa,uFeedA,uFeedMode,uPeek,uTick,uTrip,uTripB,uDrive,uInkLook,uTrP,uDt,uStage,uCopies; uniform int uTr; uniform float uJoin; uniform vec4 uGA,uGB; uniform vec3 uIA,uIB; // grid cols,rows,index,_  |  aspect,mirror,gain
uniform float uSp[48],uSpA; uniform float uAsp,uT,uKick,uBass,uMid,uMix,uPush,uPushB,uWarp,uSeed,uFb,uRipple;
${NOISE}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 tex(sampler2D s,vec2 u,vec4 g,vec3 f){
  vec2 c=u-.5; float r=uAsp/f.x;
  // f.y, how a picture sits in the frame: 0 fills it, 1 mirrored side by side, 2 turned on its side, 3+x stacked with x of its width showing, 13+x the same with the fold in the middle, like a playing card
  if(f.y>2.5){ bool card=f.y>12.; float w=f.y-(card?13.:3.),hp=uAsp/(f.x*w); c.x*=w; c.y=c.y/hp+(card?.5:0.); c.y=abs(mod(c.y+1.5,2.)-1.)-.5; }
  else if(f.y>1.5){ c=vec2(c.y,-c.x); r=1./(uAsp*f.x); if(r>1.) c.y/=r; else c.x*=r; }
  else if(f.y>.5){ c.x*=r; c.x=abs(mod(c.x+1.5,2.)-1.)-.5; } // portrait clips tile as a mirrored wall
  else if(r>1.) c.y/=r; else c.x*=r;
  u=clamp(c+.5,.002,.998); u.y=1.-u.y;
  float k=floor(g.z); vec2 cell=vec2(mod(k,g.x),floor(k/g.x));
  vec3 c3=textureLod(s,(u+cell)/g.xy,0.).rgb;
  if(f.z<-1.5) return vec3(c3.r); // red xerox: the red channel is the picture
  if(f.z<0.) return vec3(1.-smoothstep(.30,.74,c3.r)); // art drawn as black ink on red: ink becomes the bright part
  return c3*f.z;
}
vec2 trip(vec2 c,float m){ // 1 kaleidoscope, 2 endless zoom tunnel
  if(m<.5) return c; vec2 q=c*vec2(uAsp,1.); float r=length(q)+1e-4,a=atan(q.y,q.x);
  if(m<1.5){ float n=6.2831853/8.; a=abs(mod(a+uDrive*.05,n)-n*.5); q=vec2(cos(a),sin(a))*(r*.82+.10+.05*sin(uDrive*.4)); q=q.yx*vec2(1.,1.)+vec2(.0,-.12); return q/vec2(uAsp,1.)*1.15; }
  float l=log(r)/log(2.6)-uDrive*.075; float k=fract(l); a+=floor(l)*.52; float R=pow(2.6,k-1.)*.62; return vec2(cos(a),sin(a))*R/vec2(uAsp,1.);
}
float ear(vec2 c){ // level heard in this direction: left channel on the left, right on the right, lows at the bottom, highs at the top
  float a=atan(abs(c.x)*uAsp,-c.y)/3.14159*23.; int i=int(min(a,22.)),k=c.x>0.?24:0; return mix(uSp[k+i],uSp[k+i+1],smoothstep(0.,1.,a-float(i))); }
vec3 shotAt(sampler2D s,vec4 g,vec3 f,float push,float tr,vec2 at){
  vec2 c=trip(at-.5,tr); if(uSpA>0.) c*=1.-uSpA*(ear(c)-.25)*smoothstep(.04,.30,length(c*vec2(uAsp,1.))); float r=length(c*vec2(uAsp,1.));
  c*=1.-push*.16-uKick*(.045+.055*uWarp)-uBass*.002;
  c+=normalize(c+1e-5)*sin(r*26.-uT*9.)*uKick*.006*uRipple;
  vec2 q=c*vec2(uAsp,1.);
  vec2 fl=vec2(fbm(q*2.3+uSeed+uT*.17),fbm(q*2.3+uSeed+31.-uT*.15))-.47;
  float amp=uWarp*(.012+.075*uKick+.006*uMid);
  float d=lum(tex(s,c+.5,g,f));                       // bright parts move most, so stills read as depth
  c+=fl*amp*(.35+1.3*d); c-=c*d*uKick*.09*uWarp;
  c.x+=(d-.4)*sin(floor(uTick/4.)*2.4+uSeed)*.014; // the depth jumps to a new angle on the beat, it never drifts
  return tex(s,c+.5,g,f);
}
vec3 shot(sampler2D s,vec4 g,vec3 f,float push,float tr){ return shotAt(s,g,f,push,tr,v); }
void main(){
  vec3 a=shot(uA,uGA,uIA,uPush,uTrip); if(uFa>0.) a=mix(a,shot(uA2,uGA,uIA,uPush,uTrip),uFa);
  if(uJoin>.5) a=mix(shot(uB,uGB,uIB,uPushB,uTripB),a,uMix); // same picture on both sides of a link: a plain dissolve hides what little differs
  else if(uMix<1.){ vec3 b=shot(uB,uGB,uIB,uPushB,uTripB); float m=fbm(v*vec2(uAsp,1.)*3.+uSeed)*.75+lum(b)*.35; float k=smoothstep(uMix*1.25-.14,uMix*1.25,m);
    a=mix(a,b,k)+vec3(1.,.03,0.)*k*(1.-k)*2.2; }
  if(uTr==1){ // datamosh: the old picture is dragged around in blocks until the new one breaks through
    vec2 g=floor(v*(uAsp<1.?vec2(18.,32.):vec2(32.,18.))),G=floor(v*(uAsp<1.?vec2(5.,8.):vec2(8.,5.))); if(h(g+uSeed)*.6+h(G+uSeed)*.4>uTrP){ vec2 mv=(vec2(n(G*.9+uSeed),n(G*.9+uSeed+9.))-.5)*vec2(.07,.05)+(vec2(lum(a))-.3)*vec2(.012,-.008); a=mix(textureLod(uPrev,v+mv*uDt*(.6+2.*uKick),0.).rgb,a,.05*uDt); } }
  else if(uTr==2){ // strips of the old picture are yanked out at their own speeds
    float w=floor((v.x+.04*n(vec2(v.y*9.,uSeed)))*(7.+floor(h(vec2(uSeed,1.))*16.))),e=h(vec2(w,uSeed)),y=pow(clamp(uTrP*1.7-e*.7,0.,1.),2.)*1.3*(h(vec2(w,uSeed+3.))<.5?-1.:1.); vec2 q=vec2(v.x,v.y+y); if(q.y>0.&&q.y<1.&&uTrP<.98) a=shotAt(uB,uGB,uIB,uPushB,uTripB,q); }
  else if(uTr==3){ // video wall: many small copies slam down to one
    float k=exp2(ceil((1.-uTrP)*3.)); if(k>1.){ vec2 g=floor(v*k),q=fract(v*k); if(h(g+uSeed)<.5) q.x=1.-q.x; a=h(g+uSeed+4.)<.3*(1.-uTrP)?shotAt(uB,uGB,uIB,uPushB,uTripB,q):shotAt(uA,uGA,uIA,uPush,uTrip,q); } }
  else if(uTr==4){ // the bright parts of the old picture burn open into the new one
    vec3 b=shot(uB,uGB,uIB,uPushB,uTripB); float m=lum(b)*.8+n(v*vec2(uAsp,1.)*14.+uSeed)*.3,e=1.15-uTrP*1.3; a=mix(b,a,step(e,m))+vec3(1.)*step(e-.05,m)*step(m,e); }
  else if(uTr==5){ // a scan line drags the old pixels off the frame
    float x=uTrP*1.15-.05+(h(vec2(floor(v.y*30.),uSeed))-.5)*.16; if(v.x>x) a=shotAt(uB,uGB,uIB,uPushB,uTripB,vec2(v.x<x+.35?x+.35-(x+.35-v.x)*.06:v.x,v.y)); }
  if(uPeek>0.){ vec2 g=vec2(floor(v.x*8.+h(vec2(floor(v.y*18.),uTick))*3.),floor(v.y*18.)); if(h(g+uTick*1.7)<uPeek) a=shot(uB,uGB,uIB,0.,uTripB); }
  vec2 pv=(v-.5)*(.988-.012*uKick)+.5+(vec2(n(v*5.+uT),n(v*5.-uT))-.5)*.004;
  float ghost=max(textureLod(uPrev,pv,0.).a*uFb,min(1.,lum(a)*1.2)); // kept in alpha and shown at under half strength, so trails never fill in the drawing
  vec3 c=max(a,vec3(1.,.72,.7)*ghost*.46*step(.001,uFb)*smoothstep(.04,.3,ghost));
  if(uFeedA>0.){ // him, in front of everything. uFeedMode 1: cutout | print detail side by side, 2: raw camera
    vec2 vv=v; float gone=0.; bool army=uStage>3.5||uCopies>1.;
    if(army){ float k=max(uCopies,uStage>3.5?2.:1.); vec2 g=floor(v*k); vv=fract(v*k); if(h(g+uSeed)<.5) vv.x=1.-vv.x; gone=step(h(g+uSeed+3.),.12*step(2.5,k)); }
    vec2 q=vv-.5; q.x*=uAsp; q/=1.+.05*uKick; q+=vec2(0.,.5);
    if(!army&&uFeedMode<1.5){ if(uStage>2.5) q.x=abs(q.x)-.42*clamp(uAsp*.85,.4,1.); else if(uStage>1.5){ float w=.6,i=floor(q.x/w+.5); q.x=(q.x-i*w)*(mod(i,2.)<.5?1.:-1.); q/=.8; } else if(uStage>.5) q=vec2((q.x+(h(vec2(uSeed,8.))<.5?.35:-.35))/1.75,1.-(1.05-q.y)/1.75); }
    if(uFeedMode<1.5){ q=q/vec2(.8333,1.)+vec2(.5,0.); q.x+=.03; vec2 u=vec2(clamp(q.x,.004,.996),1.-q.y); float in1=step(0.,q.x)*step(q.x,1.),m=0.,h=0.;
      #define M(d) textureLod(uFeed,vec2(clamp(u.x+(d).x,.004,.996)*.5,clamp(u.y+(d).y,.002,.998)),0.).r
      m=M(vec2(0)); for(int i=0;i<10;i++){ float t=float(i)*.6283; h=max(h,M(vec2(cos(t)*1.2,sin(t))*(.016+.012*uKick))); }
      float dt=in1*textureLod(uFeed,vec2(.5+u.x*.5,u.y),0.).r; m=smoothstep(.35,.6,m); h=smoothstep(.3,.6,h);
      float torn=(fbm(vec2(vv.x*22.,3.))-.45)*.13+(n(vec2(vv.x*140.,1.))-.5)*.02, side=smoothstep(.80,.815,u.y+torn); // the booth slab runs off both edges of the frame
      if(in1<.5){ m=side; h=smoothstep(.785,.80,u.y+torn); }
      vec3 fig=uInkLook>.5?vec3(1.-step(.5,dt)):vec3(.9,.08,.03)*smoothstep(.35,.7,dt), rim=uInkLook>.5?vec3(0.):vec3(1.,.25,.15)*(.55+uKick);
      c=mix(c,rim,h*(1.-m)*uFeedA); c=mix(c,fig,m*uFeedA);
    } else { // raw footage: whole frame, a torn half, a pushed-in crop, mirrored, or a wall of him
      vec2 u=army?vv:v; float show=1.; if(!army){ if(uStage>2.5){ u.x=.5+abs(u.x-.5)*(h(vec2(uSeed,8.))<.5?1.:-1.)*.9; } else if(uStage>1.5) show=step(.5+(fbm(vec2(v.y*5.,uSeed))-.5)*.35,h(vec2(uSeed,9.))<.5?v.x:1.-v.x); else if(uStage>.5) u=(u-vec2(.5,.62))/1.7+vec2(.5,.62); }
      u=(u-.5)*vec2(min(1.,uAsp/1.778),1.)/(1.+.07*uKick)+.5; vec2 e=vec2(floor(v.y*24.),floor(uT*12.)); u.x+=step(.93-.1*uKick,h(e))*(h(e+4.)-.5)*.25;
      float l=lum(textureLod(uFeed,vec2(u.x,1.-u.y),0.).rgb); c=mix(c,uInkLook>.5?vec3(1.-smoothstep(.2,.6,l)):vec3(l*1.25),uFeedA*show*(1.-gone)); }
  }
  o=vec4(c,ghost);
}`;
const POST = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uS,uLogo,uM; uniform vec4 uSrc; uniform vec2 uRes,uAim; uniform float uTick,uAsp,uT,uKick,uEdge,uGrain,uFlash,uLogoA,uSeed,uDuo,uInset,uBlack,uBloom,uInv,uWhite,uInk,uEvP,uEvS,uAct,uSx,uCt,uCs,uOwn; uniform int uLook,uLook2,uSplit,uEv,uFx,uLogoK,uWordK; uniform sampler2D uWords; uniform vec4 uWord;
${NOISE}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 S(vec2 u){return textureLod(uS,u,0.).rgb;}
const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.95,.93,.89);
vec3 duo(float l){return l<.5?mix(vec3(0),RED,smoothstep(0.,.5,l)):mix(RED,BONE,smoothstep(.5,1.,l));}
float sob(vec2 u,float w){vec2 e=w/uRes; float a=lum(S(u+e*vec2(-1,-1))),b=lum(S(u+e*vec2(1,-1))),c=lum(S(u+e*vec2(-1,1))),d=lum(S(u+e*vec2(1,1))); return length(vec2(b+d-a-c,c+d-a-b));}
float bayer(vec2 p){ivec2 i=ivec2(mod(p,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.x+i.y*4])+.5)/16.;}
float mark(vec2 q){ vec2 l=q*vec2(1.,3.596)/1.55+.5; return any(lessThan(l,vec2(0.)))||any(greaterThan(l,vec2(1.)))?0.:textureLod(uLogo,vec2(l.x,1.-l.y),0.).a; }
float word(vec2 p){ vec2 q=(uWord.xy+vec2(p.x,1.-p.y))/uWord.zw; if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))) return 0.; float a=textureLod(uWords,q,0.).r,w=max(fwidth(a),.08); return smoothstep(.5-w,.5+w,a); }
vec4 Ms(vec2 u){ vec2 e=.5/vec2(textureSize(uM,0)); return (textureLod(uM,u+e,0.)+textureLod(uM,u-e,0.)+textureLod(uM,u+vec2(e.x,-e.y),0.)+textureLod(uM,u+vec2(-e.x,e.y),0.))*.25; }
vec3 look(vec2 u,int k){
  float ca=(.0012+.006*uKick)*(k==0?1.:.0); vec3 c=vec3(S(u+vec2(ca,0)).r,S(u).g,S(u-vec2(ca,0)).b); float l=lum(c);
  vec2 px=gl_FragCoord.xy*(1080./uRes.y);
  if(k==14) return uFx==1?mix(RED,vec3(.02,0.,0.),smoothstep(.15,.6,l)):S(u); // the node graphs: already black, bone and red, so shown clean, or as ink on red
  if(k==9){ // height lines over a nearly black picture
    vec2 e=1.5/uRes; float m=Ms(u).b,g=length(vec2(Ms(u+vec2(e.x,0.)).b-m,Ms(u+vec2(0.,e.y)).b-m))/1.5*9.,L=1.-smoothstep(.5,1.5,abs(fract(m*9.)-.5)/max(g,1e-4)); L*=smoothstep(.004,.02,g);
    float f=smoothstep(.45,1.1,sob(u,1.4)*(uInk>.5?.8:1.5)); return BONE*max(L*.8,f*.9)+RED*l*.16; }
  if(k==10){ vec2 q=u*vec2(uAsp,1.)*150.,g=(floor(q)+.5)/vec2(uAsp,1.)/150.; vec3 s=textureLod(uS,g,2.).rgb; float t=lum(s); return step(max(abs(fract(q.x)-.5),abs(fract(q.y)-.5)),.34)*step(bayer(floor(q))*.8+.04,t*1.25)*mix(RED,BONE,step(.55,t)); }
  if(k==11){ float m=Ms(u).b; vec3 body=mix(BONE,RED,smoothstep(.03,.5,m)*.85); return body*(1.-.82*smoothstep(.12,.85,l))*(1.-.35*smoothstep(.3,1.2,sob(u,2.))); }
  if(k==1&&uInk>.5){ float an=.4; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec2 g=fract(R*px/6.)-.5; float solid=smoothstep(.45,.82,l),dots=smoothstep(-.06,.06,sqrt(clamp(l*1.15,0.,1.))*.66-length(g))*step(.05,l);
    return mix(RED*(.96+.06*n(px*.02+uSeed)),vec3(.03,0.,0.),max(solid,dots)); }
  if(k==1){ // halftone ink on flat red
    float an=.4; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec2 g=fract(R*px/7.)-.5;
    float ink=smoothstep(-.06,.06,sqrt(clamp(l*1.9,0.,1.))*.74-length(g)); vec3 p=RED*(.93+.1*n(px*.02+uSeed)); return mix(p,vec3(.03,.0,.0),ink); }
  if(k==2){ float e=(sob(u,1.3)*2.4+sob(u,3.5)*.7)*(uInk>.5?.42:1.); return mix(RED,BONE,smoothstep(.5,1.5,e))*clamp(e,0.,1.)+duo(l)*.05; }
  if(k==3){ float h=clamp(l*.5+Ms(u).b*.45+.05*n(u*9.+uT),0.,1.); return h<.33?mix(vec3(.05,0,.01),vec3(.5,0,.02),h*3.):h<.7?mix(vec3(.5,0,.02),vec3(1.,.14,0.),(h-.33)/.37):mix(vec3(1.,.14,0.),BONE,(h-.7)/.3); }
  if(k==4){ if(uInk>.5) l*=.42; float g=clamp(pow(l,.75)*1.5,0.,1.4); return vec3(.22,.95,.30)*g*g*.75+vec3(.5,.7,.45)*pow(g,5.)*.4+vec3(.0,.035,.008); }
  if(k==5){ float b=step(bayer(px/3.),l*1.7); return mix(vec3(.02,0,0),mix(RED,BONE,step(.62,l)),b); }
  if(k==6){ float w=uInk>.5?smoothstep(.42,.58,l):smoothstep(-.02,.02,l+sob(u,2.)*.5-.2-.12*n(u*vec2(uAsp,1.)*3.+uSeed)); return vec3(mix(w,1.-w,uInv)); } // two values only, flips to negative on the beat
  if(k==7){ // red ink on black
    float an=-.35; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec2 g=fract(R*px/6.)-.5; float lo=uInk>.5?.55:.30,solid=smoothstep(lo,lo+(uInk>.5?.38:.2),l)*(uInk>.5?.45+.55*l:1.),dots=smoothstep(-.06,.06,sqrt(clamp(l*1.5,0.,1.))*.68-length(g))*step(.03,l);
    return vec3(.012,0.,0.)+RED*max(solid,dots)*(.94+.1*n(px*.02+uSeed)); }
  if(k==8){ float g=smoothstep(.02,.82,l); return vec3(g*g*(1.25-.25*g)*1.05); } // cold studio black and white
  if(k==13){ // toner: one flat paper colour a shot, one ink, worn like a record sleeve. The hit swaps paper and ink.
    int pl=int(floor(h(vec2(uSeed,floor(uTick/16.)))*(uOwn>2.5?4.99:5.99))); vec3 pap=pl<3?RED:pl<4?BONE:pl<5?vec3(.012,0.,0.):vec3(.06,.80,.42),ink=pl==4?RED:vec3(.02,.008,.008);
    float a45=.7,d=uInk>.5?l:(1.-smoothstep(.05,.7,l))*smoothstep(.05,.2,Ms(u).b+l*.5); // subject cut out and printed in ink, empty dark becomes bare paper
    if(uOwn>1.5){ float rd=clamp((c.r-max(c.g,c.b))*1.5,0.,1.),bn=smoothstep(.25,.6,min(c.g,c.b)); return mix(mix(ink*(pl==4?.9:1.),pl==4?vec3(.012,0.,0.):pap,rd),pl==3?RED:BONE,bn); } // LoRA prints are ink already: only the paper changes
    mat2 R=mat2(cos(a45),-sin(a45),sin(a45),cos(a45)); vec2 g=fract(R*px/5.)-.5; vec2 q=u*vec2(uAsp,1.);
    float worn=fbm(q*7.+uSeed)-.45,tooth=h(floor(px*.8)+uSeed)-.5,t=clamp((d-.5)*1.7+.5+worn*.35+tooth*.16,0.,1.),on=smoothstep(-.07,.07,sqrt(t)*.78-length(g));
    on*=1.-.85*step(.72,fbm(q*19.+uSeed*3.)+.12*tooth); on=max(on,step(.80,fbm(q*11.+uSeed*5.+9.))*.8); // ink flakes off, dirt sticks to the paper
    return mix(pap*(.95+.07*n(px*.03+uSeed)),ink,mix(on,1.-on,uInv)); }
  // film: never photo colour. One of three plates per shot, black, red and white only; the kick pushes the exposure.
  float m=smoothstep(.02,.22,Ms(u).b+l*.6),g=(h(floor(px*.5)+uSeed)-.5)*.10,e=smoothstep(.10,.75,sob(u,2.)*(uInk>.5?.5:1.4));
  if(uFx==0){ float t=m*(.10+.42*pow(1.-l,2.2))+e*.85; return mix(RED*smoothstep(.25,.8,l)*.55,BONE,clamp(t*(.85+.5*uKick),0.,1.)); } // x-ray: thin parts glow, bright solids go dark red
  if(uFx==1) return mix(RED,BONE*pow(1.-smoothstep(.04,.72,l+.12*uKick),1.4),smoothstep(.10,.30,m*smoothstep(.0,.10,l+Ms(u).b*.5))); // negative on flat red
  float q=l+g+.07*uKick; return q<.13?vec3(.012,0.,0.):q<.40?RED:BONE; // threshold: three inks, hard edges
}
// the picture as stacked scan rows lifted by brightness, near rows hide far ones
float relief(vec2 p){
  float R=84.,A=.055+.05*uKick,r0=floor(p.y*R);
  for(int j=11;j>=0;j--){ float y=(r0-float(j)+.5)/R; if(y<0.) continue; float a=lum(textureLod(uS,vec2(p.x,y),2.5).rgb),b=lum(textureLod(uS,vec2(p.x+.004,y),2.5).rgb),top=y+a*A,sl=(b-a)*A/(.004*uAsp),d=(p.y-top)/sqrt(1.+sl*sl);
    if(abs(d)<.0010+.0012*a) return .16+a*1.1; if(d<0.) return 0.; }
  return 0.;
}
// a line one pixel or so wide where m crosses level
float iso(float m,float level,float w){ float g=fwidth(m); return (1.-smoothstep(w*.5,w*.5+1.,abs(m-level)/max(g,1e-5)))*smoothstep(.0015,.006,g*uRes.y/1080.); }
void main(){
  vec2 u=uSrc.xy+v*uSrc.zw; vec4 ms=Ms(u); float hug=iso(ms.r,.5,1.6),hug2=iso(ms.g,.5,.9); int K=uLook;
  float sx=uSplit==1?v.x-uSx:uSplit==2?1.-uSx-v.x:v.y-uSx; if(uInset<.5&&uSplit>0&&sx<0.) K=uLook2; // one clean line sweeps the frame, another medium behind it
  if(uInset<.5&&uAct>0.){ float row=floor(v.y*42.); u.x+=step(.965-.05*uKick,h(vec2(row,floor(uT*14.))))*(h(vec2(row,uSeed))-.5)*.09*uKick; }
  vec3 c; bool made=false; vec3 fg=K==1?vec3(.03,0.,0.):K==4?vec3(.5,1.,.5):K==7?RED:BONE,bg=K==1?RED:vec3(.012,0.,0.);
  if(uInset<.5&&uEv>0){
    vec2 px=vec2(v.x*uAsp,v.y)*1000.; int M[6]=int[6](1,7,6,2,8,5);
    if(uEv==1){ c=mix(vec3(.012,0.,0.),BONE,clamp(relief(v),0.,1.)); made=true; }
    else if(uEv==2){ float z=h(vec2(uEvS,1.)),q=z<.55?64./exp2(floor(uEvP*4.)):z<.8?13.:22.; /* mostly it relearns the picture: every 16th, twice as sharp */ vec2 g=floor(px/q); float l=lum(textureLod(uS,(g+.5)*q/1000./vec2(uAsp,1.),log2(q*uRes.y/1000.)-1.).rgb); c=mix(bg,fg,smoothstep(-.05,.05,sqrt(clamp(l,0.,1.))*.72-length(fract(px/q)-.5))); made=true; }
    else if(uEv==3){ bool up=h(vec2(uEvS,1.))<.35; float a=up?v.y:v.x,b=up?v.x:v.y,x0=.15+.6*h(vec2(uEvS,2.))+(h(vec2(floor(b*(18.+40.*h(vec2(uEvS,4.)))),uEvS+floor(uTick)))-.5)*.35; float s=h(vec2(uEvS,3.))<.5?1.:-1.; if((a-x0)*s>0.) a=x0+(a-x0)*(.02+.5*uEvP*uEvP); u=up?vec2(b,a):vec2(a,b); }
    else if(uEv==4){ vec2 g=vec2(4.,3.),q=floor(v*g); if(h(q+uEvS)<.5){ g*=2.; q=floor(v*g)+20.; } if(h(q+uEvS)<.3) { g*=vec2(3.,1.); q=floor(v*g)+60.; } float e=h(q+uEvS+1.); if(e<.45+.4*uKick){ vec2 m=(floor(v*g)+.5)/g; u=fract(m+(v-m)*mix(.35,2.2,h(q+uEvS+2.))+(vec2(h(q+5.),h(q+6.))-.5)*.3*(1.-uEvP)); K=M[int(floor(h(q+uEvS+floor(uTick/2.))*5.99))]; } }
    else if(uEv==5){ bool up=h(vec2(uEvS,1.))<.5; float a=up?v.y:v.x,p=1.-pow(1.-uEvP,2.2); if(h(vec2(uEvS,2.))<.5) p=1.-p; float d=a-p+(n(vec2((up?v.x:v.y)*40.,uTick))-.5)*.015; float w=.07+.05*uKick; if(abs(d)<w){ float k=p+d*.28; u=up?vec2(v.x,k):vec2(k,v.y); K=uLook2; } if(abs(abs(d)-w)<.0035){ c=K==1||K==7?BONE:RED; made=true; } }
    else if(uEv==6){ // picture in picture, falling into the busiest spot; every other one is mirrored
      vec2 q=v,o=mix(vec2(.5),uAim,.75); int m=2+int(floor(uEvP*7.)); float z=.68-.07*uKick; for(int i=0;i<m;i++){ vec2 w=(q-o)/z+o; vec2 e=min(w,1.-w); if(e.x<0.||e.y<0.) break; if(min(e.x*uAsp,e.y)<.012){ c=K==1||K==7?BONE:RED; made=true; break; } q=vec2(1.-w.x,w.y); o.x=1.-o.x; K=M[(i+int(uEvS))%5]; } u=q; }
    else if(uEv==7){ // crash zoom: three hard jumps into the busiest spot, a new medium at the bottom
      float st=floor(uEvP*3.),z=st<1.?1.9:st<2.?3.6:7.; z*=1.+.25*fract(uEvP*3.); u=uAim+(v-.5)/z; u=abs(mod(u+1.,2.)-1.); if(st>1.) K=uLook2; }
    else if(uEv==8){ // mirrored through the subject: across, four ways, or in slices
      float t=h(vec2(uEvS,1.)),s=h(vec2(uEvS,2.))<.5?1.:-1.; vec2 a=vec2(clamp(uAim.x,.25,.75),clamp(uAim.y,.3,.7)); u.x=a.x+s*abs(v.x-.5)*(1.-.3*uEvP);
      if(t>.55&&t<.8) u.y=a.y+s*abs(v.y-.5); if(t>.8){ float w=floor(v.x*6.); u=vec2(a.x+(abs(fract(v.x*3.)*2.-1.)-.5)*.42,v.y+(h(vec2(w,uEvS))-.5)*.2*(1.-uEvP)); } }
    else if(uEv==9){ vec2 q=(v-.5)*vec2(uAsp,1.); float it=0.;
      if(h(vec2(uEvS,1.))<.55){ vec2 z=q*(2.5-.9*uEvP); float a=uEvS+uEvP*.5; vec2 k=.77*vec2(cos(a),sin(a)); for(int i=0;i<22;i++){ z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+k; it+=1.; if(dot(z,z)>5.) break; } u=z*.17+uAim; } // julia set, picture wound through it
      else { float a=.6+uEvS+uEvP*.7; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); q*=1.5; for(int i=0;i<5;i++){ q=abs(q)-vec2(.34,.2)*(1.+.25*uKick); q=R*q*1.32; if(q.x>q.y) it+=1.; } u=q*.3+uAim; } // folded in on itself
      u=abs(mod(u+1.,2.)-1.); if(mod(it,5.)<1.) K=uLook2; }
    else if(uEv==10){ // breeds: every cell splits in four on each 16th, and each generation mutates
      vec2 q=v; float d=0.; int m=1+int(floor(uEvP*4.)); for(int i=0;i<m;i++){ vec2 g=floor(q*2.); float e=h(g+d*7.+uEvS+float(i)); if(i>0&&e<.22) break; q=fract(q*2.); d+=g.x+g.y*2.+1.; if(e>.55) q.x=1.-q.x; if(e>.8) K=M[int(floor(h(vec2(d,uEvS))*5.99))]; } u=q; }
  }
  if(uInset<.5&&uEv==12){ // the pack: ranks of wolves pile up behind the first, one more every half beat, front ones cover the back
    c=bg; made=true; int m=1+int(floor(uEvP*4.999)); for(int i=0;i<m;i++){ float f=float(i),z=.66*pow(.72,f)*(1.+.05*uKick),lod=max(0.,-log2(z)-.5); vec2 q=vec2((v.x-.5)/z+.5+f*.43+uEvP*.35*(mod(f,2.)*2.-1.),(v.y-.5*z-.1*f-.02*f*f)/z+.5); if(q.y<0.||q.y>1.) continue; q.x=fract(q.x);
      if(lum(textureLod(uS,q,4.).rgb)>.13){ c=mix(bg,fg,smoothstep(.36,.6,lum(textureLod(uS,q,lod).rgb))); break; } } }
  float inf=uEv==11?uEvP:0.; vec2 rim=vec2(0.);
  if(uInset<.5&&inf>0.&&!made) for(int i=0;i<8;i++){ // infection: the picture grows small copies of itself, big ones first, each in another medium and with a copy in its own corner
    float f=float(i),z=i<1?.34:i<3?.22:i<5?.14:.08,e=h(vec2(f+1.,uEvS)),grow=smoothstep(f,f+1.,inf*9.); if(grow<=0.) break;
    vec2 o=clamp(uAim+(i<1?vec2(0.):(vec2(e,h(vec2(uEvS,f+4.)))-.5)*vec2(.95,.85)),vec2(z*.5),vec2(1.-z*.5)),q=(v-o)/z+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>grow) continue;
    rim=vec2(1.,step(min(min(q.x,1.-q.x)*uAsp,min(q.y,grow-q.y))*z,.0016)); if(e>.5) q.x=1.-q.x; if(i<5&&q.x>.62&&q.y<.38) q=(q-vec2(.62,0.))/.38; u=q; K=i==0?uLook2:i%3==1?9:i%3==2?3:uLook; }
  float wd=uWordK>0&&uInset<.5?word((v-.5)*(uWordK==7?vec2(uAsp/1.778,1.)/min(1.,uAsp/1.778):vec2(1.))/(1.+.05*uKick)+.5):0.; if(uWordK==1&&!made) u=(u-.5)*(1.-.22*wd)+.5+wd*vec2(.02,-.015); // buried: the picture itself bends in the shape of the word
  if(!made) c=look(u,K);
  if(uInset>1.5) c=K==6||K==11?look(u,9):mix(c*(uInk>.5?.6:.22),BONE,smoothstep(.5,1.,sob(u,1.8)*(uInk>.5?.85:3.2))); // lines laid over the live picture
  if(rim.y>.5) c=K==1?vec3(.03,0.,0.):BONE;
  if(uInset<.5){
    if(uSplit>0&&uEv==0){ float d=abs(sx); c*=1.-.5*exp(-max(sx,0.)*22.)*step(0.,sx); if(d<.0014) c=BONE; }
    float f=.003+.005*uKick,l0=lum(S(u)),sg=K==1||K==11?-.8:.8; if(K!=0&&K!=9&&!made) c+=sg*uKick*vec3(lum(S(u+vec2(f,0.)))-l0,vec2(lum(S(u-vec2(f,0.)))-l0)*.55); // colour fringe on the hit
    if(uEdge>0.&&uEv!=12){ // a thin line hugs the subject, trails behind it, and is drawn again from a new spot every bar
      float a=fract(atan(v.y-.5,(v.x-.5)*uAsp)/6.2831853+uCs),on=smoothstep(0.,.03,uCt-a); vec3 ink=K==6||K==8&&lum(c)>.6||K==11?RED:BONE;
      c=mix(c,ink,clamp(hug*on*(.45+.75*n(v*6.+uT*.8))+hug2*.28,0.,1.)*min(uEdge,1.)); c+=ink*uEdge*on*.10*uKick*exp(-abs(ms.r-.5)*9.)*step(.02,ms.r); }
    if(uWhite>2.5) c=lum(c)>.3?vec3(.02,0.,0.):RED; else if(uWhite>1.5) c=vec3(0.); // the other two strobe frames, under the logo: red plate, blackout
    if(uWordK==1) c=mix(c,c*1.5+.03,wd);
    else if(uWordK==2) c=mix(vec3(.01,0.,0.),lum(c)>.2?BONE:RED,wd);  // the picture only lives inside the letters
    else if(uWordK==3) c=mix(c,vec3(1.)-smoothstep(.15,.6,c.ggg+c.r*.4),wd); // negative letters
    else if(uWordK==4) c=mix(RED,vec3(.02,0.,0.),wd); else if(uWordK==5) c=mix(vec3(.01,0.,0.),BONE,wd); // a bare plate
    else if(uWordK==7) c=mix(vec3(.90)+.07*lum(c),vec3(.03),wd); // a plain sign
    else if(uWordK==8) c=mix(RED*(.72+.45*lum(c)),vec3(.02,0.,0.),wd); // the answer
    else if(uWordK==6) c=mix(c,look(u,9)*1.4+vec3(.10,0.,0.),wd); // height lines
    if(uLogoA>0.){ // his mark, dead centre. Each filter is a different way for the picture and the mark to eat each other
      int k=uLogoK; vec2 q=(v-.5)*vec2(uAsp,1.)/((.92+.04*uKick)*min(1.,uAsp*.70)); q.x+=step(.8,h(vec2(floor(v.y*26.),floor(uT*18.))))*(h(vec2(floor(v.y*26.),2.))-.5)*.16*uKick;
      if(k==5){ float g=mix(.016,.034,uKick); q=(floor(q/g)+.5)*g; } if(k==7) q.y=sign(q.y)*min(abs(q.y),.06+.05*h(vec2(floor(q.x*70.),uTick)));
      if(k==0||k==5||k==7) c*=.38; float a=mark(q); vec3 ink=uWhite>2.5?vec3(.02,0.,0.):BONE;
      if(k==1) c=mix(c*.3,1.-smoothstep(.12,.55,c.ggg+c.r*.3)*vec3(.95,1.,1.),a);                                              // negative
      else if(k==2) c=mix(vec3(.01,0.,0.),lum(c)>.22?BONE:RED,a);                     // the picture only lives inside the mark
      else if(k==3) c=mix(RED*smoothstep(.0,.9,lum(c))*.55,look(u,11)+.35,a);         // x-ray
      else if(k==4){ float e=0.; for(int i=0;i<7;i++){ float z=1.+float(i)*(.16+.12*uKick); e=max(e,(mark(q/z)-mark(q/z*1.012+vec2(0.,.003)))*(1.-float(i)*.12)); } c=mix(c*.25,RED,clamp(e*1.5,0.,1.)); c=mix(c,ink,a); } // outlines fly out of it
      else if(k==6){ float m=0.; for(int i=-2;i<3;i++) m=max(m,mark(q-vec2(float(i)*.05*uKick,float(i)*.235))); c=mix(vec3(.02,0.,0.),abs(q.y)<.117?BONE:RED,m); } // stacked like a poster wall
      else c=mix(c,ink,a); }
    if(K!=1&&K<5&&uEv!=1){ vec3 g=textureLod(uS,u,3.).rgb*.5+textureLod(uS,u,4.6).rgb*.8+textureLod(uS,u,6.2).rgb; g=max(g-.22,0.); g=K==4?vec3(.2,1.,.3)*lum(g):RED*lum(g)*(K==0?.35:1.4); c=c*(1.+.55*uKick*uBloom)+g*uBloom*(.06+mix(.8,.35,uOwn)*uKick)*(uInk>.5?.22:1.); }
    if(K!=6) c*=1.-.45*smoothstep(.45,1.05,length((v-.5)*vec2(uAsp*.72,1.)));
    c+=uFlash*vec3(.9,.10,.05)*(.25+lum(c)*1.5);
    if(uWhite>.5&&uWhite<1.5) c=1.-c.ggg; // strobe frame: whole picture slams to a white negative
    c*=.95+.05*sin(gl_FragCoord.y*3.14159*(1080./uRes.y)*.5);
  }
  float gr=h(gl_FragCoord.xy+fract(uT)*vec2(917.,311.))-.5; c+=gr*uGrain*(.05+.35*sqrt(clamp(lum(c),0.,1.)));
  o=vec4(clamp(c,0.,1.)*(1.-uBlack),1.);
}`;
// The subject as a soft mask, small. r and g follow the picture late (the hugging lines), b is the picture right now, blurred.
const MASK = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS,uOld; uniform float uAsp,uLod,uR1,uR2;
void main(){ float s=0.,w=0.,m=0.; for(int i=0;i<21;i++){ float f=float(i),r=sqrt(f/21.)*.040,a=f*2.39996; vec3 c=textureLod(uS,v+vec2(cos(a)/uAsp,sin(a))*r,uLod).rgb; float l=dot(c,vec3(.3,.59,.11)); l=max(l,c.r*.55); s+=l; if(i<8){ m+=l; w+=1.; } }
  float k=smoothstep(.02,.20,s/21.); vec4 p=textureLod(uOld,v,0.); o=vec4(mix(p.r,k,uR1),mix(p.g,k,uR2),m/w,1.); }`;
const LV = `#version 300 es
in vec2 p; void main(){gl_Position=vec4(p*2.-1.,0.,1.);}`, LF = `#version 300 es
precision mediump float; uniform vec4 uC; out vec4 o; void main(){o=uC;}`;

// Last pass over everything, bricks and 3D too: the sung word, then the screen it is all shown on.
const FINISH = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS,uV; uniform vec2 uRes; uniform float uT,uKick,uPunch,uBend,uF[7]; uniform int uScreen,uStyle; uniform vec2 uCell;
${NOISE}
const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.95,.93,.89),INK=vec3(.02,0.,0.);
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 P(vec2 u){ // the picture with the word on it
  vec3 c=textureLod(uS,clamp(u,0.,1.),0.).rgb; if(uStyle==0) return c;
  vec2 q=(u-.5)/(uPunch*vec2(.89,min(.86,1.15*uRes.x/uRes.y)))+.5; float a=0.; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.) a=smoothstep(.35,.65,textureLod(uV,(uCell+vec2(q.x,1.-q.y))/vec2(4.,1.),0.).r); float l=lum(c);
  if(uStyle==1) return mix(c*.38,BONE,a);               // bone over the picture
  if(uStyle==2) return mix(mix(BONE,c,.16)*(.72+.28*smoothstep(.02,.4,l)),INK,a); // ink on a pale print of it
  if(uStyle==3) return mix(c*.07,mix(RED,BONE,smoothstep(.12,.55,l)),a); // the picture only lives inside the letters
  return mix(RED,INK,a); }
vec3 soft(vec2 u,float r){ vec2 e=r/uRes; return (P(u+e*vec2(1.,.4))+P(u+e*vec2(-.4,1.))+P(u+e*vec2(-1.,-.4))+P(u+e*vec2(.4,-1.)))*.25; }
vec2 W(vec2 q){ vec2 d=q*2.-1.; q=(d*(1.+uF[1]*uBend*d.yx*d.yx*vec2(.035,.045)))*.5+.5; if(uScreen!=2&&uScreen!=5) q.x+=(n(vec2(floor(q.y*240.)*.21,floor(uT*30.)*.7))-.5)*.012*uF[5]; return q; } // glass bulge, plus a wobble for the screens without one of their own
void main(){ if(uScreen==0){ o=vec4(clamp(P(v),0.,1.),1.); return; }
  vec2 px=gl_FragCoord.xy,d=v*2.-1.,u=W(v); float U=max(1.,floor(min(uRes.x,uRes.y)/360.*uF[6]+.5)),B=min(1.,uF[1]*uBend),R=18.*max(1.,floor(min(uRes.x,uRes.y)/360.+.5))*B; vec2 e=abs((d*(1.+uF[1]*uBend*d.yx*d.yx*vec2(.035,.045)))*.5)*uRes-uRes*.5+R; float in_=B>0.?1.-smoothstep(-1.5,1.5,length(max(e,0.))+min(max(e.x,e.y),0.)-R):1.; vec3 c; // U: one step of a screen's own grid, whole pixels so it never shimmers
  if(uScreen==1){ // tube: bulging glass, a beam that swells where it is bright, slot mask, glow in the glass, guns that slip on the kick
    float g=(.8+2.6*uKick)*uF[2]*U/uRes.x,p=2.*U,y=u.y*uRes.y/p,row=(floor(y)+.5)*p/uRes.y; u.y=mix(u.y,row,.6); c=vec3(P(u+vec2(g,0.)).r,P(u).g,P(u-vec2(g,0.)).b);
    float w=fract(y)-.5; c*=pow(mix(exp(-w*w*9.),1.,.25+.55*clamp(lum(c)*1.2,0.,1.)),uF[0]); int k=int(mod(floor(px.x/max(1.,U*.5)),3.)); c*=mix(vec3(.84),vec3(1.24),vec3(k==0,k==1,k==2));
    c=c*1.28+(soft(u,7.*U)*.16+soft(u,18.*U)*.12)*uF[3]; c*=1.+.05*smoothstep(.12,0.,abs(fract(u.y+uT*.11)-.5)); }
  else if(uScreen==2){ // tape: sharp grey, colour smeared late to the right, lines that wobble, torn foot
    float f=floor(uT*30.),LN=240./uF[6],ln=floor(v.y*LN),foot=smoothstep(.045,0.,v.y); u.x+=uF[5]*((n(vec2(ln*.21,f*.7))-.5)*.0035+(h(vec2(ln,f))-.5)*.012*uKick+foot*(.05+.05*n(vec2(ln*.5,f))));
    float y=lum(P(u))*.62+lum(P(u-vec2(1.6*U/uRes.x,0.)))*.38; vec3 s=vec3(0.); for(int i=0;i<6;i++) s+=P(u-vec2((3.+5.*float(i))*U/uRes.x,.002)); s/=6.; c=y+(s-lum(s))*1.25*uF[2]; c=c*.94+.035; float r=h(vec2(floor(px.x/(5.*U)),ln)+f); c+=uF[4]*(step(.985-.2*foot,r)*.16+(h(px+f)-.5)*.09); c*=1.-uF[0]*.17*(1.-sin(v.y*LN*6.2832)); }
  else if(uScreen==3){ // panel, camera held right against it: every pixel is three bars
    float g=6.*U; vec2 q=px/g,i=floor(q),z=fract(q); c=P(W((i+.5)*g/uRes)); vec3 b=smoothstep(.17,.10,abs(z.x-vec3(.18,.5,.82)))*smoothstep(.5,.40,abs(z.y-.5)); c=pow(c,vec3(.85))*b*2.1+soft(u,6.*U)*.22*uF[3]; }
  else if(uScreen==4){ // festival wall: round lamps, dark seams between cabinets, one tired cabinet
    float g=7.*U; vec2 i=floor(px/g),z=fract(px/g)-.5,k=floor(i/24.); vec3 s=P(W((i+.5)*g/uRes)); c=s*smoothstep(.46,.30,length(z))*1.7+s*.10+soft(u,9.*U)*.14*uF[3]; vec2 seam=mod(i,24.); c*=(seam.x<.5||seam.y<.5?.72:1.)*(.92+.1*h(k)); }
  else if(uScreen==5){ // aerial falling off the roof: rows lose sync on the kick, a ghost to the right, snow
    float f=floor(uT*24.),LN=180./uF[6],ln=floor(v.y*LN),tear=step(.72,n(vec2(floor(v.y*9.),f)))*uKick*uF[5]; u.x=fract(u.x+(n(vec2(ln*.15,f))-.5)*(.006*uF[5]+.10*tear)+.12*tear*(h(vec2(floor(v.y*9.),f))-.5)); u.y=fract(u.y+.03*uF[5]*step(.97,h(vec2(floor(uT*3.),4.)))); c=P(u)*.82+P(fract(u-vec2(.022,0.)))*.26; float s=h(floor(px/U)+f*vec2(13.,7.)); c=mix(c,vec3(s),min(.9,(.13+.30*tear)*uF[4])); c*=1.-uF[0]*.15*(1.-sin(v.y*LN*6.2832)); }
  if(uScreen>2) c=max(mix(vec3(lum(c)),c,uF[2]),0.); // the same controls for the screens that have none built in
  if(uScreen==3||uScreen==4){ c*=1.-uF[0]*.3*(1.-sin(px.y/U*1.5708)); } else if(uScreen!=1) c+=soft(u,12.*U)*.4*uF[3];
  if(uScreen!=2&&uScreen!=5) c+=(h(floor(px/U)+floor(uT*24.)*vec2(13.,7.))-.5)*.3*uF[4];
  c*=in_*(1.-.35*dot(d*.72,d*.72)*.6*uF[1]);
  o=vec4(clamp(c,0.,1.),1.); }`;

const ECHO = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS; uniform float uRot,uId,uFlip;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){ vec2 u=v; if(uFlip>.5) u.x=1.-u.x; vec2 g=floor(v*vec2(10.,7.)); if(h(g+uId)<uRot) u+=(vec2(h(g+uId+1.),h(g+uId+2.))-.5)*.5; vec3 c=textureLod(uS,clamp(u,.002,.998),0.).rgb; if(h(vec2(uId,5.))<uRot) c=c.r>.5?vec3(.02,0.,0.):vec3(.882,.024,0.); o=vec4(c,1.); }`;

// ---------- shadows ----------
// The picture is cut from its ground (whatever colour most of the border has), turned into a distance field, and drawn again from bricks.
// Two fields can be mixed, so any silhouette melts into any other.
const VG = `#version 300 es
in vec2 p; uniform vec4 uRect; uniform sampler2D uS; out vec2 v; flat out vec3 g; void main(){ v=p; gl_Position=vec4(p*2.-1.,0.,1.); vec3 c[14]; float best=-1.;
  for(int i=0;i<14;i++){ float f=float(i); vec2 q=i<4?vec2(.1+.266*f,.04):i<8?vec2(.1+.266*(f-4.),.96):i<11?vec2(.03,.25+.25*(f-8.)):vec2(.97,.25+.25*(f-11.)); c[i]=textureLod(uS,q,4.).rgb; }
  g=c[0]; for(int i=0;i<14;i++){ float n=0.; for(int j=0;j<14;j++){ vec3 d=abs(c[i]-c[j]); n+=1.-smoothstep(.08,.2,max(d.r,max(d.g,d.b))); } if(n>best){best=n;g=c[i];} } }`;
const SEEDF = `#version 300 es
precision highp float; in vec2 v; flat in vec3 g; out vec4 o; uniform sampler2D uS; uniform float uCarve; const vec3 L=vec3(.33); void main(){ vec3 c=textureLod(uS,v,1.6).rgb,d=abs(c-g); bool cut=false; if(uCarve>0.){ float e=0.,n=0.; for(int i=0;i<24;i++){ float a=float(i)*.5236,k=i<12?.05:.09; vec3 x=textureLod(uS,v+vec2(cos(a),sin(a)*1.78)*k,4.).rgb; if(dot(x,L)>.25){ e+=dot(x,L); n+=1.; } } cut=n>20.&&abs(e/n-dot(textureLod(uS,v,3.).rgb,L))>uCarve; } bool f=!cut&&max(d.r,max(d.g,d.b))>mix(.17,.36,g.r); vec2 q=gl_FragCoord.xy; o=f?vec4(q,vec2(-4e3)):vec4(vec2(-4e3),q); }`;
const FLOOD = `#version 300 es
precision highp float; uniform sampler2D uS; uniform float uStep; uniform vec2 uSize; out vec4 o; void main(){ vec2 q=gl_FragCoord.xy; float a=1e9,b=1e9; o=vec4(-4e3);
  for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 u=q+vec2(x,y)*uStep; if(u.x<0.||u.y<0.||u.x>uSize.x||u.y>uSize.y) continue; vec4 k=texelFetch(uS,ivec2(u),0); float d=distance(k.xy,q),e=distance(k.zw,q); if(d<a){a=d;o.xy=k.xy;} if(e<b){b=e;o.zw=k.zw;} }
  if(uStep<1.5) o=vec4((min(b,uSize.y)-min(a,uSize.y))/uSize.y); }`; // the last step leaves the distance itself: over 0 inside, in picture heights
const BRICK = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uC,uH,uT; uniform vec4 uView; uniform float uAsp,uMixS,uZoom,uSeed,uHit,uDrive,uBlack,uResY,uBase,uFree,uTick,uFlip,uSeed2; uniform int uKind,uPal,uStrobe;
const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.949,.929,.89),INK=vec3(.02,0.,0.);
float h(vec2 p,float s){ uvec3 x=uvec3(ivec3(p+512.,s*7.+3.)); x=x*1664525u+1013904223u; x.x+=x.y*x.z; x.y+=x.z*x.x; x.z+=x.x*x.y; x^=x>>16u; x.x+=x.y*x.z; return float(x.x&0xffffffu)/16777216.; }
float S(vec2 q){ vec2 u=q/uZoom/vec2(uAsp,1.)+.5; return mix(textureLod(uH,u,0.).r,textureLod(uC,u,0.).r,uMixS)*uZoom; }
float brick(float k,vec2 u,float px){ u=clamp(u,.01,.99); return textureLod(uT,(vec2(mod(k,8.),floor(k/8.))+vec2(u.x,1.-u.y))/vec2(8.,6.),clamp(log2(144./px),0.,4.)).r; }
void main(){
  vec2 q=(uView.xy+v*uView.zw-.5)*vec2(uAsp,1.); float turn=uFlip>.5?-1.:1.,d=S(q)*turn,a=0.,s=uBase,full=0.; bool lone=uKind==2||uKind>6&&uKind<10; bool in_=d>0.,plate=false;
  vec3 G=INK,W=RED*.42,M=BONE,K=INK; if(uPal==1){G=RED;W=RED*.72;} else if(uPal==2){G=BONE;W=BONE*.84;M=RED;} else if(uPal==3){G=BONE;W=BONE*.84;M=INK;K=BONE;} else if(uPal==4){G=RED;W=RED*.72;M=INK;K=RED;} else if(uPal==5) W=vec3(.13);
  if(uKind==6){ a=in_?1.:0.; }
  else if(uKind==5){ float b=fract(abs(d)*9.-uDrive); a=in_?step(b,.80):smoothstep(.62,.64,b); if(!in_) W=mix(G,M,.9*exp(-abs(d)*2.2)); }
  else if(uKind==10){ // solid circles: fat in the middle of the shape, thin at its edge, swelling in waves that leave the centre on the kick. The grid jumps size every bar
    float g=uBase*(uSeed2<.34?.13:uSeed2<.75?.18:.26); vec2 b=floor(q/vec2(g,g*.866)); in_=false; plate=false;
    for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 i=b+vec2(x,y),m=(i+vec2(.5+.5*mod(i.y,2.),.5))*vec2(g,g*.866); float e=S(m); if(e<=0.) continue;
      float R=g*(.26+.28*smoothstep(0.,.05,e))*(.82+.34*sin(length(m)*16.-uDrive*14.)+.35*uHit); if(length(q-m)<R) in_=true; }
    a=in_?1.:0.; }
  else for(int l=0;l<5;l++){
    vec2 c=vec2(s*16./9.,s),id=floor(q/c),m=(id+.5)*c; float e=S(m)*turn,f=float(l),keep=uKind==7?(l==0?.9:l==1?.5:l==2?.15:0.):lone?(l==0?.7:l==1?.45:l==2?.2:0.):l==0?.8:l==1?.55:l==2?.35:.1;
    if(l==4||(abs(e)>(lone&&l==3?.2:.5)*length(c)&&h(id,uSeed+f*31.)>keep)){
      in_=e>0.; vec2 u=fract(q/c); float r=h(id,uSeed+f*31.+11.),px=s*uResY; bool own=in_==(uFree>.5); float w=floor(r*10.)+(own?10.:0.);
      if(uKind==4){ vec2 z=(u-.5)*vec2(16./9.,1.)*1.04; a=smoothstep(-.01,.01,S(z*uZoom)); }
      else { if(in_&&uKind==2) w=20.+floor(r*4.); if(in_&&uKind==3||!in_&&uKind==3) w=24.+floor(r*4.); if(uKind==7){ float k=h(id,uSeed+77.); w=32.+floor(15.99*clamp(e*5.+.28+(h(id,floor(uTick*(.25+k*k*2.))+f)-.5)*.9,0.,1.)); }
        if(uKind>7){ w=(uKind==8?30.:28.)+floor(r*2.); vec2 z=vec2(fract(u.x*2.)-.5,(u.y-.5)*1.125); float side=floor(u.x*2.);
          if(uKind==8){ float t=uDrive*(r<.5?2.4:-2.4)+r*6.; z=mat2(cos(t),sin(t),-sin(t),cos(t))*z; } // wheels spin with the drive
          else { float k=h(id,floor(uTick*.25)+5.)<.12?r*40.:floor(uTick*.25)*2.4; z-=vec2(cos(k),sin(k))*.13*(1.-smoothstep(.05,.45,length(z))); } // all eyes jump to the same spot, a few look elsewhere
          u=vec2((z.x+.5+side)*.5,z.y/1.125+.5); }
        a=brick(w,u,px); if(lone) full=a; if(in_&&uKind==3) a=1.-a; }
      float ex=l<2?1.:l==2?.8:l==3?.5:.28,bs=l<2?0.:l==2?.12:l==3?.45:.8; a=pow(a,ex); if(in_) a=max(a,lone?0.:bs); else if(lone) a=0.;
      plate=in_&&!lone&&uKind!=4&&h(id,uSeed+f*31.+23.)<.10+(l<3?.5*uHit:0.); break; }
    s*=.5; }
  vec3 c=in_?(plate?mix(M,K,a):mix(K,M,a)):mix(G,W,a);
  if(lone){ float on=in_?smoothstep(.10,.30,full):0.; c=mix(G,uKind==7?M:M.r<.1?INK+.11*full*full:M*(.30+.75*full),on); a=on; in_=on>.5; } // these are the picture themselves, everything between them is empty
  if(uStrobe==1) c=vec3(1.-dot(c,vec3(.33))); else if(uStrobe==2) c=in_?mix(INK,RED,a):INK; else if(uStrobe==3) c=in_?mix(RED,INK,a):RED;
  o=vec4(c*(1.-clamp(uBlack,0.,1.)),1.); }`;

// ---------- engine ----------
export class Engine {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('This browser has no WebGL2.');
    this.canvas = canvas; this.scenes = []; this.cuts = []; this.lastT = -1;
    this.set = { motion: 1, strobe: .8, boxes: 1, edge: 1, grain: .55, bloom: 1, logo: 1, words: 1, solid: 1, him: 1, vocal: 1, ai: .7, look: -1, screen: 5, glass: GLASS0.map(q => [...q]) };
    const prog = (v, f) => {
      const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const S = gl.createShader(t); gl.shaderSource(S, s); gl.compileShader(S); if (!gl.getShaderParameter(S, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(S)); gl.attachShader(P, S); }
      gl.bindAttribLocation(P, 0, 'p'); gl.linkProgram(P); const u = {};
      for (let i = 0; i < gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(P, i).name; u[n] = gl.getUniformLocation(P, n); } return { P, u };
    };
    this.prog = prog; this.pS = prog(VS, SCENE); this.pP = prog(VS, POST); this.pL = prog(LV, LF); this.pE = prog(VS, ECHO); this.pM = prog(VS, MASK); this.pG = prog(VG, SEEDF); this.pJ = prog(VS, FLOOD); this.pB = prog(VS, BRICK); this.tiles = null;
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.lines = gl.createBuffer(); gl.enableVertexAttribArray(0);
    this.feed = { tex: this.texture(), takes: [] }; gl.bindTexture(gl.TEXTURE_2D, this.feed.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.brain = null; this.logo = this.texture(); gl.bindTexture(gl.TEXTURE_2D, this.logo); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); this.mask = [0, 1].map(() => this.target(320, 180, half ? gl.RGBA16F : gl.RGBA8, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE)); this.win = [];
    this.tiny = this.target(TW, TH); this.resize(canvas.width, canvas.height);
  }
  texture() { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  target(w, h, form = this.gl.RGBA, type = this.gl.UNSIGNED_BYTE) { const gl = this.gl, t = this.texture(); gl.texImage2D(gl.TEXTURE_2D, 0, form, w, h, 0, gl.RGBA, type, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  resize(w, h) { const gl = this.gl; for (const b of Object.values(this.sh || {})) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } this.sh = null; this.shOf = -2; this.probe = null; this.win = []; this.canvas.width = w; this.canvas.height = h; for (const b of this.fb || []) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } this.fb = [this.target(w, h), this.target(w, h)]; for (const b of this.fb) { gl.bindTexture(gl.TEXTURE_2D, b.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } gl.deleteTexture(this.self || null); this.self = this.texture(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null); /* RGB like the canvas: an RGBA copy of it is refused */ this.lastT = -1; }
  upload(tex, src) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
  // scene: {name, src: img|video, cols, rows, frames, e:[levels], gain}, or a morph {name, src: poster, pack: [jpeg blobs]}
  add(s) {
    if (s.pack) { s.tex2 = this.texture(); s.bmp = new Map(); s.busy = new Map(); }
    s.cols ||= 1; s.rows ||= 1; s.frames ||= 1; s.gain ||= 1; s.tex = this.texture();
    const w = (s.src.videoWidth || s.src.naturalWidth || s.src.width) / s.cols, h = (s.src.videoHeight || s.src.naturalHeight || s.src.height) / s.rows;
    s.aspect = w / h; this.upload(s.tex, s.src); this.scenes.push(s); return s;
  }
  remove(i) { const [s] = this.scenes.splice(i, 1); this.gl.deleteTexture(s.tex); if (s.pack) { this.gl.deleteTexture(s.tex2); s.bmp.forEach(b => b.close()); } }
  load(a, key, seed, shade) { this.a = a; this.key = key; this.cuts = !this.scenes.length ? [] : key === 'shuffle' ? shuffled(a, this.scenes, seed) : direct(a, this.scenes, key, seed); if (shade) reshade(this.cuts, seed); this.lastT = -1; }
  at(t) { let lo = 0, hi = this.cuts.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; this.cuts[m].t <= t ? lo = m : hi = m - 1; } return lo; }
  drive(t) { const D = this.a.drive, x = clamp(t * FPS, 0, D.length - 1.001), i = Math.floor(x); return D[i] + (D[i + 1] - D[i]) * (x - i); }
  playhead(s, c, t) { const a = this.drive(c.t), b = this.drive(c.t + c.len), m = this.set.motion, k = clamp((this.drive(t) - a) / (b - a || 1)), l = clamp((t - c.t) / c.len); const u = (l + (k - l) * Math.min(1, m)) * (s.curve ? s.curve.length - 1 : 1); if (!s.curve) return u * (s.pack.length - 1); const i = Math.min(s.curve.length - 2, Math.floor(u)); return s.curve[i] + (s.curve[i + 1] - s.curve[i]) * (u - i); }
  decode(s, i) { // each frame decoded once, off the main thread
    if (s.bmp.has(i)) return; let q = s.busy.get(i);
    if (!q) s.busy.set(i, q = createImageBitmap(s.pack[i]).then(b => { s.busy.delete(i); s.bmp.set(i, b); }, () => s.busy.delete(i)));
    return q;
  }
  // the playhead is known ahead of time, so the next half second is always decoded before it is needed
  prepare(t, ahead = .5) {
    const jobs = [], want = new Map();
    for (let x = t; x <= t + ahead + 1e-6; x += 1 / FPS) { const c = this.cuts[this.at(x)], s = c && this.scenes[c.s]; if (!s?.pack?.length) continue; const i = Math.floor(this.playhead(s, c, x)); if (!want.has(s)) want.set(s, new Set()); for (const j of [i, Math.min(i + 1, s.pack.length - 1)]) want.get(s).add(j); }
    for (const s of this.scenes) if (s.pack) { const w = want.get(s); for (const [i, b] of s.bmp) if (!w?.has(i)) { b.close(); s.bmp.delete(i); } if (w) for (const i of w) { const q = this.decode(s, i); if (q) jobs.push(q); } }
    const T = this.feed.takes, need = new Set(T.length ? [t, t + ahead].map(x => this.cuts[this.at(x)]).filter(c => c?.him).map(c => T[c.take % T.length]) : []);
    for (const k of T) if (need.has(k)) k.pack.forEach((_, i) => { const q = this.decode(k, i); if (q) jobs.push(q); }); else if (k.bmp.size) { k.bmp.forEach(b => b.close()); k.bmp.clear(); }
    return Promise.all(jobs);
  }
  show(s, i, tex) { if (s.bmp.has(i)) { if (tex === s.tex) s.at = i; this.upload(tex, s.bmp.get(i)); return true; } }
  draw(P, rect) { const gl = this.gl; gl.uniform4f(P.u.uRect, ...rect); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  frame(s, cut, t) { // clips are scrubbed by the beat: they lurch on the kick, crawl between
    if (s.frames < 2) return 0; const b = (t - cut.t) / this.a.p, k = Math.floor(b) + 1 - Math.pow(1 - (b - Math.floor(b)), 2.4);
    const n = Math.max(0, k * 5 + cut.seed), m = n % (2 * s.frames - 2); return Math.floor(m < s.frames ? m : 2 * s.frames - 2 - m);
  }
  render(t) {
    this.paint(t); const { a, set, gl } = this, W = this.canvas.width, H = this.canvas.height; if (!a || !this.cuts.length) return;
    const beat = (t - a.phase) / a.p + 1e-6; if (this.away?.a !== a || this.away.show !== SHOW) this.away = { a, show: SHOW, parts: plan(Math.floor((a.dur - a.phase) / a.p) - 8, a.blocks.filter(b => b.drop).map(b => Math.round((b.t - a.phase) / a.p)), SHOW) };
    let e = set.solid ? leave(beat, this.away.parts) : null; const f = Math.min(a.kick.length - 1, Math.floor(t * FPS));
    if (e?.form === SLABBED) { const t0 = a.phase + e.at * a.p, t1 = t0 + e.len * a.p; if (this.cuts.some(c => c.t < t1 && c.t + c.len > t0 && !this.scenes[c.s].shade)) e.form = DIVE; } // only a clean silhouette can be cut out
    if (e) (this.solid ||= new Solid(gl, this.prog)).draw(e, { beat, drive: this.drive(t), kick: a.kick[f], asp: W / H, W, H, motion: set.motion, tiles: this.tiles, field: () => this.shT === t ? this.sh.now.t : this.flood(this.clean.src, this.clean.carve, 'cut') });
    this.finish(t); if (this.stage) this.panels(beat);
  }
  // The word being sung right now. Up on the consonant, gone when the next one comes or its breath runs out.
  sung(t) {
    const { a, vox } = this; if (!this.set.vocal || !vox || vox.a !== a) return null; const k = t - vox.shift + .008, i = vox.list.findLastIndex(q => q[0] <= k); if (i < 0) return null;
    const [at, w, phrase, solo] = vox.list[i], age = k - at, end = vox.list[i + 1]?.[0] ?? 1e9; return age < Math.min(.36, end - at) ? { w, age, phrase, solo } : null;
  }
  // list: [second, word]. A phrase starts after a breath, or when CLICK comes round again.
  speak(list, a, phase, tex) {
    let p = 0, n = 0; const l = list.map(([t, w], i) => { const q = list[i - 1]; if (!q || t - q[0] > 1.2 || w === 0 && q[1] !== 0) p++; return [t, w, p, false]; }); for (const q of l) q[3] = l.filter(x => x[2] === q[2]).length === 1;
    let d = (a.phase - phase) % a.p; if (d > a.p / 2) d -= a.p; if (d < -a.p / 2) d += a.p; this.vox = { a, list: l, tex, shift: Math.abs(d) < .09 ? d : 0 };
  }
  finish(t) {
    const { gl, a, set } = this, s = this.sung(t); if (!s && !set.screen) return; const W = this.canvas.width, H = this.canvas.height, P = this.pF ||= this.prog(VS, FINISH), u = P.u, F = (k, v) => gl.uniform1f(u[k], v);
    this.done ||= this.texture(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s ? this.vox.tex : this.logo); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.done);
    if (this.doneW !== W || this.doneH !== H) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, W, H, 0, gl.RGB, gl.UNSIGNED_BYTE, null); this.doneW = W; this.doneH = H; } gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P.P); gl.uniform1i(u.uS, 0); gl.uniform1i(u.uV, 1); gl.uniform2f(u.uRes, W, H); F('uT', t); F('uKick', a.kick[Math.min(a.kick.length - 1, Math.floor(t * FPS))] * set.motion); F('uBend', this.stage ? 0 : 1); gl.uniform1i(u.uScreen, set.screen); if (set.screen) gl.uniform1fv(u['uF[0]'], set.glass[set.screen]);
    gl.uniform1i(u.uStyle, s ? s.solo ? [4, 3][s.phrase % 2] : [1, 3, 2][s.phrase % 3] : 0); if (s) { F('uPunch', 1 + .24 * Math.exp(-s.age * 26)); gl.uniform2f(u.uCell, s.w, 0); } this.draw(P, [0, 0, 1, 1]);
  }
  // A real rig: only the screens light up, one picture runs behind all of them. In some loud bars they come on one after another.
  panels(beat) {
    const { gl } = this, L = this.stage, bar = Math.floor(beat / 4), run = L.length > 1 && roll(bar + 900, 7) === 0, on = run ? Math.floor(beat % 4 * 2) + 1 : 99, P = this.pW ||= this.prog(VS, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec4 uL[24]; uniform int uN; void main(){ for(int i=0;i<uN;i++){ vec2 q=(v-uL[i].xy)/uL[i].zw; if(q.x>=0.&&q.y>=0.&&q.x<1.&&q.y<1.) discard; } o=vec4(0.,0.,0.,1.); }`), lit = L.slice(0, 24).filter((_, i) => (bar % 2 ? L.length - 1 - i : i) < Math.max(on, 1));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(P.P); gl.uniform1i(P.u.uN, lit.length); gl.uniform4fv(P.u['uL[0]'], lit.flatMap(([x, y, w, h]) => [x, 1 - y - h, w, h])); this.draw(P, [0, 0, 1, 1]);
  }
  paint(t) {
    const { gl, a, set } = this; if (!a || !this.cuts.length) return;
    const W = this.canvas.width, H = this.canvas.height, asp = W / H, i = this.at(t), c = this.cuts[i], b = this.cuts[i - 1] || c, key = c.dir || this.key, d = DIRECTIONS[key];
    const f = Math.min(a.kick.length - 1, Math.floor(t * FPS)), lv = [.45, .75, 1][c.level], kick = a.kick[f] * lv * set.motion, s = this.scenes[c.s], sb = this.scenes[b.s];
    if (!s || !sb) return;
    const dt = this.lastT < 0 || t < this.lastT || t - this.lastT > .3 ? 0 : t - this.lastT; this.lastT = t;
    for (const x of new Set([s, sb])) if (x.src.tagName === 'VIDEO' && x.src.readyState > 1) { x.src.playbackRate = clamp(.35 + 2.6 * kick, .25, 4); this.upload(x.tex, x.src); }
    let fa = 0;
    if (s.pack?.length) { const h = this.playhead(s, c, t), n = Math.floor(h); if (this.show(s, n, s.tex) && this.show(s, Math.min(n + 1, s.pack.length - 1), s.tex2)) fa = h - n; }
    const into = t - c.t, join = c.join && sb.at >= sb.pack?.length - 4, meltLen = join ? a.p : Math.min(c.len * .5, a.p * 4) * c.melt; let look = set.look >= 0 ? set.look : c.look;
    // peek: in the last beat before a cut, blocks of the next picture break through
    // lead: a lopsided picture is left by riding its outline. The camera closes in on the edge for the last beat, crosses on the cut
    // at the same size, then backs out along the edge of the next one.
    const nx0 = this.cuts[i + 1], ride = !c.tile && set.ai && nx0 && !nx0.join && !nx0.melt && !nx0.drop && c.len > a.p * 1.9, togo = (c.t + c.len - t) / a.p;
    if (this.rideOf !== i) { this.rideOf = i; this.wayIn = this.wayOut && this.leftAt === i - 1 && into < .1 ? undefined : null; this.wayOut = null; }
    if (ride && togo < 1.25 && this.leftAt !== i) { this.leftAt = i; this.wayOut = this.outline(this.fb[0], false); }
    if (this.wayIn === undefined && into > .5 / 30) this.wayIn = this.outline(this.fb[0], true);
    let ridecam = null; const hops = (x, n) => { const k = Math.floor(clamp(x, 0, .9999) * n); return (Math.max(0, k - 1) + (k ? snap((x * n - k) * a.p / 4) : 0)) / (n - 1); }, at = (w, x) => { const p = clamp(x) * (w.length - 1), k = Math.min(Math.floor(p), w.length - 2), f = p - k; return [w[k][0] + (w[k + 1][0] - w[k][0]) * f, w[k][1] + (w[k + 1][1] - w[k][1]) * f]; };
    const lens = (w, x, z) => { const [px, py] = at(w, x), q = 1 / z, m = (1 - q) / 2; return [clamp(px - q / 2, 0, 2 * m), clamp(py - q / 2, 0, 2 * m), q, q]; };
    if (this.wayOut && this.leftAt === i && togo < 1.25) { const x = hops(1 - togo / 1.25, 5); ridecam = lens(this.wayOut, x, 3.6 ** Math.min(1, x * 1.35)); }
    else if (this.wayIn && into < a.p) { const x = hops(into / a.p, 4); ridecam = lens(this.wayIn, x, 3.6 ** (1 - x)); }
    const look4 = !ridecam && !c.tile && set.ai && !this.wayOut ? this.gaze(i, c, into / a.p, ride) : null; if (look4) ridecam = look4.view;
    const nx = this.cuts[i + 1], sn = nx && !this.wayOut && !nx.flow && !c.flow ? this.scenes[nx.s] : null, left = c.t + c.len - t, tick = Math.floor((t - a.phase) / a.p * 4 + 1e-6), peek = set.ai && !c.tile && sn && left < a.p && into > c.len * .6 && !(meltLen && into < meltLen) ? (1 - left / a.p) * .34 * set.ai : 0, B = peek ? sn : sb, bc = peek ? nx : b;
    this.brickNow = 0; const bt = (t - a.phase) / a.p + 1e-6, can = this.tiles && gl.getExtension('EXT_color_buffer_float'), T = !can ? 0 : c.tile || (s.shade && !c.him && !a.blocks.some(x => x.drop && Math.abs(t - x.t) < 4 * a.p) ? slip(bt, c.level) : 0);
    // pass 1: warped scene + feedback
    const [dst, prev] = this.fb; this.fb.reverse();
    let P = this.pS, u = P.u; gl.useProgram(P.P); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, W, H);
    [[s.tex, u.uA], [B.tex, u.uB], [prev.t, u.uPrev], [s.tex2 || s.tex, u.uA2]].forEach(([x, l], n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, n); });
    gl.uniform4f(u.uGA, s.cols, s.rows, this.frame(s, c, t), 0); gl.uniform4f(u.uGB, B.cols, B.rows, this.frame(B, bc, Math.max(t, bc.t)), 0);
    gl.uniform3f(u.uIA, s.aspect, this.fit(s, i, asp), s.ink ? -1 : s.red ? -2 : s.gain); gl.uniform3f(u.uIB, B.aspect, this.fit(B, peek ? i + 1 : Math.max(0, i - 1), asp), B.ink ? -1 : B.red ? -2 : B.gain);
    const F = (k, v) => gl.uniform1f(u[k], v);
    const trLen = Math.min(c.len * .6, a.p * [2, 1.25, .75][c.level]), tr = set.ai && !peek && !this.wayIn && this.wayIn !== undefined && c.tr && into < trLen ? c.tr : 0;
    gl.uniform1i(u.uTr, tr); F('uTrP', clamp(into / trLen)); F('uDt', dt * 60); F('uJoin', join ? 1 : 0);
    F('uFa', fa);
    // his footage is scrubbed by the same drive as the morphs, back and forth, so he hits with the kick
    const fd = this.feed, D = this.drive(t), cam = fd.cam && fd.cam.readyState > 1, tk = fd.takes.length ? fd.takes[c.take % fd.takes.length] : null, him = set.him && c.him && (cam || tk), rawFeed = cam || tk?.raw, dropNext = a.blocks.find(x => x.t > t)?.drop, run = set.ai && (dropNext || !c.flow) ? runaway(a, t) : { g: 0, id: 0 };
    if (him) { if (cam) this.upload(fd.tex, fd.cam); else { const n = tk.pack.length, m = 2 * n - 2, k = Math.floor((D - this.drive(c.t)) * (tk.raw ? .3 : .22) + c.seed) % m; gl.activeTexture(gl.TEXTURE5); this.show(tk, k < n ? k : m - k, fd.tex); } }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, fd.tex); gl.uniform1i(u.uFeed, 4); F('uFeedA', him ? 1 : 0); F('uFeedMode', rawFeed ? 2 : 1); F('uStage', c.stage || 0);
    F('uCopies', c.stage === 4 && !run.g ? Math.min(8, 2 ** Math.floor(into / a.p)) : 1); // he doubles every beat
    const hear = this.hear(t), on = Math.floor((beat0(a, t)) / 8) % 2; gl.uniform1fv(u['uSp[0]'] ?? u.uSp, hear); F('uSpA', set.ai && !T ? (on ? .34 : .10) * (.35 + .65 * a.kick[f]) * set.motion * lv : 0);
    F('uTrip', c.trip || 0); F('uTripB', bc.trip || 0); F('uPeek', peek); F('uTick', tick % 997); F('uDrive', D * .1); F('uInkLook', look === 1 || (look >= 5 && !(him && rawFeed)) ? 1 : 0); F('uAsp', asp); F('uT', t); F('uKick', kick); F('uBass', a.low[f]); F('uMid', a.mid[f] * set.motion); F('uMix', meltLen ? clamp(into / meltLen) : 1);
    F('uPush', 0); F('uPushB', 0); // no slow push: gaze() moves the camera, in jumps F('uWarp', (c.flow ? .45 : d.warp) * set.motion); F('uSeed', c.seed); F('uRipple', c.level === 2 ? 1 : .3);
    F('uFb', dt && !T && (into > .02 || c.flow) ? Math.pow(c.flow ? .93 : [.93, .8, .7][c.level], dt * 60) * (s.ink && look !== 5 ? .9 : look === 1 || look === 5 ? 0 : 1) : 0);
    this.draw(P, [0, 0, 1, 1]);
    gl.bindTexture(gl.TEXTURE_2D, dst.t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dst.t); gl.generateMipmap(gl.TEXTURE_2D); this.track(dst, this.mask[0], dt ? 1 - Math.exp(-dt * 8) : 1, dt ? 1 - Math.exp(-dt * 3) : 1); this.mask.reverse();
    this.clean = { src: dst, carve: s.carve || 0 }; if (T) { this.shadow(t, i, c, dst, T, s.carve || 0); if (nx && left < a.p) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.self); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); } return; }
    // pass 2: look
    P = this.pP; u = P.u; gl.useProgram(P.P); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dst.t); gl.uniform1i(u.uS, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.logo); gl.uniform1i(u.uLogo, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.mask[1].t); gl.uniform1i(u.uM, 2);
    const beat = (t - a.phase) / a.p, bf = beat - Math.floor(beat), bar = ((Math.floor(beat) % 4) + 4) % 4, F2 = (k, v) => gl.uniform1f(u[k], v);
    const nb = a.blocks.find(x => x.drop && t > x.t - 4 * a.p && t < x.t + 4 * a.p), bursts = nb && set.strobe > .5, drops = a.blocks.filter(x => x.drop), nth = drops.indexOf(nb), doom = nb && t < nb.t ? 1 + (nth === drops.length - 1 ? 2 : nth % 2) : 0, sung = this.sung(t), crest = set.logo && !doom && !sung ? mark(beat) : 0, said = set.words && this.words && !crest && !sung ? whisper(beat, this.words.list, c.level, doom, this.words.signs, this.words.doubts) : null, burst = set.strobe > .5 && !said?.loud && !sung ? strobe(beat, bursts, c.level) : 0;
    const herd = set.ai && !bursts && !run.g ? pack(s.file || '', (t - c.t) / a.p + 1e-6, c.len / a.p, c.join) : -1, ev = herd >= 0 ? { kind: 12, p: herd, seed: c.seed, act: 0, flip: 0 } : temper(beat + 1e-6, c.level, set.ai && !bursts && !run.g ? Math.min(1, d.wild * (.3 + set.ai)) : 0, c, s.own); if (this.whole && ev.kind === 4) ev.kind = 2; const flip = ev.flip && set.strobe > .1 && bf * a.p * 60 < ev.frames ? ev.flip : 0;
    const split = set.look < 0 && !flip && !run.g ? c.split || 0 : 0, da = this.drive(c.t), sweep = -.02 + 1.04 * clamp((D - da) / (this.drive(c.t + c.len) - da || 1));
    if (flip === 1) { ev.kind = 1; ev.p = .5; } else if (flip && flip < 12) look = flip === look ? TOPO : flip;
    if (said?.shades) look = 6;
    const post = (rect, src, lk, inset) => { gl.useProgram(P.P); gl.uniform4f(u.uSrc, ...src); gl.uniform1i(u.uLook, lk); F2('uInset', inset); this.draw(P, rect); };
    gl.uniform1i(u.uLook2, c.look2 || 0); gl.uniform1i(u.uFx, c.fx || 0); gl.uniform1i(u.uSplit, split); F2('uSx', sweep); F2('uOwn', s.print ? key === 'toner' ? 2 : 3 : s.own ? 1 : 0); F2('uCt', (beat % 4) / 1.5); F2('uCs', Math.floor(beat / 4) * .381 % 1);
    gl.uniform1i(u.uEv, ev.kind); const aim = ev.kind > 5 ? ev.seed : this.aimKey; if (this.aimKey !== aim) { this.aimKey = aim; this.aimAt = this.busiest(dst); } gl.uniform2f(u.uAim, ...(this.aimAt || [.5, .5])); F2('uEvP', ev.p); F2('uEvS', ev.seed); F2('uAct', c.flow ? 0 : ev.act);
    // Strobe. Every beat of a drop gets one negative flip (2.6 a second here). 8th-note bursts (5 a second) run around every drop
    // and in short runs between them, see strobe(), and only with Strobe above half: that rate can trigger photosensitive seizures, so it stays a choice.
    const flash = c.level === 2 && bar === 0 ? Math.pow(1 - bf, 5) * set.strobe * .6 : 0, drop = c.drop ? Math.pow(clamp(1 - into / (a.p * 4)), 2) : 0;
    gl.uniform2f(u.uRes, W, H); F2('uAsp', asp); F2('uT', t); F2('uKick', kick); F2('uEdge', flip || look === POSTER ? 0 : ridecam ? 1.6 : set.edge); F2('uGrain', set.grain * (flip === 12 ? 5 : 1)); F2('uSeed', c.seed); F2('uDuo', .45);
    F2('uFlash', said?.loud ? 0 : flash + drop * set.strobe * 1.5); F2('uLogoA', crest ? 1 : 0); gl.uniform1i(u.uLogoK, crest - 1); gl.uniform1i(u.uWordK, said ? said.kind : 0); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.words?.tex || this.logo); gl.uniform1i(u.uWords, 3); gl.activeTexture(gl.TEXTURE0); if (said) gl.uniform4f(u.uWord, said.cell % 8, said.cell >> 3, 8, this.words.rows);
    F2('uInk', s.ink ? 1 : 0); F2('uTick', tick % 997); F2('uBloom', set.bloom); F2('uInv', set.strobe > .1 && (c.flow ? bar === 3 : bar % 2) ? 1 : 0); F2('uWhite', burst); F2('uBlack', clamp(1 - t / 1.2) + clamp(1 - (a.dur - t) / 2));
    gl.viewport(0, 0, W, H); post([0, 0, 1, 1], ridecam || [0, 0, 1, 1], look, 0);
    if (look4?.next && set.boxes && !said && !crest) { // the lock: a box on where it goes next, a sixteenth before it goes
      const [vx, vy, vw, vh] = look4.at, [nx, ny, nw, nh] = look4.next, x0 = (nx - vx) / vw, y0 = (ny - vy) / vh, x1 = x0 + nw / vw, y1 = y0 + nh / vh, X = (x0 + x1) / 2, Y = (y0 + y1) / 2, q = (x1 - x0) * .16, L = [], D = [];
      for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) this.stroke(L, x, y, x + sx * q, y, 2.4), this.stroke(L, x, y, x, y + sy * q, 2.4);
      this.stroke(D, X, 0, X, y0, .8); this.stroke(D, X, y1, X, 1, .8); this.stroke(D, 0, Y, x0, Y, .8); this.stroke(D, x1, Y, 1, Y, .8); const pale = look === 6 || look === 8; this.ink(D, pale ? [.88, .024, 0, 1] : [.95, .93, .89, 1]); this.ink(L, pale ? [.88, .024, 0, 1] : [.95, .93, .89, 1]); }
    if (set.boxes && c.boxes && !ridecam && !run.g && !crest && !said) {
      const n = Math.floor(beat / 4), g = rng(n * 607 + 5 + SHOW * 17); g(); const kind = can && g() < .65 ? KINDS[Math.floor(g() * KINDS.length)] : 0; // the scanner sees shadows
      this.scan(c, look, !kind ? post : (rect, src, lk, inset) => { if (inset !== 1 || lk === 14) return post(rect, src, lk, inset); this.shadow(t, i, c, dst, kind, s.carve || 0, rect, src); gl.useProgram(this.pP.P); [dst.t, this.logo, this.mask[1].t, this.words?.tex || this.logo].forEach((x, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0); }, dst, beat, asp, dt); }
    if (set.boxes && a.L && !ridecam && !run.g && !crest && !said) { this.scopes(a, t, beat, look, asp, dst, post); this.gauges(a, t, beat, look, asp, dst, c.level, T || look === POSTER); }
    if (run.g && !said?.loud) this.spawn(run, look, asp, kick);
    if (run.g || nx && left < a.p) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.self); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); } // the machine keeps a copy of its own screen
  }
  // kind: 1 words, 2 pills, 3 node graphs, 4 copies of itself, 5 rings of its own outline, 6 bare silhouette, 7 broken text, 8 his wheel, 9 the eyeball, 10 solid circles
  fields() { const { gl } = this, asp = this.canvas.width / this.canvas.height; if (!this.sh) { const w = asp > 1 ? 512 : Math.round(512 * asp), h = asp > 1 ? Math.round(512 / asp) : 512; this.sh = Object.fromEntries(['x', 'y', 'now', 'was', 'cut'].map(k => [k, this.target(w, h, gl.RGBA16F, gl.HALF_FLOAT)])); } return this.sh; }
  flood(src, carve, into) { // silhouette of a picture as a distance field
    const { gl } = this, S = this.fields(), { w, h } = S.x; let x = S.x, y = S.y;
    const to = (P, x, y) => { gl.useProgram(P.P); gl.bindFramebuffer(gl.FRAMEBUFFER, y.f); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(P.u.uS, 0); };
    to(this.pG, src, x); gl.uniform1f(this.pG.u.uCarve, carve); this.draw(this.pG, [0, 0, 1, 1]);
    for (let k = 256; k >= 1; k >>= 1) { const last = k === 1; to(this.pJ, x, last ? S[into] : y); gl.uniform1f(this.pJ.u.uStep, k); gl.uniform2f(this.pJ.u.uSize, w, h); this.draw(this.pJ, [0, 0, 1, 1]); [x, y] = [y, x]; }
    return S[into].t;
  }
  shadow(t, i, c, src, kind, carve, rect = [0, 0, 1, 1], view = rect) {
    const { gl, a, set } = this, W = this.canvas.width, H = this.canvas.height, asp = W / H, beat = (t - a.phase) / a.p + 1e-6, bf = beat - Math.floor(beat), f = Math.min(a.kick.length - 1, Math.floor(t * FPS)), hot = c.level === 2;
    const S = this.fields(), hit = set.words ? outburst(beat) : null; if (hit) kind = 1; if (this.whole && kind === 9) kind = 2; /* master view: pills, no eyeballs */ this.brickNow = kind; const again = this.shT === t && this.shOf === i; if (this.shOf !== i) { this.shMelt = this.shOf === i - 1 && !c.join && Math.abs(t - this.shT) < .2; [S.now, S.was] = [S.was, S.now]; this.shOf = i; } this.shT = t;
    if (!again) this.flood(src, carve, 'now');
    const P = this.pB, u = P.u, F = (k, v) => gl.uniform1f(u[k], v), m = clamp((t - c.t) / a.p / (c.drop ? .5 : 1.25)), nb = a.blocks.find(x => x.drop && t > x.t - 4 * a.p && t < x.t + 4 * a.p), only = set.look === 6 || set.look === 8 ? [5, 3] : set.look === 7 ? [1, 4] : hot ? [2, 1, 0, 4, 3, 1] : [0, 1, 4, 0, 2, 1], n = Math.floor(beat / (nb ? 8 : hot ? 2 : 4)) + Math.floor(c.seed);
    gl.useProgram(P.P); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); [[S.now.t, u.uC], [S.was.t, u.uH], [this.tiles, u.uT]].forEach(([x, l], n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, n); });
    F('uAsp', asp); F('uResY', H); F('uBase', (asp < 1 ? 1 / 12 : 1 / 8) * (hit ? hit.size : kind === 2 || kind > 6 ? 1.5 : 1)); F('uFlip', hit?.flip ? 1 : 0); F('uTick', Math.floor(beat * 4)); F('uSeed2', (Math.floor(beat / 4) + i) * .618 % 1); F('uMixS', this.shMelt ? m * m * (3 - 2 * m) : 1); F('uZoom', 1 + .08 * a.kick[f] * set.motion); F('uSeed', hit ? hit.seed : Math.floor(beat * (hot ? 2 : 1)) % 4096); F('uHit', Math.exp(-bf * 5) * (.4 + .3 * c.level)); F('uDrive', this.drive(t) * .35); F('uFree', hot ? 1 : 0); F('uBlack', clamp(1 - t / 1.2) + clamp(1 - (a.dur - t) / 2));
    gl.uniform1i(u.uKind, kind); gl.uniform1i(u.uPal, only[(n % only.length + only.length) % only.length]); gl.uniform1i(u.uStrobe, set.strobe > .5 && !((kind === 5 || kind === 10) && beat % 1 >= .5) ? strobe(beat, nb, c.level) : 0); gl.uniform4f(u.uView, ...view); this.draw(P, rect); gl.activeTexture(gl.TEXTURE0);
  }
  // Wide pictures in a tall or square frame are composed for it, never just cropped. A chain keeps one layout from start to end.
  fit(s, i, asp) {
    if (s.aspect < 1) return asp > 1 ? 1 : 0; if (asp > 1.3) return 0;
    while (i > 0 && this.cuts[i].join) i--; const c = this.cuts[i], r = rng(c.seed * 131 + i * 17 + 5); r(); const x = r();
    if (s.turn && asp < .9) return 2; if (s.tall) return asp < .9 ? 3 + s.tall : 0; if (c.flow) return x < .7 ? 3.62 : 13.7;
    return x < .4 ? 3.6 : x < .62 ? 13.62 : x < .82 ? 3.96 : 0;
  }
  // Level of 24 bands per channel, 35 Hz to 12 kHz, quick up and slow down.
  hear(t) {
    const { a } = this, out = this.ears ||= new Float32Array(48); if (!a.L) return out; const back = !(t - this.earT >= 0 && t - this.earT < .3) ? 0 : Math.exp(-(t - this.earT) * 9), i0 = clamp(Math.floor(t * a.rate) - 512, 0, a.L.length - 1024); this.earT = t;
    [a.L, a.R].forEach((ch, s) => { for (let k = 0; k < 24; k++) { const f = 35 * 343 ** (k / 23), c = 2 * Math.cos(2 * Math.PI * f / a.rate); let p = 0, q = 0; for (let j = 0; j < 1024; j++) { const v = ch[i0 + j] * (.5 - .5 * Math.cos(j * Math.PI / 512)) + c * p - q; q = p; p = v; }
      const db = 10 * Math.log10((p * p + q * q - c * p * q) / 65536 + 1e-12) + 3 * Math.log2(f / 35); out[s * 24 + k] = Math.max(clamp((db + 44) / 46), out[s * 24 + k] * back); } });
    return out;
  }
  // The raw sound as loose instruments, the way the scanner works: stereo map, spectrum, bars, one channel's waveform, a ring, both ears back to back, a stack of past spectra.
  // Bursts of one to five at uneven times. Each has its own size, spot and life, and every sixteenth it may jump, freeze, drop out, turn its gain up or go negative.
  gauges(a, t, beat, look, asp, dst, level, paper) { // paper: could be any color, so everything gets its own black
    const now = Math.floor(beat / 2), q = Math.floor(beat * 4), big = asp < .9 ? 1.7 : asp < 1.3 ? 1.3 : 1, pale = look === 6 || look === 8, R = (...s) => { const f = rng(s.reduce((h, v) => h * 131 + v, SHOW * 157 + 7) % 2147483647); f(); f(); return f; }, spots = [];
    for (const n of [now - 1, now]) {
      const s = R(n), mood = [.12, .8, .4, .95, 0, .6][Math.floor(R(n >> 2, 5)() * 6)] * [.75, 1, 1.15][level]; if (n < 0 || s() > mood) continue;
      const N = 1 + Math.floor(s() ** 1.6 * (3 + level));
      for (let i = 0; i < N; i++) {
        const r = R(n, i + 1), from = n * 8 + Math.floor(r() * 7), life = [1, 2, 2, 3, 5, 7, 9][Math.floor(r() * 7)], age = q - from; if (age < 0 || age >= life || from + life > n * 8 + 16) continue;
        const kind = Math.floor(r() * 7), home = r(), size = big * (.07 + .2 * r() ** 2), chrome = Math.floor(r() * 4), solid = r() < (pale ? .75 : .45) || paper, tie = r() < .4; let hop = 0, held = 0, loud = 1, neg = false, gone = false;
        for (let k = 1; k <= age; k++) { const g = R(n, i + 1, k + 40), e = g(); gone = neg = false; loud = 1; if (e < .24) hop = k; else if (e < .36) gone = true; else if (e < .5) loud = 2.6; else if (e < .6) neg = true; if (g() < .3) held ||= k; else held = 0; }
        if (gone) continue;
        const p = R(n, i + 1, hop + 90), strip = kind === 3 && home < .5, w = strip ? .35 + .6 * p() : size * [1, 1.9, 1.7, 2.4, 1, .62, 1.3][kind], h = Math.min(.8, strip ? .035 + .05 * p() : size * asp * [1, .55, .7, .22, 1, 1.7, 1][kind]), m = .02;
        let X, Y; if (home < .62) { X = p() < .5 ? m + .1 * p() ** 2 : 1 - m - w - .1 * p() ** 2; Y = p() < .5 ? m * asp + .12 * p() ** 2 : 1 - m * asp - h - .12 * p() ** 2; } else { X = m + (1 - 2 * m - w) * p(); Y = m + (1 - 2 * m - h) * p(); } X = clamp(X, m, 1 - m - w); Y = clamp(Y, m, 1 - m - h);
        const T = held ? a.phase + (from + held) * a.p / 4 : t, i0 = clamp(Math.floor(T * a.rate) - 1024, 0, a.L.length - 2048), at = (c, k) => c[i0 + k] || 0, back = [], main = [], dim = [], L = (x, y, x1, y1, to = main, k = 1.1) => this.stroke(to, X + w * x, Y + h * y, X + w * x1, Y + h * y1, k), plot = (P, k) => P.forEach((v, j) => j && L(...P[j - 1], ...v, main, k));
        const band = (M, ch = [a.L, a.R], ago = 0, len = 2048) => Array.from({ length: M }, (_, j) => { // one Goertzel bin per band, 35 Hz to 14 kHz, tilted so the highs count
          const c = 2 * Math.cos(2 * Math.PI * 35 * 400 ** (j / (M - 1)) / a.rate); let u = 0, v = 0; for (let k = 0; k < len; k++) { const z = ch.reduce((o, x) => o + at(x, k - ago), 0) / ch.length * (.5 - .5 * Math.cos(k * 2 * Math.PI / len)) + c * u - v; v = u; u = z; }
          return clamp((10 * Math.log10((u * u + v * v - c * u * v) / (len * len / 16) + 1e-12) + 26 * j / (M - 1) + 52) / 58 * (loud > 1 ? 1.35 : 1)); });
        if (solid || neg) back.push(X, Y, X + w, Y, X, Y + h, X, Y + h, X + w, Y, X + w, Y + h);
        if (chrome === 1) { L(0, 0, 1, 0, dim); L(1, 0, 1, 1, dim); L(1, 1, 0, 1, dim); L(0, 1, 0, 0, dim); } else if (chrome === 2) { const b = .012 / w, d = .012 * asp / h; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) L(x, y, x + (x ? -b : b), y, main, 1.6), L(x, y, x, y + (y ? -d : d), main, 1.6); } else if (chrome === 3) for (let j = 0; j <= 16; j++) L(j / 16, 0, j / 16, j % 4 ? .04 : .1, dim, .8);
        if (kind === 0) { L(0, 0, 1, 1, dim, .5); L(0, 1, 1, 0, dim, .5); plot(Array.from({ length: 340 }, (_, k) => { const l = at(a.L, k * 5), o = at(a.R, k * 5); return [clamp(.5 + (o - l) * .62 * loud, .01, .99), clamp(.5 + (l + o) * .24 * loud, .01, .99)]; }), .8); }
        else if (kind === 1) plot(band(56).map((v, j) => [j / 55, .03 + .94 * v]), 1.1);
        else if (kind === 2) band(36).forEach((v, j) => L((j + .5) / 36, .5 - v * .48, (j + .5) / 36, .5 + v * .48, main, 2.2));
        else if (kind === 3) { const c = i % 2 ? a.L : a.R, M = strip ? 420 : 160; L(0, .5, 1, .5, dim, .6); plot(Array.from({ length: M }, (_, k) => [k / (M - 1), clamp(.5 + .42 * loud * at(c, Math.floor(k * 1900 / M)), .01, .99)]), .9); }
        else if (kind === 4) { const b = band(48); b.forEach((v, j) => { const o = (j / 48 + hop * .13) * 2 * Math.PI, c = Math.cos(o) / 2, d = Math.sin(o) / 2, e = .42 + .58 * v; L(.5 + c * .4, .5 + d * .4, .5 + c * e, .5 + d * e, main, 1.4); }); L(.44, .5, .56, .5, dim, .8); L(.5, .44, .5, .56, dim, .8); }
        else if (kind === 5) { L(.5, 0, .5, 1, dim, .6); const l = band(34, [a.L]), o = band(34, [a.R]); l.forEach((v, j) => { const y = (j + .5) / 34; L(.5 - v * .49, y, .49, y, main, 1.6); L(.51, y, .5 + o[j] * .49, y, main, 1.6); }); }
        else for (let j = 0; j < 7; j++) plot(band(26, [a.L, a.R], j * 1100, 768).map((v, k) => [k / 25, clamp(j * .11 + .3 * v ** 1.5, 0, 1)]), j ? .8 : 1.5);
        const C = [X + w / 2, Y + h / 2]; if (tie) { // wired to the thing in the picture it is listening to, or to the instrument before it
          if (this.earAt?.n !== n) { const v = this.corner(this.thumb(dst), R(n, 77)); this.earAt = { n, at: [(v[0] + .5) / TW, (v[1] + .5) / TH] }; }
          const P = spots.length && home < .5 ? spots[spots.length - 1] : this.earAt.at, z = .008; this.stroke(dim, C[0] < P[0] ? X + w : X, C[1], P[0], P[1], .8); if (P === this.earAt.at) for (const [x, y, u, v] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) this.stroke(main, P[0] + x * z, P[1] + y * z * asp, P[0] + u * z, P[1] + v * z * asp, 1.2); }
        spots.push(C); const bone = [.95, .93, .89, 1], red = [.88, .024, 0, 1];
        this.ink(back, neg ? pale ? red : bone : [0, 0, 0, 1]); this.ink(dim, solid && !neg || !pale && look !== 1 ? [.62, .02, .01, 1] : pale ? red : bone); this.ink(main, neg ? [0, 0, 0, 1] : pale && !solid ? red : bone);
      }
    }
  }
  // The machine hears through the picture. Nothing is plotted: the picture's own pixels are the needle. A new way on every beat, and it cuts out like a lost signal.
  // 0 sliced into rows that the waveform throws sideways, left channel on the left, right on the right. 1 one line of pixels pulled out as far as each frequency is loud. 2 patches of the subject, one per frequency, flip into another medium when they sound
  scopes(a, t, beat, look, asp, dst, post) {
    const n = Math.floor(beat / 8), k = rng(n * 83 + 11 + SHOW * 211), off = (k(), Math.floor(k() * 9) / 2), len = [0, 1.5, 3, 0, 4, .75, 0][Math.floor(k() * 7)], x = beat - n * 8 - off; if (x < 0 || x > len || !len) { this.probe = null; return; }
    const hop = Math.floor(x), g = rng(n * 977 + hop * 61 + 5 + SHOW * 13), { gl } = this; g();
    if (this.probe?.id !== n * 9 + hop) { const v = this.thumb(dst), P = []; for (let i = 0; i < 26; i++) { let b = [-1]; for (let q = 0; q < 14; q++) { const X = 4 + Math.floor(g() * (TW - 8)), Y = 3 + Math.floor(g() * (TH - 6)), e = Math.abs(v(X + 1, Y) - v(X - 1, Y)) + Math.abs(v(X, Y + 1) - v(X, Y - 1)); if (e > b[0]) b = [e, X, Y]; } P.push([(b[1] + .5) / TW, (b[2] + .5) / TH]); }
      const p = this.region(v, g, 3); this.probe = { id: n * 9 + hop, mode: (n + hop + Math.floor(g() * 2)) % 3, at: [(p[0] + .5) / TW, (p[1] + .5) / TH], pts: P }; }
    gl.useProgram(this.pP.P); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dst.t);
    const { mode, at: [, Y], pts } = this.probe, i0 = Math.max(0, Math.min(a.L.length - 2048, Math.floor(t * a.rate) - 1024)), at = (c, i) => c[i0 + i] || 0;
    const bins = N => Array.from({ length: N }, (_, i) => { // one Goertzel bin per band, 35 Hz to 14 kHz, tilted so the highs count
      const f = 35 * Math.pow(400, i / (N - 1)), c = 2 * Math.cos(2 * Math.PI * f / a.rate); let p = 0, q = 0; for (let j = 0; j < 2048; j++) { const v = (at(a.L, j) + at(a.R, j)) * .5 * (.5 - .5 * Math.cos(j * Math.PI / 1024)) + c * p - q; q = p; p = v; }
      return clamp((10 * Math.log10((p * p + q * q - c * p * q) / 262144 + 1e-12) + 4 * Math.log2(f / 35) * .75 + 52) / 58) ** 1.6; });
    if (mode === 0) { const N = 90, h = 1 / N; for (let i = 0; i < N; i++) { const y = i * h, w = Math.exp(-(((y - Y) / .22) ** 2)); if (w < .05) continue; const l = at(a.L, i * 14) * .13 * w, q = at(a.R, i * 14) * .13 * w; post([0, y, .5, h], [clamp(l, -.5, .5), y, .5, h], look, 1); post([.5, y, .5, h], [.5 - q, y, .5, h], look, 1); } }
    else if (mode === 1) { const N = 80, b = bins(N), w = .5 / N, dn = Y > .5 ? -1 : 1; for (let i = 0; i < N; i++) { const h = b[i] * .62; if (h < .02) continue; for (const X of [.5 + i * w, .5 - (i + 1) * w]) post([X, dn > 0 ? Y : Y - h, w, h], [X, Y, w, .003], look, 1); } }
    else { const b = bins(pts.length), other = [TOPO, XRAY, 7, 5].filter(m => m !== look)[n % 3], z = asp < 1 ? 1.7 : 1; b.forEach((e, i) => { if (e < .34) return; const s = (.03 + .15 * (e - .34)) * z, D = [clamp(pts[i][0] - s / 2, 0, 1 - s), clamp(pts[i][1] - s * asp / 2, 0, 1 - s * asp), s, s * asp]; post(D, D, other, 1); }); }
  }
  // the part of the picture with most in it, z times closer; never the same one twice running
  region(v, r, z, avoid) {
    const w = Math.round(TW / z * .38), h = Math.round(TH / z * .38), I = new Float32Array((TW + 1) * (TH + 1)), id = (x, y) => y * (TW + 1) + x; let best = [-1, TW / 2, TH / 2];
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) I[id(x + 1, y + 1)] = Math.min(90, Math.abs(v(x + 1, y) - v(x - 1, y)) + Math.abs(v(x, y + 1) - v(x, y - 1))) + I[id(x, y + 1)] + I[id(x + 1, y)] - I[id(x, y)];
    for (let y = h; y < TH - h; y += 2) for (let x = w; x < TW - w; x += 2) { if (avoid && Math.hypot(x - avoid[0], y - avoid[1]) < 11) continue; const e = (I[id(x + w, y + h)] - I[id(x - w, y + h)] - I[id(x + w, y - h)] + I[id(x - w, y - h)]) * (.65 + .35 * r()); if (e > best[0]) best = [e, x, y]; }
    return best.slice(1);
  }
  // Runaway windows: each shows the machine's whole screen, other windows included, and spawns two more. Later generations are more corrupted.
  spawn({ g, id }, look, asp, kick) {
    const { gl } = this, P = this.pE, r = rng(id * 911 + 3), all = [], n = Math.ceil(g * 6 * this.set.ai), L = []; r();
    for (let i = 0; i < n; i++) {
      const up = all[(i - 1) >> 1], gen = Math.floor(Math.log2(i + 1)), a = r() * 6.28, d = .34 * .86 ** gen, w = .34 * .8 ** gen * (.8 + .4 * r()), x = up ? up.x + Math.cos(a) * d : .3 + .4 * r(), y = up ? up.y + Math.sin(a) * d * 1.2 : .35 + .3 * r();
      all.push({ x: x < .02 || x > .98 ? 1 - x : x, y: y < .02 || y > .98 ? 1 - y : y, w, gen, up, flip: r() < .4 });
    }
    gl.useProgram(P.P); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.self); gl.uniform1i(P.u.uS, 0);
    all.forEach((o, i) => { const w = o.w * (1 + .12 * kick); gl.uniform1f(P.u.uRot, Math.min(.5, o.gen * .09)); gl.uniform1f(P.u.uId, i + id * 60); gl.uniform1f(P.u.uFlip, o.flip ? 1 : 0); this.draw(P, [o.x - w / 2, o.y - w / 2, w, w]); const b = [o.x - w / 2, o.y - w / 2, w, w]; this.stroke(L, b[0], b[1], b[0] + w, b[1], 2); this.stroke(L, b[0] + w, b[1], b[0] + w, b[1] + w, 2); this.stroke(L, b[0] + w, b[1] + w, b[0], b[1] + w, 2); this.stroke(L, b[0], b[1] + w, b[0], b[1], 2); if (o.up) this.stroke(L, o.up.x, o.up.y, o.x, o.y, 1.5); });
    this.ink(L, look === 1 || look === 7 ? [.95, .93, .89, 1] : [.88, .02, 0, 1]);
  }
  stroke(L, x, y, X, Y, w) { const hw = 1 / this.canvas.width, hh = 1 / this.canvas.height, dx = (X - x) / hw, dy = (Y - y) / hh, l = Math.hypot(dx, dy) || 1, k = w * this.canvas.height / 2160 + .25, a = -dy / l * k * hw, b = dx / l * k * hh; L.push(x + a, y + b, x - a, y - b, X + a, Y + b, X + a, Y + b, x - a, y - b, X - a, Y - b); }
  ink(L, col) { if (!L.length) return; const { gl } = this; gl.useProgram(this.pL.P); gl.uniform4f(this.pL.u.uC, ...col); gl.bindBuffer(gl.ARRAY_BUFFER, this.lines); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.STREAM_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, L.length / 2); }
  track(src, to, r1, r2) { const { gl } = this, P = this.pM, u = P.u; gl.useProgram(P.P); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.mask[1].t); gl.uniform1i(u.uOld, 3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(u.uS, 0); gl.uniform1f(u.uAsp, src.w / src.h); gl.uniform1f(u.uLod, Math.log2(src.h / 135)); gl.uniform1f(u.uR1, r1); gl.uniform1f(u.uR2, r2); this.draw(P, [0, 0, 1, 1]); }
  thumb(dst) { const { gl } = this, px = new Uint8Array(TW * TH * 4); this.track(dst, this.tiny, 1, 1); gl.readPixels(0, 0, TW, TH, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(this.pP.P); return (x, y) => px[(clamp(y, 0, TH - 1) * TW + clamp(x, 0, TW - 1)) * 4 + 2]; }
  corner(v, r, avoid) { // the spot with most going on, away from the edges
    let best = [-1, 32, 18];
    for (let y = 5; y < TH - 5; y++) for (let x = 8; x < TW - 8; x++) { if (avoid && Math.hypot(x - avoid[0], y - avoid[1]) < 14) continue; const e = (Math.abs(v(x + 1, y) - v(x - 1, y)) + Math.abs(v(x, y + 1) - v(x, y - 1))) * (r ? .5 + r() : 1); if (e > best[0]) best = [e, x, y]; }
    return best.slice(1);
  }
  // A walk along the subject's edge, or null if the picture is close to mirror symmetric. inward: ends in the middle of the frame.
  // Where the machine looks. Dead still, then a jump to something it found, never a glide: closing in, hunting, comparing two spots, or a step closer on every beat.
  gaze(i, c, x, ride) {
    const { a } = this; if (this.eye?.i !== i || this.eye.show !== SHOW) this.eye = { i, show: SHOW, plan: saccades(c, c.len / a.p, ride), T: [] };
    const { plan, T } = this.eye; let k = -1; while (k + 1 < plan.length && plan[k + 1].at <= x) k++;
    const aim = n => { if (n < 0) return [0, 0, 1, 1]; if (T[n]) return T[n]; const { z, spot } = plan[n]; if (z === 1) return T[n] = [0, 0, 1, 1];
      let P = this.eye[spot]; if (!P) { const v = this.thumb(this.fb[0]); let d = 0, m = 0; for (let y = 2; y < TH - 2; y++) for (let q = 2; q < TW / 2; q++) { d += Math.abs(v(q, y) - v(TW - 1 - q, y)); m += v(q, y); }
        const even = d < m * .3, twin = even && spot % 2 && this.eye[spot - 1], p = this.region(v, rng(Math.floor(c.seed * 997) + spot * 31), z, this.eye.last); this.eye.last = p; P = this.eye[spot] = twin ? [1 - twin[0], twin[1]] : [even && plan[n].axis ? .5 : (p[0] + .5) / TW, (p[1] + .5) / TH]; } // a symmetric picture is entered on its axis, or looked at left then right
      const q = 1 / z; return T[n] = [clamp(P[0] - q / 2, 0, 1 - q), clamp(P[1] - q / 2, 0, 1 - q), q, q]; };
    const to = aim(k), from = aim(k - 1), e = k < 0 ? 1 : snap((x - plan[k].at) * a.p), view = to.map((v, j) => from[j] + (v - from[j]) * e), n = plan[k + 1], next = n && n.z > 1 && n.at - x < .25 ? aim(k + 1) : null;
    return { view: view[2] > .995 ? null : view, next, at: view };
  }
  outline(src, inward) {
    const v = this.thumb(src), P = []; let d = 0, m = 0;
    for (let y = 2; y < TH - 2; y++) for (let x = 2; x < TW - 2; x++) { const q = v(x, y); d += Math.abs(q - v(TW - 1 - x, y)); m += q; const e = Math.hypot(v(x + 1, y) - v(x - 1, y), v(x, y + 1) - v(x, y - 1)); if (x > 6 && y > 4 && x < TW - 7 && y < TH - 5) P.push([x, y, e]); }
    if (!inward && d < m * .22) return null; // symmetric pictures stay dead centre
    const top = Math.max(...P.map(p => p[2])), E = P.filter(p => p[2] > top * .35); if (E.length < 12) return null;
    let c = E.reduce((a, b) => a[2] > b[2] ? a : b), w = [c], dx = c[0] < TW / 2 ? 1 : -1, dy = 0;
    for (let k = 0; k < 14; k++) { // next edge point a short step ahead, keeping roughly the same heading
      let best = null, s = 1e9; for (const p of E) { const x = p[0] - c[0], y = p[1] - c[1], l = Math.hypot(x, y); if (l < 2.5 || l > 7) continue; const t = Math.abs(l - 4) - 5 * (x * dx + y * dy) / l - 2 * p[2] / top; if (t < s) { s = t; best = p; } }
      if (!best) break; const l = Math.hypot(best[0] - c[0], best[1] - c[1]); dx = dx * .5 + (best[0] - c[0]) / l * .5; dy = dy * .5 + (best[1] - c[1]) / l * .5; w.push(c = best); }
    w = w.map((p, k) => { const a = w[Math.max(0, k - 1)], b = w[Math.min(w.length - 1, k + 1)]; return [(a[0] + p[0] + b[0]) / 3 / TW + .5 / TW, (a[1] + p[1] + b[1]) / 3 / TH + .5 / TH]; });
    return inward ? [...w.slice(0, 8), [.5, .5]] : [[.5, .5], ...w];
  }
  busiest(dst) { const [x, y] = this.corner(this.thumb(dst)); return [(x + .5) / TW, (y + .5) / TH]; }
  // The machine does nothing, then pounces. Every hit locks on to real features of the picture; q counts sixteenths, so it moves faster than the beat.
  strike({ kind, len }, x, n, { look, post, dst, asp, big, line, box, main, dim }) {
    if (x < 0 || x > len) { if (this.act?.n === n && x > len) this.act = null; return; }
    if (this.act?.n !== n) this.act = { n, pts: [] };
    const q = Math.floor(x * 4), pts = this.act.pts, g = rng(n * 211 + 17), G = i => { const f = rng(n * 131 + i * 37 + 5); f(); return f; }, md = i => { const m = [TOPO, 3, DOTS, 7, XRAY, 5, 2][(i * 3 + n) % 7]; return m === look ? (look === 7 ? 3 : 7) : m; }; g();
    if (pts.length <= q) { const v = this.thumb(dst); while (pts.length <= q) { const p = this.corner(v, G(pts.length + 90), pts[pts.length - 1]); pts.push([(p[0] + .5) / TW, (p[1] + .5) / TH]); } }
    const rect = (P, w, h) => [clamp(P[0] - w / 2, 0, 1 - w), clamp(P[1] - h / 2, 0, 1 - h), w, h], part = x * 4 - q, [X, Y] = pts[q], cross = (P, z) => { line(P[0] - z, P[1], P[0] + z, P[1]); line(P[0], P[1] - z * asp, P[0], P[1] + z * asp); };
    if (kind === 'snap') { // one hit: a huge crop punches in off the beat, twice closer each sixteenth, gone
      const w = [.5, .92, .3, .7][(q + n) % 4], h = [.8, .34, .94, .5][(q + n) % 4], z = 2 ** (1 + q), D = rect([1 - X, Y], w, h); post(D, rect([X, Y], w / z, h / z), md(q), 1); box(D);
    } else if (kind === 'swarm') { // finds one, then two, then everything, each lock wired to the last
      const N = Math.min(16, Math.ceil(1.45 ** (q + 1))); for (let i = 0; i < N; i++) { const f = G(i), P = pts[Math.min(q, i % (q + 1))], s = big * (.03 + .13 * f() ** 2), at = [clamp(P[0] + (f() - .5) * .16 * i ** .5), clamp(P[1] + (f() - .5) * .26 * i ** .5)], D = rect(at, s, Math.min(.9, s * asp * (.4 + f()))); if (f() < .22 && i !== N - 1) continue; post(D, rect(P, D[2] / 3, D[3] / 3), md(i + q), 1); box(D, i % 3 ? dim : main); if (i) line(at[0], at[1], pts[(i - 1) % (q + 1)][0], pts[(i - 1) % (q + 1)][1], dim, .8); }
    } else if (kind === 'sweep') { // a beam that hesitates, overshoots and doubles back; behind it the picture is another medium
      const up = n % 2, at = i => i < 0 ? 0 : [.62, .31, .88, .12, .55, 1][Math.min(5, i)], i = Math.floor(x * 2), e = 1 - (1 - clamp((x * 2 - i) * 2.2)) ** 4, k = at(i - 1) + (at(i) - at(i - 1)) * e, w = .015 + .3 * (1 - e), D = up ? [0, 0, 1, Math.max(.004, k)] : [0, 0, Math.max(.004, k), 1]; post(D, D, md(i), 1);
      for (const o of [0, w * .3, w]) up ? line(0, clamp(k - o), 1, clamp(k - o), o ? dim : main, o ? .8 : 3) : line(clamp(k - o), 0, clamp(k - o), 1, o ? dim : main, o ? .8 : 3); for (const P of pts.slice(-5)) if (P[up] < k) cross(P, .012);
    } else if (kind === 'crawl') { // hops from feature to feature like an insect and leaves its trail behind
      for (let i = Math.max(1, q - 7); i <= q; i++) line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], i === q ? main : dim, i === q ? 1.6 : .8); const from = pts[Math.max(0, q - 1)], e = 1 - (1 - part) ** 5, P = [from[0] + (X - from[0]) * e, from[1] + (Y - from[1]) * e], s = big * (.05 + .16 * ((q * 7 + n) % 4 / 3)), D = rect(P, s, Math.min(.9, s * asp)); post(D, rect(P, s / 2.5, D[3] / 2.5), md(q), 1); box(D); pts.slice(0, q).forEach(p => cross(p, .006));
    } else if (kind === 'stutter') { // the whole frame is chopped and dealt back in the wrong order, for a moment
      if (q % 4 !== 2) { const rows = 3 + (q * 5 + n) % 6, f = G(q); for (let i = 0; i < rows; i++) { const o = f(), src = Math.floor(f() * rows); if (o < .35) continue; const D = asp < 1 ? [i / rows, 0, 1 / rows, 1] : [0, i / rows, 1, 1 / rows], S = asp < 1 ? [src / rows, 0, 1 / rows, 1] : [0, src / rows, 1, 1 / rows]; post(D, S, md(i + q), 1); } }
    } else if (kind === 'self') { // the skin comes off and there is the node graph this was made with, its preview playing the picture you were just looking at
      if (!this.brain) return; const gl = this.gl, cell = [(n * 5 + (q >> 1) * 3) % 16 % 4 / 4, Math.floor((n * 5 + (q >> 1) * 3) % 16 / 4) / 4], f = G(q >> 1), full = q === 2 || (q > 6 && q % 3 === 0), s = big * (.26 + .2 * f()), h = Math.min(.9, s * asp * 9 / 16), D = full ? [0, 0, 1, 1] : rect([X + (f() - .5) * .3, Y + (f() - .5) * .3], Math.min(.94, s), h);
      const z = 1 - .3 * part * f(), zw = full && asp < 1 ? z * asp * 9 / 16 : z, u = (1 - zw) * f(), v = (1 - z) * f();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.brain);
      post(D, [cell[0] + (u + .004) / 4, cell[1] + (v + .004) / 4, (zw - .008) / 4, (z - .008) / 4], q % 7 === 5 ? 5 : 14, 1); gl.bindTexture(gl.TEXTURE_2D, dst.t);
      box(D); const pw = D[2] * .3, ph = D[3] * .3, S = [D[0] + D[2] * (.1 + .55 * f()), D[1] + D[3] * (.1 + .55 * f()), pw, ph]; post(S, [0, 0, 1, 1], look, 1); box(S); // the live preview node
      for (let i = 0; i < 4; i++) line(S[0] + pw, S[1] + ph * (i + .5) / 4, D[0] + D[2], D[1] + D[3] * G(q * 9 + i)(), dim, .9); if (q % 2) line(X, 0, X, 1, dim, .6), line(0, Y, 1, Y, dim, .6);
    } else { // dissect: cut around the subject again and again, each frame inside the last and closer
      const N = Math.min(7, 2 + q); for (let i = 0; i < N; i++) { const s = .94 * .72 ** (i + part * .35), D = rect([.5 + (X - .5) * i / 7, .5 + (Y - .5) * i / 7], s, s * (i % 2 ? .7 : 1)); post(D, rect([X, Y], D[2] / (1 + i * .55), D[3] / (1 + i * .55)), md(i + (q >> 1)), 1); box(D, i % 2 ? dim : main); }
    }
  }
  // Two windows at most. One is a small piece of the picture, magnified in another medium and tied to the box it came from by two lines;
  // the other lies in place over the subject between corner brackets. Both unroll open and shut, and hold on to the feature they opened on.
  scan(c, look, post, dst, beat, asp, dt) {
    const main = [], dim = [], line = (x, y, X, Y, L = main, w = 1) => this.stroke(L, x, y, X, Y, w); let see;
    const box = ([x, y, w, h], L) => { line(x, y, x + w, y, L); line(x + w, y, x + w, y + h, L); line(x + w, y + h, x, y + h, L); line(x, y + h, x, y, L); };
    const big = asp < .9 ? 1.9 : asp < 1.3 ? 1.35 : 1; // windows keep their size on screen in a narrow frame
    const bar = Math.floor(beat / 4), act = attack(bar, c.level), quick = attack.odd(bar);
    if (act.kind && act.kind !== 'lock') this.strike(act, beat - bar * 4 - act.off, bar, { look, post, dst, asp, big, line, box, main, dim });
    [act.kind === 'lock' ? [0, 4] : null, act.kind === 'snap' && quick ? [1.75, 1.5] : null].forEach((slot, j) => {
      if (!slot) { this.win[j] = null; return; }
      const [off, len] = slot, n = bar, x = beat - bar * 4 - off, r = rng(n * 97 + j * 131 + Math.floor(c.seed)); r();
      if (x < 0 || x > len) { this.win[j] = null; return; }
      let W = this.win[j]; see ||= this.thumb(dst); const v = see;
      if (!W || W.n !== n) {
        const k = rng(n * 97 + j * 131 + 7); k(); const O = this.win[1 - j], other = O?.d ? [(O.d[0] + O.w / 2) * TW, (O.d[1] + O.w * asp / O.ratio / 2) * TH] : O?.at; W = this.win[j] = { n, cut: c.t, w: big * (j ? .17 + .06 * k() : .125 + .03 * k()), ratio: j ? .8 + .3 * k() : [.8, 1, 1.35][Math.floor(k() * 3)], zoom: 1.9 + .7 * k(), k: [3, TOPO, DOTS, 3, TOPO][Math.floor(k() * 5)] };
        W.at = this.corner(v, k, other); W.pos = [...W.at];
      }
      const flat = Math.abs(v(W.at[0] + 1, W.at[1]) - v(W.at[0] - 1, W.at[1])) + Math.abs(v(W.at[0], W.at[1] + 1) - v(W.at[0], W.at[1] - 1)) < 9;
      if (flat || W.cut !== c.t && !c.join) { W.cut = c.t; W.at = this.corner(v, r, this.win[1 - j]?.at); W.ref = null; } // new picture, or it drifted onto nothing: lock on to something else
      if (W.ref && dt) { // follow the feature: best match for the patch it held, close to where it was
        let best = [1e9, 0, 0]; for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) { let e = (a * a + b * b) * 40; for (let q = 0; q < 25; q++) e += (v(W.at[0] + a + q % 5 - 2, W.at[1] + b + (q / 5 | 0) - 2) - W.ref[q]) ** 2; if (e < best[0]) best = [e, a, b]; }
        W.at = [clamp(W.at[0] + best[1], 6, TW - 7), clamp(W.at[1] + best[2], 4, TH - 5)];
      }
      W.ref = Array.from({ length: 25 }, (_, q) => { const now = v(W.at[0] + q % 5 - 2, W.at[1] + (q / 5 | 0) - 2); return W.ref ? W.ref[q] * .85 + now * .15 : now; });
      W.pos = W.pos.map((p, i) => p + (W.at[i] - p) * (1 - Math.exp(-dt * 16)));
      const open = 1 - Math.pow(1 - clamp(Math.min(x, len - x) / .45), 3), X = (W.pos[0] + .5) / TW, Y = (W.pos[1] + .5) / TH, w = W.w, h = w * asp / W.ratio;
      if (j) { const x0 = clamp(X - w / 2, .02, .98 - w), y0 = clamp(Y - h / 2, .03, .97 - h), s = [x0, y0 + h * (1 - open), w, h * open], a = .012, b = a * asp;
        post(s, s, look, 2); for (const [m, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const px = s[0] + m * w, py = s[1] + q * s[3]; line(px, py, px + (m ? -a : a), py, main, 1.6); line(px, py, px, py + (q ? -b : b), main, 1.6); } return; }
      if (!W.d) { // park the window over the emptiest ground nearby
        const o = this.win[1]?.pos, other = o && [(o[0] + .5) / TW, (o[1] + .5) / TH]; let best = [1e9]; for (let q = 0; q < 14; q++) { const g = q / 14 * 6.283 + r(), dx = X + Math.cos(g) * (.2 + .06 * r()) * big - w / 2, dy = Y + Math.sin(g) * (.36 + .1 * r()) / big - h / 2; if (dx < .025 || dy < .045 || dx + w > .975 || dy + h > .955) continue; let e = other && Math.abs(dx + w / 2 - other[0]) < .24 && Math.abs(dy + h / 2 - other[1]) < .34 ? 3000 : 0; for (let m = 0; m < 16; m++) e += v(Math.floor((dx + w * (m % 4) / 3) * TW), Math.floor((dy + h * (m >> 2) / 3) * TH)); if (e < best[0]) best = [e, dx, dy]; }
        W.d = best.length > 1 ? [best[1], best[2]] : [X > .5 ? .04 : .96 - w, Y > .5 ? .06 : .94 - h];
      }
      // Every beat the window changes medium and punches closer. In its last two beats it turns into something bigger, a different thing each time.
      const hop = Math.floor(x), snap = (1 - (x - hop)) ** 4, zoom = W.zoom * (1 + .4 * (hop % 3)) * (1 + .5 * snap), M = [W.k, DOTS, 3, TOPO, 7, 5, XRAY], md = q => { const m = M[(q + n * 3) % M.length]; return m === look ? (look === TOPO ? 3 : TOPO) : m; };
      const end = x - (len - 2), fate = ['blow', 'wipe', 'jump', 'breed', 'slats', 'tunnel'][(n * 5 + Math.floor(c.seed)) % 6], E = v => 1 - (1 - clamp(v)) ** 4, L4 = (a, b, k) => a.map((v, q) => v + (b[q] - v) * k), home = [W.d[0], W.d[1], w, h], full = [0, 0, 1, 1];
      if (end > 0) {
        const near = [clamp(X - w / zoom / 2), clamp(Y - h / zoom / 2), w / zoom, h / zoom];
        if (fate === 'blow') { const e = E(end / .9); const D = L4(home, full, e); post(D, L4(near, full, E((end - .5) / 1)), md(hop), 1); if (e < .98) box(D); } // swallows the screen
        else if (fate === 'wipe') { const g = E(end / .5), dir = W.d[0] < .5 ? 1 : -1, k = clamp((end - .5) / 1.5), x0 = W.d[0] + (dir > 0 ? 1.02 - W.d[0] : -w * 1.6 - W.d[0] - .02) * k * k, D = [x0, W.d[1] * (1 - g), w * (1 + .6 * g), h + (1 - h) * g], q0 = clamp(D[0]), q1 = clamp(D[0] + D[2]); if (q1 > q0) { const D2 = [q0, D[1], q1 - q0, D[3]]; post(D2, D2, md(1), 1); line(q0, D[1], q0, D[1] + D[3], main, 2.5); line(q1, D[1], q1, D[1] + D[3], main, 2.5); } } // a tall strip drags across the frame
        else if (fate === 'jump') { const q = Math.floor(end * 4), g = rng(n * 53 + q * 17 + 3); g(); const z = Math.min(.8, big * (.12 + .3 * g())), hh = Math.min(.8, z * asp * (.5 + .6 * g())), D = [g() * (1 - z), g() * (1 - hh), z, hh]; if (q % 4 !== 3) { post(D, [clamp(X - z / 5, 0, .6), clamp(Y - hh / 5, 0, .6), z * .4, hh * .4], md(q), 1); box(D); line(D[0] + z / 2, D[1] + hh / 2, X, Y, dim, .9); } } // hammers sixteenths all over the frame
        else if (fate === 'breed') { const N = 2 ** Math.min(4, 1 + Math.floor(end * 2)); for (let q = 0; q < N; q++) { const m = Math.ceil(Math.sqrt(N)), cols = asp < 1 ? Math.ceil(N / m) : m, rows = asp < 1 ? m : Math.ceil(N / m), ca = rows / cols, D = L4(home, [(q % cols + .06) / cols, ((q / cols | 0) + .06) / rows, .88 / cols, .88 / rows], E(end / .4)), zz = 1.4 + (q % 3) * .8; post(D, (([p, q]) => [clamp(X - p / 2, 0, 1 - p), clamp(Y - q / 2, 0, 1 - q), p, q])([Math.min(1, ca) / zz, Math.min(1, 1 / ca) / zz]), md(q), 1); box(D, dim); } } // splits until it is a wall
        else if (fate === 'slats') { const N = 5; for (let q = 0; q < N; q++) { const e = E((end - q * .18) / .45), out = E((end - 1.45 - q * .08) / .3), hh = e * (1 - out); if (hh < .01) continue; const D = [q / N, q % 2 ? 0 : 1 - hh, 1 / N, hh]; post(D, D, md(q), 1); line(D[0], q % 2 ? hh : 1 - hh, D[0] + 1 / N, q % 2 ? hh : 1 - hh, main, 2); } } // five shutters slam in from above and below
        else for (let q = 0; q < 6; q++) { const z = 1.05 * .72 ** ((q - end * 2.2) + 1.2); if (z > 1.3 || z < .03) continue; const e = Math.min(1, z), D = [clamp(X - e / 2, 0, 1 - e), clamp(Y - e / 2, 0, 1 - e), e, e]; post(D, [(1 - e) / 4, (1 - e) / 4, .5 + e / 2, .5 + e / 2], md(q), 1); if (e < 1) box(D); } // rushes past like a tunnel of frames
        return;
      }
      const sw = w / zoom, sh = h / zoom, src = [X - sw / 2, Y - sh / 2, sw, sh], d = [W.d[0], W.d[1] + h * (1 - open), w, Math.max(.002, h * open)];
      post(d, [src[0], src[1] + sh * (1 - open), sw, sh * open], md(hop), 1); box(d); box(src);
      const across = Math.abs(d[0] + w / 2 - X) > Math.abs(d[1] + h / 2 - Y) / asp, right = d[0] + w / 2 > X ? 1 : 0, up = d[1] + d[3] / 2 > Y ? 1 : 0;
      for (const q of [0, 1]) across ? line(src[0] + right * sw, src[1] + q * sh, d[0] + (1 - right) * w, d[1] + q * d[3], dim, .9) : line(src[0] + q * sw, src[1] + up * sh, d[0] + q * w, d[1] + (1 - up) * d[3], dim, .9);
      if (x > 1 && x < 3.5) for (let q = 0; q < 9; q++) { const g = rng(n * 31 + q * 7 + 1); g(); const cx = X + (g() - .5) * .5, cy = Y + (g() - .5) * .7, z = .0035; if (x < 1 + g() * .8) continue; line(cx - z, cy, cx + z, cy, dim, .6); line(cx, cy - z * asp, cx, cy + z * asp, dim, .6); }
    });
    const pale = look === 6 || look === 8 || look === XRAY; this.ink(dim, look === 1 ? [1, .6, .55, 1] : pale ? [.7, .02, 0, 1] : [.72, .69, .65, 1]); this.ink(main, pale ? [.88, .02, 0, 1] : [.95, .93, .89, 1]);
  }
}
// What the machine does in this bar. Half the time nothing; never the same thing twice running.
const ATTACKS = [[null, 'lock', null, 'crawl', null, 'sweep', null, 'snap', 'self'], ['swarm', null, 'sweep', 'snap', 'crawl', null, 'lock', 'stutter', null, 'dissect', null, 'snap', 'self']], roll = (n, m) => { const k = rng(n * 7919 + 13 + SHOW * 1009); k(); k(); return Math.floor(k() * m); };
const attack = (n, level) => { const L = ATTACKS[level ? 1 : 0], kind = L[roll(n, L.length)], same = kind && kind === L[roll(n - 1, L.length)], k = rng(n * 401 + 3 + SHOW * 577); k(); return { kind: same ? null : kind, off: Math.floor(k() * 6) / 4, len: { snap: .5 + Math.floor(k() * 3) / 4, stutter: .75 + Math.floor(k() * 3) / 4 }[kind] || 1.25 + Math.floor(k() * 6) / 4 }; };
attack.odd = n => roll(n + 5000, 2) === 1;
const beat0 = (a, t) => Math.max(0, (t - a.phase) / a.p), TW = 64, TH = 36;
