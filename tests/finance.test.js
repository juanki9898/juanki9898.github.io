import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../assets/js/finance.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
/** Generador simple per provar moltes entrades sense dependències. */
const lcg = (s) => () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;

test('interès compost i simple: valors calculats a mà', () => {
  near(F.savingsValue({ initial: 5000, monthly: 0, rate: 0.06, years: 5, kind: 'compound' }), 6691.12788, 1e-8);
  near(F.savingsValue({ initial: 1000, monthly: 0, rate: 0.05, years: 10, kind: 'simple' }), 1500, 1e-12);
});

test('la fórmula tancada coincideix amb sumar mes a mes', () => {
  const rnd = lcg(7);
  for (let k = 0; k < 500; k++) {
    const p = { initial: rnd() * 1e5, monthly: rnd() * 2000, rate: k % 10 ? rnd() * 0.3 : 0, years: 1 + Math.floor(rnd() * 50) };
    let compound = p.initial, simple = p.initial * (1 + p.rate * p.years);
    const j = (1 + p.rate) ** (1 / 12) - 1;
    for (let m = 1; m <= 12 * p.years; m++) {
      compound = compound * (1 + j) + p.monthly;
      simple += p.monthly * (1 + (p.rate * (12 * p.years - m)) / 12);
    }
    near(F.savingsValue({ ...p, kind: 'compound' }), compound, 1e-9);
    near(F.savingsValue({ ...p, kind: 'simple' }), simple, 1e-9);
  }
});

test('tipus molt petits: no hi ha pèrdua de precisió', () => {
  near(F.savingsValue({ initial: 0, monthly: 100, rate: 1e-12, years: 30, kind: 'compound' }), 36000, 1e-9);
  near(F.frenchPayment(120000, 1e-12, 240), 500, 1e-9);
  assert.equal(F.frenchPayment(120000, 0, 240), 500);
});

test('quota francesa: cas de referència', () => {
  // 150 000 € al 3 % a 25 anys: P·i / (1 − (1+i)^−300), calculat a part amb Python
  near(F.frenchPayment(150000, 0.03, 300), 711.3169707865, 1e-11);
});

test('quadres d’amortització: propietats que s’han de complir sempre', () => {
  const rnd = lcg(11);
  for (let k = 0; k < 2000; k++) {
    const months = 1 + Math.floor(rnd() * 480);
    const p = {
      principal: 100 + rnd() * 1e6, rate: k % 7 ? rnd() * 0.25 : 0, months,
      system: k % 2 ? 'french' : 'constant', extra: k % 3 ? rnd() * 2e5 : 0,
      extraMonth: 1 + Math.floor(rnd() * months), extraMode: k % 4 < 2 ? 'term' : 'payment',
    };
    const rows = F.loanSchedule(p), t = F.loanTotals(rows);
    assert.equal(rows.at(-1).balance, 0);
    assert.ok(rows.length <= months);
    near(rows.reduce((s, r) => s + r.capital + r.extra, 0), p.principal, 1e-9);
    near(t.paid, p.principal + t.interest, 1e-9);
    assert.ok(rows.every((r) => r.balance >= 0 && r.capital > 0 && r.interest >= 0));
    near(F.byYear(rows).reduce((s, y) => s + y.paid, 0), t.paid, 1e-9);
    if (p.extra) assert.ok(t.interest <= F.loanTotals(F.loanSchedule({ ...p, extra: 0 })).interest + 1e-6);
  }
});

test('avançar per reduir termini estalvia més interessos que reduir quota', () => {
  const p = { principal: 150000, rate: 0.03, months: 300, system: 'french', extra: 10000, extraMonth: 60 };
  const term = F.loanTotals(F.loanSchedule({ ...p, extraMode: 'term' }));
  const pay = F.loanTotals(F.loanSchedule({ ...p, extraMode: 'payment' }));
  assert.ok(term.interest < pay.interest && term.months < pay.months && pay.last < term.first);
});

test('préstec variable amb tipus constant = préstec fix', () => {
  const v = F.variableLoan(150000, 25, () => 0.03);
  for (const q of v.payments) near(q, F.frenchPayment(150000, 0.03, 300), 1e-9);
  near(v.interest, F.loanTotals(F.loanSchedule({ principal: 150000, rate: 0.03, months: 300, system: 'french' })).interest, 1e-9);
});

test('préstec variable: un tipus negatiu es cobra com a zero', () => {
  const v = F.variableLoan(120000, 10, () => -0.02);
  assert.equal(v.interest, 0);
  near(v.payments[0], 1000, 1e-12);
});

test('tipus i terminis extrems: el quadre no perd precisió', () => {
  for (const [rate, years] of [[0.5, 50], [0.8, 50], [1, 50]]) {
    const months = 12 * years, principal = 150000;
    const t = F.loanTotals(F.loanSchedule({ principal, rate, months, system: 'french' }));
    near(t.paid, F.frenchPayment(principal, rate, months) * months, 1e-9);
  }
});

test('avançar per reduir termini conserva la quota fins a l’últim mes', () => {
  const rows = F.loanSchedule({ principal: 150000, rate: 0.03, months: 300, system: 'french', extra: 10000, extraMonth: 60, extraMode: 'term' });
  for (const r of rows.slice(0, -1)) near(r.payment, rows[0].payment, 1e-9);
  assert.ok(rows.at(-1).payment <= rows[0].payment + 1e-6);
  let debt = 150000;
  for (const r of rows) { near(r.interest, debt * 0.0025, 1e-7); debt -= r.capital + r.extra; near(r.balance, debt, 1e-6); }
});
