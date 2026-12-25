// The show leaves the screen: the finished frame becomes the skin of things in space, or gets cut out, smashed, or flown through.
// Forms in HOME begin and end exactly as the flat picture, so nobody sees the change until something moves.
import { Illusion, KINDS } from './illusion.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => (x = clamp(x), x * x * (3 - 2 * x)), h = (a, b = 0, c = 0) => { let x = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 974634777) | 0; x = Math.imul(x ^ x >>> 13, 1274126177); return ((x ^ x >>> 16) >>> 0) / 4294967296; };
export const FORMS = [...KINDS, 'room', 'slab', 'dive', 'glass', 'rain', 'melt', 'tunnel', 'eyes'];
const N = Object.fromEntries(FORMS.map((f, i) => [f, i])), TRICK = new Set(KINDS.map(k => N[k])), HOME = new Set([...TRICK, N.room, N.slab, N.dive, N.glass]), OFTEN = [N.storm, N.horse, N.dove];
const SIZE = { dove: 2.3, horse: 2.2 }, BODIES = ['horse', 'dove'], DOTS = 12000, PILLS = 2600, EYES = 221;
const F = 2.1, d0 = F / 2, HEAD = `#version 300 es
precision highp float; precision highp int; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float hi(float i,float k){ uint x=uint(int(i))*374761393u+uint(int(k*10.))*668265263u; x=(x^(x>>13u))*1274126177u; return float((x^(x>>16u))&0xffffffu)/16777216.; } // for counted things, h repeats on whole numbers
mat3 turn(vec3 a,float t){ a=normalize(a); float c=cos(t),s=sin(t),k=1.-c; return mat3(a.x*a.x*k+c,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s, a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.z*a.y*k+a.x*s, a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c); }
`, LIGHT = `vec3 flatN(vec3 w){ vec3 n=normalize(cross(dFdx(w),dFdy(w))); return dot(n,w)>0.?-n:n; }
float spec(vec3 n,vec3 w,float k){ return pow(max(dot(n,normalize(normalize(vec3(-.45,.7,.75))-normalize(w))),0.),k); } float lamp(vec3 n){ return max(dot(n,normalize(vec3(-.45,.7,.75))),0.); }
`;
const VS = HEAD + `in vec3 p; uniform mat4 uP; uniform mat3 uR; uniform vec3 uT; uniform float uSide,uGlitch,uTick,uLong; out vec3 o; out vec3 w;
void main(){ vec3 q=p; o=p; q.z*=uLong; q=uR*(q*uSide)+uT; w=q; gl_Position=uP*vec4(q,1.); float b=floor(gl_Position.y/gl_Position.w*13.+uTick*3.); if(h(vec2(b,uTick))<uGlitch) gl_Position.x+=(h(vec2(b,uTick+9.))-.5)*1.1*gl_Position.w; }`;
const FS = HEAD + LIGHT + `in vec3 o; in vec3 w; out vec4 c; uniform sampler2D uS; uniform float uSide,uAsp,uLit,uGlitch,uTick; uniform int uKind;
void main(){ vec3 n=flatN(w),a=abs(normalize(cross(dFdx(o),dFdy(o)))); vec2 u=a.z>max(a.x,a.y)?o.xy:a.x>a.y?vec2(o.z,o.y):vec2(o.x,o.z);
  vec2 b=floor((u+3.)*9.); if(h(b+uTick)<uGlitch*.5) u+=(vec2(h(b+uTick+1.),h(b+uTick+2.))-.5)*.6; vec3 t=texture(uS,u*uSide/vec2(uAsp,1.)+.5).rgb;
  vec3 e=.5-abs(o); float m=a.z>max(a.x,a.y)?min(e.x,e.y):a.x>a.y?min(e.z,e.y):min(e.x,e.z); // corners fall into shade, no drawn lines
  c=vec4(mix(t,uKind==2?t*clamp(1.25+w.z*.22,.12,1.)*(.25+.75*smoothstep(0.,.16,m)):t*(.34+.86*lamp(n)),uLit),1.); }`;
const QV = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p; gl_Position=vec4(p*2.-1.,0.,1.); }`, COPY = `#version 300 es
precision highp float; in vec2 v; out vec4 c; uniform sampler2D uS; void main(){ c=vec4(textureLod(uS,v,0.).rgb,1.); }`;
// The silhouette with thickness: a ray walks through the flat distance field, extruded
const SLAB = HEAD + LIGHT + `in vec2 v; out vec4 c; uniform sampler2D uS,uD; uniform mat3 uR; uniform vec3 uT,uInk; uniform float uAsp,uDepth,uLit,uPulse,uDrive;
float f(vec2 q){ return textureLod(uD,q/vec2(uAsp,1.)+.5,0.).r; } vec3 show(vec2 q){ return textureLod(uS,q/vec2(uAsp,1.)+.5,0.).rgb; }
void main(){ vec3 rd=normalize(vec3((v*2.-1.)*vec2(uAsp,1.)/${F.toFixed(2)},-1.)),ro=-uT*uR/uPulse,d=rd*uR,B=vec3(uAsp*.5,.5,uDepth*.5); d+=vec3(equal(d,vec3(0.)))*1e-5;
  vec3 a=(-B-ro)/d,b=(B-ro)/d,lo=min(a,b),hi=max(a,b); float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(hi.x,min(hi.y,hi.z)); vec3 G=mix(texture(uS,v).rgb,textureLod(uS,vec2(.03,.5),4.).rgb,uLit); c=vec4(G,1.); if(t1<=t0) return;
  float t=t0+1e-4,k=length(d.xy); bool cap=false,hit=false; for(int i=0;i<56;i++){ float e=f((ro+d*t).xy); if(e>0.){ hit=true; cap=i==0; break; } t+=max(-e,.0025)/max(k,.02); if(t>t1) break; }
  if(!hit) return; vec3 q=ro+d*t,n; vec3 z;
  if(cap){ n=lo.z>=max(lo.x,lo.y)?vec3(0,0,-sign(d.z)):lo.x>lo.y?vec3(-sign(d.x),0,0):vec3(0,-sign(d.y),0); z=show(q.xy); if(n.z==0.) z=show(q.xy*(.96-.5*(B.z-q.z))); }
  else { vec2 e=vec2(.006,0.); n=vec3(-normalize(vec2(f(q.xy+e.xy)-f(q.xy-e.xy),f(q.xy+e.yx)-f(q.xy-e.yx))+1e-6),0.); z=show(q.xy-n.xy*(.02+fract((B.z-q.z)*1.4+uDrive)*.22)); }
  vec3 W=uR*n,P=uR*q+uT; float L=lamp(W); c.rgb=mix(show(q.xy),z*(cap&&n.z!=0.?.55+.6*L:.22+.8*L)+uInk*(cap&&n.z!=0.?0.:.07+.12*L),uLit); }`;
const GLASS_V = HEAD + `in vec3 p; in vec3 a; uniform mat4 uP; uniform float uAsp,uOut,uD0; uniform vec2 uFlip; out vec3 o; out vec3 w;
void main(){ vec2 A=vec2(uAsp,1.)*uFlip; float i=a.z; vec3 C=vec3(a.xy*A,0.),q=vec3(p.xy*A,-p.z*.035)-C,r=vec3(hi(i,1.3),hi(i,4.7),hi(i,8.1)); float k=uOut*(.3+r.x)*(1.35-.6*min(length(C.xy),1.));
  q=turn(r-.5+.01,k*(r.y-.4)*8.)*q; o=vec3(p.xy*uFlip,p.z); w=C+q+vec3(C.xy*k*1.2,k*1.3*(r.z*1.3-.3)-uD0); w.y-=uOut*uOut*.12; gl_Position=uP*vec4(w,1.); }`;
const GLASS_F = HEAD + LIGHT + `in vec3 o; in vec3 w; out vec4 c; uniform sampler2D uS; uniform vec3 uInk; uniform float uLit; void main(){ if(max(abs(o.x),abs(o.y))>.5) discard; vec3 n=flatN(w),t=texture(uS,o.xy+.5).rgb; bool side=o.z>.001&&o.z<.999; c=vec4(side?mix(t,uInk,.55)*(.5+.5*lamp(n)):mix(t,t*(.4+.85*lamp(n))+uInk*spec(n,w,40.)*.5,uLit),1.); }`;
// Thousands of small things: chips flowing from one body to the next (0), or his two pills raining and locking into a body (1)
const DOT_V = HEAD + `in vec3 p; in vec3 a; in vec3 an; in vec3 b; in vec3 bn; uniform mat4 uP; uniform mat3 uR; uniform vec3 uT; uniform float uM,uSz,uTime,uAsp; uniform int uMode; out vec3 g; out vec3 w; out vec2 u; flat out float id;
void main(){ id=float(gl_InstanceID); vec3 r=vec3(hi(id,1.3),hi(id,4.7),hi(id,8.1)),c,n; float s=uSz; g=p;
  if(uMode==0){ float m=smoothstep(0.,1.,clamp(uM*1.7-(.5-a.y)*.5-r.x*.15,0.,1.)),k=sin(3.14159*m); c=mix(a,b,m); vec3 f=c*4.+uTime; c+=k*(vec3(sin(f.y+f.z*.7),sin(f.x*.8)-.7,cos(f.x+f.y*.6))*.26+(r-.5)*.12); n=normalize(mix(an,bn,m)+k*(r-.5)*1.5+1e-4); s*=1.+k*.5; u=vec2(c.x+c.z*.55,c.y); c=uR*c; n=uR*n; }
  else { float m=clamp(uM*1.5-r.y*.5,0.,1.); m=m*m*(3.-2.*m); vec3 q=vec3((r.x-.5)*2.5*max(uAsp,.7),fract(r.y*7.3-uTime*(.5+.6*r.z))*2.8-1.4,.55-1.7*fract(r.z*9.1)); c=mix(q,uR*a,m); n=normalize(mix(turn(r-.5+.01,uTime*7.+r.x*40.)*vec3(0,0,1),uR*an,m)+1e-4); s=mix(.11,uSz,m); u=vec2(a.x+a.z*.55,a.y); }
  vec3 x=normalize(abs(n.y)<.9?cross(vec3(0,1,0),n):cross(vec3(1,0,0),n)),y=cross(n,x); w=c+(x*p.x+y*p.y+n*p.z)*s+uT; gl_Position=uP*vec4(w,1.); }`;
const DOT_F = HEAD + LIGHT + `in vec3 g; in vec3 w; in vec2 u; flat in float id; out vec4 c; uniform sampler2D uS,uTiles; uniform vec3 uInk; uniform int uMode; uniform float uAsp,uDark;
void main(){ vec3 n=flatN(w),t=texture(uS,u*.8/vec2(uAsp,1.)+.5).rgb; float d=lamp(n);
  if(uMode==0){ c=vec4(t*(.34+.86*d)+uInk*(.05+.1*d+.18*spec(n,w,26.)),1.); return; }
  float k=20.+floor(hi(id,2.9)*4.),e=.8; if(abs(g.z)>.10){ vec2 z=vec2((g.x*.92+.5+floor(hi(id,6.1)*2.))*.5,g.y*.92/1.125+.5); e=texture(uTiles,(vec2(mod(k,8.),floor(k/8.))+vec2(z.x,1.-z.y))/vec2(8.,6.)).r; }
  c=vec4((t+uInk*.22*uDark)*e*(.45+.8*d)+uInk*.10*spec(n,w,20.),1.); }`;
const TUBE_V = HEAD + `in vec3 p; uniform mat4 uP; uniform float uGo,uKick,uAsp; out vec2 u; out float z; vec2 way(float s){ float i=floor(s*.5),f=smoothstep(.36,.64,fract(s*.5)); return mix(vec2(hi(i,3.3),hi(i,7.7)),vec2(h(vec2(i+1.,3.3)),h(vec2(i+1.,7.7))),f)*2.-1.; }
void main(){ float s=p.y*p.y*9.,a=p.x*6.28318; z=s; vec2 c=(way(uGo+s)-way(uGo))*1.5*smoothstep(0.,2.6,s); float r=.95-uKick*.34*exp(-pow(s-1.6,2.)*.5)-.12*sin((s+uGo)*3.14159); vec3 q=vec3(c+vec2(cos(a),sin(a))*r,.1-s*1.5); u=vec2(p.x*4.,(s+uGo)*1.5/1.57*uAsp); gl_Position=uP*vec4(q,1.); }`;
const TUBE_F = `#version 300 es
precision highp float; in vec2 u; in float z; out vec4 c; uniform sampler2D uS; uniform float uGo; void main(){ c=vec4(texture(uS,u).rgb*exp(-z*.26)*min(1.,.45+z),1.); }`;
const EYE_V = HEAD + `in vec3 p; uniform mat4 uP; uniform mat3 uR; uniform vec3 uT; uniform vec4 uGaze; uniform float uU,uTick; out vec3 o; out vec3 n; out vec3 w; void main(){ float i=float(gl_InstanceID),x=mod(i,17.)-8.,y=floor(i/17.)-6.; bool me=i==110.; vec3 c=vec3(x+.5*mod(abs(y),2.),y*.88,me?0.:(hi(i,2.3)-.5)*.7)*1.3;
  float e=1.-exp(-uU*22.); vec2 z=mix(uGaze.xy,uGaze.zw,e); if(!me&&hi(i,uTick)<.12) z=(vec2(hi(i,uTick+1.),hi(i,uTick+2.))-.5)*1.7; o=p; mat3 R=mat3(cos(z.x),0,-sin(z.x),0,1,0,sin(z.x),0,cos(z.x))*mat3(1,0,0,0,cos(z.y),-sin(z.y),0,sin(z.y),cos(z.y)); n=uR*(R*p)*2.; w=uR*(R*p*1.2+c)+uT; gl_Position=uP*vec4(w,1.); }`;
const EYE_F = `#version 300 es
precision highp float; in vec3 o; in vec3 n; in vec3 w; out vec4 c; uniform sampler2D uS,uBall; uniform float uAsp; const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.949,.929,.89);
void main(){ vec3 N=normalize(n),V=normalize(w),r=reflect(V,N); float k=length(o.xy)*2.; vec2 q=o.xy*(o.z<0.?(2.-k)/max(k,.01):1.)*.97; vec3 b=texture(uBall,vec2(q.x,-q.y)+.5).rgb; float l=dot(b,vec3(.3,.59,.11)),vein=smoothstep(.10,.34,b.r-b.g); vec3 e=mix(BONE*smoothstep(.05,.78,l),RED*.8,vein);
  float f=pow(1.-abs(dot(N,V)),2.5),iris=o.z>0.?1.-smoothstep(.40,.54,k):0.; vec3 s=texture(uS,r.xy*vec2(.42/max(uAsp,1.),.42)*1.6+.5).rgb; c=vec4(e*(.35+.75*max(dot(N,normalize(vec3(-.45,.7,.75))),0.))*(1.-.55*iris)+s*(iris*.75+f*.6+.05),1.); }`;

// When it happens and as what. Before most drops the screen shatters and is whole again on the drop, or the drop falls into the endless cube.
// Elsewhere: in about one of three 32-beat blocks, for 8 or 12 beats from a bar line. Every form comes round before one repeats; pills and eyeballs come twice.
export function plan(total, drops, show) {
  const W = [], bag = []; let c = 0; const pull = (ok, last) => { for (let i = 0; i < bag.length; i++) if (ok(bag[i]) && bag[i] !== last) return bag.splice(i, 1)[0]; bag.push(...[...FORMS.keys(), ...OFTEN].map(i => [h(show, c++, 21), i]).sort((x, y) => x[0] - y[0]).map(x => x[1])); return pull(ok, last); };
  drops.forEach((d, i) => { const r = h(show, i, 31); if (r < .45) W.push({ at: d - 4, len: 4, only: N.glass }); if (r > .7) W.push({ at: d, len: 8, lead: N.dive }); });
  for (let n = 1; n * 32 + 8 <= total; n++) { if (h(n, show, 1) > .38) continue; const at = n * 32 + 4 * Math.floor(h(n, show, 2) * 5), len = Math.min([8, 8, 8, 12][Math.floor(h(n, show, 3) * 4)], n * 32 + 32 - at); if (at + len <= total && !W.some(w => at < w.at + w.len + 4 && w.at < at + len + 4)) W.push({ at, len }); }
  const out = []; W.sort((x, y) => x.at - y.at).forEach((w, n) => { const P = []; let b = 0, last = -1; while (b < w.len) { const f = P.length ? pull(() => true, last) : w.only ?? w.lead ?? pull(x => HOME.has(x), last); const l = TRICK.has(f) && w.len - b >= 8 ? 8 : 4; /* whole bars, so a trick always lands back on the picture */ P.push({ form: f, at: w.at + b, len: l }); b += l; last = f; }
    P.forEach((p, k) => out.push({ ...p, n: n * 131 + show % 9973, k, next: P[k + 1]?.form ?? -1, first: !k, last: k === P.length - 1, flat: h(n, show + k, 7) < .3 })); });
  return out;
}
export const leave = (beat, parts) => { const p = parts.find(p => beat >= p.at && beat < p.at + p.len); return p ? { ...p, x: beat - p.at } : null; };

export class Solid {
  constructor(gl, prog) {
    this.gl = gl; this.P = prog(VS, FS); this.pC = prog(QV, COPY); this.pS = prog(QV, SLAB); this.pG = prog(GLASS_V, GLASS_F); this.pD = prog(DOT_V, DOT_F); this.pT = prog(TUBE_V, TUBE_F); this.pE = prog(EYE_V, EYE_F);
    this.mesh = {}; this.cloud = {}; this.cube('bit', 1); this.put('wall', new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), new Uint16Array([0, 1, 2, 1, 3, 2])); this.quad = this.data(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.grid('tube', 72, 150, (x, y) => [x, y, 0]); this.grid('ball', 40, 28, (x, y) => { const a = x * 6.28318, b = y * 3.14159; return [Math.sin(b) * Math.cos(a) / 2, Math.sin(b) * Math.sin(a) / 2, Math.cos(b) / 2]; });
    const R = [[0, .16], [.4, .15], [.5, .07], [.5, -.07], [.4, -.15], [0, -.16]]; this.grid('pill', 16, 5, (x, y) => { const [r, z] = R[Math.round(y * 5)], a = x * 6.28318; return [Math.cos(a) * r, Math.sin(a) * r, z]; }); this.grid('chip', 7, 1, (x, y) => [Math.cos(x * 6.28318) * y, Math.sin(x * 6.28318) * y, 0]);
    this.shards(); this.skin = gl.createTexture(); this.size = ''; this.out = null; this.ball = null; this.trick = new Illusion(gl, prog, this);
  }
  data(v, kind = this.gl.ARRAY_BUFFER) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, v, gl.STATIC_DRAW); return b; }
  put(name, v, i) { this.mesh[name] = { v: this.data(v), i: this.data(i, this.gl.ELEMENT_ARRAY_BUFFER), n: i.length, short: v instanceof Int16Array }; }
  grid(name, a, b, f) { const v = [], i = []; for (let y = 0; y <= b; y++) for (let x = 0; x <= a; x++) v.push(...f(x / a, y / b)); for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const o = y * (a + 1) + x; i.push(o, o + 1, o + a + 1, o + 1, o + a + 2, o + a + 1); } this.put(name, new Float32Array(v), new Uint16Array(i)); }
  cube(name, n) { const v = [], i = []; for (let f = 0; f < 6; f++) { const o = v.length / 3; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { const p = [x / n - .5, y / n - .5], s = f % 2 ? .5 : -.5; v.push(...(f < 2 ? [p[0], p[1], s] : f < 4 ? [s, p[1], p[0]] : [p[0], s, p[1]])); } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = o + y * (n + 1) + x; i.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } } this.put(name, new Float32Array(v), new Uint16Array(i)); }
  shards() { // a pane hit off centre: spokes and rings, every piece a thin prism that knows its own middle
    const K = 17, R = [0, .05, .12, .21, .33, .48, .68, 1.3], at = (r, k) => { k %= K; const a = (k + (h(k, 1, 77) - .5) * .7) / K * 6.28318 + (h(k, r, 78) - .5) * .12, q = R[r] * (r && r < 7 ? .8 + .4 * h(k, r, 79) : 1); return [.09 + Math.cos(a) * q, .06 + Math.sin(a) * q]; }, v = []; let id = 0;
    const piece = P => { const m = [0, 1].map(j => P.reduce((s, p) => s + clamp(p[j], -.5, .5), 0) / P.length), add = (p, z) => v.push(p[0], p[1], z, m[0], m[1], id); for (const z of [0, 1]) for (let q = 1; q < P.length - 1; q++) { add(P[0], z); add(P[q], z); add(P[q + 1], z); } P.forEach((p, q) => { const n = P[(q + 1) % P.length]; add(p, 0); add(n, 0); add(n, 1); add(p, 0); add(n, 1); add(p, 1); }); id++; };
    for (let r = 0; r < 7; r++) for (let k = 0; k < K; k++) { const a = at(r, k), b = at(r, k + 1), c = at(r + 1, k + 1), d = at(r + 1, k); if (!r) piece([a, c, d]); else if (h(r, k, 80) < .5) { piece([a, b, c]); piece([a, c, d]); } else piece([a, b, c, d]); }
    this.pane = { v: this.data(new Float32Array(v)), n: v.length / 6 };
  }
  load(j) {
    const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
    for (const [k, m] of Object.entries(j)) { const v = new Int16Array(raw(m.v)), i = new Uint16Array(raw(m.i)); this.put(k, v, i); if (BODIES.includes(k)) this.cloud[k] = this.scatter(v, i, SIZE[k] * .8 / 32767); }
  }
  scatter(v, i, s) { // points spread evenly over the skin, ordered from top to bottom and round, so flowing from body to body looks poured
    const T = [], C = i.length / 3, cum = new Float32Array(C); let area = 0, seed = 7; const rnd = () => h(seed++, 5, 9), P = k => [v[k * 3] * s, v[k * 3 + 1] * s, v[k * 3 + 2] * s];
    for (let t = 0; t < C; t++) { const [a, b, c] = [P(i[t * 3]), P(i[t * 3 + 1]), P(i[t * 3 + 2])], u = b.map((x, q) => x - a[q]), w = c.map((x, q) => x - a[q]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1e-9; area += l / 2; cum[t] = area; T.push({ a, u, w, n: n.map(x => x / l) }); }
    const L = []; for (let q = 0; q < DOTS; q++) { const x = (q + rnd()) / DOTS * area; let lo = 0, hi = C - 1; while (lo < hi) { const m = lo + hi >> 1; cum[m] < x ? lo = m + 1 : hi = m; } let p = rnd(), r = rnd(); if (p + r > 1) { p = 1 - p; r = 1 - r; } const t = T[lo]; L.push([...t.a.map((k, j) => k + t.u[j] * p + t.w[j] * r), ...t.n]); }
    const pour = [...L].sort((x, y) => y[1] - x[1]), step = DOTS / 60; for (let q = 0; q < DOTS; q += step) pour.splice(q, step, ...pour.slice(q, q + step).sort((x, y) => Math.atan2(x[2], x[0]) - Math.atan2(y[2], y[0])));
    const few = Array.from({ length: PILLS }, (_, q) => L[Math.floor(q * DOTS / PILLS)]); return { v: this.data(new Float32Array(pour.flat())), few: this.data(new Float32Array(few.flat())), area };
  }
  warm(s) { // compile and upload everything while loading, so the first time on stage does not stutter
    const { gl } = this, H = 36, W = 64, q = { ...s, W, H, asp: W / H, beat: 40, drive: 1, kick: .5, motion: 1 }, L = this.layer(3, W, H), was = this.size; this.size = 'warm'; gl.activeTexture(gl.TEXTURE0); this.image(this.skin, W, H); gl.generateMipmap(gl.TEXTURE_2D); gl.enable(gl.DEPTH_TEST); this.onto(L.f); gl.viewport(0, 0, W, H);
    FORMS.forEach((_, f) => { for (const x of [.1, 1.5]) this.form({ n: 1, form: f, first: false, last: false, len: 4 }, f, x, f, q, false); }); for (const name of Object.keys(this.mesh)) if (SIZE[name]) this.form({ n: 1, len: 4 }, FORMS.indexOf(name), 1, 0, q, false);
    for (const c of Object.values(this.cloud)) for (const b of [c.v, c.few]) gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const l of this.layers) if (l) l.size = ''; this.onto(null); gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  }
  tex(slot, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE0); return slot; }
  image(t, W, H) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, W, H, 0, gl.RGB, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  layer(i, W, H) { const gl = this.gl, L = (this.layers ||= [])[i] ||= { t: gl.createTexture(), f: gl.createFramebuffer(), d: gl.createRenderbuffer() }, size = W + 'x' + H; if (L.size !== size) { L.size = size; gl.activeTexture(gl.TEXTURE0); this.image(L.t, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, L.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, L.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, L.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, L.d); } return L; }
  onto(f) { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, f); this.out = f; }
  use(P, s) { const gl = this.gl, n = .02, f = 40; gl.useProgram(P.P); if (P.u.uP) gl.uniformMatrix4fv(P.u.uP, false, [F / s.asp, 0, 0, 0, 0, F, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); gl.uniform1i(P.u.uS, 0); if (P.u.uAsp) gl.uniform1f(P.u.uAsp, s.asp); return P.u; }
  sheet() { const gl = this.gl; gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); }
  flat(s, t = this.skin) { this.tex(0, t); this.use(this.pC, s); this.sheet(); }
  tris(m, count = 1) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.vertexAttribPointer(0, 3, m.short ? gl.SHORT : gl.FLOAT, m.short, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); if (count > 1) gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, count); else gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
  extra(P, list, each, go) { const gl = this.gl, L = list.map(([name, b, stride, off]) => { const l = gl.getAttribLocation(P.P, name); if (l < 0) return -1; gl.enableVertexAttribArray(l); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(l, each); return l; }); go(); for (const l of L) if (l >= 0) { gl.vertexAttribDivisor(l, 0); gl.disableVertexAttribArray(l); } }
  // s: { beat, drive, kick, asp, W, H, motion, tiles, field(texture) }
  draw(e, s) {
    const { gl } = this, { W, H } = s, size = W + 'x' + H; gl.activeTexture(gl.TEXTURE0); this.onto(null); gl.viewport(0, 0, W, H);
    if (this.size !== size) { this.size = size; this.image(this.skin, W, H); }
    gl.bindTexture(gl.TEXTURE_2D, this.skin); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.DEPTH_TEST); const left = e.len - e.x, turn = left < .5 && !(e.last && HOME.has(e.form)) && !(TRICK.has(e.form) && HOME.has(e.next));
    let t = this.skin; if (turn && !e.last && !e.flat) { const L = this.layer(2, W, H); this.onto(L.f); this.form(e, e.next, 0, e.k + 1, s, true); this.onto(null); t = L.t; }
    this.form(e, e.form, e.x, e.k, s, false);
    if (turn) { const p = 1 - left / .5, n = 12; gl.enable(gl.SCISSOR_TEST); for (let q = 0; q < n; q++) if (h(e.n, q, e.k + 50) < p * 1.25) { const a = Math.round(q / n * W), b = Math.round((q + 1) / n * W); gl.scissor(a, 0, b - a, H); this.flat(s, t); } gl.disable(gl.SCISSOR_TEST); } // the next one comes in as shutters
    gl.disable(gl.DEPTH_TEST); this.tex(0, this.skin);
  }
  form(e, f, x, k, s, preview) {
    const { gl } = this, { asp, motion } = s, near = (q, j) => h(e.n * 7 + k, q, j); let name = FORMS[f]; if (TRICK.has(f)) { gl.clear(gl.DEPTH_BUFFER_BIT); return this.trick.can(name, s) && !preview ? this.trick.draw(name, x, s, j => h(e.n, k, j + 60), this.out) : this.flat(s); }
    if ((['rain', 'melt'].includes(name) && !this.cloud.horse) || (name === 'rain' && !s.tiles) || (name === 'eyes' && !this.ball)) { f = N.room; name = 'room'; }
    const b = Math.floor(x + 1e-9), u = x - b, hit = 1 - Math.exp(-u * 9), first = e.first && !preview, len = preview ? 9 : e.len;
    const c4 = Math.floor(h(e.n, k, 11) * 4), dark = c4 < 2, ink = dark ? [.949, .929, .89] : [.02, 0, 0], clear = () => { gl.clearColor(...[[.008, 0, 0], [.008, 0, 0], [.882, .024, 0], [.949, .929, .89]][c4], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
    // stands still, then jumps to a new angle and distance on the beat; the kick drags it round in between
    const pose = q => first && q < 0 ? [0, 0, 0] : [(near(q, 1) - .5) * (name === 'room' ? .9 : 2.6), (near(q, 2) - .5) * (name === 'room' ? .5 : 1.1), name === 'room' ? .5 + 1.2 * near(q, 3) : .45 + 1.2 * near(q, 3) ** 1.5], A = pose(b - 1), B = pose(b); let [yaw, tilt, out] = A.map((v, j) => v + (B[j] - v) * hit);
    const D = s.drive * .9 % 6.2832, sway = Math.sin(D * .7) * (name === 'room' ? .12 : .35); yaw += sway;
    const end = e.last && HOME.has(f) && !preview ? smooth(1 - (e.len - x) / .75) : 0, z = (first ? smooth(x / .6) : 1) * (1 - end); yaw *= z; tilt *= z; out *= z;
    const R = (a, c) => { const [p, q, r, t] = [Math.cos(a), Math.sin(a), Math.cos(c), Math.sin(c)]; return [p, q * t, -q * r, 0, r, t, q, -p * t, p * r]; }, tick = Math.floor(s.beat * 8) % 97, U1 = (U, o) => { for (const [n, v] of Object.entries(o)) if (U[n]) gl.uniform1f(U[n], v); }, fit = Math.min(1, asp * (asp < 1 ? 1.05 : .75));
    const wide = z => z / F * asp * .75; // very wide rigs: one more on each side, where the wings hang
    this.tex(0, this.skin);
    if (name === 'slab') {
      const field = s.field(this.skin), depth = .03 + z * (.22 + .32 * s.kick * motion), was = this.out; gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.viewport(0, 0, s.W, s.H); this.tex(0, this.skin); const U = this.use(this.pS, s); gl.uniform1i(U.uD, this.tex(1, field)); gl.uniformMatrix3fv(U.uR, false, R(yaw * .85, tilt * .8)); gl.uniform3f(U.uT, 0, 0, -(d0 + depth / 2 + out * .4)); gl.uniform3f(U.uInk, .949, .929, .89);
      U1(U, { uDepth: depth, uLit: z, uPulse: 1 + .1 * s.kick * motion * z, uDrive: s.drive * .4 % 1 }); gl.clear(gl.DEPTH_BUFFER_BIT); return this.sheet();
    }
    if (name === 'glass') {
      // cracks, bursts at you, hangs, and is sucked back whole at the end
      const back = clamp((x - len + .55) / .55), go = Math.max(0, x - .5), o = (x < .5 ? .035 * Math.ceil(x * 4) / 2 : .07 + .40 * (1 - Math.exp(-go * 5)) + .07 * go + .12 * s.kick * motion) * (1 - back ** 3); if (o < .002) { gl.clear(gl.DEPTH_BUFFER_BIT); return this.flat(s); }
      clear(); const P = this.pG, U = this.use(P, s); gl.uniform2f(U.uFlip, near(0, 21) < .5 ? 1 : -1, near(0, 22) < .5 ? 1 : -1); gl.uniform3f(U.uInk, ...ink); U1(U, { uOut: o, uD0: d0, uLit: clamp(o * 3) });
      return this.extra(P, [['a', this.pane.v, 24, 12]], 0, () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.pane.v); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.drawArrays(gl.TRIANGLES, 0, this.pane.n); });
    }
    if (name === 'tunnel') { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const U = this.use(this.pT, s); U1(U, { uGo: s.beat % 512 + .12 * s.kick, uKick: s.kick * motion }); return this.tris(this.mesh.tube); } // turns land on the snare: every other beat
    if (name === 'eyes') { const G = q => [(near(q, 31) - .5) * 1.5, (near(q, 32) - .5) * 1.1], far = [.55, .15, 3.2, 6.5], o = far[(b + 3) % 4] + (far[b % 4] - far[(b + 3) % 4]) * hit; clear(); const U = this.use(this.pE, s); gl.uniform1i(U.uBall, this.tex(1, this.ball)); gl.uniform4f(U.uGaze, ...G(b - 1), ...G(b)); gl.uniformMatrix3fv(U.uR, false, R(yaw * .25, tilt * .3)); gl.uniform3f(U.uT, 0, 0, -(d0 + .75 + (b ? o : far[0]) - .12 * s.kick)); U1(U, { uU: u, uTick: b + k * 7 }); return this.tris(this.mesh.ball, EYES); }
    if (name === 'melt' || name === 'rain') {
      clear(); const rain = name === 'rain', has = BODIES.filter(n => this.cloud[n]), i0 = Math.floor(near(0, 41) * has.length), leg = Math.floor(x / 2), body = q => this.cloud[has[(i0 + q) % has.length]], a = body(rain ? 0 : leg), n = body(leg + 1), P = this.pD, U = this.use(P, s), count = rain ? PILLS : DOTS;
      const lock = len - 1.5, m = rain ? (x < lock ? clamp((x - lock + .4) / .4) : 1 - clamp((x - lock - 1) / .25)) : smooth((x - leg * 2 - .6) / 1.1); if (rain && s.tiles) gl.uniform1i(U.uTiles, this.tex(1, s.tiles)); else gl.uniform1i(U.uTiles, 1);
      const sz = q => Math.sqrt(q.area / count); gl.uniform1i(U.uMode, rain ? 1 : 0); gl.uniformMatrix3fv(U.uR, false, R(yaw, tilt * .6)); gl.uniform3f(U.uT, 0, 0, -(d0 + .55 / fit + (rain ? 0 : out * .35) - .1 * s.kick)); gl.uniform3f(U.uInk, ...ink);
      U1(U, { uM: m, uSz: rain ? sz(a) * 1.5 : (sz(a) + (sz(n) - sz(a)) * m) * .95, uTime: rain ? s.beat * .22 % 64 + s.kick * .02 : D, uDark: dark ? 1 : 0 });
      return this.extra(P, rain ? [['a', a.few, 24, 0], ['an', a.few, 24, 12], ['b', a.few, 24, 0], ['bn', a.few, 24, 12]] : [['a', a.v, 24, 0], ['an', a.v, 24, 12], ['b', n.v, 24, 0], ['bn', n.v, 24, 12]], 1, () => { const g = this.mesh[rain ? 'pill' : 'chip'], z = d0 + .55 / fit + (rain ? 0 : out * .35) - .1 * s.kick; this.tris(g, count); if (!rain && asp > 2.2) for (const i of [-1, 1]) { gl.uniform3f(U.uT, i * wide(z), 0, -z); gl.uniformMatrix3fv(U.uR, false, R(yaw * i - i * .5, tilt * .6)); this.tris(g, count); } });
    }
    if (name === 'dive') return this.dive(e, x, k, s, first, preview, R);
    const S = Math.max(asp, 1), deep = 2.4, G = near(b, 9) < .3 && u < .25 || (len - x < .25 && !preview && !end) ? .45 : 0; clear(); const U = this.use(this.P, s); gl.uniform1i(U.uKind, 2); gl.uniformMatrix3fv(U.uR, false, R(yaw, tilt)); gl.uniform3f(U.uT, 0, 0, -(d0 - S * deep / 2 + out * .55));
    U1(U, { uSide: S, uLong: deep, uLit: z, uGlitch: G * z, uTick: tick }); this.tris(this.mesh.bit); // the room
  }
  // Every beat falls through the front of a cube into a picture that holds the same show and the next cube
  dive(e, x, k, s, first, preview, R) {
    const { gl } = this, b = Math.floor(x + 1e-9), n = preview ? 9 : e.len, S = Math.max(s.asp, 1), near = (q, j) => h(e.n * 7 + k, q, j), was = this.out;
    const scene = (q, p, tex) => { const open = first && q === 0, g = open ? 1 - smooth(p * 1.4) : p < .3 ? p * .1 : .03 + .97 * ((p - .3) / .7) ** 2.2, z = 1 - g; this.flat(s); gl.clear(gl.DEPTH_BUFFER_BIT); this.tex(0, tex); const U = this.use(this.P, s); gl.uniform1i(U.uKind, 0); gl.uniformMatrix3fv(U.uR, false, R((near(q, 1) - .5) * 2 * z, (near(q, 2) - .5) * 1.1 * z)); gl.uniform3f(U.uT, 0, 0, -(d0 + S / 2 + (1.5 + .7 * near(q, 3)) * S * z)); for (const [a, v] of Object.entries({ uSide: S, uLong: 1, uLit: z, uGlitch: 0, uTick: 0 })) gl.uniform1f(U[a], v); this.tris(this.mesh.bit); };
    let tex = this.skin; const deep = first && b === 0 ? 0 : 2; for (let l = deep; l > 0; l--) { if (b + l >= n) continue; const L = this.layer(l % 2, s.W, s.H); this.onto(L.f); scene(b + l, 0, tex); gl.bindTexture(gl.TEXTURE_2D, L.t); gl.generateMipmap(gl.TEXTURE_2D); tex = L.t; }
    this.onto(was); scene(b, x - b, tex); this.tex(0, this.skin);
  }
}
