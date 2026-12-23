import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { U, CPB } from './model.js';
// Lihat angin: garis aliran dan tekanan di bodi, dari simulasi udara kasar di model ini (5 sudut: -48, -24, 0, 24, 48 derajat).
const VS = /* glsl */`
uniform highp isampler2D tS; uniform vec3 uM; uniform float uT,uN,uL,uPx; varying vec4 vC; varying float vE;
vec4 at(float s,float l,float i,out float r){ ivec4 t=texelFetch(tS,ivec2(int(i+.5),int(s*uL+l+.5)),0); r=float(t.w&255)/400.; return vec4(vec3(t.xyz)/1e4,float(t.w>>8)/72.); }
float R(float x){ return fract(sin(x*12.9898)*43758.547); }
vec4 pt(float i,float l,out float r){ float a,b; i=clamp(i,0.,uN-1.); vec4 p=mix(at(uM.x,l,i,a),at(uM.y,l,i,b),uM.z); r=mix(a,b,uM.z); float q=(i-uT)*.21+l*2.4,w=min(r,.4)*.065*smoothstep(8.,40.,i); p.xyz+=vec3(.5*sin(q*.7+l),sin(q)+.5*sin(q*1.9+l*3.),.8*cos(q*1.13+l*5.))*w; p.z=max(p.z,.01); return p; }
void main(){ float i=position.x,l=position.y,r,r2; vec4 p=pt(i,l,r),a=pt(i-1.,l,r2),b=pt(i+1.,l,r2); vec3 t=b.xyz-a.xyz; vec3 v=cameraPosition-p.xyz; float D=length(v); v/=D; vec3 n=cross(t,v); float k=length(n); n=k>1e-5?n/k:vec3(0.,0.,1.);
  float u=fract((uT-i)/46.+R(l+3.)),pu=exp(-u*5.2)*smoothstep(0.,.035,u); float w=max(.0026+.0034*pu,uPx*D*(.75+.55*pu)); p.xyz+=n*position.z*w; vE=position.z;
  float s=p.w; vec3 c0=vec3(.03,.2,1.),c1=vec3(.1,.62,1.),c2=vec3(.86,.94,.95),c3=vec3(1.,.36,.02); vec3 c=s<.45?mix(c0,c1,s/.45):s<.95?mix(c1,c2,(s-.45)/.5):mix(c2,c3,clamp((s-.98)/.24,0.,1.));
  vC=vec4(c*(.85+.95*pu),(.13+.8*pu)*smoothstep(0.,16.,i)*(1.-smoothstep(uN-34.,uN-3.,i))*smoothstep(.35,.95,D)*smoothstep(0.,.0015,k)); gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz,1.); }`;
const FS = 'uniform float uK; varying vec4 vC; varying float vE; void main(){ gl_FragColor=vec4(vC.rgb,vC.a*uK*max(0.,1.-vE*vE*vE*vE)); }';
export class Aero {
  constructor(j, bin) {
    this.on = false; this.k = 0; this.kp = 0; const n = j.samples, L = j.lines, P = new Float32Array(n * L * 6), I = new Uint32Array((n - 1) * L * 6); let q = 0; for (let l = 0; l < L; l++) for (let i = 0; i < n; i++) { const o = (l * n + i) * 2; P.set([i, l, -1, i, l, 1], o * 3); if (i < n - 1) { I.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], q); q += 6; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); this.u = { tS: { value: null }, uM: { value: new THREE.Vector3(2, 2, 0) }, uT: { value: 0 }, uN: { value: n }, uL: { value: L }, uPx: { value: .001 }, uK: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false; this.j = j; this.ready = this.init(j, bin);
  }
  async init(j, bin) {
    await MeshoptDecoder.ready; const n = j.samples, h = j.lines * j.sets, a = new Uint8Array(n * h * 8); MeshoptDecoder.decodeVertexBuffer(a, n * h, 8, bin.subarray(j.a[0], j.a[0] + j.a[1])); const t = new THREE.DataTexture(new Int16Array(a.buffer), n, h, THREE.RGBAIntegerFormat, THREE.ShortType); t.internalFormat = 'RGBA16I'; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; this.u.tS.value = t;
    const [x, y, z] = CPB.n, b = new Uint8Array(x * y * z * j.sets); MeshoptDecoder.decodeVertexBuffer(b, b.length / 4, 4, bin.subarray(j.b[0], j.b[0] + j.b[1])); const c = new THREE.Data3DTexture(b, x, y, z * j.sets); c.format = THREE.RedFormat; c.type = THREE.UnsignedByteType; c.minFilter = c.magFilter = THREE.LinearFilter; c.unpackAlignment = 1; c.needsUpdate = true; U.uCp.value = c;
  }
  // m: 0 mati, 1 garis angin, 2 tekanan. show: 0 kalau part lagi dibongkar
  frame(dt, sim, m, show) {
    const f = (a, t) => { const v = a + (t - a) * Math.min(1, dt * 6); return Math.abs(v - t) < .004 ? t : v; }; this.k = f(this.k, m ? (m === 2 ? .42 : 1) * show : 0); this.kp = f(this.kp, m === 2 ? show : 0); this.u.uK.value = this.k; U.uAe.value = this.kp; this.mesh.visible = this.k > 0; this.on = this.mesh.visible || this.kp > 0; if (!this.on) return;
    const d = Math.max(0, Math.min(4, (sim.th > 0 ? sim.th : -sim.ph) * 57.29578 / 24 + 2)), a = Math.min(3, Math.floor(d)); this.u.uM.value.set(a, a + 1, d - a); U.uCm.value.set(a, a + 1, d - a, 0); const v = sim.v < .8 ? 27.8 : sim.v; this.u.uT.value = (this.u.uT.value + dt * (1.25 + v * .055) / this.j.dt) % 46000; // diperlambat biar kelihatan
  }
}
