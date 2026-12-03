// The charts of the viewer, in plain SVG and HTML: a stacked year histogram with click and drag, horizontal
// bars (stacked by kind, with a faint bar for the total without filters), and a heatmap. One shared
// tooltip. All text goes in with textContent.

const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
export const fmt = (n) => (n ?? 0).toLocaleString('en-US');

// ---------- tooltip ----------
let tip;
export function showTip(ev, title, rows) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip); }
  tip.replaceChildren();
  if (title) { const h = document.createElement('div'); h.className = 'tip-title'; h.textContent = title; tip.appendChild(h); }
  for (const r of rows || []) {
    const row = document.createElement('div');
    row.className = 'tip-row';
    if (r.color) { const k = document.createElement('span'); k.className = 'tip-key'; k.style.background = r.color; row.appendChild(k); }
    const v = document.createElement('strong'); v.textContent = r.value; row.appendChild(v);
    const l = document.createElement('span'); l.textContent = ' ' + r.label; row.appendChild(l);
    tip.appendChild(row);
  }
  tip.style.display = 'block';
  const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + w > innerWidth - 4) x = ev.clientX - w - pad;
  if (y + h > innerHeight - 4) y = ev.clientY - h - pad;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}
export function hideTip() { if (tip) tip.style.display = 'none'; }

// ---------- year histogram ----------
// opts: {x0, x1 (years), bins: Map(year -> {series: n}), series: [{key, label, color}], height,
//        selected: [y0, y1] | null, onPick(y0, y1), unit}
export function yearHistogram(el, opts) {
  el.replaceChildren();
  const W = Math.max(320, el.clientWidth || 800), H = opts.height || 220;
  const m = { l: 44, r: 12, t: 10, b: 26 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const years = [];
  for (let y = opts.x0; y <= opts.x1; y++) years.push(y);
  const bw = iw / years.length;
  let max = 0;
  for (const y of years) {
    const b = opts.bins.get(y);
    if (b) max = Math.max(max, Object.values(b).reduce((a, c) => a + c, 0));
  }
  // a log scale shows the small years beside the big ones: the bar height is log10(1 + total), and the
  // parts of a stacked bar share it in proportion to their counts
  const log = !!opts.log;
  const scaleMax = log ? Math.ceil(Math.log10(1 + (max || 1)) * 10) / 10 : niceMax(max || 1);
  const hOf = (v) => (log ? Math.log10(1 + v) : v);
  const root = svg('svg', { width: W, height: H, class: 'chart', role: 'img' });
  // grid and y ticks
  const tickVals = log ? [0, 1, 10, 100, 1000, 10000].filter((t) => Math.log10(1 + t) <= scaleMax) : ticks(scaleMax, 4);
  for (const t of tickVals) {
    const y = m.t + ih - (hOf(t) / scaleMax) * ih;
    root.appendChild(svg('line', { x1: m.l, x2: m.l + iw, y1: y, y2: y, class: t === 0 ? 'axis' : 'grid' }));
    const tx = svg('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end', class: 'tick' });
    tx.textContent = fmt(t);
    root.appendChild(tx);
  }
  // x ticks
  const span = years.length;
  const step = span <= 12 ? 1 : span <= 30 ? 2 : span <= 70 ? 5 : span <= 160 ? 10 : span <= 400 ? 25 : 50;
  for (const y of years) {
    if (y % step) continue;
    const x = m.l + (y - opts.x0 + 0.5) * bw;
    root.appendChild(svg('line', { x1: x, x2: x, y1: m.t + ih, y2: m.t + ih + 4, class: 'axis' }));
    const tx = svg('text', { x, y: H - 8, 'text-anchor': 'middle', class: 'tick' });
    tx.textContent = y;
    root.appendChild(tx);
  }
  // selection band
  if (opts.selected) {
    const [s0, s1] = opts.selected;
    const a = Math.max(opts.x0, s0), b = Math.min(opts.x1, s1);
    if (b >= a) root.appendChild(svg('rect', { x: m.l + (a - opts.x0) * bw, y: m.t, width: (b - a + 1) * bw, height: ih, class: 'sel' }));
  }
  // a marked year (the Random view): a line and a label over the bars, drawn last
  const markAt = opts.mark != null && opts.mark >= opts.x0 && opts.mark <= opts.x1 ? m.l + (opts.mark - opts.x0 + 0.5) * bw : null;
  // bars
  const gap = bw >= 5 ? 1 : 0;
  const barW = Math.max(1, bw - gap);
  for (const y of years) {
    const b = opts.bins.get(y);
    if (!b) continue;
    let acc = 0;
    const x = m.l + (y - opts.x0) * bw + gap / 2;
    const segs = opts.series.filter((s) => b[s.key]);
    const total = segs.reduce((a, s) => a + b[s.key], 0);
    const full = (hOf(total) / scaleMax) * ih;
    segs.forEach((s, k) => {
      const v = b[s.key];
      const h = (v / total) * full;
      const top = m.t + ih - ((acc + v) / total) * full;
      const sepGap = k < segs.length - 1 && h > 3 ? 1 : 0; // surface gap between stacked parts
      root.appendChild(svg('rect', { x, y: top + sepGap, width: barW, height: Math.max(0.8, h - sepGap), fill: s.color, rx: barW >= 8 && k === segs.length - 1 ? 2 : 0 }));
      acc += v;
    });
  }
  if (markAt != null) {
    root.appendChild(svg('line', { x1: markAt, x2: markAt, y1: m.t + 12, y2: m.t + ih, class: 'markline' }));
    const tx = svg('text', { x: markAt, y: m.t + 8, 'text-anchor': markAt > W - 80 ? 'end' : markAt < 80 ? 'start' : 'middle', class: 'marklab' });
    tx.textContent = opts.markLabel || String(opts.mark);
    root.appendChild(tx);
  }
  // interaction layer: hover shows the year, a click picks a year, a drag picks a range
  const hit = svg('rect', { x: m.l, y: m.t, width: iw, height: ih + 20, fill: 'transparent', class: 'hit' });
  root.appendChild(hit);
  const brush = svg('rect', { x: 0, y: m.t, width: 0, height: ih, class: 'brush' });
  root.appendChild(brush);
  const cross = svg('line', { x1: 0, x2: 0, y1: m.t, y2: m.t + ih, class: 'cross' });
  root.appendChild(cross);
  const yearAt = (ev) => {
    const r = root.getBoundingClientRect();
    const k = Math.floor((ev.clientX - r.left - m.l) / bw);
    return opts.x0 + Math.max(0, Math.min(years.length - 1, k));
  };
  let down = null;
  hit.addEventListener('pointerdown', (ev) => { down = yearAt(ev); hit.setPointerCapture(ev.pointerId); });
  hit.addEventListener('pointermove', (ev) => {
    const y = yearAt(ev);
    const cx = m.l + (y - opts.x0 + 0.5) * bw;
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.style.display = 'block';
    if (down != null) {
      const a = Math.min(down, y), b = Math.max(down, y);
      brush.setAttribute('x', m.l + (a - opts.x0) * bw);
      brush.setAttribute('width', (b - a + 1) * bw);
      brush.style.display = 'block';
      showTip(ev, a === b ? `${a}` : `${a}–${b}`, [{ value: 'release', label: 'to filter to these years' }]);
      return;
    }
    const b = opts.bins.get(y) || {};
    const total = Object.values(b).reduce((s, c) => s + c, 0);
    showTip(ev, `${y}`, [{ value: fmt(total), label: opts.unit || 'facts' },
      ...opts.series.filter((s) => b[s.key]).map((s) => ({ color: s.color, value: fmt(b[s.key]), label: s.label }))]);
  });
  hit.addEventListener('pointerup', (ev) => {
    if (down == null) return;
    const y = yearAt(ev);
    const a = Math.min(down, y), b = Math.max(down, y);
    down = null;
    brush.style.display = 'none';
    hideTip();
    opts.onPick?.(a, b);
  });
  hit.addEventListener('pointerleave', () => { if (down == null) { hideTip(); cross.style.display = 'none'; } });
  el.appendChild(root);
}

function niceMax(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p;
  return 10 * p;
}
function ticks(max, n) {
  const out = [];
  const step = max / n;
  for (let i = 0; i <= n; i++) out.push(Math.round(i * step * 100) / 100);
  return out;
}

// ---------- horizontal bars ----------
// rows: [{key, label, sub, parts: {series: n} | null, value, total, title}]
// opts: {series, onClick(row), active: Set(keys), max, color, empty}
export function hbars(el, rows, opts = {}) {
  el.replaceChildren();
  const max = opts.max || Math.max(1, ...rows.map((r) => Math.max(r.value || 0, opts.ghost ? r.total || 0 : 0)));
  const list = document.createElement('div');
  list.className = 'hbars' + (opts.wide ? ' wide' : '');
  for (const r of rows) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'hbar' + (opts.active?.has(r.key) ? ' on' : '') + (r.value ? '' : ' zero');
    const lab = document.createElement('span');
    lab.className = 'hbar-label';
    lab.textContent = r.label;
    if (r.sub) { const s = document.createElement('span'); s.className = 'hbar-sub'; s.textContent = ' ' + r.sub; lab.appendChild(s); }
    const track = document.createElement('span');
    track.className = 'hbar-track';
    if (opts.ghost && r.total) {
      const g = document.createElement('span');
      g.className = 'hbar-ghost';
      g.style.width = (100 * r.total) / max + '%';
      track.appendChild(g);
    }
    const fill = document.createElement('span');
    fill.className = 'hbar-fill';
    fill.style.width = (100 * (r.value || 0)) / max + '%';
    if (r.parts && opts.series) {
      for (const s of opts.series) {
        const v = r.parts[s.key];
        if (!v) continue;
        const p = document.createElement('span');
        p.style.flexGrow = v;
        p.style.background = s.color;
        fill.appendChild(p);
      }
    } else {
      const p = document.createElement('span');
      p.style.flexGrow = 1;
      p.style.background = opts.color || 'var(--series-1)';
      fill.appendChild(p);
    }
    track.appendChild(fill);
    const num = document.createElement('span');
    num.className = 'hbar-num';
    num.textContent = fmt(r.value) + (opts.ghost && r.total !== r.value ? ` / ${fmt(r.total)}` : '');
    row.append(lab, track, num);
    row.addEventListener('pointermove', (ev) => {
      const rowsTip = [{ value: fmt(r.value), label: opts.unit || 'facts' }];
      if (opts.ghost && r.total !== r.value) rowsTip.push({ value: fmt(r.total), label: 'with no filters' });
      if (r.parts && opts.series) for (const s of opts.series) if (r.parts[s.key]) rowsTip.push({ color: s.color, value: fmt(r.parts[s.key]), label: s.label });
      if (r.title) rowsTip.push({ value: '', label: r.title });
      showTip(ev, r.label, rowsTip);
    });
    row.addEventListener('pointerleave', hideTip);
    if (opts.onClick) row.addEventListener('click', () => { hideTip(); opts.onClick(r); });
    list.appendChild(row);
  }
  if (!rows.length) { const e = document.createElement('div'); e.className = 'empty'; e.textContent = opts.empty || 'Nothing here.'; list.appendChild(e); }
  el.appendChild(list);
}

// ---------- heatmap ----------
// rows: [{key, label}], cols: [{key, label, y0, y1}], value(rowKey, colIndex) -> n
// opts: {norm: 'row' | 'all', onClick(row, col), unit}
const RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e'];
export function heatmap(el, rows, cols, value, opts = {}) {
  el.replaceChildren();
  const W = Math.max(320, el.clientWidth || 800);
  const labelW = 170;
  const cw = Math.max(2, (W - labelW - 8) / cols.length);
  const ch = 16;
  const H = rows.length * ch + 26;
  const root = svg('svg', { width: W, height: H, class: 'chart heat' });
  const vals = rows.map((r) => cols.map((c, j) => value(r.key, j)));
  const allMax = Math.max(1, ...vals.flat());
  const shareOf = (v, j) => (opts.colTotals && opts.colTotals[j] ? v / opts.colTotals[j] : 0);
  rows.forEach((r, i) => {
    const rowMax = Math.max(1, ...vals[i]);
    const rowShareMax = Math.max(1e-9, ...vals[i].map(shareOf));
    const t = svg('text', { x: labelW - 8, y: i * ch + ch - 4, 'text-anchor': 'end', class: 'tick rowlab' });
    t.textContent = r.label;
    root.appendChild(t);
    cols.forEach((c, j) => {
      const v = vals[i][j];
      if (!v) return;
      const share = opts.norm === 'col' ? shareOf(v, j) / rowShareMax : v / (opts.norm === 'all' ? allMax : rowMax);
      const k = Math.min(RAMP.length - 1, Math.floor((opts.norm === 'col' ? share : Math.sqrt(share)) * (RAMP.length - 1) + 0.0001));
      const rect = svg('rect', { x: labelW + j * cw, y: i * ch + 1, width: Math.max(1, cw - (cw > 4 ? 1 : 0)), height: ch - 2, fill: RAMP[k], class: 'cell' });
      rect.addEventListener('pointermove', (ev) => showTip(ev, `${r.label} · ${c.label}`, [
        { value: fmt(v), label: opts.unit || 'facts' },
        ...(opts.colTotals ? [{ value: Math.round(100 * shareOf(v, j)) + '%', label: `of the ${fmt(opts.colTotals[j])} facts of ${c.label}` }] : [])]));
      rect.addEventListener('pointerleave', hideTip);
      if (opts.onClick) rect.addEventListener('click', () => { hideTip(); opts.onClick(r, c); });
      root.appendChild(rect);
    });
  });
  // column labels
  const step = Math.ceil(46 / cw);
  cols.forEach((c, j) => {
    if (j % step) return;
    const t = svg('text', { x: labelW + j * cw + cw / 2, y: H - 8, 'text-anchor': 'middle', class: 'tick' });
    t.textContent = c.label;
    root.appendChild(t);
  });
  el.appendChild(root);
}

// ---------- matrix ----------
// A square matrix of `names` (in their order), after Bostock's "Les Misérables Co-occurrence". opts:
// fill(i, j) -> colour or null; tip(i, j) -> [title, rows]; onCell(i, j); onLabel(i); sel: [i, j] or null.
// Hover lights the row and the column; the labels are on the left and on top.
export function matrix(el, names, opts) {
  el.replaceChildren();
  const n = names.length, cs = opts.cell || 18, L = opts.labelW || 190, T = opts.labelH || 150;
  const W = L + n * cs + 100, H = T + n * cs + 4; // room on the right for the slanted column labels
  const root = svg('svg', { width: W, height: H, class: 'chart mx' });
  const rowLab = [], colLab = [];
  names.forEach((name, i) => {
    const t = svg('text', { x: L - 6, y: T + i * cs + cs - 5, 'text-anchor': 'end', class: 'tick rowlab mx-lab' });
    t.textContent = name;
    const c = svg('text', { x: 0, y: 0, transform: `translate(${L + i * cs + cs - 5}, ${T - 6}) rotate(-55)`, class: 'tick rowlab mx-lab' });
    c.textContent = name;
    for (const e of [t, c]) {
      if (opts.onLabel) e.addEventListener('click', () => opts.onLabel(i));
      root.appendChild(e);
    }
    rowLab.push(t); colLab.push(c);
  });
  const band = svg('g', { class: 'mx-band' });
  const rb = svg('rect', { x: L, y: 0, width: n * cs, height: cs, class: 'mx-hl' });
  const cb = svg('rect', { x: 0, y: T, width: cs, height: n * cs, class: 'mx-hl' });
  band.append(rb, cb);
  band.style.display = 'none';
  root.appendChild(band); // under the cells: it shows in the gaps between them
  let lit = null;
  const light = (i, j) => {
    if (lit) { rowLab[lit[0]].classList.remove('on'); colLab[lit[1]].classList.remove('on'); }
    lit = i == null ? null : [i, j];
    band.style.display = lit ? 'block' : 'none';
    if (!lit) return;
    rowLab[i].classList.add('on'); colLab[j].classList.add('on');
    rb.setAttribute('y', T + i * cs); cb.setAttribute('x', L + j * cs);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const fill = opts.fill(i, j);
    if (!fill) continue;
    const r = svg('rect', { x: L + j * cs, y: T + i * cs, width: cs - 2, height: cs - 2, rx: 2, fill, class: 'cell' });
    r.addEventListener('pointermove', (ev) => { light(i, j); const [title, rows] = opts.tip(i, j); showTip(ev, title, rows); });
    r.addEventListener('pointerleave', () => { light(null); hideTip(); });
    if (opts.onCell) r.addEventListener('click', () => { hideTip(); opts.onCell(i, j); });
    root.appendChild(r);
  }
  if (opts.sel) {
    for (const [i, j] of [opts.sel, [opts.sel[1], opts.sel[0]]]) {
      root.appendChild(svg('rect', { x: L + j * cs - 1, y: T + i * cs - 1, width: cs, height: cs, rx: 3, class: 'mx-sel' }));
    }
  }
  el.appendChild(root);
}
