// @ts-check
/**
 * Càlcul financer pur: sense DOM, sense idioma, sense estat.
 * Els tipus d'interès s'expressen sempre en tant per u (0.03 = 3 %).
 */

/** Tipus mensual equivalent a un tipus anual efectiu: (1+i)^(1/12) − 1. */
export const monthlyEquivalent = (annual) => Math.expm1(Math.log1p(annual) / 12);

/** TAE d'un préstec sense comissions a partir del TIN: (1 + TIN/12)^12 − 1. */
export const effectiveFromNominal = (nominal) => Math.expm1(12 * Math.log1p(nominal / 12));

/**
 * Valor d'un estalvi al final de l'any `years`. Les aportacions es fan a final de mes.
 * @param {{initial:number, monthly:number, rate:number, years:number, kind:'compound'|'simple'}} p
 */
export function savingsValue({ initial, monthly, rate, years, kind }) {
  const months = 12 * years;
  if (kind === 'simple') {
    // Cada aportació només genera interès sobre ella mateixa durant els mesos que li queden.
    return initial * (1 + rate * years) + monthly * (months + (rate / 12) * (months * (months - 1)) / 2);
  }
  const growth = Math.expm1(years * Math.log1p(rate)); // (1+i)^n − 1, estable per a tipus petits
  const annuity = rate === 0 ? months : growth / monthlyEquivalent(rate);
  return initial * (1 + growth) + monthly * annuity;
}

/** Evolució any a any d'un estalvi. */
export function savingsSchedule(p) {
  const rows = [];
  let previous = p.initial;
  for (let year = 0; year <= p.years; year++) {
    const value = savingsValue({ ...p, years: year });
    const paidIn = p.initial + 12 * p.monthly * year;
    rows.push({
      year,
      value,
      paidIn,
      interest: value - paidIn,
      interestYear: year === 0 ? 0 : value - previous - 12 * p.monthly,
    });
    previous = value;
  }
  return rows;
}

/** Diners de d'aquí a `years` anys expressats amb el poder de compra d'avui. */
export const inTodaysMoney = (amount, inflation, years) => amount / (1 + inflation) ** years;

/** Quota mensual constant (sistema francès). Amb tipus 0 és capital / mesos. */
export function frenchPayment(principal, nominalRate, months) {
  const i = nominalRate / 12;
  if (i === 0) return principal / months;
  return (principal * i) / -Math.expm1(-months * Math.log1p(i));
}

/**
 * Quadre d'amortització mes a mes.
 * @param {{principal:number, rate:number, months:number, system:'french'|'constant',
 *   extra?:number, extraMonth?:number, extraMode?:'term'|'payment'}} p
 *   `extra` s'avança just després de pagar la quota del mes `extraMonth`.
 */
export function loanSchedule({ principal, rate, months, system, extra = 0, extraMonth = 0, extraMode = 'term' }) {
  const i = rate / 12;
  const rows = [];
  let balance = principal;
  let payment = frenchPayment(principal, rate, months);
  let slice = principal / months;
  let end = months; // mes en què s'acabaria amb la quota actual
  for (let month = 1; month <= months && balance > 0; month++) {
    const interest = balance * i;
    // Al sistema francès, capital = quota·(1+i)^−(mesos que falten). Restar «quota − interessos»
    // és el mateix, però perd tots els decimals quan el tipus i el termini són molt grans.
    let capital = system === 'french' ? payment * Math.exp(-(end - month + 1) * Math.log1p(i)) : slice;
    // Última quota: es paga exactament el que queda, sense arrossegar errors d'arrodoniment.
    if (month === months || capital >= balance - 1e-7) capital = balance;
    balance -= capital;
    let advance = 0;
    if (extra > 0 && month === extraMonth && balance > 0) {
      advance = Math.min(extra, balance);
      balance -= advance;
      if (extraMode === 'payment' && balance > 0) {
        payment = frenchPayment(balance, rate, months - month);
        slice = balance / (months - month);
      } else if (balance > 0 && system === 'french') {
        // Mateixa quota, menys deute: mesos (no enters) que caldran a partir d'ara.
        end = month + (i === 0 ? balance / payment : -Math.log1p((-balance * i) / payment) / Math.log1p(i));
      }
    }
    rows.push({ month, payment: interest + capital, interest, capital, extra: advance, balance });
  }
  return rows;
}

/** Totals d'un quadre d'amortització. */
export function loanTotals(rows) {
  let interest = 0;
  let paid = 0;
  for (const r of rows) {
    interest += r.interest;
    paid += r.payment + r.extra;
  }
  return { interest, paid, months: rows.length, first: rows[0].payment, last: rows[rows.length - 1].payment };
}

/** Agrupa un quadre mensual per anys. */
export function byYear(rows) {
  const out = [];
  for (const r of rows) {
    const k = Math.ceil(r.month / 12) - 1;
    out[k] ??= { year: k + 1, paid: 0, interest: 0, capital: 0, balance: 0 };
    out[k].paid += r.payment + r.extra;
    out[k].interest += r.interest;
    out[k].capital += r.capital + r.extra;
    out[k].balance = r.balance;
  }
  return out;
}

/**
 * Préstec francès a tipus variable amb revisió anual.
 * @param {number} principal
 * @param {number} years
 * @param {(year:number)=>number} rateAt tipus nominal de l'any (0 = primer any)
 * @returns {{payments:Float64Array, interest:number}} quota de cada any i interessos totals
 */
export function variableLoan(principal, years, rateAt) {
  const payments = new Float64Array(years);
  let balance = principal;
  let interest = 0;
  for (let y = 0; y < years; y++) {
    const i = Math.max(0, rateAt(y)) / 12; // l'interès a favor del banc no pot ser negatiu (Llei 5/2019, art. 21)
    const pay = frenchPayment(balance, i * 12, 12 * (years - y));
    payments[y] = pay;
    for (let m = 0; m < 12; m++) {
      const charge = balance * i;
      interest += charge;
      balance -= pay - charge;
    }
  }
  return { payments, interest };
}
