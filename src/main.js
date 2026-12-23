import * as THREE from 'three';
import { U, IND, loadModel } from './model.js';
import { makeStudio } from './studio.js';
import { makePost } from './post.js';
import { Rig } from './rig.js';
import { Sim, SPEC, LIM, CDA, tq, calcLimits } from './sim.js';
import { Aero } from './aero.js';
import { Audio } from './audio.js';
import { Backfire } from './backfire.js';
import { Smoke } from './burnout.js';
import { STAGES, makeExplode } from './explode.js';
const $ = s => document.querySelector(s), cl = (x, a, b) => x < a ? a : x > b ? b : x, RAD = Math.PI / 180, Q = new URLSearchParams(location.search);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- ambil berkas: dari dalam HTML kalau ada, kalau nggak dari folder
const bytes = async f => { const el = document.querySelector(`script[data-f="${f}"]`); if (el) { const t = el.textContent; el.remove(); if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; } const r = await fetch(f); if (!r.ok) throw new Error('Could not read ' + f + ' (' + r.status + ')'); return new Uint8Array(await r.arrayBuffer()); };
const text = async f => JSON.parse(new TextDecoder().decode(await bytes(f)));
const image = async f => { const u = URL.createObjectURL(new Blob([await bytes(f)], { type: 'image/webp' })), i = new Image(); i.src = u; await i.decode(); URL.revokeObjectURL(u); return i; };

// ---------- keadaan
const S = { thr: 0, steer: 0, bf: 0, br: 0, wheelie: 0, stoppie: 0, ex: 0 }, pose = { wheelie: 0, stoppie: 0, steer: 0 };
// lampu: m 0 mati, 1 dekat, 2 jauh; sg -1 sein kiri, 1 kanan, 2 hazard
const LP = { m: 0, user: false, sg: 0, t: 0, on: false, night: false }, AE = { m: 0 }, BO = { on: false, go: false, end: 0, no: 0, z: 0, t: 0 };
let sim, rig, model, studio, post, exp, aero, renderer, scene, cam, W = 0, H = 0, q = 2, qAuto = true, exAnim = null, ready = false; const audio = new Audio(), bfx = new Backfire(), smoke = new Smoke();
const VIEW = {
  depan: { p: [3.6, -3.5, 1.35], d: [-.7076, .688, -.1612], f: .24 }, samping: { p: [.02, -5.4, .82], d: [0, 1, -.045], f: .24 }, belakang: { p: [-3.6, -3.3, 1.5], d: [.72, .672, -.185], f: .24 },
  rantai: { p: [-1.42, 1.95, .66], d: [.95, -1.83, -.3], f: .33, free: 1 }, kokpit: { p: [-.42, 0, 1.5], d: [.86, 0, -.5], f: .52, free: 1 },
}; let view = 'depan'; const orb = { t: V3(0, 0, .5), r: 5, th: 0, ph: 0 }, fr = { z: 1, x: 0, y: 0, on: false };

// ---------- layar LCD speedometer
const lcd = document.createElement('canvas'); lcd.width = 744; lcd.height = 636; const lx = lcd.getContext('2d'), lt = new THREE.CanvasTexture(lcd); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8; U.uLCD.value = lt; let lkey = '';
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', N: 'abcef', '-': 'g', ' ': '' };
function dig(c, x, y, w, h, t) { const o = SEG[c] || '', g = t * .16, m = h / 2, P = p => { lx.beginPath(); p.forEach(([a, b], i) => i ? lx.lineTo(x + a, y + b) : lx.moveTo(x + a, y + b)); lx.closePath(); lx.fill(); }, k = t / 2, H_ = v => P([[k + g, v], [t + g, v - k], [w - t - g, v - k], [w - k - g, v], [w - t - g, v + k], [t + g, v + k]]), V_ = (u, a, b) => P([[u, a + g], [u + k, a + k + g], [u + k, b - k - g], [u, b - g], [u - k, b - k - g], [u - k, a + k + g]]); if (o.includes('a')) H_(k); if (o.includes('g')) H_(m); if (o.includes('d')) H_(h - k); if (o.includes('f')) V_(k, k, m); if (o.includes('b')) V_(w - k, k, m); if (o.includes('e')) V_(k, m, h - k); if (o.includes('c')) V_(w - k, m, h - k); }
const num = (s, x, y, w, h, t, gap) => { for (let i = 0; i < s.length; i++) dig(s[i], x + i * (w + gap), y, w, h, t); };
function drawLCD() {
  const all = sim.sweep >= 0 && sim.sweep < 1.6, spd = all ? 188 : Math.round(sim.v * 3.6), g = all ? '8' : sim.gear ? String(sim.gear) : 'N', d = new Date(), tm = all ? '1888' : String(d.getHours()).padStart(2, ' ') + String(d.getMinutes()).padStart(2, '0'), k = [spd, g, tm, all].join(); if (k === lkey) return; lkey = k;
  lx.fillStyle = '#7e8a82'; lx.fillRect(0, 0, 744, 636); lx.fillStyle = '#10140f'; lx.textBaseline = 'alphabetic'; const T = (s, x, y, z, al) => { lx.font = `600 ${z}px "Barlow Condensed",sans-serif`; lx.textAlign = al || 'left'; lx.fillText(s, x, y); };
  num(tm.slice(0, 2), 40, 34, 34, 62, 9, 10); lx.fillRect(130, 50, 8, 8); lx.fillRect(130, 74, 8, 8); num(tm.slice(2), 148, 34, 34, 62, 9, 10); T('POWER', 300, 62, 34); T('F', 408, 64, 44); T('KTRC', 300, 100, 34); T('1', 408, 102, 44); T('KQS', 500, 80, 44); T('ABS', 640, 80, 40);
  lx.fillRect(30, 122, 684, 4); num(String(spd).padStart(3, ' '), 40, 156, 118, 236, 27, 24); T('km/h', 462, 388, 44); T('GEAR', 640, 176, 38, 'center'); dig(g, 586, 196, 108, 196, 25);
  lx.fillRect(30, 424, 684, 4); T('ODO', 40, 482, 38); num(all ? '888888' : ' 12500', 128, 446, 34, 60, 9, 10); T('km', 398, 504, 36); T('FUEL', 40, 588, 38); for (let i = 0; i < 10; i++) { if (i < 8 || all) lx.fillRect(134 + i * 56, 548, 46, 46); else { lx.lineWidth = 4; lx.strokeStyle = '#10140f'; lx.strokeRect(136 + i * 56, 550, 42, 42); } }
  lt.needsUpdate = true;
}

// ---------- kamera: posisinya diam, yang nyesuaiin cuma bingkainya biar motor selalu masuk di atas panel
function setView(n) { view = n; const v = VIEW[n], p = V3(...v.p), d = V3(...v.d).normalize(); cam.position.copy(p); if (!v.free) { const t = orb.t.set(0, 0, .5); const o = p.clone().sub(t); orb.r = o.length(); orb.ph = Math.asin(o.z / orb.r); orb.th = Math.atan2(o.y, o.x); } cam.lookAt(p.add(d)); cam.updateMatrixWorld(); fr.on = false; document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === n)); dirty = 3; camDirty = true; }
const vm = new THREE.Matrix4(), pt = V3();
function bounds() {
  const o = [1e9, -1e9, 1e9, -1e9], put = (x, y, z) => { pt.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const w = Math.max(.2, -pt.z), a = pt.x / w, b = pt.y / w; if (a < o[0]) o[0] = a; if (a > o[1]) o[1] = a; if (b < o[2]) o[2] = b; if (b > o[3]) o[3] = b; }, B = U.uB.value, B0 = B[0].elements;
  const walk = act => { for (const c of exp.pts) { const p = c.p, i = c.i * 4, f = model.off, x = f[i], y = f[i + 1], z = f[i + 2], w = f[i + 3], M = B[p.b].elements; for (let k = 0; k < 8; k++) { let X = k & 1 ? p.hi[0] : p.lo[0], Y = k & 2 ? p.hi[1] : p.lo[1], Z = k & 4 ? p.hi[2] : p.lo[2]; if (act) { const dy = y + (Y > 0 ? w : -w), a = M[0] * X + M[4] * Y + M[8] * Z + M[12], b = M[1] * X + M[5] * Y + M[9] * Z + M[13], d = M[2] * X + M[6] * Y + M[10] * Z + M[14]; X = a + B0[0] * x + B0[4] * dy + B0[8] * z; Y = b + B0[1] * x + B0[5] * dy + B0[9] * z; Z = d + B0[2] * x + B0[6] * dy + B0[10] * z; } put(X, Y, Z); } } };
  walk(false); if (S.ex > .001 || pose.wheelie > .01 || pose.stoppie > .01 || Math.abs(pose.steer) > .05) walk(true); if (BO.z > .001) { const s = o.slice(); put(-2.15, 0, 1.45); put(-2, -.7, 0); put(-2, .7, 0); for (let i = 0; i < 4; i++) o[i] = s[i] + (o[i] - s[i]) * BO.z; } return o; // burnout: mundurin bingkai dikit biar asapnya kelihatan
}
function frame(dt) {
  const v = fr.lock || VIEW[view], P = cam.projectionMatrix.elements; let z, x, y;
  if (v.free) { const s = H < W ? v.f * Math.max(1, .62 * W / H * .75) : v.f; z = 1 / s; x = Math.min(0, safe.r - W * .2 - W / 2) / W * 2; y = (H - safe.b) / H * -0 + (safe.b < H ? (H - safe.b) / H * .55 : 0); if (fr.lock) x = y = 0; const tx = s, ty = s * H / W; z = 1; fr.tx = tx; fr.ty = ty; }
  else { const b = bounds(), s = safe, w = s.r - s.l, h = s.b - s.t, pw = b[1] - b[0], ph = b[3] - b[2], k = Math.min(w / pw, h / ph, W / .48 * 1.12), cx = (s.l + s.r) / 2, cy = (s.t + s.b) / 2; z = k; x = (cx - (b[0] + b[1]) / 2 * k) / W * 2 - 1; y = 1 - (cy + (b[2] + b[3]) / 2 * k) / H * 2; }
  const m = fr.on ? 1 - Math.exp(-dt * 7) : 1; if (!v.free) { const oz = fr.z, ox = fr.x, oy = fr.y; fr.z += (z - fr.z) * m; fr.x += (x - fr.x) * m; fr.y += (y - fr.y) * m; if (Math.abs(fr.z - oz) / fr.z > 1e-4 || Math.abs(fr.x - ox) + Math.abs(fr.y - oy) > 1e-4) { dirty = Math.max(dirty, 1); camDirty = true; } fr.on = true; }
  const n = .05, f = 60; P.fill(0); if (v.free) { P[0] = 1 / fr.tx; P[5] = 1 / fr.ty; P[8] = -x; P[9] = -y; } else { P[0] = fr.z * 2 / W; P[5] = fr.z * 2 / H; P[8] = -fr.x; P[9] = -fr.y; } P[10] = -(f + n) / (f - n); P[11] = -1; P[14] = -2 * f * n / (f - n); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}
const safe = { l: 0, r: 0, t: 0, b: 0 };
function resize() {
  W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, q === 2 ? 2 : q === 1 ? 1.25 : .85), cap = q === 2 ? 5.2e6 : q === 1 ? 2.4e6 : 1.1e6, s = Math.min(dpr, Math.sqrt(cap / (W * H))), w = Math.max(2, Math.round(W * s)), h = Math.max(2, Math.round(H * s)); renderer.setSize(w, h, false);
  post.resize(w, h, q ? 4 : 2); studio.resize(w, h, q); smoke.resize(w, h, q); fit();
}
function fit() { // ruang kosong buat motor: di bawah header/kartu aero, di atas panel
  const dk = $('#deck').getBoundingClientRect(), hd = $('header').getBoundingClientRect(), m = Math.max(12, W * .035); document.body.style.setProperty('--hh', Math.round(hd.bottom) + 'px'); document.body.style.setProperty('--dh', Math.round(dk.height) + 'px'); safe.l = m; safe.r = W - m; safe.t = Math.min(hd.bottom + 6, H * .2); if (AE.m) { const a = $('#aero').getBoundingClientRect(); if (W > 820 && W > H) { safe.l = a.right + W * .05; safe.r = W - W * .07; safe.t += H * .05; } else { safe.t = Math.min(a.bottom + 4, H * .42); safe.l = safe.r = 0; safe.l = W * .1; safe.r = W * .9; } } if (!$('#keys').hidden) safe.r = $('#keys').getBoundingClientRect().left - W * .02; safe.b = dk.top - Math.max(14, H * .035); if (safe.b - safe.t < H * (AE.m ? .12 : .25)) { safe.t = 8; safe.b = Math.max(dk.top, H * .3); } fr.on = false; dirty = 4; camDirty = true;
}

// ---------- loop
let last = 0, dirty = 4, camDirty = true, poseKey = '', keyL = 0, brkL = 0, hal = 0, acc = 0, slow = 0, seen = 0, fps = 60, clutch = 0, contactAt = 0; const hv = i => { let f = 1, r = 0; while (i > 0) { f /= 2; r += f * (i % 2); i = i / 2 | 0; } return r; };
const nF = V3(), nR = V3();
function tick(now) {
  requestAnimationFrame(tick); const raw = Math.max(.001, (now - last) / 1000), dt = Math.min(.05, raw); last = now; if (!ready) return; advance(dt); draw(dt); // kualitas otomatis: turun kalau berat terus
  if (dirty0 && raw < .4) { fps += (1 / raw - fps) * .06; if (qAuto && ++seen > 90) { slow = fps < 34 ? slow + 1 : Math.max(0, slow - 2); if (slow > 50 && q > 0) { q--; slow = 0; seen = 0; fps = 60; resize(); } } }
}
let dirty0 = false;
function advance(dt) {
  if (exAnim) { exAnim.t += dt; const k = Math.min(1, exAnim.t / exAnim.d); S.ex = exAnim.a + (exAnim.b - exAnim.a) * k; if (k >= 1) exAnim = null; }
  burn(dt); sim.thr = S.thr; sim.bf = S.bf; sim.br = S.br; sim.qW = S.wheelie; sim.qS = S.stoppie; acc += dt; let n = 0; while (acc >= 1 / 240 && n++ < 24) { sim.step(1 / 240); acc -= 1 / 240; } if (acc > .05) acc = 0;
  for (const e of sim.ev) if (e === 'stopend') put('stoppie', 0); else if (e === 'land') rig.bump(true, sim.hit); else if (e === 'landR') rig.bump(false, sim.hit); bfx.frame(dt, sim, S.ex); for (const I of bfx.pops()) audio.pop(I); audio.frame(sim, dt); lamps(dt);
  // pose
  pose.wheelie = sim.th; pose.stoppie = sim.ph; const ds = S.steer * 24 * RAD - pose.steer; pose.steer += ds * Math.min(1, dt * 11); if (Math.abs(ds) < 1e-4) pose.steer = S.steer * 24 * RAD;
  const p = rig.p, run = sim.state === 'run'; clutch += ((sim.shift > 0 || sim.free || sim.wp === 2 || (run && sim.gear && sim.slip && sim.v < 3) ? 1 : 0) - clutch) * Math.min(1, dt * 18); p.wheelie = pose.wheelie; p.stoppie = pose.stoppie; p.steer = pose.steer; p.thr += ((sim.oE === -1 ? S.thr : cl(sim.open, 0, 1)) - p.thr) * Math.min(1, dt * 60); p.bf += ((sim.fbE > 0 ? cl(sim.fbE / 2200, .3, 1) : S.bf) - p.bf) * Math.min(1, dt * 18); p.br += (S.br - p.br) * Math.min(1, dt * 18); p.clutch = clutch; p.shift = (sim.kick || 0) * (sim.dir || 1);
  // burnout: buntut goyang nyari jalan, setang nentuin arah geser
  { const b = sim.bp > 1 ? Math.min(1, sim.u / 5) : 0, t = BO.t += b ? dt : 0, y = b * (S.steer * .19 + .034 * (Math.sin(t * 2.1) + .55 * Math.sin(t * 3.7 + 1) + .3 * Math.sin(t * 6.1))); p.yaw += (y - p.yaw) * Math.min(1, dt * (b ? 2.6 : sim.v > .5 ? 2.2 : .5)); if (!b && Math.abs(p.yaw) < 2e-4) p.yaw = 0; BO.z += ((sim.bp > 1 || smoke.n > 60 && sim.v < 3 ? 1 : 0) - BO.z) * Math.min(1, dt * 1.6); if (BO.z < .002) BO.z = 0; }
  const nd = sim.sweep >= 0 ? cl(sim.sweep < .75 ? sim.sweep / .75 : 1 - (sim.sweep - .85) / .8, 0, 1) * 20 : sim.key ? sim.rpm / 1000 : 0; p.needle += (cl(nd, 0, 20) - p.needle) * Math.min(1, dt * 26); { const kt = sim.key ? 0 : 1, m = dt * 6.5; p.key += cl(kt - p.key, -m, m); } // kunci diputar tangan, sekitar 0,15 detik
  const shutter = 1, j = hv((hal = hal % 64 + 1)) - .5; p.wf = (sim.af + j * shutter * sim.wf * dt) % (Math.PI * 2); p.wr = sim.ar + j * shutter * sim.wr * dt;
  const still = run ? Math.sin(performance.now() * .117) * .00016 * (1 + S.thr) + sim.skid * (Math.sin(performance.now() * .083) + Math.sin(performance.now() * .051 + 1)) * .0009 : 0; rig.susp(dt, cl(sim.acc, -11, 9) - 2.4 * sim.skid, still); rig.update(); U.uYw.value.copy(rig.yw); smoke.update(dt, sim, rig.axR, p.yaw, S.ex); U.uBI.value.copy(U.uB.value[0]).invert(); studio.lamps(U.uB.value[0], 1 - cl(S.ex * 3, 0, 1)); aero.frame(dt, sim, AE.m, cl(1 - S.ex * 14, 0, 1));
  if (exp.set(S.ex)) { model.offT.needsUpdate = true; U.uEx.value = cl(S.ex * 4, 0, 1); const c = exp.chain * 4, f = model.off; model.chainOff.set(f[c], f[c + 1] + f[c + 3], f[c + 2], 0); } model.setChain(rig.link);
  U.uKey.value += ((sim.key ? 1 : 0) - U.uKey.value) * Math.min(1, dt * 14); U.uBrk.value += ((braking() ? 1 : 0) - U.uBrk.value) * Math.min(1, dt * 30); if (Math.abs(U.uKey.value - (sim.key ? 1 : 0)) < .002) U.uKey.value = sim.key ? 1 : 0; drawLCD();
}
function draw(dt) {
  frame(dt); const p = rig.p, pk = [pose.wheelie, pose.stoppie, pose.steer, rig.dive, rig.squat, S.ex, p.key, p.yaw].map(v => v.toFixed(4)).join(); const live = [p.thr, p.bf, p.br, p.clutch, p.shift, p.needle, rig.kw * 3, U.uKey.value, U.uBrk.value, U.uNt.value, U.uAe.value, IND.value.x, IND.value.y, IND.value.z, ...U.uLt.value].map(v => v.toFixed(2)).join();
  if (pk !== poseKey) { poseKey = pk; dirty = Math.max(dirty, 2); camDirty = true; studio.shadows(); studio.contact(model.root); } if (live !== keyL) { const g = U.uLt.value, bl = U.uKey.value + U.uBrk.value * 3 + g.x * 5 + g.y * 7 + g.z * 11 + g.w * 13 + U.uNt.value * 17 + U.uAe.value * 23; if (Math.abs(bl - brkL) > .08) camDirty = true, brkL = bl; keyL = live; dirty = Math.max(dirty, 2); }
  if (bfx.act) camDirty = true, dirty = Math.max(dirty, 1); if (smoke.act || smoke.mark && smoke.mt === 0 || p.yaw) dirty = Math.max(dirty, 2);
  const spin = sim.wf > .01 || sim.wr > .01, run = sim.rpm > 1; dirty0 = spin || run || aero.on || dirty > 0; if (!dirty0) return; if (dirty > 0) dirty--;
  if (camDirty) { camDirty = false; const o = aero.mesh.visible; aero.mesh.visible = false; studio.reflect(cam); aero.mesh.visible = o; }
  nF.setFromMatrixColumn(U.uB.value[3], 1).normalize(); nR.setFromMatrixColumn(U.uB.value[5], 1).normalize(); const ex = S.ex > .83, m = Math.max(sim.wf, sim.wr) * dt; const off = (n, c) => { const i = wi[n] * 4, f = model.off, B = U.uB.value[0].elements, x = f[i], y = f[i + 1], z = f[i + 2]; return c.clone().add(V3(B[0] * x + B[4] * y + B[8] * z, B[1] * x + B[5] * y + B[9] * z, B[2] * x + B[6] * y + B[10] * z)); };
  post.render(scene, cam, { cF: off('f', rig.axF), cR: off('r', rig.axR), aF: Math.min(1.9, sim.wf * dt), aR: Math.min(1.9, sim.wr * dt), nF, nR, smoke, k: m < .02 ? 1 : cl(1 - (m - .02) * 1.1, .2, 1) });
}
const wi = { f: 0, r: 0 };

// ---------- lampu
const braking = () => S.bf > .02 || S.br > .02 || sim.fbE > 40 || sim.rbE > 60;
function lamps(dt) {
  const k = sim.key, run = sim.state === 'run' || sim.state === 'crank' && sim.warm > .3; if (!k) { if (LP.m && !LP.user) LP.m = 0; LP.auto = false; } else if (run && !LP.auto) { LP.auto = true; if (!LP.user) LP.m = 1; } // lampu dekat nyala sendiri begitu mesin hidup, kayak aslinya
  if (LP.sg && k) { LP.t += dt; const on = LP.t % .72 < .38; if (on !== LP.on) { LP.on = on; audio.tick(on); } } else { LP.t = 0; LP.on = false; }
  const u = U.uLt.value, f = (a, t, r) => { const v = a + (t - a) * Math.min(1, dt * r); return Math.abs(v - t) < .004 ? t : v; }, l = LP.on && LP.sg; u.x = f(u.x, k && LP.m ? 1 : 0, 22); u.y = f(u.y, k && LP.m === 2 ? 1 : 0, 22); u.z = f(u.z, l && l !== 1 ? 1 : 0, 34); u.w = f(u.w, l && l !== -1 ? 1 : 0, 34);
  U.uNt.value = f(U.uNt.value, LP.night ? .12 : 1, 5); const sw = sim.sweep >= 0 && sim.sweep < 1.6 ? 1 : 0; IND.value.set(sw || !sim.gear ? 1 : 0, sw || k && sim.v < 1.4 ? 1 : 0, sw || k && !run ? 1 : 0);
}
const setLamp = m => { LP.m = m; LP.user = true; }, setSig = s => { LP.sg = LP.sg === s ? 0 : s; LP.t = 0; LP.on = false; }, setNight = v => { LP.night = v; dirty = 3; };
// burnout: rem depan ditahan, tunggu motor berhenti, baru gas. Selesai: gas dulu yang dilepas, rem belakangan. Rem dilepas duluan = motor melesat
function setBurn(v) {
  if (v) { if (BO.on) return; if (sim.state !== 'run') { BO.no = performance.now() + 3500; return; } BO.on = true; BO.go = false; BO.end = 0; put('wheelie', 0); put('stoppie', 0); put('br', 0); if (sim.v > 1) put('thr', 0); put('bf', .8); }
  else if (BO.on) { BO.on = false; put('thr', 0); BO.end = 2; }
}
function burn(dt) {
  if (BO.on) { if (sim.state !== 'run') return setBurn(false); if (!BO.go) { if (sim.v < 1) { BO.go = true; put('thr', 1); } } else if (S.bf < .15) BO.on = false; else if (S.thr < .05) setBurn(false); }
  else if (BO.end > 0) { BO.end -= dt; if (S.thr > .05) BO.end = 0; else if (!sim.bp && sim.skid < .02 || BO.end <= 0) { BO.end = 0; put('bf', 0); } }
}
function setAero(m) {
  AE.m = m; document.body.classList.toggle('aero', !!m); $('#aero').hidden = !m; if (m && S.ex > .01) { exAnim = { a: S.ex, b: 0, t: 0, d: .6 }; } if (m) { TX['#an'] = null; if (!AE.seen) { AE.seen = 1; setView('samping'); } aeroCard(); } fit(); fr.on = true;
}

// ---------- panduan tombol keyboard (cuma di desktop, pilihan tampil/sembunyi diinget)
const KG = { on: (() => { try { return localStorage.getItem('zx-keys') !== '0'; } catch { return true; } })() }, wide = matchMedia('(min-width:1000px) and (min-height:560px)'), touch = matchMedia('(pointer:coarse)'), desk = { get matches() { return wide.matches && !touch.matches; } };
function setGuide(v, save = true) { KG.on = v; if (save) try { localStorage.setItem('zx-keys', v ? '1' : '0'); } catch { } const on = v && desk.matches; $('#keys').hidden = !on; $('#kb').hidden = !desk.matches; if (W) { fit(); fr.on = true; } }
for (const m of [wide, touch]) m.addEventListener('change', () => setGuide(KG.on, false));

// ---------- panel
const CT = [['thr', 'Throttle', 0, 100], ['bf', 'Front brake', 0, 100], ['wheelie', 'Wheelie', 0, 100], ['steer', 'Steer', -100, 100], ['br', 'Rear brake', 0, 100], ['stoppie', 'Stoppie', 0, 100]], IN = {};
const fmt = { thr: v => Math.round(v * 100) + '%', bf: v => Math.round(v * 100) + '%', br: v => Math.round(v * 100) + '%', wheelie: () => Math.round((sim ? sim.th : 0) / RAD) + '°', stoppie: () => Math.round((sim ? sim.ph : 0) / RAD) + '°', steer: v => { const d = Math.round(v * 24); return d ? Math.abs(d) + '° ' + (d > 0 ? 'left' : 'right') : 'straight'; } };
function put(k, v, ui = true) { if (k === 'steer' && Math.abs(v) < .03) v = 0; if (k === 'stoppie' && v > 0 && !S.stoppie && S.thr) put('thr', 0); S[k] = v; const c = IN[k]; if (ui) c.i.value = Math.round((k === 'steer' ? -v : v) * 100); const x = k === 'steer' ? 50 - v * 50 : v * 100; c.i.style.setProperty('--a', (k === 'steer' ? Math.min(50, x) : 0) + '%'); c.i.style.setProperty('--p', (k === 'steer' ? Math.max(50, x) : x) + '%'); c.o.textContent = fmt[k](v); if (v > 0 && k === 'wheelie' && S.stoppie) put('stoppie', 0); if (v > 0 && k === 'stoppie' && S.wheelie) put('wheelie', 0); dirty = Math.max(dirty, 2); }
function setEx(v, ui = true) { S.ex = v; const r = $('#exr'); if (ui) r.value = v * 1000; r.style.setProperty('--p', v * 100 + '%'); }
const TX = {}; const tx = (el, t) => { if (TX[el] !== t) { TX[el] = t; $(el).textContent = t; } };
const PW = Math.max(...Array.from({ length: 60 }, (_, i) => { const r = 9000 + i * 140; return tq(r) * r / 9549 * .93; })) * 1.3596; // tenaga maksimal di roda, PS
function aeroCard() {
  const st = sim.v < .8, v = st ? 100 / 3.6 : sim.v, b = .6 * CDA * v * v, D = st ? b : sim.drag, P = D * v / 735.5, up = Math.round((D / b - 1) * 20) * 5, dg = Math.max(sim.th, sim.ph) / RAD, n1 = x => x.toLocaleString('en-US', { maximumFractionDigits: 1 }), pr = AE.m === 2;
  tx('#aN', String(Math.round(D))); tx('#aVl', st ? 'Sample wind' : 'Headwind'); tx('#aV', Math.round(v * 3.6) + ' km/h'); tx('#aK', n1(D / 9.81) + ' kg'); tx('#aP', `${n1(P)} of ${Math.round(PW)} PS`); tx('#l0', pr ? 'Pulled' : 'Slow'); tx('#l1', pr ? 'Pushed' : 'Fast'); $('#aero').classList.toggle('pr', pr);
  tx('#an', st ? 'The bike is standing still, so this shows a 100 km/h wind tunnel sample.' : dg > 8 ? `The ${sim.th > 0 ? 'wheelie' : 'stoppie'} angle adds about ${up}% drag over normal riding.` : v > 46 ? 'Almost all the power goes into fighting the wind, which is why it tops out near 191 km/h.' : 'Double the speed and the air drag goes up 4 times.');
}
const kmh = v => Math.round(v * 3.6), Nn = v => (Math.round(v / 10) * 10).toLocaleString('en-US');
// kenapa wheelie / stoppie-nya nggak naik, pakai angka dari simulasi
function why() {
  const m = sim.msg, h = sim.held; if (BO.no > performance.now() && sim.state !== 'run') return 'Start the engine first to do a burnout.'; if (m) {
    if (m.k === 'bnetral') return 'Still in neutral. Shift into 1st to do a burnout.'; if (m.k === 'btinggi') return `Gear ${m.g} is too tall for a burnout, the engine can’t break the tyre loose. Use 1st or 2nd.`;
    if (m.k === 'mati') return 'Start the engine first to do a wheelie.'; if (m.k === 'netral') return 'Still in neutral. Shift into 1st to do a wheelie.';
    if (m.k === 'diam') return 'The bike has to be rolling to do a stoppie.'; if (m.k === 'srendah') return `Too slow. A stoppie only lifts above ~${kmh(LIM.s0)} km/h.`; if (m.k === 'stinggi') return `Too fast: the front tyre can’t grip hard enough to lift the rear yet, so it only brakes. It will lift below ~${kmh(LIM.s1)} km/h.`;
    if (m.k === 'turun') return m.cut ? `The front came down: gear ${m.g} is out of revs at ${kmh(m.v)} km/h, so there is no drive left to hold it up.` : `The front came down: at ${kmh(m.v)} km/h gear ${m.g} only pushes ${Nn(m.F)} N, not enough to hold it up.`;
    return m.cut ? `No lift: gear ${m.g} is out of revs at ${kmh(m.v)} km/h. Start a wheelie below ~${kmh(LIM.w1)} km/h.` : `No lift: at ${kmh(m.v)} km/h gear ${m.g} only pushes ${Nn(m.F)} N, and lifting the front takes ~${Nn(m.need)} N. Start below ~${kmh(LIM.w1)} km/h.`;
  }
  return h ? `Gear ${h} is waiting: it would over-rev the engine at this speed. It goes in by itself below ${kmh((SPEC.red - 200) / sim.rp(h, 1))} km/h.` : '';
}
function panel() {
  requestAnimationFrame(panel); if (!sim) return; const s = sim, r = Math.round(s.rpm / 50) * 50; tx('#spd', String(Math.round(s.v * 3.6))); tx('#rpm', r.toLocaleString('en-US')); tx('#gear', s.gear ? String(s.gear) : 'N'); $('#tach').style.setProperty('--r', cl(s.rpm / 200, 0, 100).toFixed(1) + '%');
  const k = $('#key'), b = $('#start'), on = s.key, st = s.state; k.setAttribute('aria-pressed', on); tx('#key span', on ? 'ON' : 'OFF'); const can = on && st === 'on' && s.rpm < 300; b.disabled = !can; b.className = can ? 'ready' : st === 'run' || st === 'crank' && s.warm > 0 ? 'run' : ''; tx('#start span', st === 'crank' && !s.warm ? 'Cranking…' : st === 'run' || st === 'crank' ? 'Running' : can ? 'Press' : 'Off');
  $('#auto').setAttribute('aria-pressed', s.auto); if (exAnim) setEx(S.ex); tx('#exb', (exAnim ? exAnim.b : S.ex) > .5 ? 'Rebuild' : 'Explode'); const si = S.ex <= .002 ? -1 : Math.min(5, Math.floor(S.ex * 6 - 1e-6)); if (panel.si !== si) { panel.si = si; [...$('#st').children].forEach((e, i) => e.classList.toggle('on', i <= si)); }
  tx('#owheelie', fmt.wheelie()); tx('#ostoppie', fmt.stoppie()); const hl = panel.hl, lk = LP.m + '|' + LP.sg + '|' + LP.night + '|' + AE.m + '|' + bfx.on + '|' + KG.on + '|' + BO.on; if (hl !== lk) { panel.hl = lk; $('#hl').classList.toggle('lo', LP.m === 1); $('#hl').classList.toggle('hi', LP.m === 2); document.querySelectorAll('#hl button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === LP.m)); $('#sigl').setAttribute('aria-pressed', LP.sg === -1); $('#sigh').setAttribute('aria-pressed', LP.sg === 2); $('#sigr').setAttribute('aria-pressed', LP.sg === 1); $('#night').setAttribute('aria-pressed', LP.night); $('#bfb').setAttribute('aria-pressed', bfx.on); $('#bob').setAttribute('aria-pressed', BO.on); $('#kb').setAttribute('aria-pressed', KG.on); $('#aerob').setAttribute('aria-pressed', !!AE.m); document.querySelectorAll('#am button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.a === AE.m)); }
  const bon = braking(), blk = (LP.on ? LP.sg : 0) + (s.key ? 10 : 0) + (bon ? 20 : 0); if (panel.bk !== blk) { panel.bk = blk; $('#stop').classList.toggle('on', bon && s.key); $('#lamps').classList.toggle('bl', LP.on && LP.sg === -1 || LP.on && LP.sg === 2); $('#lamps').classList.toggle('br', LP.on && LP.sg === 1 || LP.on && LP.sg === 2); $('#lamps').classList.toggle('off', !s.key); }
  if (AE.m) aeroCard(); const wy = why();
  const cold = s.warm < 28 && (st === 'run' || st === 'crank'); tx('#hint', wy ? wy : !s.key && (LP.user && LP.m || LP.sg) ? 'Lights only work with the ignition ON.' : st === 'off' ? 'Turn the ignition ON first.' : st === 'on' ? (s.sweep >= 0 ? 'Checking the dash…' : 'Press Starter to fire up the engine.') : st === 'crank' && !s.warm ? '' : st === 'run' && !s.gear && !s.auto ? 'In neutral. Rev it freely, or shift into 1st to get rolling.' : cold && !S.thr && !s.v ? 'Engine is warming up. Open the throttle any time.' : '');
}
function wire() {
  const sl = $('#sl'); for (const [k, n, a, b] of CT) { const l = document.createElement('label'); l.innerHTML = `<span>${n}</span><output id="o${k}"></output><input type="range" min="${a}" max="${b}" value="0" aria-label="${n}">`; sl.append(l); const i = l.querySelector('input'); IN[k] = { i, o: l.querySelector('output') }; i.addEventListener('input', () => put(k, (k === 'steer' ? -1 : 1) * i.value / 100, k === 'steer' && Math.abs(i.value) < 3)); i.addEventListener('dblclick', () => put(k, 0)); put(k, 0); }
  const ol = $('#tach ol'); for (let i = 0; i <= 20; i++) { const l = document.createElement('li'); l.textContent = i; l.style.left = i * 5 + '%'; if (i >= 17) l.className = 'r'; ol.append(l); }
  $('#key').onclick = () => { audio.resume(); if (sim.key) sim.keyOff(); else sim.keyOn(); dirty = 4; }; $('#start').onclick = () => { audio.resume(); sim.starter(); }; const gear = d => { sim.auto = false; sim.lever(d); }; $('#gup').onclick = () => gear(1); $('#gdn').onclick = () => gear(-1); $('#auto').onclick = () => { sim.auto = !sim.auto; };
  $('#vol').oninput = e => { audio.setVol(e.target.value / 100); e.target.style.setProperty('--p', e.target.value + '%'); }; $('#vol').style.setProperty('--p', '80%'); $('#q').onchange = e => { const v = +e.target.value; qAuto = v < 0; if (v >= 0) q = v; else { q = 2; seen = 0; slow = 0; } resize(); };
  STAGES.forEach(([, n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => go((i + 1) / 6); $('#st').append(b); }); const go = t => { exAnim = { a: S.ex, b: t, t: 0, d: Math.max(.5, Math.abs(t - S.ex) * 10) }; }; $('#exr').oninput = e => { exAnim = null; setEx(e.target.value / 1000, false); }; $('#exb').onclick = () => { const o = (exAnim ? exAnim.b : S.ex) > .5; go(o ? 0 : 1); if (o) exAnim.d *= .6; };
  $('#hl').onclick = e => { const b = e.target.closest('button'); if (b) { audio.resume(); setLamp(+b.dataset.l); } }; for (const [i, s] of [['#sigl', -1], ['#sigh', 2], ['#sigr', 1]]) $(i).onclick = () => { audio.resume(); setSig(s); };
  $('#night').onclick = () => setNight(!LP.night); $('#aerob').onclick = () => setAero(AE.m ? 0 : 1); $('#am').onclick = e => { const b = e.target.closest('button'); if (b) setAero(+b.dataset.a); };
  $('#views').onclick = e => { const v = e.target.dataset.v; if (v) setView(v); };
  $('#bfb').onclick = () => { bfx.on = !bfx.on; }; $('#bob').onclick = () => { audio.resume(); setBurn(!BO.on); }; $('#kb').onclick = () => setGuide(!KG.on); $('#kx').onclick = () => { setGuide(false); }; const click = id => $(id).click(), vol = $('#vol'); let v0 = 80;
  // keyboard: HOLD ditahan, TAP sekali pencet. Huruf sama dengan yang tertulis di panel panduan
  const HOLD = { w: ['thr', 1], arrowup: ['thr', 1], s: ['bf', .8], arrowdown: ['bf', .8], ' ': ['br', .8], a: ['steer', .7], arrowleft: ['steer', .7], d: ['steer', -.7], arrowright: ['steer', -.7], f: ['wheelie', .6], g: ['stoppie', .7], r: ['burn', 1] };
  const TAP = { i: () => click('#key'), enter: () => click('#start'), e: () => gear(1), q: () => gear(-1), t: () => click('#auto'), l: () => setLamp((LP.m + 1) % 3), z: () => setSig(-1), x: () => setSig(1), h: () => setSig(2), n: () => setNight(!LP.night), b: () => click('#bfb'), v: () => setAero((AE.m + 1) % 3), p: () => click('#exb'), k: () => setGuide(!KG.on), '?': () => setGuide(!KG.on), m: () => { const m = +vol.value; if (m) v0 = m; vol.value = m ? 0 : v0; vol.oninput({ target: vol }); } }; ['depan', 'samping', 'belakang', 'rantai', 'kokpit'].forEach((n, i) => { TAP[i + 1] = () => setView(n); });
  const dn = {}, cap = (k, on) => document.querySelectorAll('#keys kbd').forEach(e => { if (e.dataset.k === k) e.classList.toggle('on', on); }), up = k => { cap(k, false); if (!dn[k]) return; const c = dn[k][0]; delete dn[k]; if (c === 'burn') return setBurn(false); const o = Object.values(dn).reverse().find(h => h[0] === c); put(c, o ? o[1] : 0); };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !ready) return; const el = e.target, tag = el.tagName, k = e.key.toLowerCase(); if (tag === 'SELECT' || tag === 'BUTTON' && (k === ' ' || k === 'enter') || tag === 'INPUT' && k.startsWith('arrow')) return;
    if (!HOLD[k] && !TAP[k]) return; e.preventDefault(); if (e.repeat) return; audio.resume(); cap(k, true); if (HOLD[k]) { dn[k] = HOLD[k]; if (k === 'r') setBurn(true); else put(...HOLD[k]); } else TAP[k]();
  });
  addEventListener('keyup', e => up(e.key.toLowerCase())); addEventListener('blur', () => { for (const k in dn) up(k); document.querySelectorAll('#keys kbd.on').forEach(e => e.classList.remove('on')); });
  // habis diklik pakai mouse, fokusnya dilepas biar Space, Enter, dan panah balik jadi tombol motor
  addEventListener('click', e => { const b = e.detail && e.target.closest && e.target.closest('button'); if (b) b.blur(); }); addEventListener('pointerup', e => { if (e.target.type === 'range') setTimeout(() => e.target.blur()); }); $('#q').addEventListener('change', e => e.target.blur());
  // geser di kanvas buat muter sudut pandang (opsional)
  const c = $('#c'); let d = null; c.addEventListener('pointerdown', e => { if (VIEW[view].free) return; d = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (!d) return; orb.th -= (e.clientX - d[0]) * .006; orb.ph = cl(orb.ph + (e.clientY - d[1]) * .004, .02, 1.1); d = [e.clientX, e.clientY]; orbit(); }); const end = () => { d = null; }; c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  new ResizeObserver(() => { if (ready && AE.m) { fit(); fr.on = true; } }).observe($('#aero')); let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 80); }); document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else { last = performance.now(); audio.resume(); dirty = 4; } });
}
function orbit() { const c = Math.cos(orb.ph); cam.position.set(orb.t.x + orb.r * c * Math.cos(orb.th), orb.t.y + orb.r * c * Math.sin(orb.th), orb.t.z + orb.r * Math.sin(orb.ph)); cam.lookAt(orb.t); cam.updateMatrixWorld(); document.querySelectorAll('#views button.on').forEach(b => b.classList.remove('on')); dirty = 3; camDirty = true; }

async function boot() {
  const bar = (v, t) => { $('#lb').style.transform = `scaleX(${v})`; if (t) $('#lt').textContent = t; }, yieldy = () => new Promise(r => setTimeout(r)); bar(.05);
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(); cam.up.set(0, 0, 1);
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') }); } catch (e) { throw new Error('This browser can’t show 3D (WebGL 2). Try a recent Chrome, Edge or Safari.'); }
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(1); renderer.info.autoReset = false;
  const json = await text('model.json'); const names = new Set(['meter', 'tyre_F', 'tyre_R', 'floor_d', 'floor_r', 'floor_n', 'env']); for (const f of TEXN) names.add(f); const tex = {}; let n = 0; await Promise.all([...names].map(async k => { const t = tex[k] = new THREE.Texture(await image('tex/' + k + '.webp')); t.colorSpace = /^liv_|^meter|^floor_d/.test(k) ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (/^tyre|^carbon/.test(k)) t.wrapS = THREE.RepeatWrapping; if (k === 'carbon') t.wrapT = THREE.RepeatWrapping; if (k === 'env') t.generateMipmaps = false, t.minFilter = THREE.LinearFilter; t.needsUpdate = true; bar(.05 + .15 * ++n / names.size); }));
  const am = await text('engine.json'), fl = await bytes('engine.flac'), sk = await bytes('skid.flac').catch(e => { console.warn('Tyre sound missing:', e); return null; }), bk = await bytes('pops.bin').catch(e => { console.warn('Backfire samples missing, using synth:', e); return null; }), au = audio.load(fl, am, bk, sk).catch(e => { console.warn('Sound failed to load:', e); $('.vol').title = 'Sound failed to load'; });
  model = await loadModel({ json, bin: await bytes('model.bin'), tex, onProgress: v => bar(.2 + v * .45) }); scene.add(model.root); bar(.68, 'Turning on the studio lights…'); await yieldy();
  studio = makeStudio(renderer, scene, tex, smoke.fl); smoke.init(renderer, studio); post = makePost(renderer); sim = new Sim(am.start); sim.auto = true; calcLimits(am.start); aero = new Aero(await text('aero.json'), await bytes('aero.bin')); await aero.ready; scene.add(aero.mesh); scene.add(bfx.mesh); rig = new Rig(U.uB.value); rig.p.key = rig.kl = 1; exp = makeExplode(model.parts, model.off); wi.f = model.parts.findIndex(p => /^WheelF_Rim/.test(p.n)); wi.r = model.parts.findIndex(p => /^WheelR_Rim/.test(p.n));
  if (Q.has('q')) { q = +Q.get('q'); qAuto = false; } else if (matchMedia('(pointer:coarse)').matches) q = 1; wire(); await document.fonts.load('600 40px "Barlow Condensed"').catch(() => {}); await document.fonts.ready; resize(); setView('depan'); setEx(0); setGuide(KG.on, false); bar(.8, 'Warming up the shaders…'); await yieldy();
  advance(1 / 60); frame(0); bfx.mesh.visible = true; renderer.setRenderTarget(post.main); await renderer.compileAsync(scene, cam).catch(() => {}); bfx.mesh.visible = false; renderer.setRenderTarget(smoke.s0); await smoke.warm(); renderer.setRenderTarget(null); bar(.92); await yieldy(); await Promise.race([au, new Promise(r => setTimeout(r, 4000))]); ready = true; last = performance.now(); advance(1 / 60); draw(1 / 60); bar(1); requestAnimationFrame(() => $('#load').classList.add('off')); requestAnimationFrame(tick); panel();
  if (Q.has('shot')) window.__zx = { S, sim, rig, put, setEx, setView, audio, renderer, post, studio, U, scene, cam, pose, model, exp, fr, LP, AE, LIM, aero, setLamp, setSig, setNight, setAero, bfx, KG, smoke, BO, setBurn, get fps() { return fps; }, get q() { return q; }, pause() { ready = false; }, step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) advance(dt); dirty = 4; camDirty = true; studio.shadows(); studio.contact(model.root); draw(dt); draw(dt); }, resize };
}
const TEXN = __TEX__;
boot().catch(e => { console.error(e); $('#lt').textContent = e.message || 'Failed to load.'; });
