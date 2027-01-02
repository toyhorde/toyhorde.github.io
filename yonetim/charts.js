const NS = 'http://www.w3.org/2000/svg';
export const number = (n) => n.toLocaleString('tr-TR');
const mark = (tag, attrs, text) => {
  const it = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) it.setAttribute(name, value);
  if (text !== undefined) it.textContent = text;
  return it;
};
/** Eksenin yuvarlak üst sınırı ve dört aralığı. */
function scale(max) {
  const rough = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.ceil([1, 2, 2.5, 3, 4, 5, 10].find((it) => it * power >= rough) * power);
  return [0, 1, 2, 3, 4].map((it) => it * step);
}
/** items: {value, label, tip, hot}. Etiketler sığdıkça yazılır; değer yalnız en yüksek ve son çubukta. */
export function bars(items, name, { width = 520, height = 200 } = {}) {
  const svg = mark('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': name });
  const max = Math.max(0, ...items.map((it) => it.value));
  const ticks = scale(max);
  const y = (value) => height - 26 - (value / ticks[4]) * (height - 50);
  for (const tick of ticks) {
    svg.append(mark('line', { x1: 44, x2: width, y1: y(tick), y2: y(tick), class: tick ? 'grid' : 'base' }));
    svg.append(mark('text', { x: 37, y: y(tick) + 4, 'text-anchor': 'end' }, number(tick)));
  }
  const step = (width - 50) / items.length;
  const thick = Math.max(2, Math.min(24, step - 2));
  const every = Math.ceil(46 / step);
  const top = items.findIndex((it) => it.value === max);
  items.forEach((it, i) => {
    const x = 48 + i * step + (step - thick) / 2;
    const r = Math.min(4, thick / 2, y(0) - y(it.value));
    if (it.value > 0)
      svg.append(mark('path', { class: it.hot ? 'bar hot' : 'bar', d: `M${x} ${y(0)}V${y(it.value) + r}q0-${r} ${r}-${r}h${thick - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z` }));
    if (it.value > 0 && (i === top || (i === items.length - 1 && (i - top) * step > 46)))
      svg.append(mark('text', { class: 'value', x: x + thick / 2, y: y(it.value) - 6, 'text-anchor': 'middle' }, number(it.value)));
    if ((items.length - 1 - i) % every === 0) svg.append(mark('text', { x: x + thick / 2, y: height - 8, 'text-anchor': 'middle' }, it.label));
    svg.append(mark('rect', { class: 'hit', x: 48 + i * step, y: 0, width: step, height: y(0), 'data-tip': it.tip }));
  });
  return svg;
}
