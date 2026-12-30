// The flat picture was never flat: it is painted, from one exact spot, over things hanging at different depths.
// From that spot nobody can tell. The camera drifts off it, the picture comes apart, and it is whole again on the downbeat.
const F = 2.1, FAR = 5.2, smooth = x => (x = Math.min(1, Math.max(0, x)), x * x * (3 - 2 * x));
export const KINDS = ['blocks', 'storm', 'balls', 'car', 'horse', 'dove'];
const VS = `#version 300 es
precision highp float; precision highp int; in vec3 p; in vec3 a; in vec3 an; in float part; uniform mat4 uP; uniform mat3 uR,uB; uniform vec3 uPivot,uEye; uniform float uOut,uAsp,uSize,uSeed,uSpin,uKick; uniform vec2 uGrid; uniform int uKind,uHomeView; out vec3 w; out vec3 g; out vec3 nn; flat out float id; flat out float mat;
float hi(float i,float k){ uint x=uint(int(i))*374761393u+uint(int((k+uSeed)*10.))*668265263u; x=(x^(x>>13u))*1274126177u; return float((x^(x>>16u))&0xffffffu)/16777216.; }
mat3 turn(vec3 a,float t){ a=normalize(a); float c=cos(t),s=sin(t),k=1.-c; return mat3(a.x*a.x*k+c,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s, a.x*a.y*k-a.z*s,a.y*a.y*k+c,a.z*a.y*k+a.x*s, a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,a.z*a.z*k+c); }
mat3 face(vec3 n){ vec3 x=normalize(abs(n.y)<.9?cross(vec3(0,1,0),n):cross(vec3(1,0,0),n)); return mat3(x,cross(n,x),n); }
void main(){ float i=float(gl_InstanceID); id=i; g=p; nn=vec3(0.); mat=0.; vec3 r=vec3(hi(i,1.3),hi(i,4.7),hi(i,8.1)); vec2 c=vec2(mod(i,uGrid.x),floor(i/uGrid.x)),fr=vec2(uAsp,1.)/${F.toFixed(2)};
  if(uKind==0){ float D=1.35+2.5*r.x+uKick*.25*(r.y-.5); vec2 z=2./uGrid*fr*D; w=vec3(((c+.5)/uGrid*2.-1.)*fr*D+p.xy*z*1.003,-D+(p.z-.5)*z.y); }
  else if(uKind==1||uKind==2){ float D=1.15+3.*r.z-uKick*.12*r.x,s=uSize*(.6+.8*r.y); vec2 d=((c+.5+(r.xy-.5)*.9)/uGrid*2.-1.)*1.06*fr; vec3 C=vec3(d*D,-D); mat3 M=uKind==1?turn(r-.5+.01,uSpin*(r.x-.5)*3.+r.y*40.):face(normalize(uEye-C)); w=C+M*p*s; nn=M*p; }
  else if(uKind==3){ mat=part; w=uB*(a+an*uKick*.03+face(normalize(an+1e-4))*p*uSize)+uPivot; }
  else if(uKind==5){ mat=part; vec3 C=uB*(a+an*uKick*.03)+uPivot; mat3 M=face(normalize(uEye-C)); w=C+M*p*uSize; nn=M*p; } // every eye keeps watching the camera
  else { w=vec3(p.xy*20.,-${FAR}); id=-1.; }
  vec3 q=uHomeView==1?w:uR*(w-uPivot)+uPivot-vec3(0,0,uOut); gl_Position=uP*vec4(q,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; in vec3 w; in vec3 g; in vec3 nn; flat in float id; flat in float mat; out vec4 c; uniform sampler2D uS,uD,uTiles,uBall; uniform float uAsp,uLit,uSeed,uStill; uniform vec3 uRaw,uVoid,uEye; uniform int uKind,uHomeView;
const vec3 RED=vec3(.882,.024,0.),BONE=vec3(.949,.929,.89); float h(float n){ return fract(sin(n*12.9898+uSeed)*43758.5453); }
float seen(vec2 u,float z){ float d=texture(uD,u).r*2.-1.,n=.02,f=40.; return step(z-.03,2.*n*f/(f+n-d*(f-n))); }
void main(){ if(uHomeView==1){ c=vec4(0.); return; }
  vec2 u=w.xy/-w.z*${F.toFixed(2)}/vec2(uAsp,1.)*.5+.5; vec3 paint=texture(uS,u).rgb,V=normalize(w-uEye),n=uKind==2||uKind==5?normalize(nn):normalize(cross(dFdx(w),dFdy(w))); if(dot(n,V)>0.) n=-n; if(uLit<=0.){ c=vec4(paint,1.); return; }
  vec3 L=normalize(vec3(-.45,.7,.75)); float d=max(dot(n,L),0.),s=pow(max(dot(n,normalize(L-V)),0.),uKind==2||uKind==5?60.:24.); vec2 e=vec2(.0012,0.); float z=-w.z,on=u.x<0.||u.x>1.||u.y<0.||u.y>1.||dot(n,w)>0.?0.:(seen(u+e.xy,z)+seen(u-e.xy,z)+seen(u+e.yx,z)+seen(u-e.yx,z))*.25; vec3 raw; if(uStill>0.&&id>=0.) on=0.;
  if(id<0.){ c=vec4(mix(paint,mix(uVoid,paint,on),uLit),1.); return; } // the wall: what the things shade stays bare
  if(uKind==0) raw=uRaw*(.30+.75*d)+BONE*s*.12;
  else if(uKind==2||uKind==5){ vec2 q=g.xy*.97; vec3 b=texture(uBall,vec2(q.x,-q.y)+.5).rgb; float l=dot(b,vec3(.3,.59,.11)),k=length(g.xy)*2.,iris=g.z>0.?1.-smoothstep(.40,.54,k):0.; raw=mix(BONE*smoothstep(.05,.78,l),RED*.8,smoothstep(.10,.34,b.r-b.g))*(.30+.8*d)*(1.-.45*iris)+BONE*s*.9; if(mat==1.) raw*=vec3(.5,.06,.04); if(mat==2.) raw*=vec3(1.,.1,.08); on*=.35; }
  else { float t=20.+floor(h(id)*4.),k=.8; if(abs(g.z)>.10){ vec2 y=vec2((g.x*.92+.5+floor(h(id+.5)*2.))*.5,g.y*.92/1.125+.5); k=texture(uTiles,(vec2(mod(t,8.),floor(t/8.))+vec2(y.x,1.-y.y))/vec2(8.,6.)).r; }
    raw=(mat==1.?vec3(.10,.02,.015):mat==2.?RED*1.1:mat==3.?BONE:h(id+.9)<.35?RED:BONE)*k*(.35+.8*d)+BONE*s*.12; if(uKind==3) on*=.55; }
  c=vec4(mix(paint,mix(raw,paint*(.55+.6*d),on),uLit),1.); }`;

export class Illusion {
  constructor(gl, prog, solid) {
    this.gl = gl; this.s = solid; this.P = prog(VS, FS); const at = n => gl.getAttribLocation(this.P.P, n); this.at = [at('a'), at('an'), at('part')]; this.body = {};
    solid.grid('bead', 14, 9, (x, y) => { const a = x * 6.28318, b = y * 3.14159; return [Math.sin(b) * Math.cos(a) / 2, Math.sin(b) * Math.sin(a) / 2, Math.cos(b) / 2]; });
  }
  load(j) { const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer; for (const [k, m] of Object.entries(j)) { const p = new Int16Array(raw(m.p)), n = new Int8Array(raw(m.n)), c = p.length / 3, v = new Float32Array(c * 7), S = 2.0; for (let i = 0; i < c; i++) { for (let q = 0; q < 3; q++) { v[i * 7 + q] = p[i * 3 + q] / 32767 * S; v[i * 7 + 3 + q] = n[i * 4 + q] / 127; } v[i * 7 + 6] = n[i * 4 + 3]; } this.body[k] = { b: this.s.data(v), n: c, r: m.r * S }; } }
  target(W, H) { // four samples a pixel, and the view from the one right spot
    const gl = this.gl, k = W + 'x' + H; if (this.k === k) return; this.k = k; this.f ||= gl.createFramebuffer(); this.c ||= gl.createRenderbuffer(); this.d ||= gl.createRenderbuffer(); this.hf ||= gl.createFramebuffer(); this.ht ||= gl.createTexture(); const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGB8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, this.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.d);
    this.hw = W; this.hh = H; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ht); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, W, H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.ht, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.activeTexture(gl.TEXTURE0);
  }
  can(name, s) { return name === 'blocks' || (name === 'balls' ? !!this.s.ball : !!s.tiles && (name === 'storm' || !!this.body[name] && !!this.s.ball)); }
  // rnd(k): fixed random numbers for this appearance; x: beats since it began
  draw(name, x, s, rnd, out) {
    const { gl, P: { P, u: U } } = this, S = this.s, leg = Math.floor(x / 4), v = x / 4 - leg, step = Math.floor(x) + smooth((x % 1) * 1.6), w = .45 * v + .55 * (step / 4 - leg), g = Math.sin(Math.PI * Math.min(1, Math.max(0, w))) ** 1.25; // moves in beats, home every fourth
    const lit = smooth(g * 2.2); if (lit < 1e-4) return S.flat(s);
    const still = this.still && name === 'storm' ? 1 : 0, cam = 1 - still; // master view: the camera stays home, so no bare ground shows; the pills swell up in front of the picture
    const yaw = cam * (rnd(leg) < .5 ? -1 : 1) * (.62 + .3 * rnd(leg + 9)) * Math.min(1, .25 + .6 * s.asp) * g, tilt = cam * (.12 + .28 * rnd(leg + 19)) * g, back = cam * ((this.body[name] ? .1 : .25) + .4 * rnd(leg + 29)) * g, depth = 2.35, [p, q, r, t] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)], R = [p, q * t, -q * r, 0, r, t, q, -p * t, p * r];
    const c = [0, 0, back + depth], E = [0, 1, 2].map(i => R[i * 3] * c[0] + R[i * 3 + 1] * c[1] + R[i * 3 + 2] * c[2]); E[2] -= depth; // where the camera went
    const eyes = rnd(46) < .5, body = this.body[eyes ? name + '-eyes' : name], long = name === 'car', kind = body ? (eyes ? 5 : 3) : KINDS.indexOf(name), gy = kind === 0 ? [5, 7, 9][Math.floor(rnd(41) * 3)] : kind === 1 ? 26 : 7, gx = Math.max(1, Math.round(gy * s.asp)), sch = Math.floor(rnd(42) * 3), [vo, raw] = [[[.008, 0, 0], [.882, .024, 0]], [[.882, .024, 0], [.03, .004, 0]], [[.949, .929, .89], [.882, .024, 0]]][sch];
    const by = long ? (rnd(43) < .5 ? 1 : -1) * .95 : (rnd(43) - .5) * .9, bx = long ? .16 : (rnd(44) - .5) * .8, [bp, bq, br, bt] = [Math.cos(by), Math.sin(by), Math.cos(bx), Math.sin(bx)], fit = body ? Math.min(1, s.asp * (long ? .72 : .95)) * (long ? 1.3 : 1.5) : 1;
    this.target(s.W, s.H); S.use(this.P, s); gl.uniform1i(U.uKind, kind); gl.uniformMatrix3fv(U.uR, false, R); gl.uniformMatrix3fv(U.uB, false, [bp, bq * bt, -bq * br, 0, br, bt, bq, -bp * bt, bp * br].map(z => z * fit)); gl.uniform3f(U.uPivot, 0, 0, -depth); gl.uniform3f(U.uEye, ...E); gl.uniform3f(U.uRaw, ...raw); gl.uniform3f(U.uVoid, ...vo); gl.uniform2f(U.uGrid, gx, gy);
    for (const [k, z] of Object.entries({ uOut: back, uStill: still, uLit: lit, uSeed: Math.floor(rnd(45) * 900), uSpin: s.drive % 512, uKick: s.kick * s.motion * lit, uSize: body ? body.r * (eyes ? 1.6 : 1.4) : kind === 1 ? .115 * (still ? 1.25 * lit : 1) : .30 })) gl.uniform1f(U[k], z);
    const [a, an, part] = this.at, count = body ? body.n : gx * gy, mesh = S.mesh[kind === 0 ? 'bit' : kind === 2 ? 'ball' : kind === 5 ? 'bead' : 'pill'], scene = home => { gl.uniform1i(U.uHomeView, home); gl.uniform1i(U.uKind, kind); S.tris(mesh, count); if (kind) { gl.uniform1i(U.uKind, 4); S.tris(S.mesh.wall); } };
    if (body) { gl.bindBuffer(gl.ARRAY_BUFFER, body.b); for (const [l, n, o] of [[a, 3, 0], [an, 3, 12], [part, 1, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o); gl.vertexAttribDivisor(l, 1); } }
    gl.uniform1i(U.uD, 1); gl.uniform1i(U.uTiles, 2); gl.uniform1i(U.uBall, 3); S.tex(1, null); S.tex(2, s.tiles || null); S.tex(3, S.ball || null); S.tex(0, S.skin);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hf); gl.viewport(0, 0, this.hw, this.hh); gl.clear(gl.DEPTH_BUFFER_BIT); scene(1);
    S.tex(1, this.ht); gl.bindFramebuffer(gl.FRAMEBUFFER, this.f); gl.viewport(0, 0, s.W, s.H); gl.clearColor(...vo, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); scene(0);
    if (body) for (const l of this.at) { gl.vertexAttribDivisor(l, 0); gl.disableVertexAttribArray(l); }
    S.tex(1, null); const L = S.layer(4, s.W, s.H); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, L.f); gl.blitFramebuffer(0, 0, s.W, s.H, 0, 0, s.W, s.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); S.onto(out); gl.bindTexture(gl.TEXTURE_2D, L.t); gl.generateMipmap(gl.TEXTURE_2D); S.flat(s, L.t); S.tex(0, S.skin);
  }
}
