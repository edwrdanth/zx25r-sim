import { EngineCore } from './enginecore.js';
import SRC from 'enginecore-src';
import { makePop, makeKey } from './sfx.js';
// Suara: worklet kalau bisa, kalau browser nolak balik ke ScriptProcessor.
const CORE = new Set(['start', 'clipout', 'clipcut']);
export class Audio {
  constructor() { this.ok = false; this.vol = .8; this.q = []; }
  async load(flac, meta, bank, skid) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('This browser has no Web Audio'); let c; try { c = new AC({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { c = new AC(); } this.ctx = c;
    const buf = await new Promise((r, j) => { const p = c.decodeAudioData(flac.slice().buffer, r, j); p && p.catch && p.catch(j); }), pcm = new Float32Array(buf.getChannelData(0)), s = atob(meta.tab), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const tab = new Float32Array(u.buffer);
    this.gain = c.createGain(); this.gain.gain.value = 1; this.eg = c.createGain(); this.eg.connect(this.gain); const lim = c.createWaveShaper(), cu = new Float32Array(8193); for (let i = 0; i < 8193; i++) { const x = (i / 4096 - 1) * 2, a = Math.abs(x), k = .72; cu[i] = Math.sign(x) * (a < k ? a : k + (.985 - k) * Math.tanh((a - k) / (.985 - k))); } lim.curve = cu; const pre = c.createGain(); pre.gain.value = .5; pre.connect(lim); lim.connect(c.destination); this.an = c.createAnalyser(); this.an.fftSize = 2048;
    // gema ruangan studio tipis
    const n = c.sampleRate * .7 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0, sd = 11 + k * 7919; for (let i = 0; i < n; i++) { sd = (sd * 1664525 + 1013904223) >>> 0; const t = i / c.sampleRate, x = (sd / 2147483648 - 1) * Math.exp(-t * 9) * (t < .008 ? 0 : 1); l += (x - l) * (.55 * Math.exp(-t * 4) + .08); d[i] = l; } }
    const cv = c.createConvolver(); cv.buffer = ir; const wet = c.createGain(); wet.gain.value = .22; this.gain.connect(this.an); this.an.connect(pre); this.gain.connect(cv); cv.connect(wet); wet.connect(pre);
    const init = { t: 'init', pcm, meta: { sec: meta.sec, start: meta.start }, tab };
    try {
      const code = SRC + '\nregisterProcessor("zx",class extends AudioWorkletProcessor{constructor(){super();this.c=new EngineCore(sampleRate);this.b=null;this.port.onmessage=e=>this.c.msg(e.data);}process(i,o){const a=o[0];this.c.process(a[0]);for(let k=1;k<a.length;k++)a[k].set(a[0]);return true;}});', url = location.protocol === 'file:' ? 'data:text/javascript;charset=utf-8,' + encodeURIComponent(code) : URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      await c.audioWorklet.addModule(url); const nd = new AudioWorkletNode(c, 'zx', { numberOfInputs: 0, outputChannelCount: [1] }); nd.port.postMessage(init, [pcm.buffer]); nd.connect(this.eg); this.node = nd; this.post = m => nd.port.postMessage(m); this.kind = 'worklet';
    } catch (e) {
      console.info('AudioWorklet unavailable, using fallback:', e && e.message); const core = new EngineCore(c.sampleRate); core.msg(init); const nd = c.createScriptProcessor(1024, 0, 1), t = new Float32Array(128); nd.onaudioprocess = e => { const o = e.outputBuffer.getChannelData(0); for (let i = 0; i < o.length; i += 128) core.process(o.subarray(i, i + 128)); }; nd.connect(this.eg); this.node = nd; this.post = m => core.msg(m); this.kind = 'script';
    }
    const bf = d => { const b = c.createBuffer(1, d.length, c.sampleRate); b.getChannelData(0).set(d); return b; }; if (bank) this.unpack(bank); else { this.pb = [1, 2, 3, 4].map(i => bf(makePop(c.sampleRate, i, true))); this.ps = [11, 12, 13, 14, 15, 16].map(i => bf(makePop(c.sampleRate, i, false))); } this.kb = [bf(makeKey(c.sampleRate, false)), bf(makeKey(c.sampleRate, true))];
    // ban ngejerit (rekaman asli, lihat build/make_skid.py) + desis asap. Kalau berkasnya nggak ada, desisnya aja
    this.sg = c.createGain(); this.sg.gain.value = 0; this.sg.connect(this.gain); this.hg = c.createGain(); this.hg.gain.value = 0; this.hg.connect(this.gain); { const n = c.sampleRate * 2 | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.hb = b; this.hf = c.createBiquadFilter(); this.hf.type = 'bandpass'; this.hf.frequency.value = 1500; this.hf.Q.value = .45; this.hf.connect(this.hg); }
    if (skid) try { this.sb = await new Promise((r, j) => { const p = c.decodeAudioData(skid.slice().buffer, r, j); p && p.catch && p.catch(j); }); } catch (e) { console.warn('Tyre sound failed to load:', e); }
    this.ok = true; this.setVol(this.vol);
  }
  skidStart() { const c = this.ctx, mk = (b, d) => { if (!b) return null; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(d); s.start(0, Math.random() * b.duration); return s; }; this.sn = [mk(this.sb, this.sg), mk(this.hb, this.hf)]; }
  // k 0..1 seberapa keras ban ngegesek, u kecepatan permukaan ban (m/s)
  skid(k, u, dt) {
    const v = this.vol * this.vol * 1.35, t = this.ctx.currentTime; if (k > .015 && !this.sn && this.ctx.state === 'running' && this.vol > .02) this.skidStart(); if (!this.sn) return; this.sq = k > .015 ? 0 : (this.sq || 0) + dt; if (this.sq > .8) { this.sn.forEach(s => s && s.stop()); this.sn = null; return; }
    this.sj = (this.sj || 0) + (Math.random() - .5) * dt * 1.6; this.sj *= Math.exp(-dt * 1.5); this.sg.gain.setTargetAtTime(v * 1.15 * Math.pow(k, .8), t, .035); this.hg.gain.setTargetAtTime(v * .2 * k, t, .05); if (this.sn[0]) this.sn[0].playbackRate.setTargetAtTime(Math.max(.55, .78 + .34 * Math.min(1.2, u / 25) + this.sj * .25), t, .05); this.hf.frequency.setTargetAtTime(900 + 60 * u, t, .06);
  }
  // pops.bin: jumlah besar, jumlah kecil, panjang tiap contoh, lalu int16 mono 48 kHz (racikan rekaman asli, lihat build/make_pops.py)
  unpack(u8) { const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), nb = v.getUint32(0, true), ns = v.getUint32(4, true), L = []; let p = 8 + 4 * (nb + ns); for (let i = 0; i < nb + ns; i++) { const n = v.getUint32(8 + 4 * i, true), b = this.ctx.createBuffer(1, n, 48000), d = b.getChannelData(0); for (let k = 0; k < n; k++, p += 2) d[k] = v.getInt16(p, true) / 32768; L.push(b); } this.pb = L.slice(0, nb); this.ps = L.slice(nb); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  setVol(v) { this.vol = v; if (this.ok) this.post({ t: 'vol', v: v * v * 1.35 }); }
  // bunyi 'tek' relay sein, dibikin langsung (bukan rekaman)
  tick(on) { if (!this.ok || this.ctx.state !== 'running' || this.vol < .02) return; const c = this.ctx, t = c.currentTime + .005, o = c.createOscillator(), g = c.createGain(), v = this.vol * this.vol * .05; o.type = 'triangle'; o.frequency.setValueAtTime(on ? 1900 : 1350, t); o.frequency.exponentialRampToValueAtTime(on ? 700 : 520, t + .018); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .0015); g.gain.exponentialRampToValueAtTime(v * .02, t + .03); g.gain.linearRampToValueAtTime(0, t + .035); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .04); }
  shot(b, g, r, d) { if (!this.ok || this.ctx.state !== 'running' || this.vol < .02) return; const c = this.ctx, s = c.createBufferSource(), k = c.createGain(); s.buffer = b; s.playbackRate.value = r; k.gain.value = g * this.vol * this.vol * 1.35; s.connect(k); k.connect(d || this.gain); s.start(); this.n = (this.n || 0) + 1; }
  // letupan knalpot: I 0..1, tiap letupan beda contoh dan beda nada; suara mesin minggir sepersekian detik biar hentakannya kerasa
  pop(I) {
    const B = I > .55, L = B ? this.pb : this.ps; if (!L) return; const k = B ? 'lb' : 'ls'; let i; do i = Math.random() * L.length | 0; while (i === this[k]); this[k] = i; this.shot(L[i], B ? .5 + .62 * I : .36 + 1.25 * I, B ? .94 + .2 * Math.random() : .92 + .34 * Math.random());
    if (this.ok && this.ctx.state === 'running') { const g = this.eg.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - (B ? .5 : .25) * I, t, .003); g.setTargetAtTime(1, t + (B ? .07 : .03), .05); }
  }
  frame(sim, dt) { if (!this.ok) { sim.ev.length = 0; return; } for (const e of sim.ev) if (CORE.has(e)) this.post({ t: e }); else if (e === 'key') this.shot(this.kb[+sim.key], .16, 1); sim.ev.length = 0; this.skid(sim.skid, sim.u, dt); const dr = Math.max(-22000, Math.min(42000, (sim.rpm - (this.lr || 0)) / Math.max(.004, dt || .016))) * .8; this.lr = sim.rpm; const run = sim.state === 'run' || sim.state === 'stop' && sim.rpm > 250; this.post({ t: 's', rpm: sim.rpm, dr, snap: sim.snap, load: sim.state === 'stop' ? 0 : sim.load, run, ign: sim.key }); }
}
