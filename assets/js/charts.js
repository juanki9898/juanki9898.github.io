// @ts-check
/** Gràfics SVG sobre paper quadriculat: les ratlles són les de l'escala, no decoració. */
import { h, s } from './dom.js';

const M = { top: 14, right: 12, bottom: 30, left: 62 };

/** Salts «rodons» (1, 2, 2,5 o 5 × 10^k). */
export function niceStep(span, target) {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= raw * 0.999) ?? 10 * mag;
}
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, k) => from + k * step);
const path = (points) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/**
 * Munta un gràfic que es redibuixa quan canvia l'amplada.
 * @param {{label:string, x:[number,number], y:[number,number], formatX:(v:number)=>string, formatY:(v:number, step:number)=>string,
 *   scaleY?:number, integerX?:boolean, draw:(p:any)=>any[], snap:(v:number)=>number, readout:(v:number)=>string, hint:string}} o
 */
export function chart(o) {
  const plot = h('div', { class: 'plot' });
  const readout = h('p', { class: 'readout', 'aria-hidden': 'true' }, o.hint);
  let width = 0;

  function render() {
    const height = Math.round(Math.min(430, Math.max(270, width * 0.66)));
    const iw = width - M.left - M.right, ih = height - M.top - M.bottom;
    const X = (v) => M.left + ((v - o.x[0]) / (o.x[1] - o.x[0])) * iw;
    const k = o.scaleY ?? 1; // els salts han de ser rodons en la moneda que es mostra
    const span = (o.y[1] - o.y[0]) || 1;
    const yStep = niceStep(span * k, 5) / k;
    const y0 = Math.floor(o.y[0] / yStep + 1e-9) * yStep, y1 = Math.ceil(o.y[1] / yStep - 1e-9) * yStep;
    const Y = (v) => M.top + ih - ((v - y0) / (y1 - y0)) * ih;
    let xStep = niceStep(o.x[1] - o.x[0], Math.max(3, Math.floor(iw / 75)));
    if (o.integerX) xStep = Math.max(1, Math.round(xStep));
    const xTicks = range(Math.ceil(o.x[0] / xStep) * xStep, o.x[1], xStep);
    const grid = [
      ...range(y0, y1, yStep / 2).map((v) => s('line', { class: 'g-minor', x1: M.left, x2: width - M.right, y1: Y(v), y2: Y(v) })),
      ...range(Math.ceil(o.x[0] / xStep) * xStep, o.x[1], xStep / (xStep % 2 === 0 || !o.integerX ? 2 : 1))
        .map((v) => s('line', { class: 'g-minor', x1: X(v), x2: X(v), y1: M.top, y2: M.top + ih })),
    ];
    const axisY = y0 < 0 ? 0 : y0;
    const cross = s('line', { class: 'cross', y1: M.top, y2: M.top + ih, visibility: 'hidden' });
    const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': o.label },
      grid,
      s('line', { class: 'g-axis', x1: M.left, x2: width - M.right, y1: Y(axisY), y2: Y(axisY) }),
      range(y0, y1, yStep).map((v) => s('text', { x: M.left - 8, y: Y(v) + 4, 'text-anchor': 'end' }, o.formatY(Math.abs(v) < yStep / 1e6 ? 0 : v * k, yStep * k))),
      xTicks.map((v) => s('text', { x: X(v), y: height - 8, 'text-anchor': 'middle' }, o.formatX(v))),
      o.draw({ X, Y, path, base: Y(axisY), top: M.top, bottom: M.top + ih }),
      cross);
    const move = (event) => {
      const px = ((event.clientX - svg.getBoundingClientRect().left) / svg.getBoundingClientRect().width) * width;
      const v = o.snap(Math.min(o.x[1], Math.max(o.x[0], o.x[0] + ((px - M.left) / iw) * (o.x[1] - o.x[0]))));
      cross.setAttribute('x1', String(X(v)));
      cross.setAttribute('x2', String(X(v)));
      cross.setAttribute('visibility', 'visible');
      readout.textContent = o.readout(v);
    };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); readout.textContent = o.hint; });
    plot.replaceChildren(svg);
  }

  const observer = new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (next && next !== width) { width = next; render(); }
  });
  observer.observe(plot);
  return { node: h('div', null, plot, readout), destroy: () => observer.disconnect() };
}

/** Mostra de llegenda: ratlla o quadre. */
export function legend(items) {
  return h('ul', { class: 'legend' }, items.map(({ cls, label, area }) => h('li', null,
    s('svg', { width: 26, height: 14, 'aria-hidden': 'true' }, area
      ? s('rect', { class: cls, width: 26, height: 14 })
      : s('line', { class: `line ${cls}`, x1: 2, x2: 24, y1: 7, y2: 7 })), label)));
}
