// رسوم بيانية SVG خفيفة بدون مكتبات خارجية (تعمل بدون إنترنت).
import { escapeHtml as h } from './util.js';

const compact = (minor) => {
  const v = Math.abs(minor / 100);
  const s = v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(0) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0);
  return (minor < 0 ? '-' : '') + s;
};

export function empty(msg = 'لا توجد بيانات لهذه الفترة') {
  return `<div class="chart-empty">${h(msg)}</div>`;
}

/** دائري مجوّف + وسيلة إيضاح */
export function donut(items, { center = '', sub = '', fmt = compact, max = 6 } = {}) {
  const data = items.filter((d) => d.value > 0);
  if (!data.length) return empty();
  let list = data.slice(0, max);
  if (data.length > max) {
    const rest = data.slice(max).reduce((s, d) => s + d.value, 0);
    list = [...list, { label: 'أخرى', value: rest, color: '#9aa0a6' }];
  }
  const total = list.reduce((s, d) => s + d.value, 0);
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = list
    .map((d) => {
      const len = (d.value / total) * C;
      const seg = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${d.color}" stroke-width="18"
        stroke-dasharray="${Math.max(len - 1.5, 0.5)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${h(d.label)}</title></circle>`;
      off += len;
      return seg;
    })
    .join('');
  const legend = list
    .map(
      (d) => `<li><span class="dot" style="background:${d.color}"></span><span class="lg-name">${h(d.label)}</span>
      <span class="lg-val">${fmt(d.value)}</span><span class="lg-pct">${Math.round((d.value / total) * 100)}%</span></li>`
    )
    .join('');
  return `<div class="donut-wrap"><svg viewBox="0 0 140 140" class="donut" role="img">
    <circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--track)" stroke-width="18"/>${arcs}
    <text x="70" y="68" text-anchor="middle" class="donut-c">${h(center)}</text>
    <text x="70" y="86" text-anchor="middle" class="donut-s">${h(sub)}</text></svg>
    <ul class="legend">${legend}</ul></div>`;
}

/** أشرطة أفقية (للمحلات وغيرها) */
export function hbars(items, { fmt = compact, max = 8, color = 'var(--accent)' } = {}) {
  const data = items.filter((d) => d.value > 0).slice(0, max);
  if (!data.length) return empty();
  const top = Math.max(...data.map((d) => d.value));
  return `<div class="hbars">${data
    .map(
      (d) => `<div class="hbar"><div class="hbar-top"><span>${h(d.label)}</span><b>${fmt(d.value)}</b></div>
      <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max((d.value / top) * 100, 2)}%;background:${d.color || color}"></div></div></div>`
    )
    .join('')}</div>`;
}

/** خط زمني (تطور الرصيد) */
export function line(points, { fmt = compact } = {}) {
  if (!points.length) return empty();
  const W = 320, H = 150, P = { l: 38, r: 8, t: 12, b: 24 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(0, ...vals), hi = Math.max(...vals, 1);
  if (hi === lo) hi = lo + 100;
  const x = (i) => P.l + (i * (W - P.l - P.r)) / Math.max(points.length - 1, 1);
  const y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${y(lo)} L${x(0)},${y(lo)} Z`;
  const grid = [lo, (lo + hi) / 2, hi]
    .map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${P.l - 4}" y="${y(v) + 3}" text-anchor="end" class="axis">${fmt(v)}</text>`)
    .join('');
  const labels = points
    .map((p, i) => (points.length <= 6 || i % 2 === (points.length - 1) % 2 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="axis">${h(p.label)}</text>` : ''))
    .join('');
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="2.6" class="ln-dot"><title>${h(p.label)}: ${fmt(p.value)}</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" dir="ltr">${grid}<path d="${area}" class="ln-area"/><path d="${path}" class="ln"/>${dots}${labels}</svg>`;
}

/** أعمدة مجمّعة (مقارنة الأشهر: مصروفات/إيرادات) */
export function columns(groups, series, { fmt = compact } = {}) {
  if (!groups.length) return empty();
  const W = 320, H = 160, P = { l: 38, r: 6, t: 10, b: 24 };
  const hi = Math.max(1, ...groups.flatMap((g) => series.map((s) => g[s.key] || 0)));
  const gw = (W - P.l - P.r) / groups.length;
  const bw = Math.min(16, (gw - 8) / series.length);
  const y = (v) => P.t + (1 - v / hi) * (H - P.t - P.b);
  const grid = [0, hi / 2, hi]
    .map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${P.l - 4}" y="${y(v) + 3}" text-anchor="end" class="axis">${fmt(v)}</text>`)
    .join('');
  const bars = groups
    .map((g, i) => {
      const cx = P.l + gw * i + gw / 2;
      const start = cx - (bw * series.length) / 2;
      return (
        series
          .map((s, j) => {
            const v = g[s.key] || 0;
            return `<rect x="${start + j * bw + 1}" y="${y(v)}" width="${bw - 2}" height="${Math.max(y(0) - y(v), 0)}" rx="3" fill="${s.color}"><title>${h(g.label)} — ${h(s.label)}: ${fmt(v)}</title></rect>`;
          })
          .join('') + `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="axis">${h(g.label)}</text>`
      );
    })
    .join('');
  const legend = `<div class="col-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${h(s.label)}</span>`).join('')}</div>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" dir="ltr">${grid}${bars}</svg>${legend}`;
}
