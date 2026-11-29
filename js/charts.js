// Petits graphiques SVG faits maison (pas de bibliothèque).

const W = 340;
const H = 190;
const M = { t: 14, r: 10, b: 28, l: 34 };

/** Maximum « rond » de l'axe, divisible en 4 graduations rondes. */
function niceMax(v) {
  if (v <= 0) return 4;
  const raw = v / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 :  n <= 5 ? 5 : 10) * p;
  return step * 4;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function frame(maxY, labels, fmtY) {
  const iw = W - M.l - M.r;
  const ih = H - M.t - M.b;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (maxY * i) / 4;
    const y = M.t + ih - (ih * i) / 4;
    g += `<line class="${i ? 'grid' : 'axis'}" x1="${M.l}" x2="${W - M.r}" y1="${y}" y2="${y}"/>`;
    g += `<text x="${M.l - 5}" y="${y + 4}" text-anchor="end">${esc(fmtY(v))}</text>`;
  }
  const step = Math.max(1, Math.ceil(labels.length / 6));
  const bw = iw / Math.max(1, labels.length);
  labels.forEach((l, i) => {
    if ((labels.length - 1 - i) % step !== 0) return; // la semaine la plus récente est toujours étiquetée
    g += `<text x="${M.l + bw * i + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`;
  });
  return { g, iw, ih, bw };
}

/**
 * Barres. items: [{ label, value, color, mark? (valeur repère, ex. idéal), title }]
 */
export function barChart(items, { fmtY = (v) => Math.round(v), ariaLabel = '' } = {}) {
  const maxV = niceMax(Math.max(1, ...items.map((d) => Math.max(d.value || 0, d.mark || 0))));
  const { g, ih, bw } = frame(maxV, items.map((d) => d.label), fmtY);
  let bars = '';
  items.forEach((d, i) => {
    const h = ((d.value || 0) / maxV) * ih;
    const w = Math.max(2, Math.min(32, bw * 0.7));
    const x = M.l + bw * i + (bw - w) / 2;
    if (h > 0) bars += `<rect x="${x}" y="${M.t + ih - h}" width="${w}" height="${h}" rx="${Math.min(4, w / 2)}" fill="${d.color}" stroke="#0A1510" stroke-width="1"><title>${esc(d.title || '')}</title></rect>`;
    if (d.mark) {
      const y = M.t + ih - (d.mark / maxV) * ih;
      bars += `<line x1="${x - 1}" x2="${x + w + 1}" y1="${y}" y2="${y}" stroke="#F2B90F" stroke-width="2"/>`;
    }
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">${g}${bars}</svg>`;
}

/** Courbe avec points (valeurs null = trou). */
export function lineChart(items, { fmtY = (v) => v, color = '#F7931E', ariaLabel = '', minY = null } = {}) {
  const vals = items.map((d) => d.value).filter((v) => v != null);
  const hi = vals.length ? Math.max(...vals) : 1;
  let lo = minY != null ? minY : vals.length ? Math.min(...vals) : 0;
  let hi2 = hi;
  if (hi2 - lo < 0.5) { lo -= 0.5; hi2 += 0.5; } // une seule valeur : on donne de l'air
  const top = hi2 + (hi2 - lo) * 0.15;
  const bottom = Math.max(0, lo - (hi2 - lo) * 0.15);
  const span = top - bottom || 1;
  const { g, ih, bw } = frame(span, items.map((d) => d.label), (v) => fmtY(v + bottom));
  let path = '';
  let dots = '';
  let pen = false;
  items.forEach((d, i) => {
    if (d.value == null) { pen = false; return; }
    const x = M.l + bw * i + bw / 2;
    const y = M.t + ih - ((d.value - bottom) / span) * ih;
    path += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
    pen = true;
    dots += `<circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="#0A1510" stroke-width="1.5"><title>${esc(d.title || '')}</title></circle>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">${g}<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>${dots}</svg>`;
}
