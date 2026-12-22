import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, simulate, calibrate, columnQuantiles, quantileSorted } from '../assets/js/rates.js';
import { SERIES } from '../assets/js/series.js';

const rates = SERIES.values.map((v) => v / 100);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const near = (a, b, eps, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} ≠ ${b}`);

test('la sèrie té la llargada, la mitjana i la desviació que publica la font', () => {
  assert.equal(rates.length, 286); // 2003-01 … 2026-10
  near(mean(SERIES.values), 2.967, 5e-4);
  near(sd(SERIES.values), 1.044, 5e-4);
  assert.equal(Math.min(...SERIES.values), 1.38);
  assert.equal(Math.max(...SERIES.values), 6.07);
});

test('calibratge a 12 mesos: coincideix amb el càlcul independent amb numpy', () => {
  const v = calibrate('vasicek', rates), c = calibrate('cir', rates);
  near(v.kappa, 0.4097, 1e-4); near(v.theta, 0.02871, 1e-5); near(v.sigma, 0.00952, 1e-5);
  near(c.kappa, 0.36808548, 1e-6); near(c.theta, 0.02861186, 1e-6); near(c.sigma, 0.00895351, 1e-6);
});

test('calibrar mes a mes infravaloraria el risc més de la meitat', () => {
  assert.ok(calibrate('vasicek', rates, 1).sigma < 0.45 * calibrate('vasicek', rates, 12).sigma);
});

test('generadors: mitjana i variància', () => {
  const r = createRandom(3), N = 200000;
  const take = (f) => Array.from({ length: N }, f);
  const u = take(r.next), z = take(r.normal);
  near(mean(u), 0.5, 0.003); near(mean(z), 0, 0.01); near(sd(z), 1, 0.01);
  for (const k of [0.3, 1, 4.5]) { const g = take(() => r.gamma(k)); near(mean(g), k, 0.02 * k + 0.01); near(sd(g) ** 2, k, 0.04 * k + 0.01); }
  for (const m of [0.7, 9, 12, 300]) { const p = take(() => r.poisson(m)); near(mean(p), m, 0.01 * m + 0.01); near(sd(p) ** 2, m, 0.03 * m + 0.02); }
});

test('simulació: mitjana i variància teòriques, també quan CIR toca el zero', () => {
  const cases = [
    { model: 'vasicek', r0: 0.03, kappa: 0.41, theta: 0.029, sigma: 0.0095 },
    { model: 'cir', r0: 0.03, kappa: 0.37, theta: 0.0286, sigma: 0.009 },
    { model: 'cir', r0: 0.02, kappa: 0.1, theta: 0.02, sigma: 0.03 }, // graus de llibertat < 1
  ];
  for (const c of cases) {
    const paths = 40000, months = 60, w = months + 1;
    const m = simulate({ ...c, months, paths, seed: 5 });
    for (const j of [1, 60]) {
      const x = Array.from({ length: paths }, (_, p) => m[p * w + j]);
      const e = Math.exp((-c.kappa * j) / 12);
      const mu = c.theta + (c.r0 - c.theta) * e;
      const s2 = c.sigma ** 2 / c.theta;
      const vr = c.model === 'vasicek' ? (c.sigma ** 2 * (1 - e * e)) / (2 * c.kappa)
        : (c.r0 * s2 * (e - e * e)) / c.kappa + (c.theta * s2 * (1 - e) ** 2) / (2 * c.kappa);
      near(mean(x), mu, 4 * Math.sqrt(vr / paths), `${c.model} mitjana`);
      near(sd(x) / Math.sqrt(vr), 1, 0.05, `${c.model} desviació`);
      if (c.model === 'cir') assert.ok(Math.min(...x.slice(0, 1e4)) >= 0);
    }
  }
});

test('mateixa llavor, mateix resultat', () => {
  const p = { model: 'cir', r0: 0.03, kappa: 0.4, theta: 0.03, sigma: 0.01, months: 24, paths: 10, seed: 42 };
  assert.deepEqual(simulate(p), simulate(p));
  assert.notDeepEqual(simulate(p), simulate({ ...p, seed: 43 }));
});

test('volatilitat zero: camí determinista', () => {
  for (const model of ['vasicek', 'cir']) {
    const m = simulate({ model, r0: 0.05, kappa: 0.5, theta: 0.02, sigma: 0, months: 12, paths: 2, seed: 1 });
    near(m[12], 0.02 + 0.03 * Math.exp(-0.5), 1e-12);
  }
});

test('la banda del 90 % conté una proporció raonable de la història a 1 i 5 anys', () => {
  // Contrast dins de la mostra: no demostra capacitat de predicció, només que la banda no és absurda.
  const v = calibrate('vasicek', rates);
  for (const [lag, low] of [[12, 0.8], [60, 0.8]]) {
    const e = Math.exp((-v.kappa * lag) / 12);
    const half = 1.645 * v.sigma * Math.sqrt((1 - e * e) / (2 * v.kappa));
    let hit = 0, n = 0;
    for (let t = 0; t + lag < rates.length; t++, n++) if (Math.abs(rates[t + lag] - v.theta - (rates[t] - v.theta) * e) <= half) hit++;
    assert.ok(hit / n >= low, `${lag} mesos: ${(hit / n).toFixed(3)}`);
  }
});

test('quantils', () => {
  assert.equal(quantileSorted([1, 2, 3, 4], 0.5), 2.5);
  assert.deepEqual([...columnQuantiles(Float64Array.from([3, 30, 1, 10, 2, 20]), 2, [0.5])[0]], [2, 20]);
});
