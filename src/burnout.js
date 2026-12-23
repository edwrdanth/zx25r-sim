import * as THREE from 'three';
import { U } from './model.js';
// Asap burnout. Gumpalan asap digerakin di CPU, disebar ke kotak 3D (kerapatan + arah gerak), bayangannya dihitung dari atas ke bawah,
// lalu kabutnya ditelusuri di shader. Bekas ban di lantai digambar di peta kecil yang sama hidupnya.
const cl = (x, a, b) => x < a ? a : x > b ? b : x, rnd = Math.random, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const NX = 72, NY = 48, NZ = 32, C = .068, O = [-3.95, -NY * C / 2, 0], NN = NX * NY * NZ, MAXD = 46, VM = 4; // kotak asap: jumlah sel, ukuran sel (m), sudut awal, kerapatan maksimal (1/m)
const MX = 176, MY = 200, MR = .005, MO = [-1.24, -MY * MR / 2]; // peta bekas ban, 5 mm per titik
const NS = 48;
// derau 3D gumpal-gumpal (Worley tiga lapis) yang nyambung di semua sisi
function noise3() {
  const d = new Uint8Array(NS ** 3), o = new Float32Array(NS ** 3); let sd = 7; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const [F, w] of [[4, .55], [8, .3], [16, .15]]) {
    const P = new Float32Array(F ** 3 * 3); for (let i = 0; i < P.length; i++) P[i] = r(); const c = NS / F, W = i => (i + F) % F;
    for (let z = 0, q = 0; z < NS; z++) for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++, q++) {
      const X = (x + .5) / c, Y = (y + .5) / c, Z = (z + .5) / c, a = X | 0, b = Y | 0, e = Z | 0; let m = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const s = ((W(e + k) * F + W(b + j)) * F + W(a + i)) * 3, u = a + i + P[s] - X, v = b + j + P[s + 1] - Y, t = e + k + P[s + 2] - Z, D = u * u + v * v + t * t; if (D < m) m = D; }
      o[q] += w * Math.max(0, 1 - Math.sqrt(m) * .95);
    }
  }
  let lo = 9, hi = -9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < d.length; i++) d[i] = (o[i] - lo) / (hi - lo) * 255;
  return tex3(d, NS, NS, NS, THREE.RedFormat, true);
}
function tex3(d, x, y, z, f, rep) { const t = new THREE.Data3DTexture(d, x, y, z); t.format = f; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true; return t; }
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const f = x => x.toFixed(4), BO = `vec3(${O.map(f)})`, BS = `vec3(${[NX * C, NY * C, NZ * C].map(f)})`;
const FS = /* glsl */`uniform sampler2D z,hist,ct; uniform highp sampler3D gA,gB,nz; uniform mat4 iv; uniform vec3 cp,lo,hi,kd,eK,eT,eA; uniform vec3 hp[7]; uniform float tm,sd,nt,k,fr,kk,brk,fire; uniform vec4 lt; varying vec2 u;
const vec3 BO=${BO},BS=${BS};
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float pl(vec3 p,int i,float r){ vec3 d=p-hp[i]; float q=dot(d,d); return exp(-sqrt(q)*1.5)/(q+r); }
void main(){
  vec4 w=iv*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.); vec3 d=w.xyz/w.w-cp; float D=length(d); d/=D; vec3 id=1./(abs(d)+1e-5)*sign(d+1e-9);
  vec3 a=(lo-cp)*id,b=(hi-cp)*id,m0=min(a,b),m1=max(a,b); float t0=max(max(m0.x,max(m0.y,m0.z)),.05),t1=min(min(m1.x,min(m1.y,m1.z)),D); vec4 o=vec4(0.,0.,0.,1.);
  if(t1>t0){
    float ds=max((t1-t0)/float(STEPS),.03),j=ign(gl_FragCoord.xy+sd*5.588238),T=1.; vec3 L=vec3(0.); float cs=dot(d,kd),hg=.55+.9*pow(max(0.,cs),3.)+.12*cs*cs;
    float f1=fract(tm*.85),f2=fract(tm*.85+.5),w1=1.-abs(2.*f1-1.),w2=1.-w1; vec3 s1=vec3(floor(tm*.85)*.37),s2=vec3(floor(tm*.85+.5)*.61+.4);
    for(int i=0;i<STEPS;i++){ float t=t0+(float(i)+j)*ds; if(t>t1||T<.015) break; vec3 p=cp+d*t,g=(p-BO)/BS; vec4 A=texture(gA,g); float r=A.r*A.r*${f(MAXD)}; if(r<.02) continue;
      vec3 e=smoothstep(vec3(0.),vec3(.12,.12,.16),g)*smoothstep(vec3(0.),vec3(.1,.12,.2),1.-g); r*=e.x*e.y*(g.z<.5?1.:e.z)*smoothstep(.12,.9,t);
      vec3 v=(A.gba-.5)*${f(VM * 2)}; v*=.9/max(.9,length(v)); vec3 q=p*vec3(1.05,1.05,1.2)-vec3(0.,0.,tm*.05); vec3 q1=q-v*(f1-.5)*1.05+s1,q2=q-v*(f2-.5)*1.05+s2;
      float n=texture(nz,q1).r*w1+texture(nz,q2).r*w2,h=texture(nz,(w1>.5?q1:q2)+kd*.1).r-(w1>.5?texture(nz,q1).r:texture(nz,q2).r); n=n*.72+.28*texture(nz,(w1>.5?q1:q2)*2.7+.3).r;
      float c=clamp(A.r*2.3,0.,1.),er=(1.-n)*(.98-.3*c),x=clamp((c-er)/(1.-er),0.,1.); x*=x*(3.-2.*x)*.5+.5; float s=min(r,15.)*x*(.3+1.7*n*n+x*.4); if(s<.004) continue;
      vec4 B=texture(gB,g); float bs=textureLod(ct,(p.xy-kd.xy/kd.z*p.z)/vec2(4.8,3.2)+.5,0.).a*(1.-smoothstep(.25,1.05,p.z)); float tk=B.r*(1.-.8*bs),em=clamp(1.-h*2.3,.3,1.7)*(.62+.6*n);
      vec3 S=(eK*(tk*hg*em+.26*sqrt(sqrt(max(tk,1e-4)))*em)+eT*(B.g*.6*em+.24*sqrt(sqrt(B.g)))+eA*(.22+.78*B.g)*(.55+.45*em))*nt;
      vec3 gl=vec3(0.); if(kk>.001) gl+=vec3(1.,.014,.006)*kk*(.05+brk*1.3)*pl(p,5,.012); if(lt.z>.001) gl+=vec3(1.,.3,.015)*lt.z*.5*(pl(p,3,.01)+pl(p,1,.01)); if(lt.w>.001) gl+=vec3(1.,.3,.015)*lt.w*.5*(pl(p,4,.01)+pl(p,2,.01)); if(fire>.001) gl+=vec3(1.,.4,.09)*fire*2.4*pl(p,6,.02);
      float a2=1.-exp(-s*ds); L+=T*a2*(S*vec3(.8,.81,.83)+gl*.55)*.31831; T*=1.-a2; }
    o=vec4(L,T); }
  gl_FragColor=mix(texture2D(hist,u),o,k); }`;
const CP = /* glsl */`uniform sampler2D t,z,s; uniform vec2 r,nf; uniform float mf; varying vec2 u; float ln(vec2 p){ float q=texture2D(z,p).r; return min(mf,nf.x*nf.y/(nf.y-q*(nf.y-nf.x))); } // jarak dibatasin sampai ujung asap biar garis lantai-tembok nggak ikut kecetak
void main(){ vec2 p=u*r-.5,i=floor(p),f=p-i; float c=ln(u),W=0.; vec4 S=vec4(0.); for(int k=0;k<4;k++){ vec2 o=vec2(float(k&1),float(k>>1)),q=(i+o+.5)/r; float w=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y)+.002; w*=1./(.006+abs(ln(q)-c)/c); S+=texture2D(s,q)*w; W+=w; } S/=W; gl_FragColor=vec4(texture2D(t,u).rgb*S.a+S.rgb,1.); }`;
export class Smoke {
  constructor() {
    const N = this.N = 320; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'a', 'l', 'g', 'm', 'r']) this[k] = new Float32Array(N); this.a.fill(1); this.l.fill(0); this.n = 0; this.i = 0; this.em = 0; this.t = 0; this.act = false; this.lim = N; this.ph = 0; this.pt = 0;
    this.D = new Float32Array(NN); this.M = new Float32Array(NN * 4); this.K = new Float32Array(NN).fill(1); this.T = new Float32Array(NN).fill(1); this.da = new Uint8Array(NN * 4); this.db = new Uint8Array(NN * 2).fill(255); for (let i = 0; i < NN; i++) this.da[i * 4 + 1] = this.da[i * 4 + 2] = this.da[i * 4 + 3] = 128;
    this.tA = tex3(this.da, NX, NY, NZ, THREE.RGBAFormat); this.tB = tex3(this.db, NX, NY, NZ, THREE.RGFormat); this.box = null;
    // bekas ban
    this.mk = new Float32Array(MX * MY); this.md = new Uint8Array(MX * MY); const tm = this.tm = new THREE.DataTexture(this.md, MX, MY, THREE.RedFormat); tm.unpackAlignment = 1; tm.minFilter = tm.magFilter = THREE.LinearFilter; tm.needsUpdate = true; this.mt = 0; this.mark = 0; this.st = Float32Array.from({ length: 64 }, () => .35 + .65 * rnd());
    // dipakai lantai: bayangan asap, pantulan asap, bekas ban
    this.fl = { uSA: { value: this.tA }, uSB: { value: this.tB }, uSm: { value: 0 }, uTm: { value: tm }, uMk: { value: 0 }, uSk: { value: V3(1, 1, 1) } };
  }
  // GPU: disiapin sesudah studio jadi
  init(renderer, studio) {
    this.R = renderer; const E = l => { const c = l.color; return V3(c.r, c.g, c.b).multiplyScalar(l.intensity); }, eK = E(studio.key), eT = E(studio.top), s0 = U.uSH.value[0], eA = V3(s0.x, s0.y, s0.z).multiplyScalar(.282095 * 3.1416), kd = this.kd = studio.key.position.clone().sub(studio.key.target.position).normalize(); this.td = studio.top.position.clone().sub(studio.top.target.position).normalize();
    this.fl.uSk.value.copy(eK).multiplyScalar(.5).addScaledVector(eT, .3).addScaledVector(eA, .6).multiplyScalar(.31831); this.eA = eA;
    const M = (u, fs, d) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: VS, fragmentShader: fs, defines: d || {} }), v = x => ({ value: x });
    this.fm = M({ z: v(null), hist: v(null), ct: studio.fu.uCt, gA: v(this.tA), gB: v(this.tB), nz: v(noise3()), iv: v(new THREE.Matrix4()), cp: v(V3()), lo: v(V3()), hi: v(V3()), kd: v(kd), eK: v(eK), eT: v(eT), eA: v(eA), hp: studio.fu.uHp, tm: v(0), sd: v(0), nt: U.uNt, k: v(1), kk: U.uKey, brk: U.uBrk, fire: U.uFire, lt: U.uLt }, FS, { STEPS: 40 }); this.fc = M({ t: v(null), z: v(null), s: v(null), r: v(new THREE.Vector2()), nf: v(new THREE.Vector2(.05, 60)), mf: v(60) }, CP);
    this.sq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.sq.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.sq); this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.vp = new THREE.Matrix4(); this.q = 2;
  }
  resize(w, h, q) { const k = q > 1 ? .5 : q ? .45 : .38, x = Math.max(2, w * k | 0), y = Math.max(2, h * k | 0), o = { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false }; if (this.s0) { this.s0.dispose(); this.s1.dispose(); } this.s0 = new THREE.WebGLRenderTarget(x, y, o); this.s1 = new THREE.WebGLRenderTarget(x, y, o); this.fc.uniforms.r.value.set(x, y); const S = q > 1 ? 44 : q ? 34 : 26; if (this.fm.defines.STEPS !== S) { this.fm.defines.STEPS = S; this.fm.needsUpdate = true; } this.q = q; this.lim = q > 1 ? this.N : q ? 240 : 170; this.fresh = true; }
  // shader dipanasin duluan biar burnout pertama nggak patah
  async warm() { for (const m of [this.fm, this.fc]) { this.sq.material = m; await this.R.compileAsync(this.sc, this.oc).catch(() => {}); } }
  go(m, t) { this.sq.material = m; this.R.setRenderTarget(t); this.R.render(this.sc, this.oc); }
  pass(cam, src, depth, dst) {
    const u = this.fm.uniforms, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let mv = this.fresh ? 9 : 0; for (let i = 0; i < 16; i++) mv += Math.abs(vp.elements[i] - this.vp.elements[i]); this.vp.copy(vp); u.iv.value.copy(vp).invert(); u.cp.value.setFromMatrixPosition(cam.matrixWorld); u.z.value = depth; u.hist.value = this.s0.texture; u.k.value = this.fresh ? 1 : mv > .004 ? .7 : .34; this.fresh = false; u.sd.value = this.sf = ((this.sf || 0) + 1) % 32; u.tm.value = this.t % 600; u.lo.value.set(...this.box[0]); u.hi.value.set(...this.box[1]);
    this.go(this.fm, this.s1); [this.s0, this.s1] = [this.s1, this.s0]; const c = this.fc.uniforms; c.t.value = src; c.z.value = depth; c.s.value = this.s0.texture; c.nf.value.set(cam.near, cam.far); let mf = 0; for (let i = 0; i < 8; i++) mf = Math.max(mf, -V3(this.box[i & 1][0], this.box[i >> 1 & 1][1], this.box[i >> 2][2]).applyMatrix4(cam.matrixWorldInverse).z); c.mf.value = Math.max(.1, mf); this.go(this.fc, dst);
  }
  add(x, y, z, vx, vy, vz, m, g, l) { let i = this.i, t = 0; while (t++ < this.lim && this.a[i] < this.l[i]) i = (i + 1) % this.lim; this.i = (i + 1) % this.lim; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.a[i] = 0; this.l[i] = l; this.m[i] = m; this.g[i] = g; this.r[i] = .07; }
  clear() { if (!this.act && !this.mark) return; this.l.fill(0); this.a.fill(1); this.act = false; this.fl.uSm.value = 0; }
  // ax: as roda belakang, yaw: arah motor, R: jari-jari ban
  update(dt, sim, ax, yaw, ex) {
    if (ex > .02) { this.clear(); this.fl.uMk.value = 0; return; } this.t += dt; const sk = sim.skid, T = this.t, cy = Math.cos(yaw), sy = Math.sin(yaw), u = sim.u, R = .3057, wind = sim.v, W = (x, y, z, vx, vy, vz, m, g, l) => this.add(ax.x + x * cy - y * sy, ax.y + x * sy + y * cy, z, vx * cy - vy * sy, vx * sy + vy * cy, vz, m, g, l);
    this.em += dt * (sk > .02 ? 66 * Math.pow(sk, .7) * (.4 + .6 * sim.heat) * this.lim / this.N : sim.heat > .3 && this.act ? 7 * sim.heat : 0);
    while (this.em > 1) {
      this.em--; const h = .3 + .7 * sim.heat, s = .55 + .45 * Math.min(1, u / 14), m = .05 * h * (.6 + .8 * rnd()) * this.N / this.lim, l = 3.4 + 3 * rnd() + sim.heat;
      if (sk <= .02) W(-.1 - .15 * rnd(), (rnd() - .5) * .12, .02 + .2 * rnd(), -.1, (rnd() - .5) * .2, .3, m * .3, .6, 1.6 + rnd());
      else if (rnd() < .22) { const f = .2 + 1.1 * rnd(), k = u * (.05 + .08 * rnd()); W(-Math.sin(f) * (R + .02), (rnd() - .5) * .14, R - Math.cos(f) * (R + .01), -Math.cos(f) * k - .5 - 1.3 * rnd(), (rnd() - .5) * 1.4, Math.sin(f) * k * .8, m * .6, 1 + .35 * rnd(), l * .75); } // keseret ban ke atas
      else { const e = rnd() * rnd(); W(-.05 - .1 * rnd(), (rnd() - .5) * .16, .025 + .03 * rnd(), -(.9 + 4 * e) * s, (rnd() - .5) * 2.6 * s, .1 + .5 * rnd(), m, .85 + .4 * rnd(), l); }
    }
    let n = 0, gx = 0, gy = 0, gz = 0, gm = 0; for (let i = 0; i < this.lim; i++) if (this.a[i] < this.l[i]) { gx += this.x[i]; gy += this.y[i]; gz += this.z[i]; gm++; } if (gm) { gx /= gm; gy /= gm; gz /= gm; }
    const dr = Math.exp(-dt * 2.3), S = Math.sin, k1 = 2.1, k2 = 4.7;
    for (let i = 0; i < this.lim; i++) {
      if (this.a[i] >= this.l[i]) continue; n++; const a = this.a[i] += dt, x = this.x[i], y = this.y[i], z = this.z[i], e = Math.min(1, a / .8), A = .42 * e, B = .27 * e;
      // pusaran (nggak punya sumber/lubang) + naik karena panas + saling dorong
      const tx = A * (S(k1 * z + T * .7) + S(k1 * y + 1.7 - T * .4)) * .7 + B * (S(k2 * z - T * 1.3) + S(k2 * y + T * .9 + 2)) * .7 - wind, ty = A * (S(k1 * x + T * .5 + .6) + S(k1 * z * 1.1 - T * .6)) * .7 + B * (S(k2 * x + T * 1.1) + S(k2 * z + 4 + T * .8)) * .7, tz = (A * (S(k1 * y + T * .8) + S(k1 * x - T * .5 + 3)) * .55 + B * (S(k2 * y - T) + S(k2 * x + T * 1.2 + 1)) * .7) * Math.min(1, z * 3) + (.16 + .52 * Math.min(1, a / 1.3)) * Math.exp(-a / 5) * (.16 + 1.3 * (i * .618 % 1));
      const p = .15 * Math.min(1, gm / 120), ux = tx + p * (x - gx), uy = ty + p * 1.5 * (y - gy); this.vx[i] = ux + (this.vx[i] - ux) * dr; this.vy[i] = uy + (this.vy[i] - uy) * dr; this.vz[i] = tz + (this.vz[i] - tz) * dr;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt; const r = this.r[i] = .065 + (.44 * (1 - Math.exp(-a / 1.5)) + .035 * a) * this.g[i]; if (this.z[i] < r * .3) { this.z[i] = r * .3; if (this.vz[i] < 0) this.vz[i] = 0; } if (this.x[i] < O[0] - .4 || Math.abs(this.y[i]) > 2.2) this.a[i] = 99;
    }
    this.n = n; this.stamp(dt, sim, ax, cy, sy); this.fl.uMk.value = this.mark > .004 ? 1 : 0;
    if (!n) { if (this.act) { this.act = false; this.fl.uSm.value = 0; this.fresh = true; } return; }
    this.act = true; if (!this.fl.uSm.value) { this.grid(); this.light(); this.ph = 0; this.fl.uSm.value = 1; return; }
    this.pt += dt; if (this.pt < 1 / 90) return; this.pt = 0; if (this.ph ^= 1) this.grid(); else this.light(); // kerjaan berat dibagi: sekali sebar asap, sekali hitung cahaya
  }
  // sebar gumpalan ke kotak: M = arah gerak x massa (3) + massa
  grid() {
    const M = this.M, D = this.D, da = this.da, q = [NX, NY, NZ, 0, 0, 0], w0 = this.was; if (w0) for (let k = w0[2]; k < w0[5]; k++) for (let j = w0[1]; j < w0[4]; j++) { const o = (k * NY + j) * NX; M.fill(0, (o + w0[0]) * 4, (o + w0[3]) * 4); }
    for (let p = 0; p < this.lim; p++) {
      const a = this.a[p], l = this.l[p]; if (a >= l) continue; const r = Math.max(this.r[p], C * 1.35), i2 = 1 / (r * r), X = (this.x[p] - O[0]) / C - .5, Y = (this.y[p] - O[1]) / C - .5, Z = this.z[p] / C - .5, c = r / C, x0 = Math.max(0, Math.ceil(X - c)), x1 = Math.min(NX - 1, Math.floor(X + c)), y0 = Math.max(0, Math.ceil(Y - c)), y1 = Math.min(NY - 1, Math.floor(Y + c)), z0 = Math.max(0, Math.ceil(Z - c)), z1 = Math.min(NZ - 1, Math.floor(Z + c)); if (x1 < x0 || y1 < y0 || z1 < z0) continue;
      const fd = 1 - a / l, A = this.m[p] * Math.min(1, a / .06 + .3) * Math.min(1, fd * 1.9) / (.957 * r * r * r), vx = this.vx[p], vy = this.vy[p], vz = this.vz[p]; if (x0 < q[0]) q[0] = x0; if (y0 < q[1]) q[1] = y0; if (z0 < q[2]) q[2] = z0; if (x1 + 1 > q[3]) q[3] = x1 + 1; if (y1 + 1 > q[4]) q[4] = y1 + 1; if (z1 + 1 > q[5]) q[5] = z1 + 1;
      for (let k = z0; k <= z1; k++) { const dz = (k - Z) * C, dz2 = dz * dz * i2; for (let j = y0; j <= y1; j++) { const dy = (j - Y) * C, d2 = dz2 + dy * dy * i2; if (d2 >= 1) continue; const h = Math.sqrt(1 - d2) * c, i0 = Math.max(x0, Math.ceil(X - h)), i1 = Math.min(x1, Math.floor(X + h)); let o = ((k * NY + j) * NX + i0) * 4; for (let i = i0; i <= i1; i++, o += 4) { const dx = (i - X) * C, w = 1 - d2 - dx * dx * i2, m = w * w * A; M[o] += m * vx; M[o + 1] += m * vy; M[o + 2] += m * vz; M[o + 3] += m; } } }
    }
    const u = w0 ? q.map((v, i) => i < 3 ? Math.min(v, w0[i]) : Math.max(v, w0[i])) : q, iv = 127 / VM; this.was = q; const b0 = [0, 1, 2].map(i => Math.max(0, q[i] - 1)), b1 = [NX, NY, NZ].map((n, i) => Math.min(n, q[i + 3] + 1)); this.box = [b0.map((v, i) => O[i] + v * C), b1.map((v, i) => O[i] + v * C)];
    for (let k = u[2]; k < u[5]; k++) for (let j = u[1]; j < u[4]; j++) for (let o = (k * NY + j) * NX + u[0], e = o + u[3] - u[0]; o < e; o++) { const a = o * 4, m = D[o] = M[a + 3]; if (m > 0) { const s = iv / m; da[a] = Math.min(255, Math.sqrt(m / MAXD) * 255 + .5); da[a + 1] = cl(128 + M[a] * s, 0, 255); da[a + 2] = cl(128 + M[a + 1] * s, 0, 255); da[a + 3] = cl(128 + M[a + 2] * s, 0, 255); } else da[a] = 0; }
    this.tA.needsUpdate = true;
  }
  // seberapa banyak cahaya sampai: disapu dari lapisan atas ke bawah searah lampu
  light() {
    const D = this.D, K = this.K, T = this.T, db = this.db, L = NX * NY, top = this.was[5], end = Math.max(top, this.lt || 0); this.lt = top; K.fill(1, top * L); T.fill(1, top * L);
    const sweep = (G, d) => {
      const sx = d.x / d.z, sy = d.y / d.z, ds = C / d.z * .5, fx = Math.floor(sx), fy = Math.floor(sy), u = sx - fx, v = sy - fy, w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], [w0, w1, w2, w3] = w;
      for (let k = top - 1; k >= 0; k--) { const up = (k + 1) * L, last = k === NZ - 1; for (let j = 0; j < NY; j++) {
        const o0 = (k * NY + j) * NX, a = j + fy, b = a + 1, ra = up + a * NX + fx, rb = ra + NX, tight = !last && a >= 0 && b < NY, i0 = tight ? Math.max(0, -fx) : NX, i1 = tight ? Math.min(NX, NX - 1 - fx) : NX;
        for (let i = 0; i < NX; i++) { if (i === i0 && i0 < i1) i = i1; if (i >= NX) break; let t = 0, h = 0; for (let n = 0; n < 4; n++) { const x = i + fx + (n & 1), y = a + (n >> 1); if (last || x < 0 || x >= NX || y < 0 || y >= NY) t += w[n]; else { const p = up + y * NX + x; t += w[n] * G[p]; h += w[n] * D[p]; } } h = (h + D[o0 + i]) * ds; G[o0 + i] = h > 0 ? t / (1 + h + h * h * .5) : t; }
        for (let i = i0; i < i1; i++) { const A = ra + i, B = rb + i, t = w0 * G[A] + w1 * G[A + 1] + w2 * G[B] + w3 * G[B + 1], h = (w0 * D[A] + w1 * D[A + 1] + w2 * D[B] + w3 * D[B + 1] + D[o0 + i]) * ds; G[o0 + i] = h > 0 ? t / (1 + h + h * h * .5) : t; } } }
    };
    sweep(K, this.kd); sweep(T, this.td); for (let i = 0, b = 0, e = end * L; i < e; i++, b += 2) { db[b] = K[i] * 255; db[b + 1] = T[i] * 255; } this.tB.needsUpdate = true;
  }
  // ban ngegesek = karet nempel di lantai, pudar sendiri pelan-pelan
  stamp(dt, sim, ax, cy, sy) {
    const sk = sim.skid, on = sk > .04; if (!on && !this.mark) return; const m = this.mk; this.mt += dt;
    if (on) { const w = .062, l = .085, x0 = Math.floor((ax.x - .13 - MO[0]) / MR), x1 = Math.ceil((ax.x + .11 - MO[0]) / MR), y0 = Math.floor((ax.y - .1 - MO[1]) / MR), y1 = Math.ceil((ax.y + .1 - MO[1]) / MR), g = dt * 1.5 * sk; for (let j = Math.max(0, y0); j < Math.min(MY, y1); j++) for (let i = Math.max(0, x0); i < Math.min(MX, x1); i++) { const dx = MO[0] + (i + .5) * MR - ax.x, dy = MO[1] + (j + .5) * MR - ax.y, a = dx * cy + dy * sy + .01, b = -dx * sy + dy * cy; if (Math.abs(b) > w || a < -l * 1.5 || a > l) continue; const e = Math.min(1, (w - Math.abs(b)) * 90) * Math.min(1, (l - a) * 40) * Math.min(1, (a + l * 1.5) * 16), s = this.st[Math.floor((b + w) / (2 * w) * 63.9)], o = j * MX + i; m[o] += (Math.min(1, .45 + .6 * s) - m[o]) * Math.min(1, g * e * s); } this.mark = 1; }
    if (this.mt > .05) { const k = Math.exp(-this.mt * (sim.v > 1.5 ? .9 : on ? .004 : .028)); this.mt = 0; let h = 0; for (let i = 0; i < m.length; i++) { const v = m[i] *= k; if (v > h) h = v; this.md[i] = v * 255; } this.mark = h > .012 ? h : 0; if (!this.mark) m.fill(0); this.tm.needsUpdate = true; }
  }
}
// potongan shader buat lantai
export const FLOOR = {
  pars: `uniform highp sampler3D uSA,uSB; uniform sampler2D uTm; uniform float uSm,uMk; uniform vec3 uSk; const vec3 zBO=${BO},zBS=${BS}; float zxIn(vec3 g){ vec2 e=smoothstep(vec2(0.),vec2(.1),g.xy)*smoothstep(vec2(0.),vec2(.1),1.-g.xy); return e.x*e.y; }`,
  // bekas ban + bayangan asap (sebelum cahaya lantai dihitung)
  pre: `vec3 zS=vec3(1.); if(uMk>.5){ vec2 g=(vP.xy-vec2(${MO.map(f)}))/vec2(${f(MX * MR)},${f(MY * MR)}); if(g.x>0.&&g.y>0.&&g.x<1.&&g.y<1.){ float k=texture2D(uTm,g).r; k*=.82+.18*smoothstep(.05,.2,al); al=mix(al,.011,k*.93); ro=mix(ro,.46,k*.7); } }
  if(uSm>.5){ vec3 g=(vec3(vP.xy,.03)-zBO)/zBS; float w=zxIn(g); vec2 b=texture(uSB,g).rg; zS.x=mix(1.,b.x,w); zS.y=mix(1.,b.y,w); zS.z=mix(1.,.35+.65*b.y,w); E*=zS; }`,
  // asap kepantul di lantai
  post: `if(uSm>.5){ float a=0.,l=0.,j=.25+.5*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<16;i++){ float k=float(i)+j,t=.0063*k*k; vec3 p=vP+R*t,g=(p-zBO)/zBS; if(g.z>1.) break; float d=texture(uSA,g).r; d=d*d*${f(MAXD)}*zxIn(g)*(.0126*k+.003)*(1.-a); a+=(1.-a)*(1.-exp(-d*.8)); l+=d*texture(uSB,g).r; } sp=mix(sp,uSk*uNt*uFl.y*(.35+.65*min(1.,l)),a*(1.-.6*rf.a)); }`,
};
