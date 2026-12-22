import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumber, createFormat, toCsv } from '../assets/js/format.js';

test('diners escrits de moltes maneres', () => {
  const money = (s) => parseNumber(s, { thousands: true });
  for (const [s, v] of [['10.000', 10000], ['10 000', 10000], ['10\u00a0000 €', 10000], ['1.234,56', 1234.56], ['1,234.56', 1234.56],
    ['1.234.567', 1234567], ['0,5', 0.5], ['1500', 1500], ['12.5', 12.5], ['-3', -3], ['−3', -3]]) assert.equal(money(s), v, s);
  assert.equal(money('10,000'), 10000);
  assert.equal(money('0,125'), 0.125);
  assert.equal(money('1234,567'), 1234.567);
});

test('percentatges: un punt sempre és decimal', () => {
  assert.equal(parseNumber('3.125'), 3.125);
  assert.equal(parseNumber('3,125 %'), 3.125);
});

test('el que no és un nombre dona NaN', () => {
  for (const s of ['', ' ', 'abc', '1e9', '--3', '1.2.3', '1,2,3.4', '1.23,4.5', '.', ',', 'Infinity', '0x10', '<b>1</b>'])
    assert.ok(Number.isNaN(parseNumber(s, { thousands: true })), JSON.stringify(s));
});

test('format', () => {
  assert.match(createFormat('ca').money(1234.5), /^1\.234,50\s€$/);
  assert.match(createFormat('es').money(1234.5), /^1\.234,50\s€$/);
  assert.equal(createFormat('en').money(1234.5), '€1,234.50');
  assert.doesNotMatch(createFormat('ca').money(-0.001), /-|−/);
});

test('csv', () => {
  assert.equal(toCsv(['Any', 'a"b'], [[1, 2.5]], 'ca'), '\uFEFF"Any";"a""b"\r\n1;2,50\r\n');
});
