// @ts-check
/** Punt d'entrada: idioma, tema, rutes i pintat de l'eina activa. */
import { TEXT, SOURCES } from './i18n.js';
import { SERIES } from './series.js';
import { createFormat, parseNumber, toCsv, LOCALES } from './format.js';
import { h, fill, fillFields } from './dom.js';
import { TOOLS } from './tools.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(`interessos.${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`interessos.${key}`, value); } catch { /* sense emmagatzematge també funciona */ } },
};

const firstLang = () => {
  const saved = store.get('lang');
  if (saved && Object.hasOwn(TEXT, saved)) return saved;
  const match = (navigator.languages ?? []).map((l) => l.slice(0, 2)).find((l) => Object.hasOwn(TEXT, l));
  return match ?? 'ca';
};

const state = {
  lang: firstLang(),
  tool: 'estalvi',
  /** Valors vàlids de cada eina. */
  values: Object.fromEntries(Object.entries(TOOLS).map(([id, t]) => [id, { ...t.defaults }])),
  usd: /** @type {null | {rate:number, date:string}} */ (null),
};
let cleanup = () => {};
let recompute = () => {};
let hasErrors = () => false;

const t = (key, slots) => {
  const text = TEXT[state.lang][key];
  return slots ? fill(text, slots).join('') : text;
};
const announce = (text) => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = text; }, 50); };

/* ---------- Camps ---------- */

/** Torna {value} o {error} per al text d'un camp. */
function readField(def, raw) {
  const field = t(`f_${def.label ?? def.id}`);
  const value = parseNumber(raw, { thousands: def.kind === 'money' });
  if (Number.isNaN(value)) return { error: t('err_nan', { field }) };
  if (def.integer && !Number.isInteger(value)) return { error: t('err_int', { field }) };
  const plain = createFormat(state.lang).number;
  if (value < def.min || value > def.max) return { error: t('err_range', { field, min: plain(def.min), max: plain(def.max) }) };
  return { value };
}

const showField = (value) => createFormat(state.lang).exact(value);

function makeField(def, values, onChange) {
  const label = t(`f_${def.label ?? def.id}`);
  if (def.options) {
    const select = h('select', { id: `f-${def.id}`, 'aria-label': label, onchange: () => { values[def.id] = select.value; onChange(def.id, true); } },
      def.options.map((o) => h('option', { value: o, selected: values[def.id] === o }, t(o))));
    return h('span', { class: 'blank' }, select);
  }
  const input = h('input', {
    id: `f-${def.id}`, type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', maxlength: 40,
    'aria-label': label, value: showField(values[def.id]),
  });
  const fit = () => { input.style.width = `${Math.max(2, input.value.length) * 0.56 + 1.1}em`; };
  fit();
  input.addEventListener('input', () => { fit(); onChange(def.id); });
  input.addEventListener('blur', () => { // en sortir, el nombre queda ben escrit
    const r = readField(def, input.value);
    if ('value' in r) { input.value = showField(r.value); fit(); }
  });
  input.addEventListener('focus', () => input.select());
  return h('span', { class: 'blank' }, input);
}

/* ---------- Pintar una eina ---------- */

function renderTool() {
  cleanup();
  const id = state.tool;
  const tool = TOOLS[id];
  const values = state.values[id];
  let timer = 0;
  let speak = 0;
  let chartHandle = null;

  const errors = h('div', { class: 'errors', id: 'errors', role: 'alert', hidden: true });
  const stale = h('p', { class: 'stale-note', hidden: true }, t('stale'));
  const answer = h('div', { class: 'answer' });
  const figure = h('figure', { class: 'figure' });
  const work = h('div', { class: 'work' });
  const slots = Object.fromEntries(tool.fields.map((def) => [def.id, makeField(def, values, changed)]));

  function validate() {
    const problems = [];
    const next = { ...values };
    for (const def of tool.fields) {
      if (def.options) continue;
      const input = /** @type {HTMLInputElement} */ (slots[def.id].firstChild);
      const r = readField(def, input.value);
      if ('error' in r) {
        problems.push(r.error);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'errors');
      } else {
        next[def.id] = r.value;
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }
    const texts = [...errors.children].map((p) => p.textContent);
    if (texts.join() !== problems.join()) errors.replaceChildren(...problems.map((p) => h('p', null, p)));
    errors.hidden = problems.length === 0;
    stale.hidden = problems.length === 0;
    for (const part of [answer, figure, work]) part.classList.toggle('stale', problems.length > 0);
    if (problems.length) return false;
    Object.assign(values, next);
    return true;
  }

  /** `now`: un desplegable s'aplica de seguida, sense esperar que la resta de camps siguin vàlids. */
  function changed(fieldId, now = false) {
    if (now && tool.onChange?.(fieldId, values)) syncInputs(tool.linked);
    clearTimeout(timer);
    clearTimeout(speak);
    timer = setTimeout(() => {
      if (!validate()) return;
      compute();
      dropQuery();
      speak = setTimeout(() => announce(answer.querySelector('.result').textContent), 800);
    }, now ? 0 : 180);
  }

  function syncInputs(only) {
    for (const def of tool.fields) {
      if (only && !only.includes(def.id)) continue;
      const control = slots[def.id].firstChild;
      control.value = def.options ? values[def.id] : showField(values[def.id]);
      if (!def.options) control.style.width = `${Math.max(2, control.value.length) * 0.56 + 1.1}em`;
    }
  }

  function compute() {
    const inEuros = createFormat(state.lang);
    const f = state.usd ? createFormat(state.lang, 'USD', state.usd.rate) : inEuros;
    const locale = LOCALES[state.lang];
    const view = tool.view(values, { t, f, lang: state.lang, locale, text: TEXT[state.lang] });

    answer.replaceChildren(
      h('p', { class: 'result' }, view.result),
      ...view.also.filter(Boolean).map((p) => h('p', { class: 'also' }, p)),
      h('div', { class: 'actions' },
        (view.actions ?? []).map((a) => h('button', { type: 'button', class: 'plain', id: a.id, onclick: () => {
          a.run(values); syncInputs(); validate(); compute(); dropQuery(); announce(a.done ?? $('tool').querySelector('.result').textContent);
          $(a.id)?.focus();
        } }, a.label)),
        h('button', { type: 'button', class: 'plain', id: 'usd', onclick: toggleCurrency }, t(state.usd ? 'eur' : 'usd')),
        h('button', { type: 'button', class: 'plain', id: 'link', onclick: copyLink }, t('link'))),
      state.usd ? h('p', { class: 'also caption' }, t('usd_note', { rate: inEuros.exact(state.usd.rate), date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(state.usd.date)) })) : '',
    );

    chartHandle?.destroy();
    chartHandle = view.chart;
    figure.replaceChildren(view.legend, view.chart.node);

    const table = h('table', null,
      h('caption', { class: 'sr-only' }, t('table')),
      h('thead', null, h('tr', null, view.table.head.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', null, view.table.rows.map((r) => h('tr', null, r.map((c, k) => (k ? h('td', null, c) : h('th', { scope: 'row' }, c)))))));
    const steps = view.steps.map((step, k) => h('li', null, h('p', null, step.text),
      step.math && h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': `${t('formula')} ${k + 1}` }, step.math)));
    const sources = h('ul', { class: 'sources' }, view.sources.map((k) => h('li', null,
      h('a', { href: SOURCES[k], rel: 'noopener noreferrer' }, fill(TEXT[state.lang].src[k], { key: SERIES.key }).join('')))));
    const section = (title, cls, ...body) => h('section', { class: cls }, h('h2', null, t(title)), ...body);
    work.replaceChildren(
      section('work', '', h('ol', { class: 'steps' }, steps)),
      section('table', '', h('div', { class: 'tablewrap', tabindex: 0, role: 'region', 'aria-label': t('scroll') }, table),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => download(view.csv, id) }, t(view.csv.label)))),
      section('limits', 'prose', h('ul', null, view.limits.map((x) => h('li', null, x)))),
      section('sources', '', sources));
  }

  const statement = h('div', { class: 'statement' },
    h('h1', { class: 'sr-only' }, t(tool.title)),
    tool.sentences.map((key, k) => h('p', { class: k ? 'minor' : null }, fillFields(TEXT[state.lang][key], slots))));
  $('tool').replaceChildren(h('div', { class: 'problem' }, h('div', null, statement, errors, stale, answer), figure), work);
  compute();
  recompute = compute;
  hasErrors = () => !validate();
  cleanup = () => { clearTimeout(timer); clearTimeout(speak); chartHandle?.destroy(); };
}

/* ---------- Accions ---------- */

function download(csv, name) {
  const url = URL.createObjectURL(new Blob([toCsv(csv.head, csv.rows, state.lang)], { type: 'text/csv;charset=utf-8' }));
  h('a', { href: url, download: `${name}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Si es canvien les xifres, l'enllaç de la barra ja no val: es deixa només l'eina. */
function dropQuery() {
  if (location.hash.includes('?')) history.replaceState(null, '', `#${state.tool}`);
}

async function copyLink() {
  if (hasErrors()) { announce($('errors').textContent); return; }
  const params = new URLSearchParams();
  for (const def of TOOLS[state.tool].fields) params.set(def.id, String(state.values[state.tool][def.id]));
  const { extra } = TOOLS[state.tool];
  if (extra) params.set('tirada', extra.read());
  history.replaceState(null, '', `#${state.tool}?${params}`);
  let done = 'link_ok';
  try { await navigator.clipboard.writeText(location.href); } catch { done = 'link_fail'; }
  const button = $('link');
  if (button) button.textContent = t(done);
  announce(t(done));
}

async function toggleCurrency() {
  if (state.usd) state.usd = null;
  else {
    $('usd').setAttribute('aria-disabled', 'true');
    try {
      const response = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', { signal: AbortSignal.timeout(8000), credentials: 'omit' });
      const data = await response.json();
      const rate = data?.rates?.USD;
      if (!response.ok || typeof rate !== 'number' || !(rate > 0.2 && rate < 5) || !/^\d{4}-\d\d-\d\d$/.test(data.date) || Number.isNaN(Date.parse(data.date))) throw new Error('resposta inesperada');
      state.usd = { rate, date: data.date };
    } catch {
      const button = $('usd');
      button?.removeAttribute('aria-disabled');
      if (button && !$('usd-fail')) button.parentElement.after(h('p', { class: 'also', id: 'usd-fail' }, t('usd_fail')));
      announce(t('usd_fail'));
      return;
    }
  }
  const focused = document.activeElement?.id === 'usd'; // no robem el focus a qui ja està escrivint
  recompute();
  if (focused) $('usd')?.focus();
  announce($('tool').querySelector('.result').textContent);
}

/* ---------- Idioma, tema i rutes ---------- */

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((n) => { n.textContent = t(n.getAttribute('data-t')); });
  $('langs').setAttribute('aria-label', t('langs'));
  $('tabs').setAttribute('aria-label', t('tabs'));
  $('langs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  showTheme();
}

const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
const showTheme = () => { $('theme').textContent = t(isDark() ? 'notebook' : 'board'); };

function readRoute() {
  const [id, query] = location.hash.slice(1).split('?');
  state.tool = Object.hasOwn(TOOLS, id) ? id : 'estalvi';
  if (query) {
    const params = new URLSearchParams(query);
    for (const def of TOOLS[state.tool].fields) {
      const raw = params.get(def.id);
      if (raw === null) continue;
      if (def.options) { if (def.options.includes(raw)) state.values[state.tool][def.id] = raw; continue; }
      const value = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
      if (value >= def.min && value <= def.max && (!def.integer || Number.isInteger(value))) state.values[state.tool][def.id] = value;
    }
  }
  if (query) {
    const params = new URLSearchParams(query);
    TOOLS[state.tool].fromLink?.(params, state.values[state.tool]);
    if (params.has('tirada')) TOOLS[state.tool].extra?.write(params.get('tirada'));
  }
  $('tabs').querySelectorAll('a').forEach((a) => {
    if (a.getAttribute('href') === `#${state.tool}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

$('langs').addEventListener('click', (event) => {
  const lang = event.target.closest('button')?.dataset.lang;
  if (!lang || lang === state.lang) return;
  state.lang = lang;
  store.set('lang', lang);
  applyLanguage();
  renderTool();
});
$('theme').addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('theme', next);
  showTheme();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', showTheme);
document.querySelector('.skip').addEventListener('click', (event) => { event.preventDefault(); $('main').focus(); });
addEventListener('hashchange', () => { readRoute(); renderTool(); });

applyLanguage();
readRoute();
renderTool();
