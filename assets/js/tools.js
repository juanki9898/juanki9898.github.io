// @ts-check
/** Les tres calculadores. Cada una declara els seus camps i converteix valors en una vista. */
import * as F from './finance.js';
import { simulate, calibrate, columnQuantiles, quantileSorted } from './rates.js';
import { SERIES } from './series.js';
import { chart, legend } from './charts.js';
import { h, s, m, fill } from './dom.js';

const strong = (x) => h('strong', null, x);
const rich = (c, key, slots) => fill(c.text[key], slots);
const capital = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/* ---------- Petites peces de MathML ---------- */
const mo = (x) => m('mo', x);
const mn = (x) => m('mn', x);
const mi = (x) => m('mi', x);
const row = (...x) => m('mrow', ...x);
const frac = (a, b) => m('mfrac', row(a), row(b));
const sup = (a, b) => m('msup', row(a), row(b));
const paren = (...x) => row(mo('('), ...x, mo(')'));
const math = (...x) => m('math', ...x);
const times = () => mo('·');
const eq = () => mo('=');

/* ---------- Estalvi ---------- */
const saving = {
  title: 'tab_saving',
  sentences: ['s_1', 's_2'],
  defaults: { amount: 10000, monthly: 100, years: 20, rate: 3, kind: 'compound', inflation: 2 },
  fields: [
    { id: 'amount', kind: 'money', min: 0, max: 1e9 }, { id: 'monthly', kind: 'money', min: 0, max: 1e7 },
    { id: 'years', integer: true, min: 1, max: 60 }, { id: 'rate', min: 0, max: 100 },
    { id: 'kind', options: ['compound', 'simple'] }, { id: 'inflation', min: 0, max: 100 },
  ],
  view(v, c) {
    const { t, f } = c;
    const p = { initial: v.amount, monthly: v.monthly, rate: v.rate / 100, years: v.years, kind: v.kind };
    const other = v.kind === 'compound' ? 'simple' : 'compound';
    const rows = F.savingsSchedule(p);
    const alt = F.savingsSchedule({ ...p, kind: other });
    const end = rows[v.years];
    const j = F.monthlyEquivalent(p.rate);
    const n = 12 * v.years;
    const real = F.inTodaysMoney(end.value, v.inflation / 100, v.years);
    const compound = v.kind === 'compound';
    const top = Math.max(end.value, alt[v.years].value, 1);
    const pct = f.rate(p.rate);
    const num = f.exact;
    const steps = [{
      text: t(`s_w1_${compound ? 'c' : 's'}${v.years === 1 ? '_one' : ''}`, { n: v.years, amount: f.money(v.amount), rate: pct }),
      math: compound
        ? math(mi('C'), times(), sup(paren(mn('1'), mo('+'), mi('i')), mi('n')), eq(), mn(f.money(v.amount)), times(), sup(mn(num(1 + p.rate)), mn(v.years)), eq(), mn(f.money(F.savingsValue({ ...p, monthly: 0 }))))
        : math(mi('C'), times(), paren(mn('1'), mo('+'), mi('i'), times(), mi('n')), eq(), mn(f.money(v.amount)), times(), paren(mn('1'), mo('+'), mn(num(p.rate)), times(), mn(v.years)), eq(), mn(f.money(F.savingsValue({ ...p, monthly: 0 })))),
    }];
    if (v.monthly > 0 && p.rate === 0) steps.push({ text: t('s_w2_0', { months: n, monthly: f.money(v.monthly) }), math: math(mi('a'), times(), mi('n'), eq(), mn(f.money(v.monthly)), times(), mn(n), eq(), mn(f.money(v.monthly * n))) });
    else if (v.monthly > 0) steps.push({
      text: compound ? t('s_w2_c', { rate: pct, j: new Intl.NumberFormat(c.locale, { style: 'percent', minimumFractionDigits: 4 }).format(j), months: n, monthly: f.money(v.monthly) }) : t('s_w2_s', { last: n - 1 }),
      math: compound
        ? math(mi('a'), times(), frac(row(sup(paren(mn('1'), mo('+'), mi('j')), mn(n)), mo('−'), mn('1')), mi('j')), eq(), mn(f.money(F.savingsValue({ ...p, initial: 0 }))))
        : math(mi('a'), times(), paren(mn(n), mo('+'), frac(mi('i'), mn('12')), times(), frac(row(mn(n), times(), mn(n - 1)), mn('2'))), eq(), mn(f.money(F.savingsValue({ ...p, initial: 0 })))),
    });
    if (v.inflation > 0) steps.push({ text: t('s_w3'), math: math(frac(mn(f.money(end.value)), sup(mn(num(1 + v.inflation / 100)), mn(v.years))), eq(), mn(f.money(real))) });
    return {
      result: rich(c, 's_result', { value: strong(f.money(end.value)) }),
      also: [t('s_split', { paid: f.money(end.paidIn), interest: f.money(end.interest) }),
        v.inflation > 0 && t('s_real', { real: f.moneyWhole(real) }),
        (alt[v.years].value - end.value) * (compound ? -1 : 1) >= 0.005 && t(compound ? 's_other_compound' : 's_other_simple', { other: f.money(alt[v.years].value) })],
      legend: legend([{ cls: 's-red', label: t('s_l_value', { kind: t(v.kind) }) }, { cls: 's-pencil dash', label: t('s_l_other', { kind: t(other) }) }, { cls: 's-blue', label: t('s_l_paid') }]),
      chart: chart({
        label: t('s_chart', { value: f.money(end.value), paid: f.money(end.paidIn) }), hint: t('hint'),
        x: [0, v.years], y: [0, top], integerX: true, formatX: (x) => String(x), formatY: f.axis, scaleY: f.factor,
        draw: ({ X, Y, path }) => {
          const line = (list, key) => path(list.map((r) => [X(r.year), Y(r[key])]));
          return [s('path', { class: 'f-red soft', d: `${line(rows, 'value')}${line([...rows].reverse(), 'paidIn').replace('M', 'L')}Z` }),
            s('path', { class: 'line s-pencil dash', d: line(alt, 'value') }), s('path', { class: 'line s-blue', d: line(rows, 'paidIn') }), s('path', { class: 'line s-red', d: line(rows, 'value') })];
        },
        snap: Math.round,
        readout: (y) => t('s_read', { year: t('year_n', { n: y }), value: f.money(rows[y].value), paid: f.money(rows[y].paidIn), interest: f.money(rows[y].interest) }),
      }),
      steps,
      table: { head: c.text.s_th, rows: rows.map((r) => [r.year, f.money(r.value), f.money(r.paidIn), f.money(r.interestYear), f.money(r.interest)]) },
      csv: { label: 'csv', head: c.text.s_th, rows: rows.map((r) => [r.year, ...[r.value, r.paidIn, r.interestYear, r.interest].map((x) => x * f.factor)]) },
      limits: c.text.s_lim, sources: f.factor === 1 ? ['tae'] : ['tae', 'fx'],
    };
  },
};

/* ---------- Préstec ---------- */
const loan = {
  title: 'tab_loan',
  sentences: ['l_1', 'l_2'],
  defaults: { amount: 150000, rate: 3, years: 25, system: 'french', extraYear: 5, extra: 0, mode: 'term' },
  fields: [
    { id: 'amount', label: 'loan', kind: 'money', min: 1, max: 1e9 }, { id: 'rate', label: 'tin', min: 0, max: 100 },
    { id: 'years', integer: true, min: 1, max: 50 }, { id: 'system', options: ['french', 'constant'] },
    { id: 'extraYear', integer: true, min: 1, max: 50 }, { id: 'extra', kind: 'money', min: 0, max: 1e9 }, { id: 'mode', options: ['term', 'payment'] },
  ],
  view(v, c) {
    const { t, f } = c;
    const months = 12 * v.years;
    const base = { principal: v.amount, rate: v.rate / 100, months, system: v.system };
    const rows = F.loanSchedule({ ...base, extra: v.extra, extraMonth: 12 * v.extraYear, extraMode: v.mode });
    const plain = F.loanSchedule(base);
    const total = F.loanTotals(rows), plainTotal = F.loanTotals(plain);
    const years = F.byYear(rows);
    const french = v.system === 'french';
    const i = base.rate / 12;
    const first = rows[0];
    // En pantalla, quota = interessos + capital també ha de quadrar al cèntim.
    const cent = (x) => Math.round(x * f.factor * 100) / 100 / f.factor;
    const firstCapital = cent(first.payment) - cent(first.interest);
    let extraText = '';
    if (v.extra > 0) {
      const saved = f.money(plainTotal.interest - total.interest);
      const at = 12 * v.extraYear;
      if (at >= months) extraText = t('l_extra_late');
      else if (rows.length <= at) extraText = t('l_extra_all', { saved });
      else if (v.mode === 'term') extraText = t(['l_extra_term_0', 'l_extra_term_one'][months - rows.length] ?? 'l_extra_term', { months: months - rows.length, saved });
      else extraText = t('l_extra_payment', { next: f.money(rows[at].payment), saved });
    }
    const iText = new Intl.NumberFormat(c.locale, { maximumSignificantDigits: 5 }).format(i);
    const steps = [{ text: t('l_w1'), math: math(mi('i'), eq(), frac(mi('TIN'), mn('12')), eq(), frac(mn(f.rate(base.rate)), mn('12')), eq(), mn(iText)) }];
    if (french) {
      steps.push({
        text: t('l_w2', { n: months }),
        math: i === 0 ? math(frac(mn(f.money(v.amount)), mn(months)), eq(), mn(f.money(first.payment)))
          : math(mi('q'), eq(), frac(row(mi('C'), times(), mi('i')), row(mn('1'), mo('−'), sup(paren(mn('1'), mo('+'), mi('i')), row(mo('−'), mi('n'))))), eq(),
            frac(row(mn(f.money(v.amount)), times(), mn(iText)), row(mn('1'), mo('−'), sup(mn(new Intl.NumberFormat(c.locale, { maximumFractionDigits: 7 }).format(1 + i)), row(mo('−'), mn(months))))), eq(), mn(f.money(first.payment))),
      }, { text: t('l_w3'), math: math(mn(f.money(first.payment)), eq(), mn(f.money(first.interest)), mo('+'), mn(f.money(firstCapital))) });
    } else {
      steps.push({ text: t('l_w2_c'), math: math(frac(mn(f.money(v.amount)), mn(months)), eq(), mn(f.money(first.capital))) },
        { text: t('l_w3_c'), math: math(mn(f.money(first.capital)), mo('+'), mn(f.money(v.amount)), times(), mn(iText), eq(), mn(f.money(first.payment))) });
    }
    if (i > 0) steps.push({ text: t('l_w4') });
    return {
      result: french ? rich(c, 'l_result', { payment: strong(f.money(first.payment)) }) : rich(c, 'l_result_c', { payment: strong(f.money(first.payment)), last: strong(f.money(total.last)) }),
      also: [t('l_split', { paid: f.money(total.paid), amount: f.money(v.amount), interest: f.money(total.interest) }), extraText,
        i > 0 && t('l_tae', { tin: f.rate(base.rate), tae: f.percent(F.effectiveFromNominal(base.rate)) })],
      legend: legend([{ cls: 'f-red', area: true, label: t('l_l_int') }, { cls: 'f-blue', area: true, label: t('l_l_cap') }]),
      chart: chart({
        label: t('l_chart'), hint: t('hint'), x: [0.4, Math.max(years.length, 2) + 0.6], y: [0, Math.max(...years.map((y) => y.paid))], integerX: true,
        formatX: (x) => String(x), formatY: f.axis, scaleY: f.factor,
        draw: ({ X, Y, base: zero }) => years.map((y) => {
          const w = Math.min(46, (X(2) - X(1)) * 0.78), x = X(y.year) - w / 2;
          return [s('rect', { class: 'f-blue', x, width: w, y: Y(y.capital), height: Math.max(0, zero - Y(y.capital)) }),
            s('rect', { class: 'f-red seam', x, width: w, y: Y(y.paid), height: Math.max(0, Y(y.capital) - Y(y.paid)) })];
        }),
        snap: (x) => Math.min(years.length, Math.max(1, Math.round(x))),
        readout: (x) => { const y = years[x - 1]; return t('l_read', { year: t('year_n', { n: x }), paid: f.money(y.paid), capital: f.money(y.capital), interest: f.money(y.interest), balance: f.money(y.balance) }); },
      }),
      steps,
      table: { head: c.text.l_th, rows: years.map((y) => [y.year, f.money(y.paid), f.money(y.interest), f.money(y.capital), f.money(y.balance)]) },
      csv: { label: 'csv_monthly', head: c.text.l_mth, rows: rows.map((r) => [r.month, ...[r.payment, r.interest, r.capital, r.extra, r.balance].map((x) => x * f.factor)]) },
      limits: c.text.l_lim, sources: ['tae', 'bde', 'law', ...(f.factor === 1 ? [] : ['fx'])],
    };
  },
};

/* ---------- Hipoteca variable ---------- */
const PATHS = 1000;
const HISTORY = SERIES.values.map((x) => x / 100);
const FITTED = Object.fromEntries(['vasicek', 'cir'].map((model) => {
  const k = calibrate(/** @type {any} */ (model), HISTORY);
  return [model, { theta: +(100 * k.theta).toFixed(2), kappa: +k.kappa.toFixed(2), sigma: +(100 * k.sigma).toFixed(2) }];
}));
const START = SERIES.start.year + (SERIES.start.month - 1) / 12;
const NOW = START + (HISTORY.length - 1) / 12;
let seed = 2026;

const variable = {
  title: 'tab_variable',
  sentences: ['v_1', 'v_2'],
  defaults: { amount: 150000, years: 20, r0: SERIES.values.at(-1), model: 'vasicek', ...FITTED.vasicek },
  fields: [
    { id: 'amount', label: 'loan', kind: 'money', min: 1, max: 1e9 }, { id: 'years', integer: true, min: 1, max: 40 }, { id: 'r0', min: 0, max: 30 },
    { id: 'model', options: ['vasicek', 'cir'] }, { id: 'theta', min: 0.1, max: 30 }, { id: 'kappa', min: 0.01, max: 5 }, { id: 'sigma', min: 0, max: 10 },
  ],
  /** Un enllaç pot dur el model sense els paràmetres. */
  fromLink(params, v) { if (params.has('model') && !['theta', 'kappa', 'sigma'].some((k) => params.has(k))) Object.assign(v, FITTED[v.model]); },
  extra: { read: () => String(seed), write: (raw) => { const x = Number(raw); if (/^\d+$/.test(raw) && x >= 1 && x <= 2147483646) seed = x; } },
  /** En canviar de model es carreguen els seus paràmetres calibrats, llevat que l'usuari els hagi tocat. */
  linked: ['theta', 'kappa', 'sigma'],
  onChange(field, v) {
    if (field !== 'model') return false;
    const previous = FITTED[v.model === 'cir' ? 'vasicek' : 'cir'];
    if (['theta', 'kappa', 'sigma'].some((k) => v[k] !== previous[k])) return false;
    Object.assign(v, FITTED[v.model]);
    return true;
  },
  view(v, c) {
    const { t, f } = c;
    const months = 12 * v.years, w = months + 1;
    const paths = simulate({ model: v.model, r0: v.r0 / 100, kappa: v.kappa, theta: v.theta / 100, sigma: v.sigma / 100, months, paths: PATHS, seed });
    const [q05, q25, q50, q75, q95] = columnQuantiles(paths, w, [0.05, 0.25, 0.5, 0.75, 0.95]);
    const payments = new Float64Array(PATHS * v.years), interests = new Float64Array(PATHS), peaks = new Float64Array(PATHS);
    for (let p = 0; p < PATHS; p++) {
      const r = F.variableLoan(v.amount, v.years, (y) => paths[p * w + 12 * y]);
      payments.set(r.payments, p * v.years);
      interests[p] = r.interest;
      peaks[p] = Math.max(...r.payments);
    }
    interests.sort(); peaks.sort();
    const [pay05, pay50, pay95] = columnQuantiles(payments, v.years, [0.05, 0.5, 0.95]);
    const fixed = F.loanTotals(F.loanSchedule({ principal: v.amount, rate: v.r0 / 100, months, system: 'french' })).interest;
    const half = new Intl.NumberFormat(c.locale, { maximumFractionDigits: 1 }).format(Math.LN2 / v.kappa);
    const two = (x) => new Intl.NumberFormat(c.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x);
    const month = new Intl.DateTimeFormat(c.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const dateOf = (k) => capital(month.format(new Date(Date.UTC(SERIES.start.year, SERIES.start.month - 1 + k, 1))));
    const all = [...HISTORY, ...q05, ...q95, paths.subarray(0, 3 * w).reduce((a, b) => Math.max(a, b)), paths.subarray(0, 3 * w).reduce((a, b) => Math.min(a, b))];
    const low = Math.min(0, ...all), high = Math.max(...all);
    const last = HISTORY.length - 1;
    const mr = (...x) => m('mrow', ...x);
    const drift = () => [mi('κ'), paren(mi('θ'), mo('−'), mi('r')), mi('dt'), mo('+')];
    const worst = quantileSorted(peaks, 0.95);
    const flat = worst <= pay50[0] + 0.5;
    const single = interests[PATHS - 1] - interests[0] < 0.5;
    const naive = 100 * calibrate(v.model, HISTORY, 1).sigma, good = 100 * calibrate(v.model, HISTORY).sigma;
    const slotsSplit = { low: f.moneyWhole(quantileSorted(interests, 0.05)), high: f.moneyWhole(quantileSorted(interests, 0.95)), mid: f.moneyWhole(quantileSorted(interests, 0.5)), r0: f.rate(v.r0 / 100), fixed: f.moneyWhole(fixed) };
    return {
      result: rich(c, flat ? 'v_result_flat' : 'v_result', { now: strong(f.money(pay50[0])), worst: strong(f.moneyWhole(worst)) }),
      also: [t(single ? 'v_split_one' : v.r0 > 0 ? 'v_split' : 'v_split0', slotsSplit), low < 0 && v.model === 'vasicek' && t('v_neg')],
      actions: [{ id: 'again', label: t('v_again'), done: t('v_done'), run: () => { seed = (seed * 48271) % 2147483647; } },
        { id: 'reset', label: t('v_reset'), run: (values) => Object.assign(values, FITTED[values.model], { r0: SERIES.values.at(-1) }) }],
      legend: legend([{ cls: 's-ink', label: t('v_l_hist') }, { cls: 's-red', label: t('v_l_med') }, { cls: 'f-red mid', area: true, label: t('v_l_50') }, { cls: 'f-red softer', area: true, label: t('v_l_90') }, { cls: 's-blue thin', label: t('v_l_path') }]),
      chart: chart({
        label: t('v_chart', { n: f.number(PATHS), years: v.years, low: f.percent(q05[months]), high: f.percent(q95[months]) }), hint: t('hint'),
        x: [START, NOW + v.years], y: [low, high], integerX: true, formatX: (x) => String(x), formatY: f.percentShort,
        draw: ({ X, Y, path }) => {
          const future = (list) => Array.from(list, (r, k) => [X(NOW + k / 12), Y(r)]);
          const band = (a, b) => `${path(future(a))}${path(future(b).reverse()).replace('M', 'L')}Z`;
          return [s('path', { class: 'f-red softer', d: band(q05, q95) }), s('path', { class: 'f-red soft', d: band(q25, q75) }),
            [0, 1, 2].map((p) => s('path', { class: 'line s-blue thin', d: path(future(paths.subarray(p * w, (p + 1) * w))) })),
            s('path', { class: 'line s-red', d: path(future(q50)) }),
            s('path', { class: 'line s-ink', d: path(HISTORY.map((r, k) => [X(START + k / 12), Y(r)])) })];
        },
        snap: (x) => START + Math.round((x - START) * 12) / 12,
        readout: (x) => {
          const k = Math.round((x - START) * 12), z = k - last;
          return z <= 0 ? t('v_read_h', { date: dateOf(k), rate: f.percent(HISTORY[k]) })
            : t('v_read_f', { date: dateOf(k), mid: f.percent(q50[z]), q1: f.percent(q25[z]), q3: f.percent(q75[z]), low: f.percent(q05[z]), high: f.percent(q95[z]) });
        },
      }),
      steps: [
        { text: t('v_w1') },
        { text: t('v_w2'), math: v.model === 'vasicek' ? math(mi('dr'), eq(), ...drift(), mi('σ'), mi('dW')) : math(mi('dr'), eq(), ...drift(), mi('σ'), m('msqrt', mr(mi('r'), mo('/'), mi('θ'))), mi('dW')) },
        { text: t(half === '1' ? 'v_w3_one' : 'v_w3', { half }) }, { text: t('v_w4', { n: f.number(PATHS) }) },
        { text: t('v_w5', { obs: HISTORY.length, naive: two(naive), good: two(good) }) },
      ],
      table: { head: c.text.v_th, rows: Array.from({ length: v.years }, (_, y) => [y + 1, f.percent(q50[12 * y]), f.percent(q95[12 * y]), f.money(pay05[y]), f.money(pay50[y]), f.money(pay95[y])]) },
      csv: { label: 'csv', head: c.text.v_th, rows: Array.from({ length: v.years }, (_, y) => [y + 1, 100 * q50[12 * y], 100 * q95[12 * y], pay05[y] * f.factor, pay50[y] * f.factor, pay95[y] * f.factor]) },
      limits: c.text.v_lim, sources: ['mir', 'vas', 'cir', 'yu', 'law', ...(f.factor === 1 ? [] : ['fx'])],
    };
  },
};

export const TOOLS = Object.freeze({ estalvi: saving, prestec: loan, variable });
