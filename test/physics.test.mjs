// Physics checks. They need no assets: the starter recording is replaced by a made-up rpm curve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, SPEC, LIM, calcLimits } from '../src/sim.js';

const START = { at: 0, dur: 15.6, trk0: 1.45, rpm: Array.from({ length: 142 }, (_, i) => 1400 + i * 4.5) };
const DT = 1 / 240, DEG = 180 / Math.PI;
calcLimits(START);

const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)} is outside ${a} to ${b}`);
const run = (s, seconds, each = () => {}) => { for (let i = 0; i < seconds * 240; i++) { s.step(DT); each(i * DT); } return s; };
function riding(kmh, set = {}) {
  const s = new Sim(START);
  Object.assign(s, { key: true, state: 'run', warm: 60, auto: true, v: kmh / 3.6, gear: kmh ? 1 : 0 });
  while (s.gear && s.gear < 6 && s.rp(s.gear) > 11500) s.gear++;
  s.rpm = Math.max(1600, s.gear ? s.rp(s.gear) : 0);
  return Object.assign(s, set);
}

test('ignition, starter and kill switch', () => {
  const s = new Sim(START);
  assert.equal(s.starter(), false, 'the starter must do nothing while the ignition is off');
  s.keyOn(); assert.equal(s.state, 'on');
  assert.equal(s.starter(), true);
  run(s, 4); assert.equal(s.state, 'crank', 'the start-up recording plays on until the throttle is used'); assert.ok(s.rpm > 1300);
  s.thr = .2; run(s, .5); assert.equal(s.state, 'run', 'touching the throttle takes over from the recording');
  s.thr = 0; run(s, 3);
  s.keyOff(); run(s, 6); assert.equal(s.state, 'off'); between(s.rpm, 0, 1, 'rpm after switching off');
});

test('idle is steady and more throttle gives more rpm in neutral', () => {
  const s = run(riding(0, { auto: false }), 6); between(s.rpm, 1400, 1700, 'idle');
  let last = 0;
  for (const thr of [.05, .1, .15, .2, .3]) { const r = run(riding(0, { auto: false, thr }), 3).rpm; assert.ok(r > last, `${thr * 100}% throttle`); last = r; }
});

test('the limiter holds the engine below the cut-off', () => {
  let max = 0; const s = riding(0, { auto: false, thr: 1 });
  run(s, 4, () => { max = Math.max(max, s.rpm); });
  assert.ok(max <= 17400, `reached ${max.toFixed(0)} rpm`); assert.ok(max > 16500);
});

test('full throttle from standstill', () => {
  const s = riding(0, { thr: 1 }); let t100 = 0;
  run(s, 60, t => { if (!t100 && s.v > 100 / 3.6) t100 = t; });
  between(t100, 5, 7, '0 to 100 km/h in seconds'); between(s.v * 3.6, 175, 205, 'top speed'); assert.equal(s.gear, 6);
});

test('downshifts that would over-rev the engine are held back', () => {
  const s = riding(95, { auto: false, thr: 1 }); s.gear = 4; let max = 0;
  run(s, 4, t => { if ([.5, .7, .9].some(x => Math.abs(t - x) < DT / 2)) s.lever(-1); if (t > 2) { s.thr = 0; s.bf = .5; } max = Math.max(max, s.rpm); });
  assert.ok(max < SPEC.cut, `reached ${max.toFixed(0)} rpm`);
});

test('wheelies work at low speed, not at high speed, and always come down', () => {
  const lift = (kmh, qW) => { let m = 0; const s = riding(kmh, { qW, thr: .4 }); run(s, 2.5, () => { m = Math.max(m, s.th); }); s.qW = 0; s.thr = 0; run(s, 3); return [m * DEG, s.th]; };
  const [low, end] = lift(40, .7); between(low, 8, 50, 'wheelie angle'); assert.equal(end, 0);
  assert.equal(lift(140, 1)[0], 0);
  assert.ok(LIM.w1 < 140 / 3.6);
});

test('stoppies lift the rear wheel, and normal hard braking does not', () => {
  const lift = set => { let m = 0; const s = riding(60, set); run(s, 4, () => { m = Math.max(m, s.ph); }); return [m * DEG, s]; };
  const [a, s] = lift({ qS: .8 }); between(a, 10, 45.5, 'stoppie angle'); between(s.v, 0, .1, 'speed at the end');
  assert.equal(lift({ bf: 1 })[0], 0);
});

test('a burnout spins the rear tyre while the front brake holds the bike', () => {
  const s = riding(0, { thr: 1, bf: .8 }); let v = 0;
  run(s, 3, () => { v = Math.max(v, s.v); });
  between(v * 3.6, 0, 1, 'the nudge in km/h when the clutch bites'); assert.equal(s.v, 0, 'the brake holds the bike'); between(s.u, 20, 30, 'tyre surface speed in m/s');
  assert.ok(s.skid > .5 && s.heat > .9, 'the tyre slides and gets hot'); assert.equal(s.gear, 2, 'auto gears shift to second');
  s.thr = 0; run(s, 1.5); s.bf = 0; run(s, 3);
  assert.equal(s.bp, 0); between(s.skid, 0, .01, 'slip afterwards'); assert.equal(s.v, 0, 'the bike ends up standing still');
});

test('letting go of the brake turns a burnout into a launch', () => {
  const s = run(riding(0, { thr: 1, bf: .8 }), 2); s.bf = 0; run(s, 3);
  assert.equal(s.bp, 0, 'the tyre grips again'); between(s.v * 3.6, 35, 80, 'speed three seconds later');
});

test('no burnout in neutral or in a tall gear', () => {
  for (const [gear, k] of [[0, 'bnetral'], [3, 'btinggi']]) { const s = riding(0, { auto: false, gear, thr: 1, bf: .8 }); run(s, 1); assert.equal(s.bp, 0); assert.equal(s.msg?.k, k); assert.equal(s.v, 0); }
});
