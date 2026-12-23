import * as THREE from 'three';
import { U } from './model.js';
// Backfire: sisa bensin kebakar di knalpot. Kapan meletupnya ngikut mesin, apinya kabut 3D yang dihitung di shader.
const cl = (x, a, b) => x < a ? a : x > b ? b : x, LIP = [-.4253, -.1712, .2992], DIR = [-.898, -.094, .43], R = .085, LEN = .46;
const VS = 'varying vec3 vL; varying vec3 vC; uniform mat4 uInv; void main(){ vL=position; vC=(uInv*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// koordinat lokal: x dari bibir knalpot ke luar (meter), y z melintang
const FS = /* glsl */`varying vec3 vL; varying vec3 vC; uniform float uA,uI,uSd,uPow; uniform vec3 uHi,uLo;
float h(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ vec3 d=normalize(vL-vC), a=(uLo-vC)/d, b=(uHi-vC)/d, m=max(a,b); float t1=min(m.x,min(m.y,m.z)), t0=distance(vL,vC), st=(t1-t0)/26.; if(st<=0.) discard;
  float L=(.16+.27*uI)*(.55+.45*(1.-(1.-uA)*(1.-uA))), tail=smoothstep(.35,1.,uA)*L*.62, fade=(1.-smoothstep(.45,1.,uA))*smoothstep(-.08,.03,uA+.06); vec3 c=vec3(0.); float T=0.;
  for(int i=0;i<26;i++){ vec3 p=vC+d*(t0+st*(float(i)+ign(gl_FragCoord.xy+uSd*7.))); float x=p.x/L; if(x>1.25||p.x<0.) continue;
    vec3 q=vec3(p.x*13.-uA*4.2+uSd*13.,p.yz*24.+uSd*5.); float w=n3(q)*.62+n3(q*2.3+4.1)*.38; vec3 q2=q*1.9+vec3(-uA*3.,w*1.6,w); float w2=n3(q2)*.6+n3(q2*2.1)*.4;
    float r=length(p.yz+(vec2(w,w2)-.5)*(.012+.075*x*uI)); float rr=(.017+.034*pow(max(x,0.),.7)*(.55+.75*uI))*(1.-smoothstep(.72,1.2,x)*.8);
    float e=(1.-r/rr)*.95+(w2-.52)*(1.1+1.5*x)+(w-.5)*.6; e-=smoothstep(.55,1.15,x)*.9+smoothstep(tail+.03,tail-.02,p.x)*step(.001,tail)*1.2; float k=smoothstep(0.,.62,e); if(k<=0.) continue;
    float heat=clamp(k*(1.18-.62*x)*(1.15-.55*uA)+.12*(w2-.5),0.,1.); vec3 F=mix(vec3(.7,.028,.001),vec3(1.,.13,.006),smoothstep(.08,.45,heat)); F=mix(F,vec3(1.,.33,.035),smoothstep(.45,.85,heat)); F=mix(F,vec3(1.,.7,.3),smoothstep(.85,1.,heat));
    float bl=(1.-smoothstep(.02,.3,x))*(1.-smoothstep(.3,.9,uA)); F=mix(F,vec3(.16,.34,1.)*1.25,bl*(1.-smoothstep(.35,.95,k))*.85);
    c+=F*k*(.2+heat*heat*heat*3.1)*st*(1.-T*.35); T=min(1.,T+k*st*16.); }
  gl_FragColor=vec4(c*uPow*fade*uI,0.); }`;
export class Backfire {
  constructor() {
    this.on = true; this.q = []; this.t = 0; this.peak = 0; this.armed = false; this.nl = 0; this.a = 9; this.life = .1; this.i = 0; this.glow = 0; this.out = []; this.hold = -1;
    const g = new THREE.BoxGeometry(LEN + .1, R * 2, R * 2).translate((LEN + .1) / 2, 0, 0), u = this.u = { uA: { value: 0 }, uI: { value: 1 }, uSd: { value: 0 }, uPow: { value: 50 }, uInv: { value: new THREE.Matrix4() }, uLo: { value: new THREE.Vector3(0, -R, -R) }, uHi: { value: new THREE.Vector3(LEN + .1, R, R) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 50; m.visible = false;
    const X = new THREE.Vector3(...DIR).normalize(), Y = new THREE.Vector3(0, 1, 0).addScaledVector(X, -X.y).normalize(), Z = X.clone().cross(Y); this.loc = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...LIP);
  }
  // I: 0..1 besar letupan
  fire(I) { this.out.push(I); if (this.a < .55 && I < this.i * .8 && this.hold < 0) return; this.a = 0; this.life = .075 + .06 * I; this.i = I; this.u.uSd.value = Math.random() * 9; }
  frame(dt, sim, ex) {
    this.t += dt; const run = sim.state === 'run' && sim.key, o = run ? sim.open || 0 : 0, r = sim.rpm, ok = this.on && ex < .02 && run, add = (d, I, k) => this.q.push({ t: this.t + d, I, k }), rnd = Math.random;
    if (ok) {
      // gas ditutup mendadak dari putaran tinggi: rentetan letupan
      if (o > .55 && r > 7500) { this.peak = Math.max(this.peak * (1 - dt * .8), cl((r - 7500) / 8500, 0, 1)); this.armed = this.t; }
      else if (o < .12 && this.armed && this.t - this.armed < .3 && r > 8500 && !(sim.shift > 0)) { const p = this.peak, n = 3 + Math.round(p * 5 + rnd() * 2), h = rnd() < .3 + .35 * p ? 1 : -1; let d = .045 + rnd() * .045; for (let i = 0; i < n; i++) { const f = 1 - .55 * i / n; add(d, cl(i === 0 ? .66 + .22 * p + .12 * rnd() : i === h ? .56 + .3 * rnd() * (.4 + .6 * p) : (.2 + .42 * rnd() * rnd() + .1 * p) * f + (rnd() < .12 ? .25 : 0), .14, 1), 1); d += .045 + rnd() * rnd() * (.13 + .035 * i); } this.armed = 0; this.peak = 0; }
      else if (this.armed && this.t - this.armed > .3) this.armed = 0;
      for (const e of sim.ev) if (e === 'gear') { if (sim.dir > 0 && o > .7 && r > 10500) { add(.035, .56 + .3 * rnd(), 2); if (rnd() < .5) add(.095 + rnd() * .05, .2 + .2 * rnd(), 2); } else if (sim.dir < 0 && sim.gear && o < .3 && r > 7000 && rnd() < .8) { add(.13 + rnd() * .05, .35 + .3 * rnd(), 1); if (rnd() < .45) add(.26 + rnd() * .1, .25 + .25 * rnd(), 1); } }
      if (sim.lim > .4 && o > .5) { if (this.t > this.nl) { if (this.nl) add(0, .28 + .4 * rnd() * rnd(), 2); this.nl = this.t + .13 + rnd() * .34; } } else this.nl = 0;
    } else { this.q.length = 0; this.armed = 0; }
    for (let i = 0; i < this.q.length; i++) { const e = this.q[i]; if (e.t > this.t) continue; this.q.splice(i--, 1); if (e.k === 1 && (o > .3 || r < 4800)) continue; this.fire(e.I); }
    if (this.hold >= 0) this.a = this.hold; else this.a += dt / this.life; const v = this.a < 1 && ex < .02; this.mesh.visible = v;
    const u = this.u; if (v) { u.uA.value = this.a; u.uI.value = .45 + .55 * this.i; this.mesh.matrix.multiplyMatrices(U.uB.value[0], this.loc); this.mesh.matrixWorldNeedsUpdate = true; u.uInv.value.copy(this.mesh.matrix).invert(); }
    this.glow = v ? this.i * (1 - this.a) * Math.min(1, .4 + this.a * 8) : 0; const was = U.uFire.value > 0; U.uFire.value = this.glow; this.act = v || was;
  }
  pops() { const o = this.out; this.out = []; return o; }
}
