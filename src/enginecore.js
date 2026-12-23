// Mesin suara ZX-25R: rekaman asli dipotong per siklus pembakaran, lalu dirangkai ulang ngikutin rpm dan beban.
// phase P dihitung dalam siklus pembakaran (4 silinder 4 tak: 2 ledakan per putaran, jadi Hz = rpm/30).
export class EngineCore {
  constructor(sr) {
    this.sr = sr; this.ready = false; this.P = 0; this.rpm = 0; this.rT = 0; this.dr = 0; this.age = 0; this.snap = 0; this.sT = 0; this.load = 0; this.lT = 0; this.vol = 1; this.vT = 1;
    this.mode = 0; this.run = 0; this.runT = 0; this.clip = null; this.shots = []; this.ign = 0; this.seed = 7; this.fall = 0; this.ch = null; this.amb = 1;
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  init(pcm, meta, tab) {
    this.pcm = pcm; const S = this.S = []; let o = 0;
    for (const m of meta.sec) {
      const T = tab.subarray(o, o + m.nk), R = tab.subarray(o + m.nk, o + 2 * m.nk); o += 2 * m.nk;
      S.push({ n: m.n, at: m.at * this.sr, k0: m.k0, nk: m.nk, off: m.off, T, R, win: m.win, sl: m.sl });
    }
    // titik mulai potongan: tiap 4 ledakan (1 siklus mesin) di dalam jendela yang dipakai
    this.A = { on: [], off: [], idle: [] };
    S.forEach((s, si) => { for (const [a, b, k] of s.win) {
      let i0 = 0; while (i0 < s.nk - 1 && s.T[i0] < a) i0++; let i1 = i0; while (i1 < s.nk - 2 && s.T[i1 + 1] < b) i1++;
      for (let i = i0; i + 3 < i1; i += 4) { const j = Math.min(i + 4, i1); this.A[k].push({ si, i, end: i1, rpm: 30 * (j - i) / (s.T[j] - s.T[i]) }); }
    } });
    const mk = (k, tol, gl, min, rho) => ({ k, tol, gl, min, rho, v: null, w: null, g: 0, hist: [] });
    this.ch = [mk('on', .05, .2, 12, 1), mk('off', .06, .25, 12, .55), mk('idle', .16, .5, 16, 1)];
    this.start = meta.start; this.ready = true;
  }
  msg(d) {
    if (d.t === 's') { this.rT = d.rpm; this.dr = d.dr || 0; this.age = 0; this.sT = d.snap || 0; this.lT = d.load; this.runT = d.run ? 1 : 0; this.ign = d.ign ? 1 : 0; }
    else if (d.t === 'init') this.init(d.pcm, d.meta, d.tab);
    else if (d.t === 'start') { this.clip = { p: this.start.at * this.sr, e: (this.start.at + this.start.dur) * this.sr, g: 1, out: 0 }; }
    else if (d.t === 'clipout') { if (this.clip && !this.clip.out) this.clip.out = d.ms || 50; }
    else if (d.t === 'clipcut') { if (this.clip) this.clip.out = 60; }
    else if (d.t === 'vol') this.vT = d.v;
  }
  rate(s, i) { i = Math.max(0, Math.min(s.nk - 3, i | 0)); return 60 / (s.T[i + 2] - s.T[i]); }
  // pilih potongan yang rpm-nya paling deket sama target, hindari yang baru dipakai
  pick(c, R, len, X) {
    const A = this.A[c.k]; let best = null, bs = 1e9; const n = A.length;
    for (let q = 0; q < n; q++) {
      const a = A[q]; let e = Math.abs(Math.log(a.rpm / R)); if (e > bs + .001 || a.i + X * 2.4 > a.end) continue;
      if (a.i + len * .6 > a.end) e += .08;
      const sl = this.S[a.si].sl; if (sl !== undefined) e += .05 * Math.abs(sl - this.fall); // gas ditutup: rekaman turun cepat buat netral, turun pelan buat rem mesin
      for (let h = 0; h < c.hist.length; h++) { const b = c.hist[h]; if (b.si === a.si && Math.abs(b.i - a.i) < len) e += .03 * (h + 1) / c.hist.length + .012; }
      e += this.rnd() * .015; if (e < bs) { bs = e; best = a; }
    }
    if (!best) best = A[0]; c.hist.push(best); if (c.hist.length > 6) c.hist.shift();
    const s = this.S[best.si]; let o = s.k0 + best.i + s.off - this.P; o = Math.round(o / 4) * 4 - s.off; // phi = P + o, sejajar tiap 4 ledakan
    if (this.P + o < s.k0 + best.i - 2) o += 4;
    const end = s.k0 + best.end; return { s, o, end, p0: this.P, p1: Math.min(this.P + len, end - o) }; // jangan pernah baca lewat ujung rekaman
  }
  read(v, P) { // sampel di phase P, interpolasi kubik
    const s = v.s; let f = P + v.o - s.k0; if (f < 0) f = 0; else if (f > s.nk - 1.001) f = s.nk - 1.001;
    const k = f | 0, t = s.T[k] + (s.T[k + 1] - s.T[k]) * (f - k), x = s.at + t * this.sr, i = x | 0, u = x - i, d = this.pcm;
    const a = d[i - 1] || 0, b = d[i], c = d[i + 1], e = d[i + 2] || 0;
    return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - e + u * (3 * (b - c) + e - a)));
  }
  norm(v, P) { const s = v.s; let k = Math.round(P + v.o - s.k0); k = k < 0 ? 0 : k > s.nk - 1 ? s.nk - 1 : k; return 1 / Math.max(.012, s.R[k]); }
  chain(c, out, n, P0, dP, R, g0, g1) {
    const hz = R / 30, X = Math.max(c.k === 'idle' ? 4 : 2.5, .028 * hz), L = Math.max(c.min, c.gl * hz);
    if (!c.v) { c.v = this.pick(c, R, L, X); c.w = null; }
    let v = c.v, w = c.w;
    // udah mau abis: lanjut lurus kalau rekamannya masih cocok, kalau nggak crossfade ke potongan lain
    if (!w && P0 + dP * n > v.p1 - X) {
      const f = P0 + v.o, rr = this.rate(v.s, f + X - v.s.k0) / R, ok = f + X + L * .5 < v.end && Math.abs(Math.log(rr)) < c.tol;
      if (ok) v.p1 = P0 + Math.max(X + 2, Math.min(L, v.end - f - .5));
      else { this.P = P0; w = c.w = this.pick(c, R, L, X); w.x = X; }
    }
    const nv = this.norm(v, P0), nw = w ? this.norm(w, P0) : 0; let P = P0; const dg = (g1 - g0) / n; let g = g0;
    for (let i = 0; i < n; i++) {
      let y; if (w) { let u = (P - w.p0) / w.x; u = u > 1 ? 1 : u; const h = u * u * (3 - 2 * u), k = 1 - h, q = c.rho < 1 ? 1 / Math.sqrt(k * k + h * h + 2 * c.rho * k * h) : 1; y = (this.read(v, P) * nv * k + this.read(w, P) * nw * h) * q; } else y = this.read(v, P) * nv;
      out[i] += y * g; P += dP; g += dg;
    }
    if (w && (P - w.p0) / w.x >= 1) { c.v = w; c.w = null; }
  }
  process(out) {
    const n = out.length; out.fill(0); if (!this.ready) return;
    // kabar rpm datang tiap gambar layar; di antaranya diterusin sesuai laju naiknya biar suara ikut tangan, nggak patah-patah
    const kr = 1 - Math.exp(-n / (this.sr * .009)), kl = 1 - Math.exp(-n / (this.sr * .009)); this.age += n / this.sr;
    this.rpm += (Math.max(0, this.rT + this.dr * Math.min(this.age, .03)) - this.rpm) * kr; this.snap += (this.sT - this.snap) * kl; this.load += (this.lT - this.load) * kl; this.fall += ((this.dr < -4200 ? 1 : 0) - this.fall) * kl;
    const c = this.clip; let clipG = 0;
    if (c) {
      const g0 = c.g; if (c.out) c.g = Math.max(0, c.g - n / this.sr * 1000 / c.out); else if (c.p + n + .1 * this.sr > c.e) c.out = 90;
      for (let i = 0; i < n; i++) { const g = g0 + (c.g - g0) * i / n; out[i] += (this.pcm[c.p + i | 0] || 0) * g * .34; } c.p += n; clipG = c.g; if (c.g <= 0) this.clip = null;
    }
    const target = this.runT * (1 - clipG); const r0 = this.run; this.run += Math.max(-n / this.sr / .12, Math.min(n / this.sr / .05, target - this.run)); if (clipG > 0) this.run = 1 - clipG;
    if (this.run > .0005 || r0 > .0005) {
      const R = Math.max(250, this.rpm), hz = R / 30, dP = hz / this.sr, P0 = this.P, l = Math.max(0, Math.min(1, this.load));
      const x = Math.min(1, R / 17000), id = Math.max(0, Math.min(1, (2700 - R) / 700)) * Math.max(0, Math.min(1, (.35 - l) / .2));
      const lvl = (.075 + .15 * Math.pow(x, .85)) * (.56 + .44 * l) * (R < 900 ? Math.max(0, (R - 250) / 650) : 1) / (id > 0 ? 1 - .3 * id : 1) * (1 + .4 * this.snap * l); // gas disentak: hentakan isepnya lebih keras
      const G = [Math.sin(l * Math.PI / 2), Math.cos(l * Math.PI / 2) * Math.sqrt(1 - id), Math.sqrt(id) * Math.cos(l * Math.PI / 2)];
      for (let i = 0; i < 3; i++) { const h = this.ch[i], g1 = G[i] * lvl * this.run, g0 = h.g; if (g1 > 2e-4 || g0 > 2e-4) this.chain(h, out, n, P0, dP, R, g0, g1); else { h.v = h.w = null; } h.g = g1; }
      this.P = P0 + dP * n;
    } else for (const h of this.ch || []) { h.v = h.w = null; h.g = 0; }
    for (const s of this.shots) { for (let i = 0; i < n && s.p + i < s.e; i++) out[i] += this.pcm[s.p + i | 0] * s.g; s.p += n; }
    if (this.shots.length) this.shots = this.shots.filter(s => s.p < s.e);
    const v0 = this.vol; this.vol += (this.vT - this.vol) * .08;
    for (let i = 0; i < n; i++) { const y = out[i] * 1.25; out[i] = Math.tanh(y) * (v0 + (this.vol - v0) * i / n); }
  }
}
