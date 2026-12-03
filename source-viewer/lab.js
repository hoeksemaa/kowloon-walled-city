// The design lab: eight sketches of new views on the real data (2026-12-02). Each sketch names the work
// that inspired it. They use d3 from a CDN; the viewer itself has no dependency.
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7/+esm';
import { buildIndex, KINDS } from './parse.js';
import { tagTopics, TOPICS } from './topics.js';
import { buildNames } from './names.js';
import { showTip, hideTip, fmt } from './charts.js';
import { esc } from './md.js';

const $ = (s, el = document) => el.querySelector(s);
const S = { cache: null };
const KIND_LABEL = { primary: 'Primary', retrospective: 'Retrospective', secondary: 'Secondary', depiction: 'Depiction' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const kindColor = (k) => css(`--k-${k}`);
const dark = matchMedia('(prefers-color-scheme: dark)').matches;
// the categorical palette of the dataviz reference, fixed order
const CAT = dark ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
  : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const itemUrl = (it, n) => `index.html#/item/${it.src.tree}/${encodeURIComponent(it.src.folder)}/${encodeURIComponent(it.id)}${n != null ? `?fact=${n}` : ''}`;
const fmtDate = (d) => (!d || !d.y ? 'undated' : d.d && d.m ? `${d.d} ${MON[d.m - 1]} ${d.y}` : d.m ? `${MON[d.m - 1]} ${d.y}` : `${d.y}`);
const urlOf = (p) => '/' + p.split('/').map(encodeURIComponent).join('/');
const thumbUrl = (p) => `cache/thumbs/${p.split('/').map(encodeURIComponent).join('/')}.jpg`;

// ---------- loading (as in app.js) ----------
async function listFolders(tree) {
  try {
    const html = await (await fetch(`/${tree}-sources/`)).text();
    const names = [...html.matchAll(/href="([^"?#/][^"]*?)\/"/g)].map((m) => decodeURIComponent(m[1]));
    if (names.length) return names;
  } catch { /* fall through */ }
  const md = await (await fetch(`/${tree}-sources/README.md`)).text();
  return [...new Set([...md.matchAll(/\]\(([^)/]+)\/SOURCE\.md\)/g)].map((m) => m[1]))];
}
async function load() {
  try { const r = await fetch('cache/files.json'); if (r.ok) S.cache = await r.json(); } catch { /* none */ }
  const files = [];
  for (const tree of ['primary', 'secondary']) {
    const folders = await listFolders(tree);
    await Promise.all(folders.map(async (folder) => {
      const r = await fetch(`/${tree}-sources/${encodeURIComponent(folder)}/SOURCE.md`);
      if (r.ok) files.push({ tree, folder, md: await r.text() });
    }));
  }
  files.sort((a, b) => (a.tree + a.folder).localeCompare(b.tree + b.folder));
  $('#loading-status').textContent = 'Parsing…';
  await new Promise((r) => setTimeout(r, 20));
  S.idx = buildIndex(files);
  tagTopics(S.idx.facts);
  S.names = buildNames(S.idx.facts);
  S.thumbs = new Set(S.cache?.thumbs || []);
  // the images on this machine, with a thumbnail
  S.images = [];
  for (const it of S.idx.items) for (const f of it.files) {
    if ((f.kind !== 'image' && f.kind !== 'tiff') || !f.name) continue;
    const t = it.src.tree, fo = it.src.folder;
    const cands = [`${t}-sources/${fo}/local/${f.name}`, `${t}-sources/${fo}/${f.name}`, `primary-sources/${fo}/local/${f.name}`, `primary-sources/${fo}/${f.name}`];
    const p = cands.find((c) => S.thumbs.has(c));
    if (p && it.date.y) S.images.push({ path: p, item: it, what: f.what, y: it.date.y, m: it.date.m || 0, d: it.date.d || 0 });
  }
  $('#loading').remove();
}

// ---------- the frame of a sketch ----------
const SKETCHES = [];
function sketch(id, title, inspired, good, build) { SKETCHES.push({ id, title, inspired, good, build }); }
function frame(k, s) {
  const sec = document.createElement('section');
  sec.className = 'card wide sketch';
  sec.id = s.id;
  sec.innerHTML = `<header><h2><span class="n">${k + 1}</span>${s.title}</h2></header>
    <div class="why"><div><b>Inspired by:</b> ${s.inspired}</div><div><b>Good for:</b> ${s.good}</div></div>
    <div class="ctl"></div><div class="stage"></div>`;
  $('#lab').appendChild(sec);
  $('#toc').insertAdjacentHTML('beforeend', `<a href="#${s.id}">${k + 1}. ${s.title}</a>`);
  return { sec, ctl: $('.ctl', sec), stage: $('.stage', sec) };
}
const note = (el, html) => el.insertAdjacentHTML('beforeend', `<p class="note">${html}</p>`);
function btns(ctl, label, opts, cur, on) {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<span class="muted">${label}</span> ` + opts.map(([v, t]) => `<button class="seg-btn${v === cur ? ' on' : ''}" data-v="${v}">${t}</button>`).join(' ');
  wrap.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    wrap.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    on(b.dataset.v);
  });
  ctl.appendChild(wrap);
}

// a zoomable canvas: draw(ctx, transform) in base coordinates; hit(x, y) -> thing
function zoomCanvas(stage, { width, height, draw, hit, tip, click, maxZoom = 40 }) {
  const dpr = devicePixelRatio || 1;
  const c = document.createElement('canvas');
  c.width = width * dpr; c.height = height * dpr;
  c.style.width = width + 'px'; c.style.height = height + 'px';
  stage.appendChild(c);
  const ctx = c.getContext('2d');
  let t = d3.zoomIdentity, queued = false;
  const redraw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(t.k, t.k);
      draw(ctx, t);
      ctx.restore();
    });
  };
  const zoom = d3.zoom().scaleExtent([1, maxZoom]).translateExtent([[0, 0], [width, height]]).on('zoom', (e) => { t = e.transform; hideTip(); redraw(); });
  d3.select(c).call(zoom);
  c.addEventListener('pointermove', (ev) => {
    const r = c.getBoundingClientRect();
    const [x, y] = t.invert([ev.clientX - r.left, ev.clientY - r.top]);
    const h = hit(x, y);
    c.style.cursor = h ? 'pointer' : 'grab';
    if (h) tip(ev, h); else hideTip();
  });
  c.addEventListener('pointerleave', hideTip);
  c.addEventListener('click', (ev) => {
    const r = c.getBoundingClientRect();
    const [x, y] = t.invert([ev.clientX - r.left, ev.clientY - r.top]);
    const h = hit(x, y);
    if (h && click) click(h);
  });
  redraw();
  return { redraw, canvas: c };
}
// a pool of thumbnail images that asks for a redraw as they arrive
const IMG = new Map();
function img(path, redraw) {
  let im = IMG.get(path);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    im.onload = () => { im.ok = true; redraw(); };
    im.src = thumbUrl(path);
    IMG.set(path, im);
  } else if (!im.ok) im.onload = () => { im.ok = true; redraw(); };
  return im;
}

// a simple lightbox
function lightbox(e) {
  const lb = $('#lightbox');
  lb.hidden = false;
  $('.lb-inner', lb).innerHTML = `<div class="lb-img"><img src="${urlOf(e.path)}" alt=""></div><div class="lb-side">
    <h3>${esc(e.item.title)}</h3><p>${esc(e.what || '')}</p><p><b>${esc(fmtDate(e.item.date))}</b> · ${esc(KIND_LABEL[e.item.kind])} · ${esc(e.item.src.folder)}</p>
    <p><a href="${itemUrl(e.item)}" target="_blank">Open the item in the viewer →</a></p>
    <ol class="lb-facts">${e.item.facts.map((f) => `<li>${esc(f.plain)}</li>`).join('')}</ol></div>`;
}
document.addEventListener('click', (ev) => { if (ev.target.closest('.lb-close') || ev.target.id === 'lightbox') $('#lightbox').hidden = true; });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') $('#lightbox').hidden = true; });

// =====================================================================================================
// 1. Image timeline
sketch('images-timeline', 'Image timeline: every picture in its year',
  '<a href="https://vikusviewer.fh-potsdam.de" target="_blank" rel="noopener">VIKUS Viewer</a> (Christopher Pietsch, UCLAB Potsdam): a collection as a histogram made of its own images, over a timeline.',
  'seeing at a glance what the pictures are of in each period, and where the gaps are. Zoom in to see each image.',
  ({ ctl, stage }) => {
    const W = stage.clientWidth || 1300;
    let range = [1945, 1997];
    const build = () => {
      stage.replaceChildren();
      const [y0, y1] = range;
      const list = S.images.filter((e) => e.y >= y0 && e.y <= y1).sort((a, b) => a.y - b.y || a.m - b.m || a.d - b.d);
      const by = d3.group(list, (e) => e.y);
      const years = y1 - y0 + 1;
      const colW = (W - 40) / years;
      // the tiles per row of a year column: the choice that gives the biggest tiles within the height
      const maxN = Math.max(1, ...[...by.values()].map((v) => v.length));
      const HMAX = 600;
      let per = 1, tile = 0;
      for (let k = 1; k <= 12; k++) { const tk = Math.min(colW / k, (HMAX - 40) / Math.ceil(maxN / k)); if (tk > tile) { tile = tk; per = k; } }
      const maxRows = Math.ceil(maxN / per);
      const H = Math.max(260, maxRows * tile + 40);
      const base = H - 26;
      const pos = [];
      for (const [y, arr] of by) arr.forEach((e, i) => pos.push({ e, x: 20 + (y - y0) * colW + (i % per) * tile, y: base - (Math.floor(i / per) + 1) * tile }));
      const z = zoomCanvas(stage, {
        width: W, height: H, maxZoom: 60,
        draw: (ctx, t) => {
          const s = tile * 0.92;
          const [vx0, vy0] = t.invert([0, 0]), [vx1, vy1] = t.invert([W, H]);
          for (const p of pos) {
            if (p.x + s < vx0 || p.x > vx1 || p.y + s < vy0 || p.y > vy1) continue;
            const im = t.k * s > 2.5 ? img(p.e.path, z.redraw) : null;
            if (im && im.ok) {
              // crop the image to a square
              const m = Math.min(im.naturalWidth, im.naturalHeight);
              ctx.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, p.x, p.y, s, s);
            } else { ctx.fillStyle = kindColor(p.e.item.kind); ctx.fillRect(p.x, p.y, s, s); }
          }
          ctx.fillStyle = css('--ink-3');
          ctx.font = `${11 / t.k}px system-ui`;
          ctx.textAlign = 'center';
          const step = years > 60 ? 10 : years > 25 ? 5 : 1;
          for (let y = y0; y <= y1; y++) if (y % step === 0) ctx.fillText(y, 20 + (y - y0 + 0.5) * colW, base + 16 / t.k);
          ctx.strokeStyle = css('--axis'); ctx.lineWidth = 1 / t.k;
          ctx.beginPath(); ctx.moveTo(20, base + 2 / t.k); ctx.lineTo(20 + years * colW, base + 2 / t.k); ctx.stroke();
        },
        hit: (x, y) => pos.find((p) => x >= p.x && x <= p.x + tile && y >= p.y && y <= p.y + tile),
        tip: (ev, p) => showTip(ev, `${fmtDate(p.e.item.date)} · ${p.e.item.src.folder}`, [{ value: '', label: p.e.what.slice(0, 140) }]),
        click: (p) => lightbox(p.e),
      });
      $('.progress', ctl).textContent = `${fmt(list.length)} images`;
    };
    btns(ctl, 'Years', [['1945-1997', '1945–1997'], ['1980-1995', '1980–1995'], ['1840-2026', 'All']], '1945-1997', (v) => { range = v.split('-').map(Number); build(); });
    ctl.insertAdjacentHTML('beforeend', '<span class="progress"></span>');
    build();
    note(ctl.parentElement, 'Scroll or pinch to zoom, drag to pan, click an image to open it. A coloured square is an image that is too small to draw at this zoom (its colour is the kind of source).');
  });

// 2. Image plot
sketch('image-plot', 'Image plot: the pictures by date and by brightness or colour',
  '<a href="https://manovich.net/content/old/03-articles/66-article-2011/66-article-2011.pdf" target="_blank" rel="noopener">Lev Manovich, "Media Visualization"</a> and ImagePlot: images placed by their own visual features, like the 4,535 covers of <i>Time</i>.',
  'seeing the change from black-and-white press scans to colour photos, and finding the odd one out.',
  ({ ctl, stage }) => {
    const W = stage.clientWidth || 1300, H = 520;
    let yKey = 'bright';
    const list = S.images.filter((e) => e.y >= 1945 && e.y <= 2026);
    const prog = document.createElement('span');
    prog.className = 'progress';
    let z;
    const x = d3.scaleLinear([1945, 2027], [30, W - 20]);
    const yScale = { bright: d3.scaleLinear([0, 1], [H - 30, 10]), sat: d3.scaleLinear([0, 0.6], [H - 30, 10]), hue: d3.scaleLinear([0, 360], [H - 30, 10]) };
    const sz = 22;
    const pos = (e) => [x(e.y + (e.m ? (e.m - 1) / 12 : 0.5) + ((hash(e.path) % 100) / 100 - 0.5) * 0.4) - sz / 2, yScale[yKey](e.stats ? e.stats[yKey] : 0) - sz / 2];
    const draw = (ctx, t) => {
      ctx.strokeStyle = css('--grid'); ctx.lineWidth = 1 / t.k;
      ctx.fillStyle = css('--ink-3'); ctx.font = `${11 / t.k}px system-ui`;
      for (let y = 1950; y <= 2020; y += 10) { ctx.beginPath(); ctx.moveTo(x(y), 10); ctx.lineTo(x(y), H - 30); ctx.stroke(); ctx.fillText(y, x(y) - 12 / t.k, H - 14); }
      const lab = { bright: ['dark', 'bright'], sat: ['grey', 'colourful'], hue: ['red', 'red (hue 360°)'] }[yKey];
      ctx.fillText(lab[1], 2, 20); ctx.fillText(lab[0], 2, H - 34);
      for (const e of list) {
        if (!e.stats) continue;
        const [px, py] = pos(e);
        const im = img(e.path, z.redraw);
        if (!im.ok) continue;
        const r = Math.min(sz / im.naturalWidth, sz / im.naturalHeight);
        ctx.drawImage(im, px, py, im.naturalWidth * r, im.naturalHeight * r);
      }
    };
    btns(ctl, 'Height', [['bright', 'Brightness'], ['sat', 'Colourfulness'], ['hue', 'Hue']], 'bright', (v) => { yKey = v; z.redraw(); });
    ctl.appendChild(prog);
    z = zoomCanvas(stage, {
      width: W, height: H, draw, maxZoom: 20,
      hit: (hx, hy) => list.find((e) => { if (!e.stats) return false; const [px, py] = pos(e); return hx >= px && hx <= px + sz && hy >= py && hy <= py + sz; }),
      tip: (ev, e) => showTip(ev, `${fmtDate(e.item.date)} · ${e.item.src.folder}`, [{ value: '', label: e.what.slice(0, 140) }]),
      click: lightbox,
    });
    // measure each thumbnail (on this machine, once, then kept in localStorage)
    const key = 'kwc-lab-imgstats-v1';
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    const cv = document.createElement('canvas'); cv.width = cv.height = 24;
    const g = cv.getContext('2d', { willReadFrequently: true });
    let done = 0;
    const measure = async () => {
      for (const e of list) {
        if (saved[e.path]) { e.stats = saved[e.path]; done++; continue; }
        await new Promise((res) => { const im = img(e.path, () => {}); if (im.ok) res(); else { im.onload = () => { im.ok = true; res(); }; im.onerror = res; } });
        const im = IMG.get(e.path);
        if (!im.ok) { done++; continue; }
        g.drawImage(im, 0, 0, 24, 24);
        const px = g.getImageData(0, 0, 24, 24).data;
        let L = 0, Sa = 0, hx = 0, hy = 0;
        for (let i = 0; i < px.length; i += 4) {
          const c = d3.hsl(d3.rgb(px[i], px[i + 1], px[i + 2]));
          L += c.l || 0; Sa += (c.s || 0) * (1 - Math.abs(2 * (c.l || 0) - 1));
          if (c.s > 0.15 && !isNaN(c.h)) { hx += Math.cos((c.h * Math.PI) / 180) * c.s; hy += Math.sin((c.h * Math.PI) / 180) * c.s; }
        }
        const n = px.length / 4;
        e.stats = saved[e.path] = { bright: L / n, sat: Sa / n, hue: ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360 };
        if (++done % 40 === 0) { prog.textContent = `measuring the images: ${done} of ${list.length}`; z.redraw(); }
      }
      localStorage.setItem(key, JSON.stringify(saved));
      prog.textContent = `${fmt(list.length)} images, 1945–2026`;
      z.redraw();
    };
    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); measure(); } }).observe(stage);
    prog.textContent = 'scroll here to measure the images';
    note(ctl.parentElement, 'Each image is measured on its thumbnail (mean brightness, mean colourfulness, main hue). Zoom and click as in sketch 1.');
  });
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

// 3. Calendar
sketch('calendar', 'Calendar of the clearance years: each day a square',
  '<a href="https://observablehq.com/@d3/calendar/2" target="_blank" rel="noopener">Mike Bostock\'s D3 calendar view</a>, the layout of the GitHub contribution chart.',
  'seeing the bursts of records day by day: the announcement of 14 Jan 1987, the phases of the clearance, the week of the model (red box).',
  ({ ctl, stage }) => {
    let unit = 'facts';
    const build = () => {
      stage.replaceChildren();
      const items = S.idx.items.filter((it) => it.date.d && it.date.m && it.dateFrom !== 'folder' && it.date.y >= 1985 && it.date.y <= 1993);
      const byDay = d3.group(items, (it) => `${it.date.y}-${it.date.m}-${it.date.d}`);
      const val = (arr) => (unit === 'facts' ? d3.sum(arr, (it) => it.facts.length) : arr.length);
      const max = d3.max([...byDay.values()], val) || 1;
      const color = d3.scaleSequentialSqrt([0, max], d3.interpolateRgb(dark ? '#16324f' : '#cce3fd', dark ? '#9dc8f7' : '#0e3d7e'));
      const cell = Math.max(9, Math.min(20, ((stage.clientWidth || 1300) - 60) / 54));
      const yearH = cell * 7 + 22;
      const svg = d3.select(stage).append('svg').attr('class', 'lab').attr('width', cell * 54 + 60).attr('height', yearH * 9 + 10);
      for (let y = 1985; y <= 1993; y++) {
        const g = svg.append('g').attr('transform', `translate(44, ${(y - 1985) * yearH + 16})`);
        g.append('text').attr('x', -8).attr('y', cell * 3.5).attr('text-anchor', 'end').style('font-weight', 600).text(y);
        const start = new Date(Date.UTC(y, 0, 1));
        const days = d3.utcDays(start, new Date(Date.UTC(y + 1, 0, 1)));
        const wk = (d) => d3.utcMonday.count(d3.utcYear(d), d);
        const dow = (d) => (d.getUTCDay() + 6) % 7; // Monday at the top
        g.selectAll('rect').data(days).join('rect').attr('class', 'day')
          .attr('x', (d) => wk(d) * cell).attr('y', (d) => dow(d) * cell).attr('width', cell).attr('height', cell)
          .attr('fill', (d) => { const a = byDay.get(`${y}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`); return a ? color(val(a)) : css('--surface-2'); })
          .on('pointermove', (ev, d) => {
            const a = byDay.get(`${y}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`) || [];
            showTip(ev, d3.utcFormat('%a %-d %b %Y')(d), a.length ? a.slice(0, 8).map((it) => ({ value: `${it.facts.length}`, label: `${it.title.slice(0, 70)} (${it.src.folder})` })) : [{ value: '', label: 'no dated record' }]);
          })
          .on('pointerleave', hideTip)
          .on('click', (ev, d) => { const a = byDay.get(`${y}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`); if (a) window.open(itemUrl(a[0]), '_blank'); });
        // month labels
        for (let m = 0; m < 12; m++) g.append('text').attr('x', wk(new Date(Date.UTC(y, m, 1))) * cell).attr('y', -4).text(y === 1985 ? MON[m] : '').attr('fill', css('--ink-3'));
        if (y === 1986) {
          const a = new Date(Date.UTC(1986, 11, 15)), b = new Date(Date.UTC(1986, 11, 21));
          g.append('rect').attr('class', 'week86').attr('x', wk(a) * cell - 1).attr('y', dow(a) * cell - 1).attr('width', cell + 2).attr('height', (dow(b) - dow(a) + 1) * cell + 2);
        }
      }
      $('.progress', ctl).textContent = `${fmt(items.length)} records with an exact day, 1985–1993`;
    };
    btns(ctl, 'Shade by', [['facts', 'Facts'], ['items', 'Records']], 'facts', (v) => { unit = v; build(); });
    ctl.insertAdjacentHTML('beforeend', '<span class="progress"></span>');
    build();
    note(ctl.parentElement, 'Weeks run left to right, Monday at the top. Hover a day for its records; click to open the first one. The red box is Mon 15 – Sun 21 Dec 1986, the week of the model.');
  });

// 4. Streamgraph
sketch('stream', 'Streamgraph: the rise and fall of topics',
  '<a href="https://flowingdata.com/2008/02/25/ebb-and-flow-of-box-office-receipts-over-past-20-years/" target="_blank" rel="noopener">"The Ebb and Flow of Movies"</a> (Amanda Cox and others, <i>New York Times</i>, 2008), after Lee Byron\'s streamgraph.',
  'the story of what the sources talk about over the decades. It opens on the four vices (gangs, drugs, gambling, prostitution) beside the police; "A mix" shows sovereignty, the clearance and the compensation.',
  ({ ctl, stage }) => {
    const W = stage.clientWidth || 1300, H = 420;
    const SETS = {
      vice: ['Gangs & triads', 'Drugs', 'Gambling', 'Prostitution & sex trade', 'Police & crime'],
      mixed: ['Sovereignty & China', 'Police & crime', 'Drugs', 'Dentists & doctors', 'Water', 'Fire', 'Clearance & demolition', 'Compensation & rehousing'],
    };
    let ALL = SETS.vice, chosen = ALL.slice(), mode = 'record', share = false;
    const legend = document.createElement('div');
    legend.className = 'lab-legend';
    const build = () => {
      stage.replaceChildren();
      const y0 = 1945, y1 = 2000;
      const years = d3.range(y0, y1 + 1);
      const totals = new Map(years.map((y) => [y, 0]));
      const counts = new Map(ALL.map((t) => [t, new Map(years.map((y) => [y, 0]))]));
      for (const f of S.idx.facts) {
        const ys = mode === 'record' ? (f.item.date.y ? [f.item.date.y] : []) : f.about;
        for (const y of ys) {
          if (y < y0 || y > y1) continue;
          totals.set(y, totals.get(y) + 1);
          for (const t of f.topics) if (counts.has(t)) counts.get(t).set(y, counts.get(t).get(y) + 1);
        }
      }
      // a 3-year moving average smooths the single busy years
      const sm = (m, y) => d3.mean([y - 1, y, y + 1].filter((v) => v >= y0 && v <= y1), (v) => (share ? (totals.get(v) ? m.get(v) / totals.get(v) : 0) : m.get(v)));
      const data = years.map((y) => Object.fromEntries([['year', y], ...chosen.map((t) => [t, sm(counts.get(t), y)])]));
      const stack = d3.stack().keys(chosen).offset(d3.stackOffsetWiggle).order(d3.stackOrderInsideOut)(data);
      const x = d3.scaleLinear([y0, y1], [10, W - 10]);
      const y = d3.scaleLinear([d3.min(stack, (l) => d3.min(l, (d) => d[0])), d3.max(stack, (l) => d3.max(l, (d) => d[1]))], [H - 30, 10]);
      const area = d3.area().x((d) => x(d.data.year)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveBasis);
      const svg = d3.select(stage).append('svg').attr('class', 'lab').attr('width', W).attr('height', H);
      const color = (t) => CAT[ALL.indexOf(t)];
      const layers = svg.selectAll('path.layer').data(stack).join('path').attr('class', 'layer').attr('d', area).attr('fill', (d) => color(d.key))
        .on('pointermove', (ev, d) => {
          layers.classed('dim', (o) => o !== d);
          const yr = Math.round(x.invert(d3.pointer(ev)[0]));
          const raw = counts.get(d.key).get(yr) || 0;
          showTip(ev, `${d.key} · ${yr}`, [{ color: color(d.key), value: fmt(raw), label: `facts (of ${fmt(totals.get(yr) || 0)} that year)` }]);
        })
        .on('pointerleave', () => { layers.classed('dim', false); hideTip(); })
        .on('click', (ev, d) => window.open(`index.html#/timeline?topic=${encodeURIComponent(d.key)}&w=1945-2000${mode === 'about' ? '&mode=about' : ''}`, '_blank'));
      // direct labels at the widest point of each layer
      for (const l of stack) {
        let best = null;
        for (const d of l) { const h = y(d[0]) - y(d[1]); if (!best || h > best.h) best = { d, h }; }
        if (best && best.h > 16) svg.append('text').attr('class', 'lbl').attr('x', x(best.d.data.year)).attr('y', (y(best.d[0]) + y(best.d[1])) / 2 + 4).attr('text-anchor', 'middle').text(l.key);
      }
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0, ${H - 26})`).call(d3.axisBottom(x).tickFormat(d3.format('d')).ticks(12));
      legend.innerHTML = ALL.map((t) => `<span data-t="${esc(t)}" class="${chosen.includes(t) ? '' : 'off'}"><i style="background:${color(t)}"></i>${esc(t)}</span>`).join('');
    };
    btns(ctl, 'Topics', [['vice', 'The vices'], ['mixed', 'A mix']], 'vice', (v) => { ALL = SETS[v]; chosen = ALL.slice(); build(); });
    btns(ctl, 'Date', [['record', 'When the record was made'], ['about', 'Years the facts name']], 'record', (v) => { mode = v; build(); });
    btns(ctl, 'Height', [['count', 'Facts'], ['share', 'Share of the year']], 'count', (v) => { share = v === 'share'; build(); });
    ctl.appendChild(legend);
    legend.addEventListener('click', (ev) => { const s = ev.target.closest('span[data-t]'); if (!s) return; const t = s.dataset.t; chosen = chosen.includes(t) ? chosen.filter((x) => x !== t) : ALL.filter((x) => chosen.includes(x) || x === t); if (chosen.length) build(); });
    build();
    note(ctl.parentElement, 'Chosen topics, 1945–2000, smoothed over three years. Click a name in the legend to hide or show it; click a stream to open that topic in the Timeline. "Share of the year" removes the effect of the busy years.');
  });

// 5. Beeswarm
sketch('beeswarm', 'Beeswarm: every record as a dot in time',
  '<a href="https://flowingdata.com/charttype/beeswarm" target="_blank" rel="noopener">The beeswarm</a> (FlowingData) and the <a href="https://observablehq.com/@ilyabo/bellingcat-civilian-harm-in-ukraine-beeswarm-timeline" target="_blank" rel="noopener">beeswarm timeline</a> of Bellingcat\'s civilian-harm data (Ilya Boyandin).',
  'seeing each record on its own: big dots are items with many facts; the colour is the kind of source.',
  ({ ctl, stage }) => {
    const W = stage.clientWidth || 1300;
    let range = [1945, 1997];
    const build = () => {
      stage.replaceChildren();
      const [y0, y1] = range;
      const items = S.idx.items.filter((it) => it.date.y >= y0 && it.date.y <= y1 && it.dateFrom !== 'folder');
      const t = (it) => it.date.y + (it.date.m ? (it.date.m - 1 + (it.date.d ? (it.date.d - 1) / 31 : 0.5)) / 12 : 0.5);
      const x = d3.scaleLinear([y0, y1 + 1], [20, W - 20]);
      const r = (it) => 1.8 + Math.sqrt(it.facts.length) * 0.9;
      const nodes = items.map((it) => ({ it, x: x(t(it)), y: 0, r: r(it), tx: x(t(it)) }));
      const sim = d3.forceSimulation(nodes).force('x', d3.forceX((d) => d.tx).strength(1)).force('y', d3.forceY(0).strength(0.04)).force('c', d3.forceCollide((d) => d.r + 0.6)).stop();
      for (let i = 0; i < 220; i++) sim.tick();
      const ext = d3.extent(nodes, (d) => d.y);
      const H = Math.max(200, ext[1] - ext[0] + 60);
      const svg = d3.select(stage).append('svg').attr('class', 'lab').attr('width', W).attr('height', H);
      const g = svg.append('g').attr('transform', `translate(0, ${-ext[0] + 20})`);
      g.selectAll('circle').data(nodes).join('circle').attr('class', 'bee').attr('cx', (d) => d.x).attr('cy', (d) => d.y).attr('r', (d) => d.r).attr('fill', (d) => kindColor(d.it.kind))
        .on('pointermove', (ev, d) => showTip(ev, `${fmtDate(d.it.date)} · ${d.it.src.folder}`, [{ color: kindColor(d.it.kind), value: fmt(d.it.facts.length), label: 'facts' }, { value: '', label: d.it.title.slice(0, 120) }]))
        .on('pointerleave', hideTip)
        .on('click', (ev, d) => window.open(itemUrl(d.it), '_blank'));
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0, ${H - 22})`).call(d3.axisBottom(x).tickFormat(d3.format('d')).ticks(14));
      $('.progress', ctl).textContent = `${fmt(items.length)} dated records`;
    };
    btns(ctl, 'Years', [['1945-1997', '1945–1997'], ['1984-1994', '1984–1994'], ['1840-1945', '1840–1945'], ['1993-2026', '1993–2026']], '1945-1997', (v) => { range = v.split('-').map(Number); build(); });
    ctl.insertAdjacentHTML('beforeend', `<span class="progress"></span><span class="lab-legend">${KINDS.map((k) => `<span><i style="background:${kindColor(k)}"></i>${KIND_LABEL[k]}</span>`).join('')}</span>`);
    build();
    note(ctl.parentElement, 'Hover a dot for the record; click it to open the item. The dots are pushed apart so that none hides another; their place along the axis is their date.');
  });

// 6. Fact field
sketch('fact-field', 'Fact field: each of the 16,794 facts is one square',
  'Unit charts and "collections as piles": <a href="https://uclab.fh-potsdam.de/projects/coins" target="_blank" rel="noopener">Coins</a> (Gortana, von Tenspolde, Guhlmann, Dörk) and the <a href="https://giorgialupi.com/philosophy" target="_blank" rel="noopener">data humanism</a> of Giorgia Lupi: show every single item, not only the sums.',
  'feeling the true size and shape of the data set: which sources hold the most, and where a word lives (type in the box).',
  ({ ctl, stage }) => {
    const W = stage.clientWidth || 1300;
    let group = 'source', q = '';
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Light up the facts with a word (water, 牙醫, fire…)';
    let z, cells = [], H = 600;
    const build = () => {
      stage.replaceChildren();
      const keyOf = group === 'source' ? (f) => f.item.src.id : group === 'topic' ? (f) => f.topics[0] || '(no topic)' : (f) => (f.item.date.y ? `${Math.floor(f.item.date.y / 10) * 10}s` : 'undated');
      const groups = d3.groups(S.idx.facts, keyOf).sort((a, b) => (group === 'decade' ? a[0].localeCompare(b[0]) : b[1].length - a[1].length));
      const sq = 4, gap = 1, cols = 30, bw = cols * (sq + gap), pad = 14, lh = 16;
      const ncol = Math.max(1, Math.floor((W + pad) / (bw + pad)));
      const colY = new Array(ncol).fill(0);
      cells = [];
      const labels = [];
      for (const [key, facts] of groups) {
        const c = colY.indexOf(Math.min(...colY));
        const x0 = c * (bw + pad), y0 = colY[c] + lh;
        const name = group === 'source' ? key.split('/')[1] + (key.startsWith('secondary') ? ' (sec.)' : '') : key;
        labels.push({ x: x0, y: y0 - 4, text: fitText(`${fmt(facts.length)} · ${name}`, bw - 4) });
        facts.sort((a, b) => KINDS.indexOf(a.item.kind) - KINDS.indexOf(b.item.kind));
        facts.forEach((f, i) => cells.push({ f, x: x0 + (i % cols) * (sq + gap), y: y0 + Math.floor(i / cols) * (sq + gap) }));
        colY[c] = y0 + Math.ceil(facts.length / cols) * (sq + gap) + 10;
      }
      H = Math.max(...colY) + 10;
      const lc = q.toLowerCase();
      const match = (f) => !lc || (f.plain + ' ' + f.quote).toLowerCase().includes(lc);
      let n = 0;
      for (const c of cells) { c.on = match(c.f); if (c.on) n++; }
      z = zoomCanvas(stage, {
        width: W, height: H, maxZoom: 12,
        draw: (ctx, t) => {
          for (const c of cells) {
            ctx.fillStyle = kindColor(c.f.item.kind);
            ctx.globalAlpha = c.on ? 1 : 0.12;
            ctx.fillRect(c.x, c.y, sq, sq);
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = css('--ink-2');
          ctx.font = `${10.5 / Math.max(1, t.k * 0.6)}px system-ui`;
          for (const l of labels) ctx.fillText(l.text, l.x, l.y);
        },
        hit: (x, y) => cells.find((c) => x >= c.x && x <= c.x + sq + gap && y >= c.y && y <= c.y + sq + gap),
        tip: (ev, c) => showTip(ev, `${KIND_LABEL[c.f.item.kind]} · ${fmtDate(c.f.item.date)} · ${c.f.item.src.folder}`, [{ value: '', label: c.f.plain.slice(0, 220) }]),
        click: (c) => window.open(itemUrl(c.f.item, c.f.n), '_blank'),
      });
      $('.progress', ctl).textContent = q ? `${fmt(n)} facts have “${q}”` : `${fmt(cells.length)} facts`;
    };
    btns(ctl, 'Piles by', [['source', 'Source'], ['decade', 'Decade of the record'], ['topic', 'First topic']], 'source', (v) => { group = v; build(); });
    ctl.appendChild(input);
    ctl.insertAdjacentHTML('beforeend', `<span class="progress"></span><span class="lab-legend">${KINDS.map((k) => `<span><i style="background:${kindColor(k)}"></i>${KIND_LABEL[k]}</span>`).join('')}</span>`);
    input.addEventListener('input', debounce(() => { q = input.value.trim(); build(); }, 250));
    build();
    note(ctl.parentElement, 'Hover a square to read its fact; click to open it in the viewer. Zoom in to read the pile names.');
  });
// cut a label to a width (at the base size of the canvas labels)
const FIT = document.createElement('canvas').getContext('2d');
function fitText(t, w) {
  FIT.font = '10.5px system-ui';
  if (FIT.measureText(t).width <= w) return t;
  while (t.length > 4 && FIT.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// 7. Topic matrix
sketch('matrix', 'Matrix: which topics go together',
  '<a href="https://bost.ocks.org/mike/miserables/" target="_blank" rel="noopener">"Les Misérables Co-occurrence"</a> (Mike Bostock): an adjacency matrix that you can reorder.',
  'finding the pairs that the sources tie together more (red) or less (blue) than chance: for example drugs and police, or water and fire.',
  ({ ctl, stage }) => {
    let order = 'cluster';
    const build = () => {
      stage.replaceChildren();
      const names = TOPICS.map((t) => t.name);
      const n = S.idx.facts.length;
      const cnt = new Map(names.map((t) => [t, 0]));
      const pair = new Map();
      for (const f of S.idx.facts) {
        for (const t of f.topics) cnt.set(t, cnt.get(t) + 1);
        for (let i = 0; i < f.topics.length; i++) for (let j = i + 1; j < f.topics.length; j++) {
          const k = [f.topics[i], f.topics[j]].sort().join('|');
          pair.set(k, (pair.get(k) || 0) + 1);
        }
      }
      const both = (a, b) => (a === b ? cnt.get(a) : pair.get([a, b].sort().join('|')) || 0);
      const lift = (a, b) => { const e = (cnt.get(a) * cnt.get(b)) / n; return e ? both(a, b) / e : 0; };
      let ord = names.slice();
      if (order === 'count') ord.sort((a, b) => cnt.get(b) - cnt.get(a));
      if (order === 'abc') ord.sort();
      if (order === 'cluster') {
        // greedy chain: start with the biggest topic, then add the topic with the most lift to the last one
        ord = [names.reduce((a, b) => (cnt.get(a) > cnt.get(b) ? a : b))];
        const left = new Set(names.filter((t) => t !== ord[0]));
        while (left.size) { const last = ord[ord.length - 1]; let best = null; for (const t of left) if (!best || lift(last, t) > lift(last, best)) best = t; ord.push(best); left.delete(best); }
      }
      const cs = 17, L = 170;
      const svg = d3.select(stage).append('svg').attr('class', 'lab').attr('width', L + cs * ord.length + 20).attr('height', L + cs * ord.length + 10);
      const g = svg.append('g').attr('transform', `translate(${L}, ${L})`);
      const col = (v) => {
        const lv = Math.max(-2, Math.min(2, Math.log2(v || 1e-3)));
        const mid = dark ? '#383838' : '#efefef';
        return lv >= 0 ? d3.interpolateRgb(mid, CAT[7])(lv / 2) : d3.interpolateRgb(mid, CAT[0])(-lv / 2);
      };
      ord.forEach((a, i) => {
        g.append('text').attr('x', -6).attr('y', i * cs + cs - 5).attr('text-anchor', 'end').text(a);
        g.append('text').attr('transform', `translate(${i * cs + cs - 5}, -6) rotate(-60)`).text(a);
        ord.forEach((b, j) => {
          if (a === b) { g.append('rect').attr('x', j * cs).attr('y', i * cs).attr('width', cs - 1).attr('height', cs - 1).attr('fill', css('--ink-3')); return; }
          const v = lift(a, b), c = both(a, b);
          g.append('rect').attr('class', 'cellm').attr('x', j * cs).attr('y', i * cs).attr('width', cs - 1).attr('height', cs - 1).attr('fill', c ? col(v) : css('--surface-2'))
            .on('pointermove', (ev) => showTip(ev, `${a} × ${b}`, [{ value: fmt(c), label: 'facts with both' }, { value: v.toFixed(1) + '×', label: 'what chance would give' }]))
            .on('pointerleave', hideTip);
        });
      });
    };
    btns(ctl, 'Order', [['cluster', 'By kinship'], ['count', 'By size'], ['abc', 'A–Z']], 'cluster', (v) => { order = v; build(); });
    ctl.insertAdjacentHTML('beforeend', `<span class="lab-legend"><span><i style="background:${CAT[0]}"></i>less often together than chance</span><span><i style="background:${dark ? '#383838' : '#efefef'}"></i>as chance</span><span><i style="background:${CAT[7]}"></i>more often (up to 4×)</span></span>`);
    build();
    note(ctl.parentElement, 'Each cell compares the facts that have both topics with the count that chance would give. "By kinship" puts related topics side by side, so the red blocks show the clusters.');
  });

// 8. Map
sketch('map', 'Map: the places that the facts name',
  '<a href="https://litlab.stanford.edu/projects/emotions-london" target="_blank" rel="noopener">"The Emotions of London"</a> (Stanford Literary Lab, 2016): the places named in 738 novels, plotted on the map of the city.',
  'seeing where in and round the City the sources look: which lanes, roads and buildings they name, and how often. Click a place to read its facts.',
  async ({ ctl, stage }) => {
    const [plan, ctx] = await Promise.all([fetch('/data/plan.json').then((r) => r.json()), fetch('/data/context.json').then((r) => r.json())]);
    const W = Math.min(stage.clientWidth || 1300, 1400) - 360, H = 640;
    const wrap = document.createElement('div');
    wrap.className = 'mapwrap';
    const left = document.createElement('div');
    const side = document.createElement('div');
    side.className = 'mapside';
    side.innerHTML = '<p class="muted">Click a circle to read the facts that name the place.</p>';
    wrap.append(left, side);
    stage.appendChild(wrap);
    // the frame: plan cells (x 0..W, z 0..D) -> scene (origin at the centre of the plan box)
    const cx = plan.W / 2, cz = plan.D / 2;
    const view = 260;
    const sx = d3.scaleLinear([-view, view], [0, W]);
    const sz = d3.scaleLinear([-view * (H / W), view * (H / W)], [0, H]);
    const svg = d3.select(left).append('svg').attr('class', 'lab').attr('width', W).attr('height', H).style('background', css('--surface-2')).style('border-radius', '6px').style('overflow', 'hidden');
    const root = svg.append('g');
    svg.call(d3.zoom().scaleExtent([1, 8]).on('zoom', (e) => root.attr('transform', e.transform)));
    // buildings and roads round the City
    const line = d3.line().x((p) => sx(p[0])).y((p) => sz(p[1]));
    for (const b of ctx.buildings || []) if (b.ring) root.append('path').attr('class', 'bldg').attr('d', line(b.ring) + 'Z');
    for (const r of ctx.roads || []) if (r.line) root.append('path').attr('class', 'road').attr('d', line(r.line)).attr('stroke-width', Math.max(1, (sx(r.width || 6) - sx(0))));
    // the City: its cells as an image
    const cv = document.createElement('canvas');
    cv.width = plan.W; cv.height = plan.D;
    const g2 = cv.getContext('2d');
    const colors = { 0: null, 1: dark ? '#5a5a5a' : '#ffffff', 2: dark ? '#4a4a4a' : '#f3efe6', 3: dark ? '#666' : '#d8d2c4' };
    // two characters for each cell, as decodePlan in src/layout.js: 0 outside, 1 lane, 2 open yard, 3 road, 4+ plot
    const ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
    plan.rows.forEach((row, z) => {
      for (let x = 0; x < plan.W; x++) {
        const c = ALPH.indexOf(row[2 * x]) * 64 + ALPH.indexOf(row[2 * x + 1]);
        const col = c in colors ? colors[c] : (dark ? '#2b2b2b' : '#8d8a84');
        if (col) { g2.fillStyle = col; g2.fillRect(x, z, 1, 1); }
      }
    });
    root.append('image').attr('href', cv.toDataURL()).attr('x', sx(-cx)).attr('y', sz(-cz)).attr('width', sx(plan.W - cx) - sx(-cx)).attr('height', sz(plan.D - cz) - sz(-cz)).style('image-rendering', 'pixelated');
    // the places: the named lanes of the plan, the named places of the plan, and the roads and buildings round it
    const places = [];
    for (const [label, [x, z]] of Object.entries(plan.streets)) {
      const zh = label.match(/[㐀-鿿]+/)[0];
      places.push({ en: label.replace(zh, '').trim().replace(/\bSt\b/, 'Street').replace(/\bRd\b/, 'Road'), zh, x: x - cx, z: z - cz });
    }
    const seen = new Set(places.map((p) => p.zh));
    const byName = new Map();
    for (const r of ctx.roads || []) {
      if (!r.nameZh || !r.line) continue;
      for (const p of r.line) {
        const d = Math.hypot(p[0], p[1]);
        if (d > view * 0.95) continue;
        const cur = byName.get(r.nameZh);
        if (!cur || d < cur.d) byName.set(r.nameZh, { en: r.name, zh: r.nameZh, x: p[0], z: p[1], d });
      }
    }
    for (const b of ctx.buildings || []) {
      if (!b.nameZh || !b.ring) continue;
      const c = d3.polygonCentroid(b.ring);
      const d = Math.hypot(c[0], c[1]);
      if (d < view * 0.95 && !byName.has(b.nameZh)) byName.set(b.nameZh, { en: b.name, zh: b.nameZh, x: c[0], z: c[1], d });
    }
    for (const p of byName.values()) if (!seen.has(p.zh)) places.push(p);
    // count the facts that name each place (its Chinese, or its English name)
    for (const p of places) {
      const en = (p.en || '').toLowerCase();
      p.facts = S.idx.facts.filter((f) => (p.zh.length >= 2 && (f.plain.includes(p.zh) || f.quote.includes(p.zh))) || (en.length > 6 && f.plain.toLowerCase().includes(en)));
    }
    const shown = places.filter((p) => p.facts.length).sort((a, b) => b.facts.length - a.facts.length);
    const r = d3.scaleSqrt([0, d3.max(shown, (p) => p.facts.length) || 1], [0, 28]);
    const pins = root.selectAll('circle.pin').data(shown).join('circle').attr('class', 'pin').attr('cx', (p) => sx(p.x)).attr('cy', (p) => sz(p.z)).attr('r', (p) => Math.max(3, r(p.facts.length)));
    root.selectAll('text.pinlbl').data(shown.slice(0, 26)).join('text').attr('class', 'pinlbl').attr('x', (p) => sx(p.x) + Math.max(3, r(p.facts.length)) + 3).attr('y', (p) => sz(p.z) + 4).text((p) => `${titleCase(p.en)} ${p.zh} · ${p.facts.length}`);
    pins.on('pointermove', (ev, p) => showTip(ev, `${titleCase(p.en)} ${p.zh}`, [{ value: fmt(p.facts.length), label: 'facts name it' }]))
      .on('pointerleave', hideTip)
      .on('click', (ev, p) => {
        side.innerHTML = `<h3>${esc(titleCase(p.en))} ${esc(p.zh)}</h3><p class="muted">${fmt(p.facts.length)} facts, oldest record first. <a href="index.html#/facts?q=${encodeURIComponent(p.zh)}" target="_blank">Open in the viewer →</a></p><ol>${p.facts.slice().sort((a, b) => (a.item.date.y || 9999) - (b.item.date.y || 9999)).slice(0, 80).map((f) => `<li><b>${esc(fmtDate(f.item.date))}</b> ${esc(f.plain.slice(0, 220))} <a href="${itemUrl(f.item, f.n)}" target="_blank">→</a></li>`).join('')}</ol>`;
      });
    ctl.insertAdjacentHTML('beforeend', `<span class="progress">${shown.length} places with facts, of ${places.length} named on the plan and in the 1986 surroundings</span>`);
    note(ctl.parentElement, 'The City is the street plan of the repo (lanes white, plots grey); round it are the 1986 roads and buildings of <code>data/context.json</code>. A circle is a place; its size is the count of facts that name it, in English or in Chinese. Scroll to zoom, drag to pan.');
  });
function titleCase(s) { return (s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()); }

// ---------- run ----------
load().then(async () => {
  for (const [k, s] of SKETCHES.entries()) {
    const f = frame(k, s);
    try { await s.build(f); } catch (e) { console.error(e); f.stage.innerHTML = `<p class="empty">This sketch failed: ${esc(e.message)}</p>`; }
  }
}).catch((e) => { console.error(e); $('#loading-status').textContent = 'Could not load: ' + e.message; });
