import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXT, SOURCES } from '../assets/js/i18n.js';

const slots = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [[p + k, v]]));

test('les tres llengües tenen les mateixes claus i els mateixos forats', () => {
  const ca = new Map(flat(TEXT.ca));
  for (const lang of ['es', 'en']) {
    const other = new Map(flat(TEXT[lang]));
    assert.deepEqual([...other.keys()].sort(), [...ca.keys()].sort());
    for (const [k, v] of ca) assert.equal(slots(other.get(k)), slots(v), `${lang}.${k}`);
  }
});

test('el text fix de la pàgina coincideix amb el català', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-t="(\w+)"[^>]*>([^<]*)</g)];
  assert.ok(keys.length > 10);
  for (const [, k, text] of keys) assert.equal(text.replaceAll("'", '’'), TEXT.ca[k], k);
});

test('cada font té adreça i text', () => assert.deepEqual(Object.keys(SOURCES).sort(), Object.keys(TEXT.ca.src).sort()));
