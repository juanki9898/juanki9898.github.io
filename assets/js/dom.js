// @ts-check
/** Crea nodes sense innerHTML: cap text de l'usuari es pot interpretar com a codi. */
const NS = { svg: 'http://www.w3.org/2000/svg', math: 'http://www.w3.org/1998/Math/MathML' };

function build(node, attrs, children) {
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const h = (tag, attrs, ...children) => build(document.createElement(tag), attrs, children);
export const s = (tag, attrs, ...children) => build(document.createElementNS(NS.svg, tag), attrs, children);
export const m = (tag, ...children) => build(document.createElementNS(NS.math, tag), null, children);

/** Omple «Tens {x} €» amb text o nodes: torna una llista de fragments. */
export function fill(template, slots) {
  return template.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return key && key in slots ? slots[key] : part;
  });
}

/**
 * Com `fill`, però cada camp queda enganxat a la seva unitat i al signe de puntuació,
 * perquè cap línia no comenci per «€», «%» o un punt.
 */
export function fillFields(template, slots) {
  return template.split(/(€?\{\w+\}(?:\s?[€%])?[.,:]?)/).filter(Boolean).map((part) => {
    const hit = /^(€?)\{(\w+)\}(.*)$/s.exec(part);
    return hit ? h('span', { class: 'unit' }, hit[1], slots[hit[2]], hit[3].replace(/\s/, '\u00a0')) : part;
  });
}
