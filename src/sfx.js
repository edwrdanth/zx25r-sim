// Bunyi tambahan yang dibikin langsung dari hitungan (bukan rekaman): letupan knalpot dan klik kunci kontak.
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, PI2 = Math.PI * 2;
const norm = (o, pk) => { let m = 1e-9; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= pk / m; return o; };
// letupan: gelombang tekan tajam + sisa gas kebakar yang nyusul, lewat resonansi pipa dan tabung muffler
export function makePop(sr, seed, big) {
  const R = rng(seed * 7919 + 13), n = sr * (big ? .46 : .28) | 0, ex = new Float32Array(n), o = new Float32Array(n), hits = [[0, 1]], k = big ? 3 + (R() * 3 | 0) : 1 + (R() * 2 | 0);
  for (let i = 0; i < k; i++) hits.push([.005 + R() * (big ? .06 : .03), (.16 + .42 * R()) * (big ? 1 : .8)]);
  for (const [t, a] of hits) {
    const td = (big ? .0021 : .0013) * (.8 + .5 * R()), s = t * sr | 0, m = Math.min(n - s, td * 9 * sr | 0), tau = (big ? .021 : .012) * (.8 + .5 * R()), fc0 = 4200 + 2600 * R(); let l1 = 0, l2 = 0;
    for (let i = 0; i < m; i++) { const u = i / sr / td; ex[s + i] += a * (1 - u) * Math.exp(-u * .9) * Math.min(1, i / (sr * .00014)); }
    for (let i = 0; i < n - s; i++) { const q = i / sr, e = Math.exp(-q / tau) * Math.min(1, q / .0004); if (e < .0008 && q > .01) break; const c = 1 - Math.exp(-PI2 * (520 + fc0 * Math.exp(-q / (big ? .017 : .01))) / sr); l1 += ((R() * 2 - 1) - l1) * c; l2 += (l1 - l2) * c; ex[s + i] += a * l2 * e * 3.4; }
  }
  // pipa: beberapa nada redam yang nggak kelipatan pas, jadi kedengeran logam kosong bukan nada
  const f0 = (big ? 148 : 190) * (.9 + .22 * R()), M = [[1, .024, .5], [1.93, .024, .8], [3.22, .02, 1], [5.1, .015, 1], [8.3, .01, .85], [13.1, .006, .6]];
  for (const [r, d, g] of M) { const f = f0 * r * (.96 + .08 * R()), D = d * (big ? 1.15 : .8), rr = Math.exp(-1 / (D * sr)), c1 = 2 * rr * Math.cos(PI2 * f / sr), c2 = -rr * rr, gi = g * (1 - rr) * 2; let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const y = ex[i] * gi + c1 * y1 + c2 * y2; y2 = y1; y1 = y; o[i] += y * 2.4; } }
  const ft = big ? 74 : 98, dt = big ? .055 : .03; let ph = 0, hp = 0, xp = 0; const ah = Math.exp(-PI2 * 42 / sr);
  for (let i = 0; i < n; i++) { const t = i / sr; ph += PI2 * (ft + ft * 1.1 * Math.exp(-t / .018)) / sr; const x = Math.tanh((ex[i] * .85 + o[i] + Math.sin(ph) * Math.exp(-t / dt) * Math.min(1, t / .0012) * (big ? .42 : .16)) * (big ? 1.9 : 1.6)); hp = ah * (hp + x - xp); xp = x; o[i] = hp * Math.min(1, (n - i) / (sr * .05)); }
  return norm(o, .95);
}
// kunci kontak: 'cklek' logam kecil dua ketukan, lalu 'tek' relay. mati: satu ketukan lebih rendah
export function makeKey(sr, on) {
  const R = rng(on ? 41 : 97), n = sr * .16 | 0, o = new Float32Array(n), T = on ? [[0, .55, 1], [.019, 1, 1.12], [.071, .5, .62]] : [[0, .5, .9], [.024, .8, .78]];
  for (const [t, a, p] of T) { const s = t * sr | 0; for (const [f, d, g] of [[1180, .0055, .6], [2370, .004, 1], [3910, .003, .8], [6240, .0018, .55]]) { const w = PI2 * f * p * (.98 + .04 * R()) / sr, q = Math.exp(-1 / (d * sr)); let e = a * g, h = R() * 6; for (let i = s; i < n && e > 1e-4; i++) { o[i] += Math.sin(h) * e * Math.min(1, (i - s) / (sr * .0002)); h += w; e *= q; } } let l = 0; for (let i = 0; i < sr * .004; i++) { const x = R() * 2 - 1; l += (x - l) * .35; o[s + i] += (x - l) * a * .9 * Math.exp(-i / (sr * .0009)); } }
  return norm(o, .95);
}
