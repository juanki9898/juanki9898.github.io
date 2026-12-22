// @ts-check
/** Lectura i escriptura de nombres segons l'idioma. */

export const LOCALES = Object.freeze({ ca: 'ca-ES', es: 'es-ES', en: 'en-GB' });

/**
 * Llegeix un nombre escrit per una persona: «10.000», «10 000», «1.234,56», «3,5», «3.5».
 * Un sol separador seguit de grups de tres xifres és de milers només en camps de diners;
 * en un percentatge, «3.125» vol dir 3,125.
 * @param {string} text
 * @param {{thousands?:boolean}} [options]
 * @returns {number} NaN si no s'entén
 */
export function parseNumber(text, { thousands = false } = {}) {
  let s = String(text).normalize('NFKC').replace(/[\s'’€%$]/g, '').replace(/^[−–]/, '-');
  if (!/^[+-]?[\d.,]*\d[\d.,]*$/.test(s)) return NaN;
  const dots = s.split('.').length - 1;
  const commas = s.split(',').length - 1;
  const grouped = (sep) => new RegExp(`^[+-]?\\d{1,3}(\\${sep}\\d{3})+$`).test(s);
  if (dots && commas) {
    const decimal = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const group = decimal === '.' ? ',' : '.';
    const [whole, fraction, more] = s.split(decimal);
    if (more !== undefined || fraction.includes(group)) return NaN;
    if (!new RegExp(`^[+-]?\\d{1,3}(\\${group}\\d{3})+$`).test(whole)) return NaN;
    s = `${whole.split(group).join('')}.${fraction}`;
  } else if (dots || commas) {
    const sep = dots ? '.' : ',';
    const count = dots || commas;
    // En diners, «10,000» o «10.000» són deu mil en qualsevol idioma: ningú no escriu mil·lèsimes d'euro.
    if (thousands && grouped(sep) && !/^[+-]?0/.test(s)) s = s.split(sep).join('');
    else if (count > 1) return NaN;
    else s = s.replace(',', '.');
  }
  return Number(s);
}

/** Formatadors d'un idioma i una moneda. */
export function createFormat(lang, currency = 'EUR', factor = 1) {
  const locale = LOCALES[lang] ?? LOCALES.ca;
  const make = (options) => new Intl.NumberFormat(locale, { useGrouping: 'always', ...options });
  const cents = make({ style: 'currency', currency });
  const whole = make({ style: 'currency', currency, maximumFractionDigits: 0 });
  const compact = make({ style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 });
  const plain = make({ maximumFractionDigits: 3 });
  const factorFormat = make({ maximumFractionDigits: 10 });
  const percent = make({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rate = make({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 6 });
  const percentShort = make({ style: 'percent', maximumFractionDigits: 1 });
  const clean = (x) => (Math.abs(x) < 0.005 ? 0 : x); // evita «−0,00 €»
  return {
    money: (x) => cents.format(clean(x * factor)),
    moneyWhole: (x) => whole.format(clean(x * factor)),
    moneyShort: (x) => (Math.abs(x * factor) < 10000 ? whole : compact).format(clean(x * factor)),
    /** Etiqueta d'eix: el valor ja ve convertit i el salt decideix quants decimals calen. */
    axis: (x, step) => (step < 1 ? cents : Math.abs(x) < 10000 ? whole : compact).format(clean(x)),
    number: (x) => plain.format(x),
    /** Sense arrodoniment visible: per a camps i per a fórmules que s'han de poder refer a mà. */
    exact: (x) => factorFormat.format(x),
    percent: (x) => percent.format(x),
    rate: (x) => rate.format(x),
    percentShort: (x) => percentShort.format(x),
    factor,
  };
}

/** Fitxer CSV que obre bé l'Excel: decimals i separador segons l'idioma. */
export function toCsv(header, rows, lang) {
  const english = lang === 'en';
  const cell = (v) => {
    if (typeof v === 'number') {
      const s = Number.isInteger(v) ? String(v) : v.toFixed(2);
      return english ? s : s.replace('.', ',');
    }
    return `"${String(v).replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(english ? ',' : ';')).join('\r\n') + '\r\n';
}
