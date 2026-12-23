// Rig ZX-25R: semua matrix = (posisi sekarang) x (posisi awal)^-1 dalam koordinat dunia. X depan, Y kiri, Z atas.
import { Matrix4, Vector3, Quaternion } from 'three';
const V = (x, y, z) => new Vector3(x, y, z), Y = V(0, 1, 0);
const rot = (p, a, t) => new Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new Matrix4().makeRotationAxis(a, t)).multiply(new Matrix4().makeTranslation(-p.x, -p.y, -p.z));
const mov = (x, y, z) => new Matrix4().makeTranslation(x, y, z), mul = (a, b) => new Matrix4().multiplyMatrices(a, b);
const AF = V(.7006, 0, .293), AR = V(-.69, 0, .3057), PV = V(-.1334, 0, .3887), SP = V(-.0745, .0955, .3919), ST = V(.4768, 0, .7379), SA = V(.3916, 0, .9408).sub(ST).normalize(), FU = V(.6077, 0, .5143).sub(AF).normalize();
const TP = V(.3348, -.2852, .9061), TA = V(.4045, .8572, .3187).normalize(), NP = V(.5575, .025, .9683), NA = V(.532, .025, .9842).sub(NP).normalize();
const lever = s => { const h = V(.4361, s * .1664, .9426), d = V(.3915, s * .2706, .903).sub(h).normalize(), g = V(.33, s * .29, .912).sub(h); g.addScaledVector(d, -g.dot(d)).normalize(); return [h, new Vector3().crossVectors(d, g).normalize()]; };
const [LBp, LBa] = lever(-1), [LCp, LCa] = lever(1);
const BP = V(-.2306, -.152, .3145), PH = V(-.2854, -.134, .3057), PT = V(-.2836, -.134, .3605), GP = V(-.2271, .15, .3181), RH = V(-.2007, .1532, .2897), RT = V(-.1051, .1663, .3358), GS = V(-.1016, .1663, .3887), SU = V(-.2483, 0, .5743), SL = V(-.2695, 0, .3887);
// kunci kontak: poros SA lewat lubang kunci. KE = kuping cover, KS = sambungan segel dan ring, KQ = bola putar di tali (posisi ON)
const KO = V(.44843, 0, .99139), KE = V(.41931, 0, 1.01811), KQ = V(.4055, -.0178, .993), K1 = .013, K2 = .0238, KP = V(-1, -.15, -.1); export const KOFF = 58 * Math.PI / 180;
const kik = (e, w) => { const d = KQ.clone().sub(e), D = Math.min(K1 + K2 - 1e-5, d.length()), x = (K1 * K1 + D * D - K2 * K2) / (2 * D), n = d.normalize(), q = KP.clone().applyAxisAngle(n, w); q.addScaledVector(n, -q.dot(n)).normalize(); return e.clone().addScaledVector(n, x).addScaledVector(q, Math.sqrt(Math.max(0, K1 * K1 - x * x))); };
const kfr = (o, d, y) => { const a = d.clone().normalize(), b = y.clone().addScaledVector(a, -y.dot(a)).normalize(); return new Matrix4().makeBasis(a, b, new Vector3().crossVectors(a, b)).setPosition(o); };
const KS = kik(KE, 0), KF1 = kfr(KE, KS.clone().sub(KE), Y).invert(), KD = KQ.clone().sub(KS).normalize();
const NL = 110, RA = 15.886e-3 * 48 / (2 * Math.PI), RB = 15.886e-3 * 14 / (2 * Math.PI);
const ang = v => Math.atan2(v.z, v.x);
export class Rig {
  constructor(B) { this.B = B; this.dive = 0; this.squat = 0; this.vd = 0; this.vs = 0; this.link = new Float32Array(NL * 4); this.p = { wheelie: 0, stoppie: 0, steer: 0, thr: 0, bf: 0, br: 0, clutch: 0, shift: 0, wf: 0, wr: 0, needle: 0, key: 0, yaw: 0 }; this.yw = new Matrix4(); this.kw = 0; this.kv = 0; this.kl = 0; this.hash = ''; }
  // per dan peredam: target dari percepatan (m/s2)
  susp(dt, acc, shake) {
    const p = this.p, tf = p.wheelie > .01 ? -.024 : Math.max(-.02, Math.min(.05, -acc * .0046 + p.stoppie * .02)), tr = p.stoppie > .01 ? -.022 : Math.max(-.018, Math.min(.03, acc * .0034 + p.wheelie * .012));
    for (let i = 0; i < 4; i++) { const h = dt / 4; this.vd += ((tf - this.dive) * 190 - this.vd * 17) * h; this.dive += this.vd * h; this.vs += ((tr - this.squat) * 210 - this.vs * 18) * h; this.squat += this.vs * h; }
    this.shake = shake || 0;
    // gantungan kunci goyang dikit tiap kunci diputar atau motor digas/direm
    const dk = p.key - this.kl; this.kl = p.key; this.kv += dk * 9 + (this.acc0 === undefined ? 0 : (acc - this.acc0) * .05); this.acc0 = acc; for (let i = 0; i < 4; i++) { const h = dt / 4; this.kv += (-this.kw * 260 - this.kv * 6) * h; this.kw += this.kv * h; } this.kw = Math.max(-.5, Math.min(.5, this.kw)); if (Math.abs(this.kw) + Math.abs(this.kv) * .06 < .004) this.kw = this.kv = 0;
  }
  // ban balik nyentuh lantai: suspensi ketekan sesuai kerasnya
  bump(front, k) {
    if (front) this.vd += Math.min(1.25, k * .62); else this.vs += Math.min(1.25, k * .62);
  }
  update() {
    const B = this.B, p = this.p, wb = AF.x - AR.x, ph = Math.atan((this.dive - this.squat) / wb);
    // badan: turun depan/belakang sesuai suspensi, roda tetap di lantai
    const body = mul(mov(0, 0, -(this.squat * .5 + this.dive * .5) + this.shake), rot(V((AF.x + AR.x) / 2, 0, .3), Y, ph)), R3 = new Matrix4().extractRotation(body);
    const fd = FU.clone().applyMatrix4(R3), f0 = AF.clone().applyMatrix4(body); let s = (AF.z - f0.z) / fd.z; s = Math.max(-.032, Math.min(.062, s));
    const pv = PV.clone().applyMatrix4(body), r0 = AR.clone().sub(PV), L = r0.length(), a0 = Math.atan2(r0.z, -r0.x), a1 = Math.asin(Math.max(-1, Math.min(1, (AR.z - pv.z) / L))); // sudut arm terhadap datar, ke belakang
    const sw = mul(mov(pv.x - PV.x, 0, pv.z - PV.z), rot(PV, Y, a1 - a0));
    const ar = AR.clone().applyMatrix4(sw), af = f0.clone().addScaledVector(fd, s);
    // wheelie muter di as belakang, stoppie di as depan
    let W = new Matrix4(); if (p.wheelie) W = rot(ar, Y, -p.wheelie); if (p.stoppie) W = mul(W, rot(af, Y, p.stoppie));
    const b = mul(W, body), S = mul(W, sw), st = mul(b, rot(ST, SA, p.steer)), fk = mul(st, mov(FU.x * s, 0, FU.z * s));
    B[0].copy(b); B[1].copy(st); B[2].copy(fk); B[3].copy(mul(fk, rot(AF, Y, p.wf))); B[4].copy(S); B[5].copy(mul(S, rot(AR, Y, p.wr))); B[6].copy(mul(b, rot(SP, Y, p.wr * 48 / 14)));
    B[7].copy(mul(st, rot(TP, TA, -p.thr * 1.2))); B[8].copy(mul(st, rot(LBp, LBa, p.bf * .16))); B[9].copy(mul(st, rot(LCp, LCa, p.clutch * .24)));
    { const kr = rot(KO, SA, p.key * KOFF), e = KE.clone().applyMatrix4(kr), s2 = kik(e, this.kw), y = Y.clone().applyAxisAngle(SA, p.key * KOFF); B[19].copy(mul(st, kr)); B[20].copy(mul(st, mul(kfr(e, s2.clone().sub(e), y), KF1))); B[21].copy(mul(st, mul(mov(s2.x, s2.y, s2.z), mul(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(KD, KQ.clone().sub(s2).normalize())), mov(-KS.x, -KS.y, -KS.z))))); }
    // shock: atas di rangka, bawah di arm, melar ngikutin jarak
    const inv = new Matrix4().copy(body).invert(), lo = SL.clone().applyMatrix4(sw).applyMatrix4(inv), d0 = SL.clone().sub(SU), d1 = lo.sub(SU), k = d1.length() / d0.length(), q = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(d0.clone().normalize(), d1.clone().normalize())), e = d0.clone().normalize();
    const sc = new Matrix4().set(1 + (k - 1) * e.x * e.x, (k - 1) * e.x * e.y, (k - 1) * e.x * e.z, 0, (k - 1) * e.x * e.y, 1 + (k - 1) * e.y * e.y, (k - 1) * e.y * e.z, 0, (k - 1) * e.x * e.z, (k - 1) * e.y * e.z, 1 + (k - 1) * e.z * e.z, 0, 0, 0, 0, 1);
    B[10].copy(mul(b, mul(mov(SU.x, SU.y, SU.z), mul(q, mul(sc, mov(-SU.x, -SU.y, -SU.z)))))); B[18].copy(S);
    const bp = rot(BP, Y, p.br * .157); B[11].copy(mul(b, bp)); { const h = PH.clone().applyMatrix4(bp), n = PT.clone().sub(h), t = -(ang(n) - ang(PT.clone().sub(PH))); B[12].copy(mul(b, mul(mov(h.x - PH.x, 0, h.z - PH.z), rot(PH, Y, t)))); }
    const gp = rot(GP, Y, -p.shift * .13), gs = rot(GS, Y, -p.shift * .1); B[13].copy(mul(b, gp)); B[15].copy(mul(b, gs)); { const h = RH.clone().applyMatrix4(gp), e2 = RT.clone().applyMatrix4(gs), t = -(ang(e2.sub(h)) - ang(RT.clone().sub(RH))); B[14].copy(mul(b, mul(mov(h.x - RH.x, 0, h.z - RH.z), rot(RH, Y, t)))); }
    B[16].copy(b); { const r = p.needle; B[17].copy(mul(b, rot(NP, NA, -(13.2 * r + 6.8 * Math.min(2 * r, 1)) * Math.PI / 180))); }
    this.chain(AR.clone().applyMatrix4(S), SP.clone().applyMatrix4(b)); this.axF = AF.clone().applyMatrix4(fk); this.axR = AR.clone().applyMatrix4(S);
    // burnout: buntut geser, motor muter di titik ban depan nempel lantai
    if (p.yaw) { this.yw.copy(rot(V(AF.x, 0, 0), V(0, 0, 1), p.yaw)); for (const m of B) m.premultiply(this.yw); this.axF.applyMatrix4(this.yw); this.axR.applyMatrix4(this.yw); } else this.yw.identity();
  }
  chain(A, C) {
    const dx = C.x - A.x, dz = C.z - A.z, D = Math.hypot(dx, dz), ph = Math.atan2(dz, dx), be = Math.acos((RA - RB) / D), P = this.pts || (this.pts = new Float64Array(184)), L = this.len || (this.len = new Float64Array(91)); let n = 0;
    for (let i = 0; i < 60; i++) { const t = ph + be + (2 * Math.PI - 2 * be) * i / 59; P[n++] = A.x + RA * Math.cos(t); P[n++] = A.z + RA * Math.sin(t); }
    for (let i = 0; i < 30; i++) { const t = ph - be + 2 * be * i / 29; P[n++] = C.x + RB * Math.cos(t); P[n++] = C.z + RB * Math.sin(t); }
    P[n] = P[0]; P[n + 1] = P[1]; L[0] = 0; for (let i = 0; i < 90; i++) L[i + 1] = L[i] + Math.hypot(P[i * 2 + 2] - P[i * 2], P[i * 2 + 3] - P[i * 2 + 1]);
    const S = L[90], o = this.link, sh = this.p.wr * RA / S; let k = 0; const at = f => { f = (f - Math.floor(f)) * S; if (f < L[k]) k = 0; while (k < 89 && L[k + 1] < f) k++; const u = (f - L[k]) / (L[k + 1] - L[k]); return [P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * u, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * u]; };
    let a = at(-sh); for (let i = 0; i < NL; i++) { const b = at((i + 1) / NL - sh); o[i * 4] = a[0]; o[i * 4 + 1] = a[1]; o[i * 4 + 2] = b[0]; o[i * 4 + 3] = b[1]; a = b; }
  }
}
