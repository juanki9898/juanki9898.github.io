import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../missatges-secrets/', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

test('l’empremta de la política de seguretat correspon al codi (si no, la pàgina queda en blanc)', () => {
  const html = read('index.html');
  const code = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const hash = createHash('sha256').update(code).digest('base64');
  assert.ok(html.includes(`'sha256-${hash}'`), `Cal posar 'sha256-${hash}' al CSP`);
  assert.doesNotThrow(() => new Function(code));
});

test('cap recurs es carrega d’un altre servidor', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /(?:src|href)="https?:[^"]*\.(?:css|js|woff2?|png)/);
  assert.doesNotMatch(html, /googleapis|gstatic/);
});

test('tot el que el service worker desa existeix, i les tipografies hi són', () => {
  const files = JSON.parse(/const SHELL = (\[.*?\]);/s.exec(read('sw.js'))[1]);
  for (const f of files) assert.ok(existsSync(new URL(f, root)), f);
  for (const [, f] of read('index.html').matchAll(/url\((fonts\/[^)]+)\)/g)) assert.ok(files.includes(f), f);
});
