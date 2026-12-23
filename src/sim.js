// Fisika ringkas ZX-25R: mesin, kopling, gigi, roda, limiter, pemanasan, plus keseimbangan berat depan-belakang (wheelie dan stoppie).
export const SPEC = { prim: 2.9, fin: 48 / 14, gear: [0, 2.928, 2.055, 1.619, 1.333, 1.153, 1.037], red: 17000, cut: 17350, rR: .3057, rF: .293, m: 184 + 68, L: 1.39, b: .67, h: .62, I: 36 };
export const LIM = { w1: 60 / 3.6, w2: 96 / 3.6, s0: 25 / 3.6, s1: 100 / 3.6, need: 2320 }; // diisi ulang sama hitungan di calcLimits()
const TQ = [[0, 9], [1500, 12], [3000, 15], [5000, 17.2], [7000, 19], [9000, 20.4], [11000, 21.4], [13000, 22.4], [14500, 22.9], [15500, 22.6], [16500, 21], [17400, 18], [19000, 8]];
export const tq = r => { for (let i = 1; i < TQ.length; i++) if (r < TQ[i][0]) { const [a, b] = TQ[i - 1], [c, d] = TQ[i]; return b + (d - b) * (r - a) / (c - a); } return 5; };
const cl = (x, a, b) => x < a ? a : x > b ? b : x, G = 9.81, RAD = Math.PI / 180, J = .0065; // J: berat putar mesin, dicocokin ke kecepatan naik rpm di rekaman
export const CDA = .31; // luas x koefisien hambatan (m2) posisi nunduk
const AK = [1.43, 1.06, 1, 1.25, 1.55]; // hambatan per sudut (-48, -24, 0, 24, 48 derajat) dari simulasi angin, relatif ke posisi normal
export const aeroK = a => { const d = cl(a * 57.29578 / 24 + 2, 0, 4), i = Math.min(3, d | 0); return AK[i] + (AK[i + 1] - AK[i]) * (d - i); };
export const WMAX = 50 * RAD, SMAX = 45 * RAD, KICK = 42; // KICK: torsi kopling pas dilepas mendadak (Nm)
const TALL = 18, MW = 4.5; // burnout: torsi mesin maksimal yang kepakai (Nm) buat nentuin gigi ketinggian, berat putar roda belakang (kg)
const muF = v => 1.1 * Math.exp(-.0032 * v); // cengkeram ban depan turun pelan-pelan makin kenceng
export class Sim {
  constructor(startMeta) {
    this.key = false; this.state = 'off'; // off, on, crank, run, stop
    this.t = 0; this.rpm = 0; this.load = 0; this.gear = 0; this.v = 0; this.thr = 0; this.bf = 0; this.br = 0; this.warm = 0; this.shift = 0; this.thrS = 0; this.rate = 0; this.snap = 0; this.lim = 0; this.lt = 0;
    this.wf = 0; this.wr = 0; this.af = 0; this.ar = 0; this.sm = startMeta; this.ev = []; this.sweep = -1; this.acc = 0; this.auto = false; this.slip = 0; this.since = 1; this.gq = 0; this.gt = 0;
    // keseimbangan: th = sudut wheelie, ph = sudut stoppie (rad); qW/qS = permintaan slider 0..1
    this.qW = 0; this.qS = 0; this.th = 0; this.om = 0; this.ph = 0; this.op = 0; this.wp = 0; this.tp = 0; this.sp = 0; this.ride = 0; this.done = 0; this.sdone = false; this.msg = null; this.drag = 0; this.Nf = 1191; this.brk = 0;
    // burnout: bp = tahap, u = kecepatan permukaan ban belakang (m/s), heat = panas ban 0..1, skid = seberapa keras ban ngegesek 0..1
    this.bp = 0; this.bt = 1; this.u = 0; this.heat = 0; this.skid = 0; this.Fk = 0;
  }
  keyOn() { if (this.key) return; this.key = true; this.state = 'on'; this.sweep = 0; this.ev.push('key'); }
  keyOff() { if (!this.key) return; this.key = false; this.ev.push('key'); if (this.state === 'crank') this.ev.push('clipcut'); this.state = this.rpm > 50 ? 'stop' : 'off'; this.sweep = -1; }
  starter() { if (!this.key || this.state !== 'on' || this.rpm > 300) return false; this.state = 'crank'; this.sweep = -1; this.t = 0; this.warm = 0; this.gear = 0; this.ev.push('start'); return true; }
  rp(k, v = this.v) { return v / SPEC.rR * 9.549 * SPEC.prim * SPEC.gear[k] * SPEC.fin; }
  setGear(g) { g = cl(g, 0, 6); if (g === this.gear) return; this.blip = g > 0 && g < this.gear && this.v > 2.5; this.dir = g > this.gear ? 1 : -1; this.gear = g; this.shift = this.blip ? .14 : .085; this.kick = 1; this.since = 0; this.ev.push('gear'); }
  // tuas gigi: dorongan yang datang kecepetan diantriin, turun gigi ditahan kalau bikin mesin lewat redline
  lever(d) { if (Math.sign(this.gq) === -d) this.gq = 0; this.gq = cl(this.gq + d, -this.gear, 6 - this.gear); this.gt = 0; }
  get held() { return this.gq < 0 && this.gear > 1 && this.rp(this.gear - 1) > SPEC.red - 200 ? this.gear - 1 : 0; }
  queue(dt) { if (!this.gq) return; this.gt += dt; if (this.held) { if (this.gt > 3.5) this.gq = 0; return; } if (this.shift > 0 || this.since < .11) return; const d = Math.sign(this.gq); this.gq -= d; this.gt = 0; this.setGear(this.gear + d); }
  // gigi otomatis: naik sesuai bukaan gas, turun sambil blip, balik netral kalau berhenti
  autoStep(dt) {
    const g = this.gear, th = this.oE >= 0 ? this.oE : this.thrS, rp = k => this.rp(k); if (this.bp) { if (this.bp === 3 && g === 1 && this.rpm > 15800 && this.since > .5 && th > .7) this.setGear(2); return; } this.still = this.v < .5 && th < .02 ? (this.still || 0) + dt : 0;
    if (this.wp || this.th > 0) { if (g === 1 && this.wp === 3 && this.rpm > 15900 && this.since > .3) this.setGear(2); return; } if (this.qW > 0 && !this.done) return; if (this.sp) { if (g > 1 && rp(g - 1) < 9000 && this.since > .16) { this.setGear(g - 1); this.shift = 0; } return; }
    if (!g) { if (th > .03) this.setGear(1); return; } if (this.still > 1) { this.setGear(0); return; } if (this.shift > 0 || this.since < .4) return;
    const bk = Math.min(1, Math.max(this.bf, this.br) * 1.6), up = 6500 + 9800 * th, dn = 3000 + 5500 * th + 4300 * bk; this.shut = th < .03 ? (this.shut || 0) + dt : 0; // gas ditutup: tahan gigi dulu, engine brake
    if (g < 6 && !this.slip && this.rpm > up && bk < .1 && (!this.shut || this.shut > 2.5 && this.since > .9)) this.setGear(g + 1); else if (g > 1 && rp(g) < dn && rp(g - 1) < Math.max(up * .85, bk > .1 ? 12500 : 0)) this.setGear(g - 1);
  }
  idle() { return 2020 - 480 * cl((this.warm - 12) / 28, 0, 1); }
  // titik berat terhadap roda yang nempel lantai. Rider geser badan: mundur buat wheelie, tegak dan maju buat stoppie
  cg(front) { const S = SPEC, r = this.ride, b = S.b + (r > 0 ? -.06 * r : -.08 * r), h = S.h + .03 * Math.abs(r); if (front) { const c = S.L - b, s = Math.sin(this.ph), k = Math.cos(this.ph), z = h - S.rF; return { X: c * k - z * s, Z: S.rF + c * s + z * k, b, h }; } const s = Math.sin(this.th), k = Math.cos(this.th), z = h - S.rR; return { X: b * k - z * s, Z: S.rR + b * s + z * k, b, h }; }
  // yang dilakuin rider: hentak kopling + gas buat wheelie, rem depan buat stoppie. Hasilnya tetap ditentuin gaya, bukan slider
  trick(dt) {
    const S = SPEC, run = this.state === 'run', W = this.qW, K = this.qS, m = S.m, g = this.gear; this.oE = -1; this.free = false; this.tc = -1; this.fbE = -1; this.rbE = 0; this.yank = 0; this.tp += dt;
    this.ride += ((W > 0 || this.th > .01 ? 1 : K > 0 && this.v > .5 || this.ph > .01 ? -1 : 0) - this.ride) * Math.min(1, dt * 8);
    if (W === 0) { this.done = 0; if (!this.wp) this.msg = null; } else if (this.done && this.v < Math.min(this.done - 1.5, LIM.w1 * .96) && this.bf + this.br < .05) this.done = 0;
    if (W > 0 && !run) this.msg = { k: 'mati' };
    const D = this.drag, R = this.v > .02 ? 32 : 0;
    if (run && W > 0 && !this.wp && !this.done && !this.sp && this.ph === 0) { // siap-siap
      if (this.auto) { const t = this.rp(1) < 13500 ? 1 : this.rp(2) < 15000 ? 2 : g; if (g !== t) { if (this.shift <= 0 && this.since > .1) { if (!g) this.setGear(1); else this.setGear(g + Math.sign(t - g)); } this.oE = .5; return; } }
      if (!g) { this.msg = { k: 'netral' }; return; } if (this.shift > 0) return;
      this.wp = g <= 2 && this.rp(g) < 15000 ? 1 : 4; this.tp = 0; this.hi = 0; this.msg = null; this.v0 = this.v; this.fl = this.v < 2 ? 13500 : 15800;
    }
    if (this.wp) {
      const wl = this.rp(g), c = this.cg(), IP = S.I + m * (c.X * c.X + c.Z * c.Z), hD = .68 + .3 * Math.sin(this.th), tgt = W * WMAX, al = cl(W > 0 ? 17 * (tgt - this.th) - 7.5 * this.om : 6 * (0 - this.th) - 5 * this.om, -7, 5.5); this.hi = Math.max(this.hi, this.th);
      if (!run || !g) { this.wp = 0; this.done = this.v || .01; return; }
      if (this.wp === 1) { this.free = true; this.oE = 1; if (this.tp > .07 && (this.rpm > this.fl || this.tp > .4)) { this.wp = 2; this.tp = 0; } return; }
      if (this.tp < .28 && this.wp !== 3) this.yank = 260;
      const F = (IP * al + m * G * c.X - this.yank - D * hD) / c.Z + D + R; this.Fd = F;
      if (this.wp === 2) { const lo = Math.max(wl + 60, 2600); if (this.th > .1 || this.tp > .3) this.fl = Math.max(wl, this.fl - dt * 6500); this.tc = cl(Math.min(F, 1.17 * (m * G - this.Nf)) * S.rR / (S.prim * S.gear[g] * S.fin * .93), 0, KICK); this.oE = cl((this.fl - this.rpm) / 300 + .7, .2, 1); if (this.rpm <= wl + 80 && wl > 3000) { this.wp = 3; } else if (this.rpm <= lo) this.tc = Math.min(this.tc, 14); }
      else { this.oE = 1; if (this.wp === 3) { this.oE = -2; if (wl < 2700 && this.th > .02) { this.wp = 2; this.fl = 7000; } } } // -2: bukaan gas dihitung balik dari gaya yang dibutuhin
      if (this.th <= 0 && this.tp > (this.wp === 4 ? .7 : .75) || W === 0 && this.th <= 0) { if (W > 0) this.fail(); this.wp = 0; this.done = Math.max(this.v, .01); }
      if (this.th > .02 && this.wp !== 4) this.tp = Math.min(this.tp, .5);
    }
    // stoppie
    if (K === 0) { this.sdone = false; if (this.msg && this.msg.s) this.msg = null; }
    if (K > 0 && this.v < .4 && !this.sp && !this.sdone) this.msg = { k: 'diam', s: 1 }; else if (K > 0 && !this.sp && !this.sdone && this.th === 0 && !this.wp) { this.sp = 1; this.st = 0; this.ramp = 0; this.hiS = 0; this.v0 = this.v; this.msg = null; }
    if (this.sp) {
      const c = this.cg(true), IP = S.I + m * (c.X * c.X + c.Z * c.Z), al = cl(K > 0 ? 15 * (K * SMAX - this.ph) - 7 * this.op : -5 * this.ph - 4 * this.op, -6, 4.5); this.hiS = Math.max(this.hiS, this.ph); this.st += dt; this.ramp = Math.min(1, this.ramp + dt * 7); this.free = this.v > .3 || this.ph > 0; this.oE = 0;
      this.fbE = Math.max(0, (IP * al + m * G * c.X + D * .78) / c.Z - D - R) * this.ramp; this.msg = this.ph < .015 && this.v > LIM.s1 && K > 0 ? { k: 'stinggi', s: 1 } : null;
      if (K === 0 && this.ph <= 0) this.sp = 0; else if (this.v < .25 && this.ph <= 0) { this.sp = 0; this.sdone = true; this.ev.push('stopend'); if (this.hiS < 4 * RAD) this.msg = { k: 'srendah', s: 1 }; }
    }
  }
  // burnout: rem depan nahan motor, kopling dilepas mendadak, ban belakang kalah cengkeram terus muter di tempat
  // bp 1: gas diangkat, kopling ditarik. 2: kopling dilepas (masih selip). 3: kopling nyambung, ban ngegesek lantai
  muK() { const s = Math.max(0, this.u - this.v) / Math.max(this.u, 1); return .78 - .12 * this.heat + .45 * Math.exp(-16 * s * s); } // makin panas makin licin, makin nggak selip makin nempel
  burn(dt) {
    const S = SPEC, g = this.gear, th = this.thrS, v = this.v, run = this.state === 'run', Nr = S.m * G - this.Nf, sl = this.bp > 1 ? Math.max(0, this.u - v) : 0, k = cl(sl * this.Fk / 14000, 0, 1);
    this.skid += (k - this.skid) * Math.min(1, dt * (k > this.skid ? 30 : 14)); this.heat = cl(this.heat + (k > .05 ? k * dt / 1.5 : -this.heat * dt / 7), 0, 1); this.bt += dt;
    if (!this.bp) {
      if (this.bt < .4 || !run || th < .35 || this.bf < .27 || v > 1.2 || this.wp || this.sp || this.th || this.ph || this.qW || this.qS || this.shift > 0) return;
      if (!g) { if (!this.auto) this.msg = { k: 'bnetral' }; return; }
      if (TALL * S.prim * S.gear[g] * S.fin * .93 / S.rR < .74 * Nr) { if (!this.auto) this.msg = { k: 'btinggi', g }; return; }
      this.bp = 1; this.bt = 0; this.u = v;
    }
    const off = () => { this.bp = 0; this.bt = 0; };
    if (!run || !g || this.wp || this.sp || this.qW || this.qS || th < .05 && (this.bf < .15 || this.u < 1.2)) return off();
    if (this.bp === 1) { this.free = true; this.oE = 1; if (this.rpm > 6500 + 3500 * th || this.bt > .45) { this.bp = 2; this.bt = 0; } return; }
    if (this.bp === 3) {
      if (this.rpm < 1900 && this.shift <= 0 || this.bt > .3 && this.u - v < .12 * this.u) return off();
      // rem depan dilepas: gas ditahan dikit biar ban pelan-pelan dapet cengkeram, motornya melesat ninggalin asap
      if (this.bf < .15) { const q = S.prim * S.gear[g] * S.fin / S.rR; this.oE = -2; this.Fd = this.Fk - (MW + J * q * q) * (4 + .8 * (this.u - v)); }
    }
  }
  // kenapa wheelie-nya nggak jadi / turun: bandingin dorongan roda belakang sama yang dibutuhin buat ngangkat
  fail() { const S = SPEC, g = this.gear, w = this.rp(g), ls = cl((S.cut - w) / 250, 0, 1), F = tq(w) * ls * S.prim * S.gear[g] * S.fin * .93 / S.rR; this.msg = { k: this.hi > 8 * RAD ? 'turun' : 'berat', v: this.v, g, F, need: S.m * G * .61 / .65, cut: w > 16900 }; }
  step(dt) {
    // gas langsung ngikut tangan (jeda ~10 ms). snap = seberapa cepat ditarik, dipakai buat hentakan suara
    const S = SPEC, run = this.state === 'run', t0 = this.thrS; this.thrS += (this.thr - t0) * Math.min(1, dt * 95); this.rate += ((this.thrS - t0) / dt - this.rate) * Math.min(1, dt * 45); this.snap = Math.max(this.snap * (1 - dt * 6.5), cl((this.rate - 2) / 9, 0, 1)); this.since += dt; this.trick(dt); this.burn(dt); if (run) { this.warm += dt; this.queue(dt); if (this.auto) this.autoStep(dt); }
    this.kick = Math.max(0, (this.kick || 0) - dt * 5); const g = this.gear, ratio = g ? S.prim * S.gear[g] * S.fin : 0, th = this.thrS;
    if (this.sweep >= 0) { this.sweep += dt; if (this.sweep > 2.1) this.sweep = -1; }
    if (this.state === 'crank') {
      this.t += dt; const q = this.t - this.sm.trk0; this.warm = Math.max(0, q);
      if (q < 0) { this.rpm = this.t < .08 ? 0 : 260 + 60 * Math.sin(this.t * 31); this.load = 0; if (q > -.12) this.rpm += (1430 - this.rpm) * (q + .12) / .12; }
      else {
        const a = this.sm.rpm, i = Math.min(a.length - 2, q * 10), k = i | 0; this.rpm = a[k] + (a[k + 1] - a[k]) * (i - k); this.load = .05;
        if (th > .03 || g || this.gq || q * 10 > a.length - 3) { this.state = 'run'; this.warm = q; this.ev.push('clipout'); }
      }
      this.roll(dt, 0, 0); return;
    }
    const w = this.rpm, wl = this.v / S.rR * 9.549 * ratio; let ign = run ? 1 : 0; if (this.shift > 0) { this.shift -= dt; ign = 0; }
    // limiter: torsi diturunin halus mulai 17.100, habis di 17.350 (bukan pengapian yang dimatiin nyala-mati)
    const ls = cl((S.cut - w) / 250, 0, 1); this.lim += ((run ? 1 - ls : 0) - this.lim) * Math.min(1, dt * 30); this.lt += dt;
    const fr = 2.2 + w / 17000 * 4.4 + (w / 17000) ** 2 * 1.6, k6 = Math.min(1, w / 6000), pump = g && this.shift <= 0 && !this.free ? .9 : .45; // gesekan + pumping (Nm)
    const id = run ? cl((this.idle() - w) / 260, -.2, 1) : 0, air = Math.min(1, th * 1.02), full = tq(w);
    let open = Math.min(1, air * (1 + 2.6 * (1 - w / 17000) * (1 - air))); // bukaan kecil udah narik banyak di rpm rendah
    if (this.oE >= 0) open = this.oE; else if (this.oE === -2) { const Tn = this.Fd * S.rR / (ratio * .93); open = cl((Tn + fr * (1 + pump * k6)) / ((full + fr) * Math.max(.05, ls) + pump * fr * k6), 0, this.bp ? open : 1); const Tm = -fr * (1 + pump * k6); if (Tn < Tm) this.rbE = Math.min((Tm - Tn) * ratio * .93 / S.rR, S.m * G * .42); }
    const Tid = ign * Math.max(0, id) * (fr + 6) + (run && open < .02 && w < this.idle() + 250 ? ign * fr * cl((this.idle() + 250 - w) / 250, 0, 1) : 0), Te = ign * open * (full + fr) * ls + Math.max(0, Tid) - fr * (1 + pump * (1 - open) * k6);
    const lt = ign ? cl(open * 1.05, 0, 1) * (1 - this.lim * (.14 + .1 * Math.sin(this.lt * 118))) : 0; this.open = open; this.load += (lt - this.load) * Math.min(1, dt * (ign ? 75 : 60));
    if (this.free) { this.slip = 0; this.rpm = Math.max(run ? 900 : 0, w + Te / J * dt * 9.549); this.roll(dt, 0, 0); return; } // kopling ditarik
    if (this.bp > 1) { // ban selip: mesin ngadu sama gesekan ban, bukan sama berat motor
      const q = ratio / S.rR, Fk = this.Fk = this.muK() * (S.m * G - this.Nf), Fb = this.br * S.m * G * .42; this.slip = +(this.bp === 2);
      if (this.bp === 2) { const T = KICK * Math.min(1, this.bt / .05); this.rpm = Math.max(2300, w + (Te - T) / J * dt * 9.549); this.u = Math.max(this.v, this.u + (T * q * .93 - Fk - Fb) / MW * dt); if (this.u * q * 9.549 >= this.rpm || this.bt > .5) { this.bp = 3; this.bt = 0; } }
      else { this.u = Math.max(this.v, this.u + (Te * q * .93 - Fk - Fb) / (MW + J * q * q) * dt); this.rpm = w + (this.u * q * 9.549 - w) * Math.min(1, dt * 45); }
      this.roll(dt, Fk, 0); return;
    }
    if (this.shift > 0 && this.blip && run) { this.rpm = w + (Math.min(wl, 17000) - w) * Math.min(1, dt * 26); this.load += (Math.max(.55, open * .9) - this.load) * Math.min(1, dt * 60); this.roll(dt, 0, 0); return; } // auto-blip: gas dibuka sebentar biar putaran nyambung
    if (!g || this.shift > 0 || !run) {
      this.rpm = Math.max(0, w + Te / (run ? J : .02) * dt * 9.549); if (this.state === 'stop') { this.rpm -= 1500 * dt; if (this.rpm < 40) { this.rpm = 0; this.state = this.key ? 'on' : 'off'; } }
      this.roll(dt, 0, 0); return;
    }
    if (this.wp === 2) { const T = this.tc; this.slip = 1; this.rpm = Math.max(wl + 40, 2300, w + (Te - T) / J * dt * 9.549); this.roll(dt, T * ratio * .93 / S.rR, 0); return; } // kopling dilepas mendadak sambil selip
    // masuk gigi: kopling otomatis selip di bawah ~3500 rpm
    const tgt = 2300 + 5200 * th; let F;
    if (!this.wp && (wl < Math.min(tgt, 3600 + 3800 * th) && w > wl - 50 || wl < 1500)) {
      this.slip = 1; const cap = cl((w - (th > .015 ? 1750 : 1450)) / (900 + 4600 * th), 0, 1) * (th > .015 ? 26 : 4) * (th > .015 ? 1 : (wl < 1300 ? 1 : 0));
      this.rpm = Math.max(900, w + (Te - (w > wl ? cap : -cap)) / J * dt * 9.549); F = (w > wl ? cap : -cap) * ratio * .93 / S.rR; if (this.rpm < wl && w > wl) this.rpm = wl;
      this.roll(dt, F, 0);
    } else { this.slip = 0; F = Te * ratio * .93 / S.rR; this.rpm = w + (wl - w) * Math.min(1, dt * 28); this.roll(dt, F, ratio); }
  }
  roll(dt, F, ratio) {
    const S = SPEC, m = S.m, v = this.v, c = this.cg(this.sp > 0 || this.ph > 0), r = this.ride, st = Math.sin(this.th), hD = this.ph > 0 || r < 0 ? .78 : .68 + .3 * st, cda = CDA * aeroK(this.th > 0 ? this.th : -this.ph), D = this.drag = .6 * cda * v * v, R = v > .02 ? 32 : 0;
    // beban tiap roda: ngerem mindahin berat ke depan, ngegas ke belakang
    let Nf = this.th > 0 ? 0 : this.ph > 0 ? m * G : cl((m * G * c.b - m * this.acc * c.h - D * hD) / S.L, 0, m * G); this.Nf = Nf; const Nr = m * G - Nf, mu = muF(v);
    F = cl(F, -1.2 * Nr, 1.2 * Nr); let Bf = Math.min(this.fbE >= 0 ? this.fbE : this.bf * m * G * 1.05, mu * Nf), Br = this.bp > 1 ? 0 : Math.min((this.sp ? 0 : this.br * m * G * .42) + this.rbE, 1.05 * Nr); this.brk = v > 0 ? Bf + Br : 0;
    if (v === 0) { Bf = Math.min(Bf, Math.max(0, F)); Br = Math.min(Br, Math.max(0, F - Bf)); } // lagi diam: rem cuma nahan sebesar dorongannya
    let a = (F - D - R - Bf - Br) / (m + (ratio ? J * ratio * ratio / S.rR / S.rR : 0));
    if (v > 0 && this.state !== 'run' && this.state !== 'crank') a -= 1.7; // mesin mati: motor pelan-pelan berhenti
    let nv = v + a * dt; if (nv < 0 || nv < .02 && F <= 0) nv = 0; this.acc = (nv - v) / dt; this.v = nv;
    // momen terhadap titik nempel ban: dorongan x tinggi titik berat, lawan berat x jaraknya ke roda
    const IP = S.I + m * (c.X * c.X + c.Z * c.Z);
    if (this.ph <= 0) { const M = m * this.acc * c.Z + D * hD - m * G * c.X + this.yank; if (this.th > 0 || M > 0 && this.wp) { this.om += M / IP * dt; this.th += this.om * dt; if (this.th <= 0) { if (this.om < -.35) { this.hit = -this.om; this.ev.push('land'); } this.th = 0; this.om = 0; } } }
    if (this.th <= 0) { const M = -m * this.acc * c.Z - D * hD - m * G * c.X; if (this.ph > 0 || M > 0 && this.sp) { this.op += M / IP * dt; this.ph += this.op * dt; if (this.ph <= 0) { if (this.op < -.35) { this.hit = -this.op; this.ev.push('landR'); } this.ph = 0; this.op = 0; } } }
    // roda yang lagi di udara muter bebas, yang nempel ngikut lantai
    if (this.th > .02) this.wf -= this.wf * (.05 + this.bf * 9) * dt; else this.wf += (nv / S.rF - this.wf) * Math.min(1, dt * 14);
    if (this.ph > .02) this.wr -= this.wr * Math.min(1, .25 + this.br * 9) * dt; else if (this.bp > 1) this.wr = this.u / S.rR; else this.wr += (nv / S.rR - this.wr) * Math.min(1, dt * 20);
    this.af += this.wf * dt; this.ar += this.wr * dt;
  }
}
// cari batasnya dengan nyobain di simulasi yang sama (bukan angka tempelan)
export function calcLimits(sm) {
  const mk = (kmh, o) => { const s = new Sim(sm); s.key = true; s.state = 'run'; s.warm = 60; s.auto = true; s.v = kmh / 3.6; s.gear = 1; while (s.gear < 6 && s.rp(s.gear) > 11500) s.gear++; s.rpm = Math.max(1600, s.rp(s.gear)); s.wf = s.v / SPEC.rF; s.wr = s.v / SPEC.rR; return Object.assign(s, o); }, dt = 1 / 240;
  const wh = k => { const s = mk(k, { qW: .6, thr: .3 }); for (let i = 0; i < 400; i++) { s.step(dt); if (s.th > 12 * RAD) return true; if (s.done) return false; } return false; };
  let a = 5; for (let k = 10; k <= 140; k += 6) if (wh(k)) a = k; for (let k = a + 1; k < a + 6; k++) if (wh(k)) a = k; LIM.w1 = a / 3.6;
  { const s = mk(Math.min(40, a), { qW: .75, thr: .5 }); let up = 0; for (let i = 0; i < 240 * 40; i++) { s.step(dt); if (s.th > .1) up = 1; if (up && s.th <= 0) break; } LIM.w2 = Math.max(LIM.w1, s.v); }
  { const s = mk(190, { qS: 1 }); for (let i = 0; i < 2400 && s.ph < .01; i++) s.step(dt); LIM.s1 = s.v; }
  let lo = 8; for (; lo < 80; lo += 2) { const s = mk(lo, { qS: 1 }); let p = 0; for (let i = 0; i < 700; i++) { s.step(dt); p = Math.max(p, s.ph); if (s.sdone) break; } if (p > 10 * RAD) break; } LIM.s0 = lo / 3.6; LIM.need = SPEC.m * G * .61 / .65; return LIM;
}
