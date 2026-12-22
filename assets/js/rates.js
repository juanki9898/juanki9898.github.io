// @ts-check
/**
 * Models de tipus d'interès a curt termini: calibratge i simulació. Sense DOM.
 *
 *   Vasicek (1977):              dr = κ(θ − r)dt + σ dW
 *   Cox, Ingersoll i Ross (1985): dr = κ(θ − r)dt + s·√r dW
 *
 * Es simulen amb la distribució de transició exacta, no amb Euler: el resultat no depèn
 * de la mida del pas. Perquè la volatilitat es pugui comparar entre models, sempre s'expressa
 * com σ = desviació per √any quan r = θ. Al model CIR, doncs, s = σ/√θ.
 */

/** Generador sfc32 amb llavor: la mateixa llavor dona sempre la mateixa simulació. */
export function createRandom(seed) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seed >>> 0;
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = ((c << 21) | (c >>> 11)) + t | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let k = 0; k < 15; k++) next();
  let spare = NaN;
  const normal = () => {
    if (!Number.isNaN(spare)) { const z = spare; spare = NaN; return z; }
    const radius = Math.sqrt(-2 * Math.log(1 - next()));
    const angle = 2 * Math.PI * next();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
  /** Gamma(k, 1), Marsaglia i Tsang (2000). */
  const gamma = (k) => {
    if (k < 1) return gamma(k + 1) * (1 - next()) ** (1 / k);
    const q = k - 1 / 3, w = 1 / Math.sqrt(9 * q);
    for (;;) {
      const z = normal();
      const v = (1 + w * z) ** 3;
      if (v > 0 && Math.log(1 - next()) < 0.5 * z * z + q - q * v + q * Math.log(v)) return q * v;
    }
  };
  /** Poisson: producte d'uniformes si la mitjana és petita, PTRS de Hörmann (1993) si és gran. */
  const poisson = (mean) => {
    if (mean < 10) {
      const limit = Math.exp(-mean);
      let n = 0;
      for (let p = next(); p > limit; p *= next()) n++;
      return n;
    }
    const b1 = 0.931 + 2.53 * Math.sqrt(mean), a1 = -0.059 + 0.02483 * b1;
    const inv = 1.1239 + 1.1328 / (b1 - 3.4), vr = 0.9277 - 3.6224 / (b1 - 2);
    for (;;) {
      const u = next() - 0.5, v = 1 - next(), us = 0.5 - Math.abs(u);
      const n = Math.floor(((2 * a1) / us + b1) * u + mean + 0.43);
      if (us >= 0.07 && v <= vr) return n;
      if (n < 0 || (us < 0.013 && v > us)) continue;
      if (Math.log(v) + Math.log(inv) - Math.log(a1 / (us * us) + b1) <= n * Math.log(mean) - mean - logFactorial(n)) return n;
    }
  };
  return { next, normal, gamma, poisson };
}

const LOG_FACT = [0, 0, Math.LN2, Math.log(6), Math.log(24), Math.log(120), Math.log(720), Math.log(5040)];
function logFactorial(n) {
  if (n < LOG_FACT.length) return LOG_FACT[n];
  const x = n + 1;
  return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * x) - 1 / (360 * x ** 3);
}

/**
 * Simula trajectòries mensuals.
 * @param {{model:'vasicek'|'cir', r0:number, kappa:number, theta:number, sigma:number,
 *   months:number, paths:number, seed:number}} p
 * @returns {Float64Array} matriu paths × (months+1), per files
 */
export function simulate({ model, r0, kappa, theta, sigma, months, paths, seed }) {
  const rnd = createRandom(seed);
  const width = months + 1;
  const out = new Float64Array(paths * width);
  const decay = Math.exp(-kappa / 12);
  const step = model === 'cir' ? cirStep(rnd, decay, kappa, theta, sigma) : vasicekStep(rnd, decay, kappa, theta, sigma);
  for (let p = 0; p < paths; p++) {
    let r = r0;
    out[p * width] = r;
    for (let m = 1; m <= months; m++) {
      r = step(r);
      out[p * width + m] = r;
    }
  }
  return out;
}

function vasicekStep(rnd, decay, kappa, theta, sigma) {
  const sd = sigma * Math.sqrt((1 - decay * decay) / (2 * kappa));
  return (r) => theta + (r - theta) * decay + sd * rnd.normal();
}

function cirStep(rnd, decay, kappa, theta, sigma) {
  const s2 = (sigma * sigma) / theta;
  if (s2 === 0) return (r) => theta + (r - theta) * decay;
  const c = (s2 * (1 - decay)) / (4 * kappa);
  const df = (4 * kappa * theta) / s2;
  return (r) => {
    const noncentral = (r * decay) / c;
    if (df > 1) {
      const z = rnd.normal() + Math.sqrt(noncentral);
      return c * (z * z + 2 * rnd.gamma((df - 1) / 2));
    }
    return c * 2 * rnd.gamma(df / 2 + rnd.poisson(noncentral / 2));
  };
}

/** Quantil amb interpolació lineal d'una llista ja ordenada. */
export function quantileSorted(sorted, q) {
  const x = q * (sorted.length - 1);
  const k = Math.floor(x);
  return k + 1 < sorted.length ? sorted[k] + (x - k) * (sorted[k + 1] - sorted[k]) : sorted[k];
}

/** Quantils per columnes d'una matriu per files. Retorna una llista per a cada quantil demanat. */
export function columnQuantiles(matrix, width, qs) {
  const rows = matrix.length / width;
  const column = new Float64Array(rows);
  const out = qs.map(() => new Float64Array(width));
  for (let j = 0; j < width; j++) {
    for (let i = 0; i < rows; i++) column[i] = matrix[i * width + j];
    column.sort();
    qs.forEach((q, k) => { out[k][j] = quantileSorted(column, q); });
  }
  return out;
}

/**
 * Calibra κ, θ i σ per mínims quadrats a partir de la relació entre r(t) i r(t+h).
 *
 * Per què h = 12 mesos i no 1? Aquesta sèrie està suavitzada i els seus canvis mensuals
 * estan molt correlacionats (0,64). Si es calibra mes a mes, la volatilitat surt 0,40 punts
 * i no 0,95: el model prometria una calma que la història desmenteix.
 * @param {'vasicek'|'cir'} model
 * @param {readonly number[]} rates en tant per u
 * @param {number} [lag] en mesos
 */
export function calibrate(model, rates, lag = 12) {
  const n = rates.length - lag;
  const years = lag / 12;
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let t = 0; t < n; t++) {
    const x = rates[t], y = rates[t + lag];
    const w = model === 'cir' ? 1 / x : 1; // al CIR la variància creix amb el nivell
    sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y;
  }
  const slope = (sw * sxy - sx * sy) / (sw * sxx - sx * sx);
  if (!(slope > 0 && slope < 1)) throw new RangeError('La sèrie no mostra reversió a la mitjana');
  const intercept = (sy - slope * sx) / sw;
  const kappa = -Math.log(slope) / years;
  const theta = intercept / (1 - slope);
  let sum = 0;
  for (let t = 0; t < n; t++) {
    const error = rates[t + lag] - intercept - slope * rates[t];
    const unit = model === 'cir'
      ? (rates[t] / kappa) * (slope - slope * slope) + (theta / (2 * kappa)) * (1 - slope) ** 2
      : (1 - slope * slope) / (2 * kappa);
    sum += (error * error) / unit;
  }
  const scale = Math.sqrt(sum / (n - 2));
  return { kappa, theta, sigma: model === 'cir' ? scale * Math.sqrt(theta) : scale };
}
