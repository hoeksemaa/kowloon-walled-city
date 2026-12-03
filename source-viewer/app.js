// The source viewer: a local tool to explore the SOURCE.md files of primary-sources/ and secondary-sources/.
// Views: Overview, Timeline, Facts, Random, Matrix, Sources (with each folder and item), Names, Images, Help.
// The filters live in the URL (#/<view>?topic=Water&kind=primary...), so the Back button and links work,
// and the same filters apply on every tab.

import { buildIndex, KINDS } from './parse.js';
import { tagTopics, TOPICS } from './topics.js';
import { buildNames, NAME_TYPES } from './names.js';
import { renderMd, inline, esc } from './md.js';
import { yearHistogram, hbars, heatmap, matrix, fmt, hideTip, showTip } from './charts.js';

const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const S = { idx: null, names: [], cache: null, codrPages: new Map(), byBase: new Map(), chrono: [], itemByKey: new Map(), memo: {} };
const KIND_LABEL = { primary: 'Primary', retrospective: 'Retrospective', secondary: 'Secondary', depiction: 'Depiction' };
const KIND_HELP = {
  primary: 'a record made at the time, or first-hand testimony',
  retrospective: 'first-hand testimony given years later',
  secondary: 'histories, essays, later captions, reconstructions',
  depiction: 'films and other depictions (secondary tree)',
};
const CHECKS = ['all checked', 'sample checked', 'read', 'older notes', 'not read'];
const CHECK_HELP = {
  'all checked': 'a second checker checked every fact against the source',
  'sample checked': 'a checker checked a sample of the facts',
  read: 'read, with no second check',
  'older notes': 'notes from before the 2026-11 reading (checked as each file says)',
  'not read': 'catalogued, not read',
};
const LANGS = ['English/Latin', 'Chinese', 'Japanese', 'none'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW = 2026;

// ---------- colours (read from the CSS, so the dark mode works) ----------
function kindSeries() {
  const cs = getComputedStyle(document.documentElement);
  return KINDS.map((k) => ({ key: k, label: KIND_LABEL[k], color: cs.getPropertyValue(`--k-${k}`).trim() }));
}

// ---------- loading ----------
async function listFolders(tree) {
  try {
    const r = await fetch(`/${tree}-sources/`);
    const html = await r.text();
    const names = [...html.matchAll(/href="([^"?#/][^"]*?)\/"/g)].map((m) => decodeURIComponent(m[1]));
    if (names.length) return names;
  } catch { /* fall through */ }
  if (S.cache) {
    const re = new RegExp(`^${tree}-sources/([^/]+)/SOURCE\\.md$`);
    const names = Object.keys(S.cache.files).map((p) => (p.match(re) || [])[1]).filter(Boolean);
    if (names.length) return names;
  }
  const md = await (await fetch(`/${tree}-sources/README.md`)).text();
  return [...new Set([...md.matchAll(/\]\(([^)/]+)\/SOURCE\.md\)/g)].map((m) => m[1]))];
}

async function load() {
  const status = $('#loading-status');
  try {
    const r = await fetch('cache/files.json');
    if (r.ok) S.cache = await r.json();
  } catch { /* no cache */ }
  if (S.cache) {
    S.cache.thumbSet = new Set(S.cache.thumbs || []);
    for (const p of Object.keys(S.cache.files)) {
      const base = p.split('/').pop();
      if (!S.byBase.has(base)) S.byBase.set(base, []);
      S.byBase.get(base).push(p);
      const m = p.match(/^primary-sources\/city-of-darkness-revisited\/local\/final\/pages\/\d{3}_p(\d{3})\.png$/);
      if (m) S.codrPages.set(+m[1], p);
    }
  }
  const files = [];
  for (const tree of ['primary', 'secondary']) {
    const folders = await listFolders(tree);
    let done = 0;
    await Promise.all(folders.map(async (folder) => {
      const r = await fetch(`/${tree}-sources/${encodeURIComponent(folder)}/SOURCE.md`);
      if (r.ok) files.push({ tree, folder, md: await r.text() });
      status.textContent = `Reading ${tree} sources: ${++done} of ${folders.length}`;
    }));
  }
  files.sort((a, b) => (a.tree + a.folder).localeCompare(b.tree + b.folder));
  status.textContent = `Parsing ${files.length} SOURCE.md files…`;
  await new Promise((r) => setTimeout(r, 20));
  const t0 = performance.now();
  S.idx = buildIndex(files);
  tagTopics(S.idx.facts);
  S.names = buildNames(S.idx.facts);
  S.nameByZh = new Map(S.names.map((n) => [n.zh, n]));
  for (const f of S.idx.facts) {
    f.hay = (f.plain + ' ' + f.quote + ' ' + f.page + ' ' + f.item.title + ' ' + f.item.src.title + ' ' + f.item.src.folder).toLowerCase();
  }
  for (const it of S.idx.items) S.itemByKey.set(it.key, it);
  S.chrono = S.idx.items.filter((it) => it.date.y).sort((a, b) => dkey(a) - dkey(b) || a.key.localeCompare(b.key));
  S.chrono.forEach((it, i) => (it.chronoIndex = i));
  S.loadMs = Math.round(performance.now() - t0);
  $('#loading').remove();
  window.addEventListener('hashchange', render);
  window.addEventListener('resize', debounce(() => { if (['overview', 'timeline'].includes(R().view)) render(); }, 200));
  render();
}

// ---------- small helpers ----------
const dkey = (it) => (it.date.y || 9999) * 10000 + (it.date.m || 0) * 100 + (it.date.d || 0);
function fmtDate(d) {
  if (!d || !d.y) return 'undated';
  let s = d.d && d.m ? `${d.d} ${MON[d.m - 1]} ${d.y}` : d.m ? `${MON[d.m - 1]} ${d.y}` : `${d.y}`;
  if (d.y1) s += `–${d.y1}`;
  return s;
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
const plural = (n, w, ws = w + 's') => `${fmt(n)} ${n === 1 ? w : ws}`;
const itemHref = (it, fact) => `#/item/${it.src.tree}/${encodeURIComponent(it.src.folder)}/${encodeURIComponent(it.id)}` + (fact != null ? `?fact=${fact}` : '');
const srcHref = (src) => `#/source/${src.tree}/${encodeURIComponent(src.folder)}`;
const kindBadge = (k) => `<span class="badge k-${k}" title="${esc(KIND_HELP[k])}">${esc(KIND_LABEL[k])}</span>`;
const checkBadge = (c) => `<span class="badge chk chk-${c.replace(/\s/g, '-')}" title="${esc(CHECK_HELP[c] || '')}">${esc(c)}</span>`;

// ---------- the route and the filters ----------
function R() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { view: parts[0] || 'overview', args: parts.slice(1), p: new URLSearchParams(qs || '') };
}
const FILTER_KEYS = ['q', 'kind', 'topic', 'tmode', 'folder', 'check', 'lang', 'inf', 'name', 'y0', 'y1', 'a0', 'a1'];
function filtersOf(p) {
  const list = (k) => (p.get(k) ? p.get(k).split('|').filter(Boolean) : []);
  const num = (k) => (p.get(k) != null && p.get(k) !== '' && !isNaN(+p.get(k)) ? +p.get(k) : null);
  const F = { q: p.get('q') || '', kind: list('kind'), topic: list('topic'), tmode: p.get('tmode') === 'all' ? 'all' : '', folder: list('folder'), check: list('check'), lang: list('lang'), inf: p.get('inf') || '', name: p.get('name') || '', y0: num('y0'), y1: num('y1'), a0: num('a0'), a1: num('a1') };
  if (F.y0 != null && F.y1 == null) F.y1 = F.y0;
  if (F.a0 != null && F.a1 == null) F.a1 = F.a0;
  return F;
}
const hasFilters = (F) => !!(F.q || F.kind.length || F.topic.length || F.folder.length || F.check.length || F.lang.length || F.inf || F.name || F.y0 != null || F.a0 != null);
// a link to a view with the current filters, changed by `ch` (a key set to null or '' is removed)
function link(view, ch = {}, opts = {}) {
  const cur = R();
  const p = new URLSearchParams();
  const keep = opts.keepAll ? [...cur.p.keys()] : FILTER_KEYS;
  for (const k of keep) if (cur.p.get(k) != null && !opts.clear) p.set(k, cur.p.get(k));
  for (const [k, v] of Object.entries(ch)) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) p.delete(k);
    else p.set(k, Array.isArray(v) ? v.join('|') : String(v));
  }
  const qs = p.toString();
  return `#/${view}${qs ? '?' + qs : ''}`;
}
function go(view, ch, opts) { location.hash = link(view, ch, opts); }
function toggle(list, v) { return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]; }

// fact tests; `skip` leaves one dimension out (for the counts of the facets)
function makeQuery(F) {
  const terms = [];
  F.q.replace(/"([^"]+)"|(\S+)/g, (_, a, b) => { terms.push((a || b).toLowerCase()); });
  const nameSet = F.name && S.nameByZh.get(F.name) ? new Set(S.nameByZh.get(F.name).facts) : null;
  return { F, terms, nameSet };
}
function factOk(f, Q, skip) {
  const F = Q.F, it = f.item;
  if (skip !== 'kind' && F.kind.length && !F.kind.includes(it.kind)) return false;
  if (skip !== 'folder' && F.folder.length && !F.folder.includes(it.src.id)) return false;
  if (skip !== 'check' && F.check.length && !F.check.includes(it.check)) return false;
  if (skip !== 'lang' && F.lang.length && !F.lang.includes(f.lang || 'none')) return false;
  if (skip !== 'topic' && F.topic.length && !(F.tmode === 'all' ? F.topic.every((t) => f.topics.includes(t)) : F.topic.some((t) => f.topics.includes(t)))) return false;
  if (skip !== 'inf' && F.inf === 'only' && !f.inferred) return false;
  if (skip !== 'inf' && F.inf === 'hide' && f.inferred) return false;
  if (skip !== 'year' && F.y0 != null && !(it.date.y >= F.y0 && it.date.y <= F.y1)) return false;
  if (skip !== 'about' && F.a0 != null && !f.about.some((y) => y >= F.a0 && y <= F.a1)) return false;
  if (skip !== 'name' && F.name && !(Q.nameSet ? Q.nameSet.has(f) : f.hay.includes(F.name.toLowerCase()))) return false;
  if (skip !== 'q' && Q.terms.length && !Q.terms.every((t) => f.hay.includes(t))) return false;
  return true;
}
function filtered(F) {
  const key = JSON.stringify(F);
  if (S.memo.key === key) return S.memo.facts;
  const Q = makeQuery(F);
  const facts = S.idx.facts.filter((f) => factOk(f, Q));
  S.memo = { key, facts, Q };
  return facts;
}
const factLevel = (F) => !!(F.q || F.topic.length || F.lang.length || F.inf || F.name || F.a0 != null);
function itemOk(it, F) {
  if (F.kind.length && !F.kind.includes(it.kind)) return false;
  if (F.folder.length && !F.folder.includes(it.src.id)) return false;
  if (F.check.length && !F.check.includes(it.check)) return false;
  if (F.y0 != null && !(it.date.y >= F.y0 && it.date.y <= F.y1)) return false;
  return true;
}
// the items of the filters: with a fact filter, the items that have a matching fact
function itemsOf(F) {
  if (!factLevel(F)) return S.idx.items.filter((it) => itemOk(it, F));
  const set = new Set(filtered(F).map((f) => f.item));
  return S.idx.items.filter((it) => set.has(it));
}
function countBy(facts, fn) {
  const m = new Map();
  for (const f of facts) for (const k of [].concat(fn(f))) m.set(k, (m.get(k) || 0) + 1);
  return m;
}
function partsBy(facts, fn) {
  const m = new Map();
  for (const f of facts) for (const k of [].concat(fn(f))) {
    if (!m.has(k)) m.set(k, {});
    const o = m.get(k);
    o[f.item.kind] = (o[f.item.kind] || 0) + 1;
  }
  return m;
}

// ---------- the frame: header, filter bar ----------
const TABS = [
  ['overview', 'Overview'], ['timeline', 'Timeline'], ['facts', 'Facts'], ['random', 'Random'], ['matrix', 'Matrix'], ['sources', 'Sources'],
  ['names', 'Names'], ['images', 'Images'], ['help', 'Help'],
];
const FILTER_VIEWS = new Set(['overview', 'timeline', 'facts', 'random', 'matrix', 'names', 'images']);

function frame(r, F) {
  const tabView = r.view === 'source' || r.view === 'item' ? 'sources' : r.view;
  const nav = TABS.map(([v, label]) => `<a href="${link(v)}" class="tab${tabView === v ? ' on' : ''}">${label}</a>`).join('');
  $('#nav').innerHTML = nav;
  const q = $('#q');
  if (document.activeElement !== q) q.value = F.q;
  // chips of the active filters
  const chips = [];
  const chip = (label, ch) => chips.push(`<a class="chip" href="${link(r.view === 'source' || r.view === 'item' || r.view === 'sources' || r.view === 'help' ? 'facts' : r.view, ch)}" title="Remove this filter">${esc(label)} <b>×</b></a>`);
  for (const k of F.kind) chip(`Kind: ${KIND_LABEL[k]}`, { kind: F.kind.filter((x) => x !== k) });
  for (const t of F.topic) chip(`Topic: ${t}`, { topic: F.topic.filter((x) => x !== t), ...(F.topic.length <= 2 ? { tmode: null } : {}) });
  if (F.tmode === 'all' && F.topic.length > 1) chip('Facts with all these topics', { tmode: null });
  for (const s of F.folder) chip(`Source: ${s.split('/')[1]} (${s.split('/')[0]})`, { folder: F.folder.filter((x) => x !== s) });
  for (const c of F.check) chip(`Check: ${c}`, { check: F.check.filter((x) => x !== c) });
  for (const l of F.lang) chip(`Quote: ${l}`, { lang: F.lang.filter((x) => x !== l) });
  if (F.inf) chip(F.inf === 'only' ? 'Only INFERRED' : 'No INFERRED', { inf: null });
  if (F.name) { const n = S.nameByZh.get(F.name); chip(`Name: ${n ? n.en + ' ' : ''}${F.name}`, { name: null }); }
  if (F.y0 != null) chip(`Record date: ${F.y0}${F.y1 !== F.y0 ? '–' + F.y1 : ''}`, { y0: null, y1: null });
  if (F.a0 != null) chip(`Facts name: ${F.a0}${F.a1 !== F.a0 ? '–' + F.a1 : ''}`, { a0: null, a1: null });
  if (F.q) chip(`Search: “${F.q}”`, { q: null });
  const bar = $('#filterbar');
  if (FILTER_VIEWS.has(r.view) || hasFilters(F)) {
    const facts = filtered(F);
    const items = new Set(facts.map((f) => f.item));
    const srcs = new Set(facts.map((f) => f.item.src));
    const summary = hasFilters(F)
      ? `<span class="sum"><b>${fmt(facts.length)}</b> of ${fmt(S.idx.facts.length)} facts · ${plural(items.size, 'item')} · ${plural(srcs.size, 'source')}</span>`
      : `<span class="sum"><b>${fmt(S.idx.facts.length)}</b> facts · ${fmt(S.idx.items.length)} items · ${fmt(S.idx.sources.length)} sources · <span class="muted">click any bar, name or chip to filter; filters apply on every tab</span></span>`;
    bar.innerHTML = chips.join('') + (chips.length > 1 ? `<a class="chip clear" href="${link(FILTER_VIEWS.has(r.view) ? r.view : 'facts', {}, { clear: true })}">Clear all</a>` : '') + summary;
    bar.hidden = false;
  } else bar.hidden = true;
}

// ---------- render ----------
let lastView = '';
function render() {
  hideTip();
  const r = R();
  const F = filtersOf(r.p);
  frame(r, F);
  const view = VIEWS[r.view] || viewOverview;
  const sameView = lastView === r.view + r.args.join('/');
  const y = scrollY;
  app.replaceChildren();
  view(r, F);
  lastView = r.view + r.args.join('/');
  if (!sameView && !r.p.get('fact')) scrollTo(0, 0);
  else if (sameView) scrollTo(0, y);
}

function card(title, sub, cls = '') {
  const c = document.createElement('section');
  c.className = 'card ' + cls;
  c.innerHTML = `<header><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</header><div class="body"></div>`;
  return c;
}
function legend(series) {
  return `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>`;
}

// ---------- Overview ----------
function viewOverview(r, F) {
  const facts = filtered(F);
  const ks = kindSeries();
  const items = new Set(facts.map((f) => f.item));
  const srcs = new Set(facts.map((f) => f.item.src));
  const imgs = [...items].reduce((n, it) => n + it.files.filter((x) => x.kind === 'image' && x.where !== 'url').length, 0);
  const prim = facts.filter((f) => f.item.kind === 'primary' || f.item.kind === 'retrospective').length;
  const tiles = document.createElement('div');
  tiles.className = 'tiles';
  tiles.innerHTML = [
    [fmt(facts.length), 'facts', hasFilters(F) ? `of ${fmt(S.idx.facts.length)}` : 'in all'],
    [fmt(items.size), 'items', 'records, articles, photos, interviews…'],
    [fmt(srcs.size), 'sources', `SOURCE.md files with facts (of ${S.idx.sources.length})`],
    [facts.length ? Math.round((100 * prim) / facts.length) + '%' : '–', 'first-hand', 'primary or retrospective facts'],
    [fmt(facts.filter((f) => f.inferred).length), 'INFERRED', 'facts that hold a guess'],
    [fmt(imgs), 'images', 'scans and photos of these items'],
  ].map(([v, l, s]) => `<div class="tile"><div class="tv">${v}</div><div class="tl">${l}</div><div class="ts">${esc(s)}</div></div>`).join('');
  app.appendChild(tiles);

  const grid = document.createElement('div');
  grid.className = 'grid';
  app.appendChild(grid);

  // record years
  const early = facts.filter((f) => f.item.date.y && f.item.date.y < 1840).length;
  const c1 = card('When the records were made', `Facts by the year of their record, 1840–2026${early ? ` (${fmt(early)} more before 1840: see the Timeline)` : ''}. Click a year or drag across years to filter.`, 'wide');
  grid.appendChild(c1);
  const bins = new Map();
  for (const f of facts) {
    const y = f.item.date.y;
    if (!y) continue;
    if (!bins.has(y)) bins.set(y, {});
    const b = bins.get(y);
    b[f.item.kind] = (b[f.item.kind] || 0) + 1;
  }
  const body1 = $('.body', c1);
  body1.insertAdjacentHTML('beforebegin', legend(ks));
  requestAnimationFrame(() => yearHistogram(body1, { x0: 1840, x1: NOW, bins, series: ks, height: 200, selected: F.y0 != null ? [F.y0, F.y1] : null, onPick: (a, b) => go('overview', { y0: a, y1: b }) }));

  // kinds
  const all = S.idx.facts;
  const allKind = countBy(all, (f) => f.item.kind);
  const kindCount = countBy(facts, (f) => f.item.kind);
  const c2 = card('Kind of source', 'The tree and the class of the item.');
  grid.appendChild(c2);
  hbars($('.body', c2), KINDS.map((k) => ({ key: k, label: KIND_LABEL[k], title: KIND_HELP[k], value: kindCount.get(k) || 0, total: allKind.get(k) || 0, parts: { [k]: kindCount.get(k) || 0 } })),
    { series: ks, ghost: hasFilters(F), active: new Set(F.kind), onClick: (row) => go('overview', { kind: toggle(F.kind, row.key) }) });

  // check level
  const chkAll = countBy(all, (f) => f.item.check);
  const chk = partsBy(facts, (f) => f.item.check);
  const c3 = card('How well checked', 'From the Status line of each item.');
  grid.appendChild(c3);
  hbars($('.body', c3), CHECKS.filter((c) => chkAll.get(c)).map((c) => ({ key: c, label: c, title: CHECK_HELP[c], value: sum(chk.get(c)), total: chkAll.get(c) || 0, parts: chk.get(c) })),
    { series: ks, ghost: hasFilters(F), active: new Set(F.check), onClick: (row) => go('overview', { check: toggle(F.check, row.key) }) });

  // topics
  const tAll = countBy(all, (f) => f.topics);
  const tp = partsBy(facts, (f) => f.topics);
  const c4 = card('Topics', 'Keyword rules in English and Chinese (see Help). A fact can have many topics. Click to filter; click again to remove.', 'tall');
  grid.appendChild(c4);
  const trows = TOPICS.map((t) => ({ key: t.name, label: t.name, value: sum(tp.get(t.name)), total: tAll.get(t.name) || 0, parts: tp.get(t.name) })).sort((a, b) => b.value - a.value || b.total - a.total);
  hbars($('.body', c4), trows, { series: ks, ghost: hasFilters(F), active: new Set(F.topic), onClick: (row) => go('overview', { topic: toggle(F.topic, row.key) }) });

  // sources
  const sAll = countBy(all, (f) => f.item.src.id);
  const sp = partsBy(facts, (f) => f.item.src.id);
  const c5 = card('Sources with the most facts', `Top 20 of ${fmt(sp.size)}. <a href="${link('sources')}">All sources →</a>`, 'tall');
  grid.appendChild(c5);
  const srows = [...sp.entries()].map(([id, parts]) => ({ key: id, label: S.idx.byId.get(id).folder, sub: id.startsWith('secondary') ? '(secondary tree)' : '', title: S.idx.byId.get(id).title, value: sum(parts), total: sAll.get(id) || 0, parts }))
    .sort((a, b) => b.value - a.value).slice(0, 20);
  hbars($('.body', c5), srows, { wide: true, series: ks, ghost: hasFilters(F), active: new Set(F.folder), onClick: (row) => go('overview', { folder: toggle(F.folder, row.key) }) });

  // names
  const c6 = card('Names most often in these facts', `Streets, places, organizations, papers and people with an English (中文) pair. <a href="${link('names')}">All names →</a>`, 'tall');
  grid.appendChild(c6);
  const fset = new Set(facts);
  const nrows = S.names.map((n) => ({ n, v: hasFilters(F) ? n.facts.reduce((a, f) => a + (fset.has(f) ? 1 : 0), 0) : n.count })).filter((x) => x.v)
    .sort((a, b) => b.v - a.v).slice(0, 20).map(({ n, v }) => ({ key: n.zh, label: `${n.en} ${n.zh}`, sub: n.type === 'Other' ? '' : `· ${n.type}`, value: v, total: n.count }));
  hbars($('.body', c6), nrows, { wide: true, ghost: hasFilters(F), color: 'var(--series-1)', active: new Set([F.name]), onClick: (row) => go('overview', { name: F.name === row.key ? null : row.key }) });

  // language of the quote
  const lAll = countBy(all, (f) => f.lang || 'none');
  const lp = partsBy(facts, (f) => f.lang || 'none');
  const c7 = card('Language of the quote', 'From the script of the words in the source.');
  grid.appendChild(c7);
  hbars($('.body', c7), LANGS.filter((l) => lAll.get(l)).map((l) => ({ key: l, label: l === 'none' ? 'no quote' : l, value: sum(lp.get(l)), total: lAll.get(l) || 0, parts: lp.get(l) })),
    { series: ks, ghost: hasFilters(F), active: new Set(F.lang), onClick: (row) => go('overview', { lang: toggle(F.lang, row.key) }) });

  // inferred
  const c8 = card('Stated or INFERRED', 'A fact with INFERRED holds a guess of the reader.');
  grid.appendChild(c8);
  const ip = partsBy(facts, (f) => (f.inferred ? 'only' : 'hide'));
  const iAll = countBy(all, (f) => (f.inferred ? 'only' : 'hide'));
  hbars($('.body', c8), [
    { key: 'hide', label: 'Stated by the source', value: sum(ip.get('hide')), total: iAll.get('hide'), parts: ip.get('hide') },
    { key: 'only', label: 'INFERRED', value: sum(ip.get('only')), total: iAll.get('only'), parts: ip.get('only') }],
  { series: ks, ghost: hasFilters(F), active: new Set([F.inf]), onClick: (row) => go('overview', { inf: F.inf === row.key ? null : row.key }) });

  // years the facts name
  const c9 = card('Years the facts talk about', 'Years and dates named in the fact text (not the date of the record). 1840–2026. Click or drag to filter.', 'wide');
  grid.appendChild(c9);
  const ab = new Map();
  for (const f of facts) for (const y of f.about) {
    if (!ab.has(y)) ab.set(y, {});
    const b = ab.get(y);
    b[f.item.kind] = (b[f.item.kind] || 0) + 1;
  }
  const body9 = $('.body', c9);
  body9.insertAdjacentHTML('beforebegin', legend(ks));
  requestAnimationFrame(() => yearHistogram(body9, { x0: 1840, x1: NOW, bins: ab, series: ks, height: 180, unit: 'facts name this year', selected: F.a0 != null ? [F.a0, F.a1] : null, onPick: (a, b) => go('overview', { a0: a, a1: b }) }));
}
const sum = (o) => (o ? Object.values(o).reduce((a, b) => a + b, 0) : 0);

// ---------- Timeline ----------
const WINDOWS = [
  ['all', 'All years', null],
  ['1840-1945', 'Fort and colony, 1840–1945', [1840, 1945]],
  ['1945-1980', 'Post-war, 1945–1980', [1945, 1980]],
  ['1980-1995', 'Peak and clearance, 1980–1995', [1980, 1995]],
  ['1986-1987', 'The week and after, 1986–87', [1986, 1987]],
  ['1993-2026', 'Afterwards, 1993–2026', [1993, 2026]],
];
function viewTimeline(r, F) {
  const mode = r.p.get('mode') === 'about' ? 'about' : 'record';
  const unit = r.p.get('unit') === 'items' && mode === 'record' ? 'items' : 'facts';
  const norm = ['row', 'all'].includes(r.p.get('norm')) ? r.p.get('norm') : 'col';
  const scale = r.p.get('scale') === 'log' ? 'log' : 'linear';
  const facts = filtered({ ...F, ...(mode === 'record' ? { y0: null, y1: null } : { a0: null, a1: null }) });
  const ks = kindSeries();
  // the years of the data
  const yearsOf = mode === 'record' ? (f) => (f.item.date.y ? [f.item.date.y] : []) : (f) => f.about;
  let minY = NOW, maxY = 1600;
  for (const f of S.idx.facts) for (const y of yearsOf(f)) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
  let w = r.p.get('w') || '1980-1995';
  let win = (WINDOWS.find((x) => x[0] === w) || [])[2];
  if (w === 'all') win = [minY, NOW];
  if (!win) { const m = w.match(/^(\d{4})-(\d{4})$/); win = m ? [+m[1], +m[2]] : [1980, 1995]; }
  const [x0, x1] = win;

  const ctl = document.createElement('div');
  ctl.className = 'controls';
  const seg = (label, key, val, opts) => `<div class="seg" role="group" aria-label="${label}"><span class="seg-label">${label}</span>${opts.map(([v, t, title]) => `<a href="${link('timeline', { [key]: v }, { keepAll: true })}" class="${val === v ? 'on' : ''}" title="${esc(title || '')}">${t}</a>`).join('')}</div>`;
  ctl.innerHTML = seg('Date', 'mode', mode, [['record', 'When the record was made', 'The date of the item (Date of the record)'], ['about', 'Years the facts name', 'Years and dates written in the fact text']]) +
    (mode === 'record' ? seg('Count', 'unit', unit, [['facts', 'Facts'], ['items', 'Items']]) : '') +
    seg('Scale', 'scale', scale, [['linear', 'Linear'], ['log', 'Log', 'Shows the small years beside the big ones']]) +
    seg('Years', 'w', WINDOWS.some((x) => x[0] === w) ? w : '', WINDOWS.map(([k, t]) => [k, t]));
  app.appendChild(ctl);

  const c1 = card(mode === 'record' ? `${unit === 'items' ? 'Items' : 'Facts'} by the year of the record` : 'Facts by the years they name',
    `${x0}–${x1}. Click a year, or drag across years, to filter every tab to them. ${mode === 'record' ? '' : 'A fact that names three years counts in each.'}${scale === 'log' ? ' Log scale: the parts of a bar share its height in proportion to their counts.' : ''}`, 'wide');
  app.appendChild(c1);
  const bins = new Map();
  if (unit === 'items') {
    for (const it of new Set(facts.map((f) => f.item))) add(bins, it.date.y, it.kind);
    if (!factLevel(F)) for (const it of S.idx.items) if (!it.facts.length && itemOk(it, { ...F, y0: null })) add(bins, it.date.y, it.kind);
  } else for (const f of facts) for (const y of yearsOf(f)) add(bins, y, f.item.kind);
  const body1 = $('.body', c1);
  body1.insertAdjacentHTML('beforebegin', legend(ks));
  const sel = mode === 'record' ? (F.y0 != null ? [F.y0, F.y1] : null) : (F.a0 != null ? [F.a0, F.a1] : null);
  requestAnimationFrame(() => yearHistogram(body1, {
    x0, x1, bins, series: ks, height: 260, log: scale === 'log', unit: unit === 'items' ? 'items' : 'facts', selected: sel,
    onPick: (a, b) => go('timeline', mode === 'record' ? { y0: a, y1: b } : { a0: a, a1: b }, { keepAll: true }),
  }));
  const zoom = document.createElement('p');
  zoom.className = 'hint';
  if (sel) zoom.innerHTML = `Selected: ${sel[0]}${sel[1] !== sel[0] ? '–' + sel[1] : ''}. <a href="${link('timeline', { w: `${Math.max(minY, sel[0] - 1)}-${Math.min(NOW, sel[1] + 1)}` }, { keepAll: true })}">Zoom to it</a> · <a href="${link('timeline', mode === 'record' ? { y0: null, y1: null } : { a0: null, a1: null }, { keepAll: true })}">Clear the years</a>`;
  else zoom.textContent = 'Tip: pick a period above, then drag across the bars to filter to some years.';
  body1.after(zoom);

  // topics over time
  const span = x1 - x0 + 1;
  const step = span <= 60 ? 1 : span <= 200 ? 5 : 10;
  const cols = [];
  for (let y = x0 - (x0 % step === 0 ? 0 : x0 % step); y <= x1; y += step) cols.push({ key: y, label: step === 1 ? String(y) : `${y}s`.replace(/(\d{3})5s$/, '$15'), y0: y, y1: y + step - 1 });
  const colOf = (y) => Math.floor((y - cols[0].y0) / step);
  const tmap = new Map(TOPICS.map((t) => [t.name, new Array(cols.length).fill(0)]));
  const inWin = (y) => y >= x0 && y <= x1;
  const colTotals = new Array(cols.length).fill(0);
  for (const f of facts) {
    const ys = yearsOf(f).filter(inWin);
    if (!ys.length) continue;
    const cs = new Set(ys.map(colOf));
    for (const c of cs) colTotals[c]++;
    for (const t of f.topics) for (const c of cs) tmap.get(t)[c]++;
  }
  const trows = TOPICS.map((t) => ({ key: t.name, label: t.name, n: tmap.get(t.name).reduce((a, b) => a + b, 0) })).filter((t) => t.n).sort((a, b) => b.n - a.n);
  const NORM_HELP = {
    col: 'Shade = the share of the facts of that year that have the topic, darkest at the top share of each row. So a busy year does not hide the rest: you see when each topic was talked about most, in proportion.',
    row: 'Shade = the count, darkest at the busiest year of each row.',
    all: 'Shade = the count, on one scale for all rows: you see the volume.',
  };
  const c2 = card('Topics over time', `Each row is a topic. ${NORM_HELP[norm]} Click a cell to filter to the topic and the years.`, 'wide');
  c2.querySelector('header').insertAdjacentHTML('beforeend', `<div class="seg small">${[['col', 'Share of each year'], ['row', 'Count, peak of each topic'], ['all', 'Count, one scale']].map(([v, t]) => `<a href="${link('timeline', { norm: v }, { keepAll: true })}" class="${norm === v ? 'on' : ''}">${t}</a>`).join('')}</div>`);
  app.appendChild(c2);
  requestAnimationFrame(() => heatmap($('.body', c2), trows, cols, (k, j) => tmap.get(k)[j], {
    norm, colTotals, unit: 'facts', onClick: (row, col) => go('timeline', { topic: [row.key], ...(mode === 'record' ? { y0: col.y0, y1: Math.min(col.y1, x1) } : { a0: col.y0, a1: Math.min(col.y1, x1) }) }, { keepAll: true }),
  }));

  // the chronicle
  if (mode === 'record') chronicle(F, x0, x1);
  else aboutList(F, x0, x1);
}
function add(bins, y, k) {
  if (!y) return;
  if (!bins.has(y)) bins.set(y, {});
  const b = bins.get(y);
  b[k] = (b[k] || 0) + 1;
}

function chronicle(F, x0, x1) {
  const y0 = F.y0 ?? x0, y1 = F.y1 ?? x1;
  const items = itemsOf({ ...F, y0, y1 }).filter((it) => it.date.y).sort((a, b) => dkey(a) - dkey(b));
  const fl = factLevel(F) ? new Set(filtered({ ...F, y0, y1 })) : null;
  const c = card(`Chronicle, ${y0}${y1 !== y0 ? '–' + y1 : ''}`, `${plural(items.length, 'item')} in date order: each record, article, photo and interview. Click one to read its facts.`, 'wide');
  app.appendChild(c);
  const body = $('.body', c);
  let shown = 0;
  let lastY = null, lastM = null;
  const more = document.createElement('button');
  more.className = 'more';
  const page = () => {
    const html = [];
    for (const it of items.slice(shown, shown + 150)) {
      if (it.date.y !== lastY) { html.push(`<h3 class="chron-year">${it.date.y}</h3>`); lastY = it.date.y; lastM = null; }
      if (it.date.m && it.date.m !== lastM) { html.push(`<h4 class="chron-month">${MON[it.date.m - 1]} ${it.date.y}</h4>`); lastM = it.date.m; }
      const n = fl ? it.facts.filter((f) => fl.has(f)).length : it.facts.length;
      html.push(`<a class="chron" href="${itemHref(it)}"><span class="cd">${esc(fmtDate(it.date))}</span>${kindBadge(it.kind)}<span class="ct">${esc(it.title)}</span><span class="cs">${esc(it.src.folder)}</span><span class="cn">${n ? plural(n, 'fact') : 'no facts'}${it.files.some((x) => x.kind === 'image' && x.where !== 'url') ? ' · images' : ''}</span></a>`);
    }
    body.insertAdjacentHTML('beforeend', html.join(''));
    shown += 150;
    more.textContent = `Show more (${fmt(items.length - shown)} left)`;
    if (shown >= items.length) more.remove(); else body.after(more);
  };
  more.onclick = page;
  page();
  if (!items.length) body.innerHTML = '<p class="empty">No dated items match the filters in these years.</p>';
}

function aboutList(F, x0, x1) {
  const a0 = F.a0 ?? x0, a1 = F.a1 ?? x1;
  const facts = filtered({ ...F, a0, a1 });
  const rows = [];
  for (const f of facts) { const y = f.about.find((v) => v >= a0 && v <= a1); if (y) rows.push([y, f]); }
  rows.sort((a, b) => a[0] - b[0] || dkey(a[1].item) - dkey(b[1].item));
  const c = card(`Facts that name ${a0}${a1 !== a0 ? '–' + a1 : ''}`, `${plural(rows.length, 'fact')}, by the first year they name in this range.`, 'wide');
  app.appendChild(c);
  factList($('.body', c), rows.map((x) => x[1]), F, { groupBy: (f) => rows.find((x) => x[1] === f)?.[0], yearOf: new Map(rows.map(([y, f]) => [f, y])) });
}

// ---------- Facts ----------
function viewFacts(r, F) {
  const sort = r.p.get('sort') || 'date';
  const Q = makeQuery(F);
  const facts = filtered(F);
  const wrap = document.createElement('div');
  wrap.className = 'facts-layout';
  app.appendChild(wrap);
  const side = document.createElement('aside');
  side.className = 'facets';
  wrap.appendChild(side);
  const main = document.createElement('div');
  main.className = 'facts-main';
  wrap.appendChild(main);

  const facet = (title, dim, keys, labelOf, fn, sel, helpOf, multi = true) => {
    const counts = new Map();
    for (const f of S.idx.facts) if (factOk(f, Q, dim)) for (const k of [].concat(fn(f))) counts.set(k, (counts.get(k) || 0) + 1);
    const ks = keys || [...counts.keys()].sort((a, b) => sel.includes(b) - sel.includes(a) || counts.get(b) - counts.get(a));
    const rows = ks.filter((k) => counts.get(k) || sel.includes(k)).map((k) => {
      const on = sel.includes(k);
      const next = multi ? toggle(sel, k) : on ? [] : [k];
      return `<a class="facet-row${on ? ' on' : ''}" href="${link('facts', { [dimKey(dim)]: next }, { keepAll: true })}" title="${esc(helpOf ? helpOf(k) : '')}"><span class="box">${on ? '✓' : ''}</span><span class="fl">${labelOf(k)}</span><span class="fc">${fmt(counts.get(k) || 0)}</span></a>`;
    });
    return `<details class="facet" ${sel.length || (['kind', 'topic'].includes(dim) && innerWidth > 900) ? 'open' : ''}><summary>${title}${sel.length ? ` <span class="facet-n">${sel.length}</span>` : ''}</summary><div class="facet-list${rows.length > 14 ? ' scroll' : ''}">${rows.join('') || '<p class="empty">none</p>'}</div></details>`;
  };
  side.innerHTML = [
    facet('Kind of source', 'kind', KINDS, (k) => `<span class="dot k-${k}"></span>${KIND_LABEL[k]}`, (f) => f.item.kind, F.kind, (k) => KIND_HELP[k]),
    facet('Topic', 'topic', null, (k) => esc(k), (f) => f.topics, F.topic),
    facet('Source', 'folder', null, (k) => `${esc(k.split('/')[1])}${k.startsWith('secondary') ? ' <i>(sec.)</i>' : ''}`, (f) => f.item.src.id, F.folder, (k) => S.idx.byId.get(k)?.title || ''),
    facet('How well checked', 'check', CHECKS, (k) => esc(k), (f) => f.item.check, F.check, (k) => CHECK_HELP[k]),
    facet('Language of the quote', 'lang', LANGS, (k) => (k === 'none' ? 'no quote' : esc(k)), (f) => f.lang || 'none', F.lang),
    facet('Stated or INFERRED', 'inf', ['hide', 'only'], (k) => (k === 'only' ? 'INFERRED' : 'Stated'), (f) => (f.inferred ? 'only' : 'hide'), F.inf ? [F.inf] : [], null, false),
    `<details class="facet" ${innerWidth > 900 || F.y0 != null || F.a0 != null ? 'open' : ''}><summary>Years</summary><form class="years" id="years">
      <label>Record made <input name="y0" type="number" min="1500" max="2026" placeholder="from" value="${F.y0 ?? ''}"> – <input name="y1" type="number" min="1500" max="2026" placeholder="to" value="${F.y1 ?? ''}"></label>
      <label>Facts name <input name="a0" type="number" min="1600" max="2026" placeholder="from" value="${F.a0 ?? ''}"> – <input name="a1" type="number" min="1600" max="2026" placeholder="to" value="${F.a1 ?? ''}"></label>
      <button type="submit">Apply</button></form></details>`,
  ].join('');
  $('#years', side).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const v = (k) => (fd.get(k) === '' ? null : +fd.get(k));
    let y0 = v('y0'), y1 = v('y1'), a0 = v('a0'), a1 = v('a1');
    if (y0 == null && y1 != null) y0 = 1500;
    if (a0 == null && a1 != null) a0 = 1600;
    go('facts', { y0, y1: y0 != null ? y1 ?? NOW : null, a0, a1: a0 != null ? a1 ?? NOW : null }, { keepAll: true });
  });

  const head = document.createElement('div');
  head.className = 'facts-head';
  const sorts = [['date', 'Oldest record first'], ['-date', 'Newest record first'], ['source', 'By source'], ['random', 'Shuffle']];
  head.innerHTML = `<h2>${plural(facts.length, 'fact')}</h2><label>Sort <select id="sort">${sorts.map(([v, t]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  main.appendChild(head);
  $('#sort', head).onchange = (ev) => go('facts', { sort: ev.target.value }, { keepAll: true });
  let list = facts.slice();
  if (sort === 'date' || sort === '-date') list.sort((a, b) => dkey(a.item) - dkey(b.item) || a.item.key.localeCompare(b.item.key) || a.n - b.n);
  if (sort === '-date') list.reverse();
  if (sort === 'source') list.sort((a, b) => a.item.src.id.localeCompare(b.item.src.id) || dkey(a.item) - dkey(b.item) || a.n - b.n);
  if (sort === 'random') shuffle(list, +(r.p.get('seed') || 1));
  const body = document.createElement('div');
  main.appendChild(body);
  factList(body, list, F);
}
const dimKey = (dim) => ({ inf: 'inf' }[dim] || dim);
function shuffle(a, seed) {
  let s = seed * 9301 + 49297;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
}

// highlight the search words in escaped text
function hl(text, F) {
  let t = esc(text);
  const terms = [];
  F.q.replace(/"([^"]+)"|(\S+)/g, (_, a, b) => { terms.push(a || b); });
  if (F.name) { terms.push(F.name); const n = S.nameByZh.get(F.name); if (n) terms.push(...n.variants); }
  for (const term of terms.filter((x) => x.length > 1).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    t = t.replace(re, (m) => `\u0001${m}\u0002`);
  }
  t = t.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
  t = t.replace(/\bINFERRED\b/g, '<mark class="inf">INFERRED</mark>');
  t = t.replace(/(https?:\/\/[^\s<]+[^\s<.,;:)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return t;
}

function factCard(f, F, opts = {}) {
  const it = f.item;
  const topics = f.topics.map((t) => `<a class="tchip${F.topic.includes(t) ? ' on' : ''}" href="${link(opts.view || 'facts', { topic: toggle(F.topic, t) })}" title="Matched: ${esc((f.topicHits[t] || []).join(', '))}">${esc(t)}</a>`).join('');
  const extra = Object.entries(f.extra || {}).map(([k, v]) => `<div class="extra"><b>${esc(k)}:</b> ${inline(v, { tree: it.src.tree, folder: it.src.folder })}</div>`).join('');
  return `<article class="fact" data-k="${esc(it.key)}">
    <div class="fact-meta">${kindBadge(it.kind)}<span class="date" title="${esc(it.dateRaw || '')}">${esc(fmtDate(it.date))}</span>
      <a class="fact-item" href="${itemHref(it, f.n)}">${esc(it.title)}</a><a class="fact-src" href="${srcHref(it.src)}" title="${esc(it.src.title)}">${esc(it.src.folder)}</a></div>
    <p class="fact-text">${hl(f.plain, F)}</p>
    ${f.quote ? `<blockquote class="fact-quote">${hl(f.quote, F)}</blockquote>` : ''}${extra}
    <div class="fact-foot">${f.page ? `<span class="page" title="Where in the source">📍 ${esc(f.page)}</span>` : ''}${pageScanButtons(f)}${opts.year ? `<span class="aboutyear">names ${opts.year}</span>` : ''}<span class="tchips">${topics}</span></div>
  </article>`;
}

function factList(body, list, F, opts = {}) {
  let shown = 0;
  const more = document.createElement('button');
  more.className = 'more';
  let lastGroup = null;
  const page = () => {
    const html = [];
    for (const f of list.slice(shown, shown + 60)) {
      if (opts.yearOf) { const g = opts.yearOf.get(f); if (g !== lastGroup) { html.push(`<h3 class="chron-year">${g}</h3>`); lastGroup = g; } }
      html.push(factCard(f, F, { year: opts.yearOf?.get(f) }));
    }
    body.insertAdjacentHTML('beforeend', html.join(''));
    shown += 60;
    more.textContent = `Show more (${fmt(list.length - shown)} left)`;
    if (shown >= list.length) { more.remove(); io.disconnect(); } else body.after(more);
  };
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) page(); }, { rootMargin: '600px' });
  more.onclick = page;
  page();
  if (shown < list.length) io.observe(more);
  if (!list.length) body.innerHTML = '<p class="empty">No facts match. Remove a filter above.</p>';
}

// ---------- files and images ----------
function filePaths(it, file) {
  if (!file.name) return [];
  const t = it.src.tree, fo = it.src.folder;
  const c = file.where === 'git' ? [`${t}-sources/${fo}/${file.name}`, `${t}-sources/${fo}/local/${file.name}`] : [`${t}-sources/${fo}/local/${file.name}`, `${t}-sources/${fo}/${file.name}`];
  c.push(`primary-sources/${fo}/local/${file.name}`, `primary-sources/${fo}/${file.name}`, `secondary-sources/${fo}/local/${file.name}`, `secondary-sources/${fo}/${file.name}`);
  return [...new Set(c)];
}
// the path of a file on this machine, or null (with no cache, the first guess)
function filePath(it, file) {
  const c = filePaths(it, file);
  if (!S.cache) return c[0] || null;
  const hit = c.find((p) => S.cache.files[p] != null);
  if (hit) return hit;
  const same = S.byBase.get(file.name);
  return same && same.length === 1 ? same[0] : null;
}
const thumbOf = (p) => (S.cache && S.cache.thumbSet.has(p) ? `cache/thumbs/${p.split('/').map(encodeURIComponent).join('/')}.jpg` : null);
const urlOf = (p) => '/' + p.split('/').map(encodeURIComponent).join('/');

// the book City of Darkness Revisited: a link from a page number to the page scan
function codrPagePath(n) {
  if (S.codrPages.has(n)) return S.codrPages.get(n);
  if (S.cache) return null;
  const seq = n <= 209 ? n + 7 : n + 13;
  return `primary-sources/city-of-darkness-revisited/local/final/pages/${String(seq).padStart(3, '0')}_p${String(n).padStart(3, '0')}.png`;
}
function pagesOf(f) {
  if (f.item.src.folder !== 'city-of-darkness-revisited' || !f.page) return [];
  const out = new Set();
  for (const m of f.page.matchAll(/(\d{1,3})(?:\s*[–-]\s*(\d{1,3}))?/g)) {
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || a > 356) continue;
    for (let n = a; n <= Math.min(b, a + 3, 356); n++) out.add(n);
  }
  return [...out].slice(0, 4);
}
function pageScanButtons(f) {
  return pagesOf(f).map((n) => (codrPagePath(n) ? `<button class="scan" data-page="${n}" title="Open the scan of page ${n}">scan p${n}</button>` : '')).join('');
}

// ---------- lightbox ----------
const LB = { list: [], i: 0 };
function openLightbox(list, i) {
  LB.list = list; LB.i = i;
  $('#lightbox').hidden = false;
  document.body.classList.add('noscroll');
  showLightbox();
}
function closeLightbox() { $('#lightbox').hidden = true; document.body.classList.remove('noscroll'); }
function showLightbox() {
  const e = LB.list[LB.i];
  if (!e) return;
  const lb = $('#lightbox');
  const big = e.path && !/\.tiff?$/i.test(e.path) ? urlOf(e.path) : e.thumb;
  const it = e.item;
  const facts = it ? it.facts : [];
  lb.querySelector('.lb-inner').innerHTML = `
    <div class="lb-img">${big ? `<img src="${big}" alt="${esc(e.caption || '')}" title="Click to zoom to full size; click again to fit">` : '<p class="empty">Not on this machine.</p>'}</div>
    <div class="lb-side">
      <div class="lb-count">${LB.i + 1} of ${LB.list.length} <span class="muted">· ← → to move, Esc to close</span></div>
      <h3>${esc(e.title || '')}</h3>
      ${e.caption ? `<p>${esc(e.caption)}</p>` : ''}
      ${it ? `<p>${kindBadge(it.kind)} <span class="date">${esc(fmtDate(it.date))}</span> · <a href="${itemHref(it)}">Open the item</a> · <a href="${srcHref(it.src)}">${esc(it.src.folder)}</a></p>` : ''}
      ${e.path ? `<p class="muted small"><a href="${urlOf(e.path)}" target="_blank">Open the full file</a> · ${esc(e.path)}</p>` : ''}
      ${e.url ? `<p class="muted small"><a href="${esc(e.url)}" target="_blank" rel="noopener">Host's page</a></p>` : ''}
      ${e.facts?.length || facts.length ? `<h4>Facts</h4><ol class="lb-facts">${(e.facts || facts).map((f) => `<li>${hl(f.plain, { q: '', name: '' })}${f.page ? ` <span class="muted">(${esc(f.page)})</span>` : ''}</li>`).join('')}</ol>` : ''}
    </div>`;
}
document.addEventListener('keydown', (ev) => {
  if (!$('#lightbox').hidden) {
    if (ev.key === 'Escape') closeLightbox();
    if (ev.key === 'ArrowRight' && LB.i < LB.list.length - 1) { LB.i++; showLightbox(); }
    if (ev.key === 'ArrowLeft' && LB.i > 0) { LB.i--; showLightbox(); }
    return;
  }
  if (ev.target.matches?.('input, select, textarea')) return;
  if (ev.key === '/') { ev.preventDefault(); $('#q').focus(); }
  if (ev.key === 'r' && !ev.metaKey && !ev.ctrlKey && R().view !== 'random') randomFact();
  const r = R();
  if (r.view === 'random' && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
    if (ev.key === ' ' || ev.key === 'ArrowRight' || ev.key === 'n') { ev.preventDefault(); randomFact(); }
    if (ev.key === 'ArrowLeft' && RND.trail.length > 1) history.back();
  }
  if (r.view === 'item') {
    if (ev.key === 'ArrowRight') $('#next-time')?.click();
    if (ev.key === 'ArrowLeft') $('#prev-time')?.click();
  }
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button.scan');
  if (b) {
    const n = +b.dataset.page;
    const art = b.closest('[data-k]');
    const it = art ? S.itemByKey.get(art.dataset.k) : null;
    const pages = it ? [...new Set(it.facts.flatMap(pagesOf))].sort((a, c) => a - c) : [n];
    const list = pages.map((p) => ({ path: codrPagePath(p), thumb: thumbOf(codrPagePath(p) || ''), title: `City of Darkness Revisited, page ${p}`, item: it, facts: it ? it.facts.filter((f) => pagesOf(f).includes(p)) : [] }));
    openLightbox(list, Math.max(0, pages.indexOf(n)));
  }
  if (ev.target.matches('.lb-img img')) {
    const box = ev.target.parentElement;
    const zoom = !box.classList.contains('zoom');
    // keep the clicked point under the pointer when zooming in
    const r = ev.target.getBoundingClientRect();
    const fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
    box.classList.toggle('zoom', zoom);
    if (zoom) { box.scrollLeft = fx * ev.target.scrollWidth - box.clientWidth / 2; box.scrollTop = fy * ev.target.scrollHeight - box.clientHeight / 2; }
    return;
  }
  if (ev.target.closest('.lb-close') || ev.target.id === 'lightbox' || ev.target.classList.contains('lb-img')) closeLightbox();
  if (ev.target.closest('.lb-prev') && LB.i > 0) { LB.i--; showLightbox(); }
  if (ev.target.closest('.lb-next') && LB.i < LB.list.length - 1) { LB.i++; showLightbox(); }
});

// a new random fact under the filters, on the Random view
function randomFact() {
  const F = filtersOf(R().p);
  const facts = filtered(F);
  if (!facts.length) return;
  const cur = R().view === 'random' ? factOf(R().args) : null;
  let f = facts[Math.floor(Math.random() * facts.length)];
  if (f === cur && facts.length > 1) f = facts[(facts.indexOf(f) + 1) % facts.length];
  RND.draw = f;
  location.hash = randomHref(f);
}

// ---------- Sources ----------
function viewSources(r) {
  const sort = r.p.get('sort') || 'facts';
  const tree = r.p.get('tree') || '';
  const q = (r.p.get('find') || '').toLowerCase();
  let rows = S.idx.sources.map((s) => {
    const its = s.items;
    const facts = s.allItems.reduce((n, it) => n + it.facts.length, 0);
    const imgs = s.allItems.reduce((n, it) => n + it.files.filter((x) => x.kind === 'image' && x.where !== 'url').length, 0);
    const checked = s.allItems.reduce((n, it) => n + (it.check === 'all checked' || it.check === 'sample checked' ? it.facts.length : 0), 0);
    const ys = its.map((it) => it.date.y).filter(Boolean);
    return { s, items: its.length, facts, imgs, checked, y0: ys.length ? Math.min(...ys) : s.date.y, y1: ys.length ? Math.max(...ys) : s.date.y1 || s.date.y };
  });
  if (tree) rows = rows.filter((x) => x.s.tree === tree);
  if (q) rows = rows.filter((x) => (x.s.title + ' ' + x.s.folder).toLowerCase().includes(q));
  const by = { facts: (a, b) => b.facts - a.facts, items: (a, b) => b.items - a.items, name: (a, b) => a.s.folder.localeCompare(b.s.folder), date: (a, b) => (a.y0 || 9999) - (b.y0 || 9999), images: (a, b) => b.imgs - a.imgs };
  rows.sort(by[sort] || by.facts);
  const head = document.createElement('div');
  head.className = 'controls';
  const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, t]) => `<a href="${link('sources', { [key]: v }, { keepAll: true })}" class="${val === v ? 'on' : ''}">${t}</a>`).join('')}</div>`;
  head.innerHTML = `<input id="find" type="search" placeholder="Find a source by name" value="${esc(r.p.get('find') || '')}">` +
    seg('tree', tree, [['', 'Both trees'], ['primary', 'primary-sources/'], ['secondary', 'secondary-sources/']]);
  app.appendChild(head);
  const find = $('#find', head);
  find.addEventListener('input', debounce(() => { history.replaceState(null, '', link('sources', { find: find.value }, { keepAll: true })); render(); $('#find').focus(); const v = $('#find'); v.setSelectionRange(v.value.length, v.value.length); }, 200));
  const th = (k, t) => `<th><a href="${link('sources', { sort: k }, { keepAll: true })}" class="${sort === k ? 'on' : ''}">${t}</a></th>`;
  const t = document.createElement('div');
  t.className = 'card wide';
  const maxF = Math.max(...rows.map((x) => x.facts), 1);
  t.innerHTML = `<header><h2>${plural(rows.length, 'source')}</h2><p class="sub">One row for each SOURCE.md. A source with primary and secondary parts has a folder in each tree (its twin). Click a source to read it.</p></header>
    <div class="tablewrap"><table class="list"><thead><tr>${th('name', 'Source')}<th>Tree</th>${th('date', 'Dates of the items')}${th('items', 'Items')}${th('facts', 'Facts')}<th title="The share of its facts whose item a checker checked (all or a sample) in the reading of 2026-11">Checked</th>${th('images', 'Images')}</tr></thead><tbody>
    ${rows.map((x) => `<tr><td><a href="${srcHref(x.s)}"><b>${esc(x.s.folder)}</b></a><div class="muted small">${esc(x.s.title)}</div></td>
      <td><span class="badge t-${x.s.tree}">${x.s.tree}</span></td>
      <td class="num">${x.y0 ? x.y0 + (x.y1 && x.y1 !== x.y0 ? '–' + x.y1 : '') : '–'}</td>
      <td class="num">${fmt(x.items)}</td>
      <td class="num"><span class="inbar" style="width:${(60 * x.facts) / maxF}px"></span>${fmt(x.facts)}</td>
      <td class="num">${x.facts ? Math.round((100 * x.checked) / x.facts) + '%' : '–'}</td>
      <td class="num">${fmt(x.imgs)}</td></tr>`).join('')}
    </tbody></table></div>`;
  app.appendChild(t);
}

function viewSource(r) {
  const [tree, folder] = r.args;
  const s = S.idx.byId.get(`${tree}/${folder}`);
  if (!s) { app.innerHTML = `<p class="empty">No source ${esc(tree)}/${esc(folder)}.</p>`; return; }
  const ctx = { tree, folder };
  const facts = s.allItems.flatMap((it) => it.facts);
  const imgs = s.allItems.flatMap((it) => it.files.filter((x) => x.kind === 'image' && x.where !== 'url'));
  const ks = kindSeries();
  const head = document.createElement('div');
  head.className = 'page-head';
  head.innerHTML = `<nav class="crumbs"><a href="${link('sources')}">Sources</a> › <span class="badge t-${tree}">${tree}-sources</span> ${esc(folder)}</nav>
    <h1>${esc(s.title)}</h1>
    <p class="meta">${plural(s.items.length, 'item')} · ${plural(facts.length, 'fact')} · ${plural(imgs.length, 'image')}
      ${s.twin ? ` · <a href="#/source/${s.twin}">Its ${s.twin.split('/')[0]} twin →</a>` : ''}
      · <a href="${link('facts', { folder: [s.id] }, { clear: true })}">All its facts in the Facts tab →</a>
      · <a href="/${tree}-sources/${encodeURIComponent(folder)}/SOURCE.md" target="_blank">Raw SOURCE.md</a></p>`;
  app.appendChild(head);
  const intro = document.createElement('div');
  intro.className = 'card wide prose';
  intro.innerHTML = renderMd(s.intro, ctx) || '<p class="muted">No introduction.</p>';
  app.appendChild(intro);

  const grid = document.createElement('div');
  grid.className = 'grid';
  app.appendChild(grid);
  // its items by year
  const ys = s.allItems.map((it) => it.date.y).filter(Boolean);
  if (ys.length) {
    const c = card('Its items by year of the record', 'Click a year to see its facts in the Timeline.', 'wide');
    grid.appendChild(c);
    const bins = new Map();
    for (const it of s.allItems) add(bins, it.date.y, it.kind);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const pad = Math.max(1, Math.round((hi - lo) * 0.05));
    requestAnimationFrame(() => yearHistogram($('.body', c), { x0: Math.max(1500, lo - pad), x1: Math.min(NOW, hi + pad), bins, series: ks, height: 140, unit: 'items',
      onPick: (a, b) => go('timeline', { folder: [s.id], y0: a, y1: b, w: `${Math.max(1500, a - 2)}-${Math.min(NOW, b + 2)}` }, { clear: true }) }));
  }
  // topics
  const tc = countBy(facts, (f) => f.topics);
  if (tc.size) {
    const c = card('Its topics', 'Click a topic to see these facts.');
    grid.appendChild(c);
    hbars($('.body', c), [...tc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ({ key: k, label: k, value: v })), { onClick: (row) => go('facts', { folder: [s.id], topic: [row.key] }, { clear: true }) });
  }
  // names
  const fset = new Set(facts);
  const nn = S.names.map((n) => ({ n, v: n.facts.reduce((a, f) => a + (fset.has(f) ? 1 : 0), 0) })).filter((x) => x.v).sort((a, b) => b.v - a.v).slice(0, 12);
  if (nn.length) {
    const c = card('Names in it', 'Click a name to see these facts.');
    grid.appendChild(c);
    hbars($('.body', c), nn.map(({ n, v }) => ({ key: n.zh, label: `${n.en} ${n.zh}`, value: v })), { onClick: (row) => go('facts', { folder: [s.id], name: row.key }, { clear: true }) });
  }

  // items
  const items = s.allItems.slice().sort((a, b) => (a.isNotes ? -1 : b.isNotes ? 1 : dkey(a) - dkey(b)));
  const ci = card(`Items (${items.length})`, 'In date order. "Folder notes" holds the facts that the file gives outside any item.', 'wide');
  app.appendChild(ci);
  $('.body', ci).innerHTML = `<div class="tablewrap"><table class="list"><thead><tr><th>Date</th><th>Item</th><th>Kind</th><th>Check</th><th>Facts</th><th>Files</th></tr></thead><tbody>
    ${items.map((it) => `<tr><td class="nowrap" title="${esc(it.dateRaw)}">${esc(fmtDate(it.date))}${it.dateFrom === 'folder' && !it.isNotes ? ' <span class="muted" title="No date on the item: the dates of the folder">(folder)</span>' : ''}</td>
      <td><a href="${itemHref(it)}">${esc(it.title)}</a><div class="muted small">${esc(it.isNotes ? '' : it.id)}</div></td>
      <td>${kindBadge(it.kind)}</td><td>${checkBadge(it.check)}</td><td class="num">${fmt(it.facts.length)}</td>
      <td class="num">${it.files.length ? fmt(it.files.length) : ''}</td></tr>`).join('')}
    </tbody></table></div>`;

  // the other sections of the file
  const lines = s.md.split('\n');
  const secs = s.sections.map((sec, k) => ({ ...sec, end: k + 1 < s.sections.length ? s.sections[k + 1].line : lines.length }));
  const other = secs.filter((sec) => !s.items.some((it) => it.line > sec.line && it.line < sec.end));
  if (other.length) {
    const c = card('The rest of the file', 'The sections of the SOURCE.md that are not items: why it is primary or secondary, its limits, what it rests on, leads, and the older notes.', 'wide prose');
    app.appendChild(c);
    $('.body', c).innerHTML = other.map((sec) => `<details><summary>${esc(sec.title)}</summary>${renderMd(lines.slice(sec.line + 1, sec.end).join('\n'), { ...ctx, shift: 1 })}</details>`).join('');
  }
}

function viewItem(r) {
  const [tree, folder, id] = r.args;
  const s = S.idx.byId.get(`${tree}/${folder}`);
  const it = s && s.allItems.find((x) => x.id === id);
  if (!it) { app.innerHTML = `<p class="empty">No item ${esc(id)} in ${esc(tree)}/${esc(folder)}.</p>`; return; }
  const ctx = { tree, folder };
  const F = filtersOf(r.p);
  const sib = s.allItems;
  const k = sib.indexOf(it);
  const prevT = it.chronoIndex != null ? S.chrono[it.chronoIndex - 1] : null;
  const nextT = it.chronoIndex != null ? S.chrono[it.chronoIndex + 1] : null;
  const head = document.createElement('div');
  head.className = 'page-head';
  head.innerHTML = `<nav class="crumbs"><a href="${link('sources')}">Sources</a> › <a href="${srcHref(s)}"><span class="badge t-${tree}">${tree}</span> ${esc(folder)}</a> › ${esc(it.isNotes ? 'folder notes' : it.id)}</nav>
    <h1>${esc(it.title)}</h1>
    <p class="meta">${kindBadge(it.kind)} ${checkBadge(it.check)} <span class="date" title="${esc(it.dateRaw)}">${esc(fmtDate(it.date))}</span> · ${plural(it.facts.length, 'fact')}</p>
    <div class="pager">
      ${k > 0 ? `<a href="${itemHref(sib[k - 1])}">← previous in this source</a>` : '<span></span>'}
      ${prevT ? `<a id="prev-time" href="${itemHref(prevT)}" title="${esc(prevT.title)}">← earlier record (${esc(fmtDate(prevT.date))}, ${esc(prevT.src.folder)})</a>` : '<span></span>'}
      ${nextT ? `<a id="next-time" href="${itemHref(nextT)}" title="${esc(nextT.title)}">later record (${esc(fmtDate(nextT.date))}, ${esc(nextT.src.folder)}) →</a>` : '<span></span>'}
      ${k < sib.length - 1 ? `<a href="${itemHref(sib[k + 1])}">next in this source →</a>` : '<span></span>'}
    </div>`;
  app.appendChild(head);

  // fields
  const skip = new Set(['Files', 'Leads', 'Status', 'Class']);
  const fields = Object.entries(it.fields).filter(([key]) => !skip.has(key));
  const meta = document.createElement('div');
  meta.className = 'card wide';
  meta.innerHTML = `<dl class="fields">
    <dt>Status</dt><dd>${inline(it.status || '–', ctx)}</dd>
    ${it.fields.Class ? `<dt>Class</dt><dd>${inline(it.fields.Class, ctx)}</dd>` : ''}
    ${fields.map(([key, v]) => `<dt>${esc(key)}</dt><dd>${key === 'Notes' || key === 'Note' || v.includes('\n') ? renderMd(v, ctx) : inline(v, ctx)}</dd>`).join('')}
    ${it.isNotes ? `<dt>Note</dt><dd>These facts are in the file outside any item. <a href="${srcHref(s)}">The source page</a> shows the rest of the file.</dd>` : ''}
  </dl>`;
  app.appendChild(meta);

  // files
  if (it.files.length) {
    const c = card(`Files (${it.files.length})`, 'Images open here. "local" files are on this Mac only (git ignores local/).', 'wide');
    app.appendChild(c);
    const imgs = [];
    const html = it.files.map((f) => {
      const p = filePath(it, f);
      if ((f.kind === 'image' || f.kind === 'tiff') && p) {
        imgs.push({ path: p, thumb: thumbOf(p), title: f.name, caption: f.what, item: it, url: f.url });
        const th = thumbOf(p) || (f.kind === 'image' ? urlOf(p) : '');
        return `<button class="thumb" data-i="${imgs.length - 1}">${th ? `<img loading="lazy" src="${th}" alt="">` : '<span class="noimg">TIFF</span>'}<span class="cap">${esc(f.what)}</span></button>`;
      }
      const where = p ? `<a href="${urlOf(p)}" target="_blank">${esc(f.name)}</a> <span class="badge">${f.where}</span>` : f.name ? `${esc(f.name)} <span class="badge warn" title="Not found on this machine">not here</span>` : '<span class="badge">not downloaded</span>';
      return `<div class="filerow"><span class="badge">${f.kind}</span> ${where} — ${esc(f.what)}${f.url ? ` · <a href="${esc(f.url)}" target="_blank" rel="noopener">host</a>` : ''}${f.licence ? ` <span class="muted small">· ${esc(f.licence)}</span>` : ''}</div>`;
    });
    $('.body', c).innerHTML = `<div class="thumbs">${html.filter((x) => x.startsWith('<button')).join('')}</div>${html.filter((x) => !x.startsWith('<button')).join('')}`;
    $('.body', c).addEventListener('click', (ev) => { const b = ev.target.closest('.thumb'); if (b) openLightbox(imgs, +b.dataset.i); });
  }

  // facts
  if (it.facts.length) {
    const c = card(`Facts (${it.facts.length})`, 'Page · fact · the words in the source. Hover a topic to see the words that matched.', 'wide');
    app.appendChild(c);
    let lastSec = '';
    const rows = it.facts.map((f) => {
      const sec = f.section.join(' › ');
      const secRow = sec && sec !== lastSec ? `<tr class="secrow"><td colspan="3">${esc(sec)}</td></tr>` : '';
      lastSec = sec;
      const topics = f.topics.map((t) => `<a class="tchip" href="${link('facts', { topic: [t] }, { clear: true })}" title="Matched: ${esc((f.topicHits[t] || []).join(', '))}">${esc(t)}</a>`).join('');
      const extra = Object.entries(f.extra || {}).map(([key, v]) => `<div class="extra"><b>${esc(key)}:</b> ${inline(v, ctx)}</div>`).join('');
      return `${secRow}<tr id="fact-${f.n}" data-k="${esc(it.key)}" class="${String(f.n) === r.p.get('fact') ? 'hit' : ''}"><td class="pg">${esc(f.page)}${pageScanButtons(f)}</td>
        <td>${hl(f.plain, F)}${extra}<div class="tchips">${topics}</div></td><td class="qt">${f.quote ? hl(f.quote, F) : ''}</td></tr>`;
    }).join('');
    $('.body', c).innerHTML = `<div class="tablewrap"><table class="facts-table"><thead><tr><th>Page</th><th>Fact</th><th>Words in the source</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  // leads
  if (it.leads.length) {
    const c = card('Leads', 'Sources that this item names and the repo does not hold.', 'wide prose');
    app.appendChild(c);
    $('.body', c).innerHTML = `<ul>${it.leads.map((l) => `<li>${inline(l, ctx)}</li>`).join('')}</ul>`;
  }
  const f = r.p.get('fact');
  if (f) requestAnimationFrame(() => { const row = $(`#fact-${CSS.escape(f)}`); if (row) row.scrollIntoView({ block: 'center' }); });
}

// ---------- Random: one random fact at a time, with all its context ----------
// (John, 2026-12-02: "a random fact in the entire data set ... all of the context about that fact ... click
// next". The aim is a feel for the distribution of the data.) A draw is uniform over the facts under the
// filters; with no filter, over all the facts. The tally counts only the random draws of this visit.
const RND = { draw: null, drawn: [], drawnSet: new Set(), trail: [] };
const randomHref = (f) => link(`random/${f.item.src.tree}/${encodeURIComponent(f.item.src.folder)}/${encodeURIComponent(f.item.id)}/${f.n}`);
function factOf(args) {
  if (args.length < 4) return null;
  const s = S.idx.byId.get(`${args[0]}/${args[1]}`);
  const it = s && s.allItems.find((x) => x.id === args[2]);
  return it ? it.facts.find((f) => String(f.n) === args[3]) || null : null;
}
const DATE_FROM = { record: 'the date of the record', citation: 'the citation (the item gives no date of the record)', folder: 'the folder (the item gives no date)' };
function viewRandom(r, F) {
  const pool = filtered(F);
  if (!pool.length) { app.innerHTML = '<p class="empty">No facts match the filters. Remove a filter above.</p>'; return; }
  let f = factOf(r.args);
  if (!f) {
    f = pool[Math.floor(Math.random() * pool.length)];
    RND.draw = f;
    history.replaceState(null, '', randomHref(f));
  }
  if (RND.draw === f && !RND.drawnSet.has(f)) { RND.drawn.push(f); RND.drawnSet.add(f); }
  RND.draw = null;
  if (RND.trail[RND.trail.length - 1] !== f) RND.trail.push(f);
  const it = f.item, src = it.src;
  const ctx = { tree: src.tree, folder: src.folder };
  const inPool = pool.includes(f);

  const ctl = document.createElement('div');
  ctl.className = 'controls rnd-ctl';
  ctl.innerHTML = `<button id="rnd-next" class="rnd-next" type="button">Next random fact →</button>
    <span class="muted">${hasFilters(F) ? `Drawn from the <b>${fmt(pool.length)}</b> facts under the filters` : `Drawn from all <b>${fmt(pool.length)}</b> facts`}, each with the same chance.
    Space or → for the next one; ← to go back.${inPool ? '' : ' <b>This fact is not under the filters.</b>'}</span>`;
  app.appendChild(ctl);
  $('#rnd-next').onclick = randomFact;

  const grid = document.createElement('div');
  grid.className = 'rnd-grid';
  app.appendChild(grid);
  const main = document.createElement('div');
  const side = document.createElement('div');
  grid.append(main, side);

  // the fact
  const topics = f.topics.map((t) => `<a class="tchip" href="${link('facts', { topic: [t] }, { clear: true })}">${esc(t)}</a><span class="rnd-hit">${esc((f.topicHits[t] || []).join(', '))}</span>`).join(' ');
  const extra = Object.entries(f.extra || {}).map(([k, v]) => `<div class="extra"><b>${esc(k)}:</b> ${inline(v, ctx)}</div>`).join('');
  const c1 = document.createElement('section');
  c1.className = 'card rnd-fact';
  c1.dataset.k = it.key;
  c1.innerHTML = `<div class="fact-meta">${kindBadge(it.kind)} ${checkBadge(it.check)}<span class="date" title="${esc(it.dateRaw || '')}">${esc(fmtDate(it.date))}</span>
      ${f.inferred ? '<span class="badge inf-b" title="The fact is an inference of the reader, marked INFERRED">INFERRED</span>' : ''}
      ${f.page ? `<span class="page" title="Where in the source">📍 ${esc(f.page)}</span>` : ''}${pageScanButtons(f)}</div>
    <p class="rnd-text">${hl(f.plain, F)}</p>
    ${f.quote ? `<blockquote class="fact-quote">${hl(f.quote, F)}</blockquote><p class="muted small">The words in the source${f.lang ? ` (${esc(f.lang)})` : ''}.</p>` : '<p class="muted small">No quote of the source for this fact.</p>'}${extra}
    <dl class="fields rnd-dl">
      <dt>Kind</dt><dd>${esc(KIND_LABEL[it.kind])}: ${esc(KIND_HELP[it.kind])}</dd>
      <dt>Check</dt><dd>${esc(it.check)}: ${esc(CHECK_HELP[it.check] || '')}</dd>
      <dt>Date</dt><dd>${esc(fmtDate(it.date))}, from ${esc(DATE_FROM[it.dateFrom] || it.dateFrom)}${it.dateRaw ? ` <span class="muted">(“${esc(it.dateRaw.split('\n')[0].slice(0, 120))}”)</span>` : ''}</dd>
      <dt>Years named</dt><dd>${f.about.length ? f.about.map((y) => `<a href="${link('facts', { a0: y, a1: y }, { clear: true })}">${y}</a>`).join(', ') : '<span class="muted">none</span>'}</dd>
      <dt>Topics</dt><dd>${topics || '<span class="muted">no topic word matched</span>'}</dd>
      ${f.section.length ? `<dt>Section</dt><dd>${esc(f.section.join(' › '))}</dd>` : ''}
    </dl>`;
  main.appendChild(c1);

  // the neighbours in its record
  const k = it.facts.indexOf(f);
  const lo = Math.max(0, k - 3), hi = Math.min(it.facts.length, k + 4);
  const c2 = card(`In its record: fact ${k + 1} of ${it.facts.length}`, `<a href="${itemHref(it, f.n)}">${esc(it.title)}</a>`);
  main.appendChild(c2);
  $('.body', c2).innerHTML = `<ol class="rnd-near" start="${lo + 1}">${it.facts.slice(lo, hi).map((g) => `<li class="${g === f ? 'on' : ''}">${g === f ? `<b>${esc(g.plain)}</b>` : `<a href="${randomHref(g)}" title="Show this fact here (it does not count as a random draw)">${esc(g.plain.length > 260 ? g.plain.slice(0, 258) + '…' : g.plain)}</a>`}${g.page ? ` <span class="muted">(${esc(g.page)})</span>` : ''}</li>`).join('')}</ol>
    ${it.facts.length > hi - lo ? `<p class="hint"><a href="${itemHref(it, f.n)}">Open the record with all ${it.facts.length} facts →</a></p>` : ''}`;

  // where it sits in time
  const c3 = card('Where it sits in time', `All the facts${hasFilters(F) ? ' under the filters' : ''} by the year of their record (log scale), 1840–2026. The red line marks the year of this fact${it.date.y ? `: ${it.date.y}` : ' (it has none)'}. Drag across years to see their facts.`);
  main.appendChild(c3);
  const bins = new Map();
  for (const g of pool) add(bins, g.item.date.y, g.item.kind);
  const ks = kindSeries();
  $('.body', c3).insertAdjacentHTML('beforebegin', legend(ks));
  requestAnimationFrame(() => yearHistogram($('.body', c3), {
    x0: 1840, x1: NOW, bins, series: ks, height: 170, log: true, unit: 'facts', mark: it.date.y || null, markLabel: `this fact: ${it.date.y}`,
    onPick: (a, b) => go('facts', { y0: a, y1: b }),
  }));

  // the record
  const skip = new Set(['Files', 'Leads', 'Status', 'Class', 'Date of the record']);
  const fields = Object.entries(it.fields).filter(([key]) => !skip.has(key));
  const c4 = card('The record', `<a href="${itemHref(it, f.n)}">${esc(it.title)}</a>`);
  side.appendChild(c4);
  const imgs = [];
  const thumbs = it.files.map((file) => {
    const p = filePath(it, file);
    if (!p || (file.kind !== 'image' && file.kind !== 'tiff')) return '';
    const th = thumbOf(p) || (file.kind === 'image' ? urlOf(p) : '');
    imgs.push({ path: p, thumb: thumbOf(p), title: file.name, caption: file.what, item: it, url: file.url });
    return `<button class="thumb" data-i="${imgs.length - 1}">${th ? `<img loading="lazy" src="${th}" alt="">` : '<span class="noimg">TIFF</span>'}<span class="cap">${esc(file.what)}</span></button>`;
  }).filter(Boolean);
  $('.body', c4).innerHTML = `<dl class="fields rnd-dl">
      ${it.fields.Class ? `<dt>Class</dt><dd>${inline(it.fields.Class, ctx)}</dd>` : ''}
      <dt>Status</dt><dd>${inline(it.status || '–', ctx)}</dd>
      ${fields.map(([key, v]) => `<dt>${esc(key)}</dt><dd>${key === 'Notes' || key === 'Note' || v.includes('\n') ? renderMd(v, ctx) : inline(v, ctx)}</dd>`).join('')}
      <dt>Files</dt><dd>${it.files.length ? `${plural(it.files.length, 'file')}${imgs.length ? `, ${plural(imgs.length, 'image')} on this Mac` : ''}` : '<span class="muted">none</span>'}${it.leads.length ? ` · ${plural(it.leads.length, 'lead')}` : ''}</dd>
    </dl>${thumbs.length ? `<div class="thumbs rnd-thumbs">${thumbs.slice(0, 6).join('')}</div>${thumbs.length > 6 ? `<p class="hint">${thumbs.length - 6} more on <a href="${itemHref(it)}">the record page</a>.</p>` : ''}` : ''}`;
  $('.body', c4).addEventListener('click', (ev) => { const b = ev.target.closest('.thumb'); if (b) openLightbox(imgs, +b.dataset.i); });

  // the source
  const srcFacts = src.allItems.reduce((a, x) => a + x.facts.length, 0);
  const share = (srcFacts / S.idx.facts.length) * 100;
  const c5 = card('The source', `<a href="${srcHref(src)}"><span class="badge t-${src.tree}">${src.tree}</span> ${esc(src.folder)}</a>`);
  side.appendChild(c5);
  $('.body', c5).innerHTML = `<p class="rnd-srctitle">${esc(src.title)}</p>
    <p>${plural(src.items.length, 'item')} · ${plural(srcFacts, 'fact')}${src.dateRaw ? ` · ${esc(src.dateRaw.split('\n')[0].slice(0, 80))}` : ''}</p>
    <div class="cmp-track big" title="${share.toFixed(1)}% of all facts"><i class="cmp-s" style="width:${Math.max(0.5, share)}%"></i></div>
    <p class="muted small">This source holds ${share < 1 ? share.toFixed(2) : share.toFixed(1)}% of all ${fmt(S.idx.facts.length)} facts.${src.twin ? ` It has a twin folder: <a href="${srcHref(S.idx.byId.get(src.twin) || src)}">${esc(src.twin)}</a>.` : ''}</p>`;

  // the tally of this visit
  const c6 = card(`Your draws so far: ${fmt(RND.drawn.length)}`, 'The random draws of this visit, beside the shares of the pool they come from. With more draws, the dark bars come close to the light ones.');
  side.appendChild(c6);
  const n = RND.drawn.length || 1;
  const pc = (v, t) => (t ? (v / t) * 100 : 0);
  const rows = (title, keyOf, keys, label, color) => {
    const sm = countBy(RND.drawn, keyOf), all = countBy(pool, keyOf);
    return `<h4>${title}</h4>${keys.filter((x) => all.get(x) || sm.get(x)).map((x) => {
      const a = pc(all.get(x) || 0, pool.length), b = pc(sm.get(x) || 0, n);
      return `<div class="cmp-row"><span class="cmp-l">${esc(label(x))}</span><span class="cmp-track"><i class="cmp-all" style="width:${a}%"></i><i class="cmp-s" style="width:${b}%;${color ? `background:${color(x)}` : ''}"></i></span><span class="cmp-n">${fmt(sm.get(x) || 0)} <span class="muted">· ${Math.round(b)}% / ${Math.round(a)}%</span></span></div>`;
    }).join('')}`;
  };
  const dec = (g) => (g.item.date.y ? (g.item.date.y < 1900 ? 'before 1900' : `${Math.floor(g.item.date.y / 10) * 10}s`) : 'undated');
  const decs = ['before 1900', ...Array.from({ length: 13 }, (_, i) => `${1900 + i * 10}s`), 'undated'];
  const kc = Object.fromEntries(ks.map((x) => [x.key, x.color]));
  const srcSeen = new Set(RND.drawn.map((g) => g.item.src)).size;
  const srcAll = new Set(pool.map((g) => g.item.src)).size;
  $('.body', c6).innerHTML = `<p class="muted small">Each row: your draws (dark) and the pool (light). The numbers: your count · your share / the share of the pool.</p>
    ${rows('Kind', (g) => g.item.kind, KINDS, (x) => KIND_LABEL[x], (x) => kc[x])}
    ${rows('Check', (g) => g.item.check, CHECKS, (x) => x)}
    ${rows('Decade of the record', dec, decs, (x) => x)}
    <h4>Sources</h4><p>${fmt(srcSeen)} of the ${fmt(srcAll)} sources of the pool so far.</p>
    ${RND.drawn.length > 1 ? `<h4>Your last draws</h4><ol class="rnd-trail">${RND.drawn.slice(-8).reverse().map((g) => `<li class="${g === f ? 'on' : ''}"><a href="${randomHref(g)}">${esc(g.plain.slice(0, 90))}${g.plain.length > 90 ? '…' : ''}</a> <span class="muted">${esc(g.item.src.folder)}</span></li>`).join('')}</ol>` : ''}`;
}

// ---------- Matrix: which topics the facts name together ----------
// (John, 2026-12-02, from the design lab: "give me correlation matrix".) After Bostock's "Les Misérables
// Co-occurrence". A cell compares the facts that have both topics with the count that chance would give
// (lift = both × all facts / (facts of A × facts of B)). It uses every filter but the topic filter.
const MX_COLORS = () => {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  // the diverging pair of the dataviz reference: blue <-> red, with a grey midpoint
  return dark ? { lo: [51, 140, 237], mid: [56, 56, 56], hi: [235, 98, 99] } : { lo: [37, 125, 224], mid: [239, 239, 239], hi: [236, 70, 71] };
};
const mixRgb = (a, b, t) => `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',')})`;
function liftColor(lift, C) {
  const l = Math.max(-2, Math.min(2, Math.log2(lift || 1 / 8))) / 2; // ¼× .. 4×
  return l >= 0 ? mixRgb(C.mid, C.hi, l) : mixRgb(C.mid, C.lo, -l);
}
const fmtLift = (v) => (v >= 10 ? Math.round(v) : v.toFixed(1)) + '×';
function viewMatrix(r, F) {
  const order = ['size', 'abc'].includes(r.p.get('order')) ? r.p.get('order') : 'kin';
  const min = [1, 5, 20].includes(+r.p.get('min')) ? +r.p.get('min') : 5;
  const facts = filtered({ ...F, topic: [], tmode: '' });
  const names = TOPICS.map((t) => t.name);
  const n = names.length, N = facts.length;
  const idx = new Map(names.map((t, i) => [t, i]));
  const cnt = new Array(n).fill(0);
  const both = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const f of facts) {
    const ts = f.topics.map((t) => idx.get(t));
    for (const a of ts) { cnt[a]++; for (const b of ts) if (a !== b) both[a][b]++; }
  }
  const expect = (a, b) => (cnt[a] * cnt[b]) / (N || 1);
  const lift = (a, b) => (expect(a, b) ? both[a][b] / expect(a, b) : 0);
  const shown = (a, b) => both[a][b] >= min;
  // the order: "kin" joins the topics with like rows (average-linkage clustering of the rows of log lift)
  let ord = names.map((_, i) => i).filter((i) => cnt[i]);
  if (order === 'size') ord.sort((a, b) => cnt[b] - cnt[a]);
  else if (order === 'abc') ord.sort((a, b) => names[a].localeCompare(names[b]));
  else {
    const prof = ord.map((a) => ord.map((b) => (a !== b && shown(a, b) ? Math.max(-2, Math.min(2, Math.log2(lift(a, b) || 0.25))) : 0)));
    const norm = prof.map((v) => Math.hypot(...v) || 1);
    const sim = (x, y) => prof[x].reduce((s2, v, k) => s2 + v * prof[y][k], 0) / (norm[x] * norm[y]) + (shown(ord[x], ord[y]) ? Math.log2(lift(ord[x], ord[y]) || 1) / 2 : 0);
    const S2 = prof.map((_, x) => prof.map((__, y) => sim(x, y)));
    let cl = prof.map((_, x) => [x]);
    const avg = (A, B) => { let t = 0; for (const x of A) for (const y of B) t += S2[x][y]; return t / (A.length * B.length); };
    while (cl.length > 1) {
      let best = null;
      for (let p = 0; p < cl.length; p++) for (let q = p + 1; q < cl.length; q++) { const v = avg(cl[p], cl[q]); if (!best || v > best.v) best = { p, q, v }; }
      const A = cl[best.p], B = cl[best.q];
      // join the two lists at the ends that are most alike
      const opts2 = [[A, B], [A, [...B].reverse()], [[...A].reverse(), B], [[...A].reverse(), [...B].reverse()]];
      const [a2, b2] = opts2.reduce((m, o) => (S2[o[0][o[0].length - 1]][o[1][0]] > S2[m[0][m[0].length - 1]][m[1][0]] ? o : m));
      cl = cl.filter((_, k) => k !== best.p && k !== best.q);
      cl.push([...a2, ...b2]);
    }
    ord = cl[0].map((x) => ord[x]);
  }
  const pairArg = (r.p.get('pair') || '').split('|').map((t) => idx.get(t));
  const sel = pairArg.length === 2 && pairArg.every((x) => x != null) ? pairArg : null;

  const ctl = document.createElement('div');
  ctl.className = 'controls';
  const seg = (label, key, val, opts) => `<div class="seg" role="group" aria-label="${label}"><span class="seg-label">${label}</span>${opts.map(([v, t, title]) => `<a href="${link('matrix', { [key]: v }, { keepAll: true })}" class="${String(val) === v ? 'on' : ''}" title="${esc(title || '')}">${t}</a>`).join('')}</div>`;
  ctl.innerHTML = seg('Order', 'order', order, [['kin', 'By kinship', 'Topics with like rows side by side: the red blocks are clusters'], ['size', 'By size'], ['abc', 'A–Z']]) +
    seg('Show pairs with at least', 'min', min, [['1', '1 fact'], ['5', '5 facts'], ['20', '20 facts']]);
  app.appendChild(ctl);

  const grid = document.createElement('div');
  grid.className = 'mx-grid';
  app.appendChild(grid);
  const c1 = card('Which topics the facts name together',
    `${fmt(N)} facts${hasFilters({ ...F, topic: [], tmode: '' }) ? ' under the filters' : ''}${F.topic.length ? ' (the topic filter does not apply here)' : ''}. Each cell compares the facts that have both topics with the count that chance would give. <b class="mx-red">Red</b>: together more often than chance; <b class="mx-blue">blue</b>: less often; grey: as chance. An empty cell has fewer than ${plural(min, 'fact')}. Click a cell for its facts; click a name for its topic.`);
  grid.appendChild(c1);
  const C = MX_COLORS();
  $('.body', c1).insertAdjacentHTML('beforebegin', `<div class="mx-legend"><span>¼×</span><i style="background:linear-gradient(90deg, ${liftColor(0.25, C)}, ${liftColor(1, C)}, ${liftColor(4, C)})"></i><span>4× chance</span></div>`);
  const L = ord.map((i) => names[i]);
  matrix($('.body', c1), L, {
    fill: (x, y) => { const a = ord[x], b = ord[y]; if (a === b) return 'var(--axis)'; return shown(a, b) ? liftColor(lift(a, b), C) : null; },
    tip: (x, y) => {
      const a = ord[x], b = ord[y];
      if (a === b) return [names[a], [{ value: fmt(cnt[a]), label: 'facts have this topic' }]];
      return [`${names[a]} × ${names[b]}`, [
        { value: fmt(both[a][b]), label: 'facts have both' },
        { value: fmtLift(lift(a, b)), label: `what chance would give (${expect(a, b).toFixed(1)})` },
        { value: Math.round((100 * both[a][b]) / cnt[a]) + '%', label: `of the ${names[a]} facts` },
        { value: Math.round((100 * both[a][b]) / cnt[b]) + '%', label: `of the ${names[b]} facts` }]];
    },
    onCell: (x, y) => { const a = ord[x], b = ord[y]; if (a === b) go('facts', { topic: [names[a]], tmode: null }); else go('matrix', { pair: [names[a], names[b]].join('|') }, { keepAll: true }); },
    onLabel: (x) => go('facts', { topic: [names[ord[x]]], tmode: null }),
    sel: sel ? [ord.indexOf(sel[0]), ord.indexOf(sel[1])] : null,
  });

  // the side: the facts of the chosen pair, or the strongest and weakest ties
  const side = document.createElement('div');
  grid.appendChild(side);
  const pairs = [];
  for (const a of ord) for (const b of ord) if (a < b && cnt[a] && cnt[b]) pairs.push({ a, b, lift: lift(a, b), n: both[a][b], e: expect(a, b) });
  const pairRow = (p) => `<a class="mx-pair" href="${link('matrix', { pair: `${names[p.a]}|${names[p.b]}` }, { keepAll: true })}"><i style="background:${liftColor(p.lift, C)}"></i><span>${esc(names[p.a])} × ${esc(names[p.b])}</span><b>${fmtLift(p.lift)}</b><span class="muted">${fmt(p.n)}</span></a>`;
  if (sel) {
    const [a, b] = sel;
    const list = facts.filter((f) => f.topics.includes(names[a]) && f.topics.includes(names[b])).sort((x, y) => dkey(x.item) - dkey(y.item));
    const c2 = card(`${esc(names[a])} × ${esc(names[b])}`, `${plural(list.length, 'fact')} have both: ${fmtLift(lift(a, b))} what chance would give (${expect(a, b).toFixed(1)}). That is ${Math.round((100 * both[a][b]) / cnt[a])}% of the ${esc(names[a])} facts and ${Math.round((100 * both[a][b]) / cnt[b])}% of the ${esc(names[b])} facts. Oldest record first. <a href="${link('facts', { topic: [names[a], names[b]], tmode: 'all' })}">Open them in Facts →</a> · <a href="${link('random', { topic: [names[a], names[b]], tmode: 'all' })}">Draw them at random →</a> · <a href="${link('matrix', { pair: null }, { keepAll: true })}">Close</a>`);
    side.appendChild(c2);
    factList($('.body', c2), list, F);
  } else {
    const strong = pairs.filter((p) => p.n >= Math.max(min, 10)).sort((x, y) => y.lift - x.lift).slice(0, 15);
    const weak = pairs.filter((p) => p.e >= 20).sort((x, y) => x.lift - y.lift).slice(0, 10);
    const c2 = card('Strongest ties', `The pairs named together most often, against chance (pairs with ${Math.max(min, 10)} or more facts). The number at the end is the count of facts. Click a pair for its facts.`);
    side.appendChild(c2);
    $('.body', c2).innerHTML = strong.map(pairRow).join('') || '<p class="empty">No pairs.</p>';
    const c3 = card('Weakest ties', 'The pairs that the facts keep apart: chance would give 20 or more facts with both, but there are few.');
    side.appendChild(c3);
    $('.body', c3).innerHTML = weak.map(pairRow).join('') || '<p class="empty">No pairs.</p>';
  }
}

// ---------- Names ----------
function viewNames(r, F) {
  const type = r.p.get('type') || '';
  const q = (r.p.get('find') || '').toLowerCase();
  const sort = r.p.get('sort') || 'count';
  const facts = new Set(filtered({ ...F, name: '' }));
  const filt = hasFilters({ ...F, name: '' });
  let rows = S.names.map((n) => ({ n, v: filt ? n.facts.reduce((a, f) => a + (facts.has(f) ? 1 : 0), 0) : n.count })).filter((x) => x.v);
  const typeCounts = new Map();
  for (const x of rows) typeCounts.set(x.n.type, (typeCounts.get(x.n.type) || 0) + 1);
  if (type) rows = rows.filter((x) => x.n.type === type);
  if (q) rows = rows.filter((x) => (x.n.en + ' ' + x.n.zh + ' ' + x.n.variants.join(' ')).toLowerCase().includes(q));
  rows.sort(sort === 'az' ? (a, b) => a.n.en.localeCompare(b.n.en) : (a, b) => b.v - a.v);
  const head = document.createElement('div');
  head.className = 'controls';
  head.innerHTML = `<input id="find" type="search" placeholder="Find a name, in English or 中文" value="${esc(r.p.get('find') || '')}">
    <div class="seg"><a href="${link('names', { type: null }, { keepAll: true })}" class="${!type ? 'on' : ''}">All</a>${NAME_TYPES.filter((t) => typeCounts.get(t)).map((t) => `<a href="${link('names', { type: t }, { keepAll: true })}" class="${type === t ? 'on' : ''}">${t} <span class="muted">${typeCounts.get(t)}</span></a>`).join('')}</div>
    <div class="seg"><a href="${link('names', { sort: null }, { keepAll: true })}" class="${sort !== 'az' ? 'on' : ''}">Most facts</a><a href="${link('names', { sort: 'az' }, { keepAll: true })}" class="${sort === 'az' ? 'on' : ''}">A–Z</a></div>`;
  app.appendChild(head);
  const find = $('#find', head);
  find.addEventListener('input', debounce(() => { history.replaceState(null, '', link('names', { find: find.value }, { keepAll: true })); render(); const v = $('#find'); v.focus(); v.setSelectionRange(v.value.length, v.value.length); }, 200));
  const c = card(`${plural(rows.length, 'name')}`, `Each English (中文) pair in the fact texts, keyed by its Chinese. The count is the facts that have the pair, or the Chinese in the text or the quote${filt ? ', under the filters' : ''}. The type is a guess from the words. Click a name to filter every tab to it.`, 'wide');
  app.appendChild(c);
  const max = Math.max(1, ...rows.map((x) => x.v));
  $('.body', c).innerHTML = `<div class="names">${rows.slice(0, 1500).map(({ n, v }) => `<a class="name${F.name === n.zh ? ' on' : ''}" href="${link('facts', { name: F.name === n.zh ? null : n.zh })}" title="${esc(n.variants.join(' · '))}">
      <span class="nm">${esc(n.en)} <span class="zh">${esc(n.zh)}</span><span class="nt">${esc(n.type)}</span></span>
      <span class="nb"><span style="width:${(100 * v) / max}%"></span></span><span class="nc">${fmt(v)}</span></a>`).join('')}</div>`;
}

// ---------- Images ----------
// the type of an image, from the words of its "Files" line (a rule, not a reading)
const ITYPES = [['', 'All'], ['photo', 'Photos and art'], ['map', 'Maps, plans, aerial'], ['page', 'Pages and documents']];
function imageType(what) {
  if (/\b(aerial|maps?|plans?|chart|survey sheet|sheets?|orthophoto|ortho|cadastral)\b/i.test(what) && !/\bpage image\b/i.test(what)) return 'map';
  if (/\b(page image|page|pages|leaf|scan of|table|tables|text|clipping|document|letter|memo|headline|form|report|cover|pdf p\.)\b/i.test(what)) return 'page';
  return 'photo';
}
function viewImages(r, F) {
  const itype = r.p.get('itype') || '';
  const items = itemsOf(F).filter((it) => it.date.y || true).sort((a, b) => dkey(a) - dkey(b));
  const entries = [];
  let missing = 0;
  for (const it of items) for (const f of it.files) {
    if (f.kind !== 'image' && f.kind !== 'tiff') continue;
    if (f.where === 'url') continue;
    if (itype && imageType(f.what) !== itype) continue;
    const p = filePath(it, f);
    if (!p) { missing++; continue; }
    entries.push({ path: p, thumb: thumbOf(p), title: f.name, caption: f.what, item: it, url: f.url });
  }
  const ctl = document.createElement('div');
  ctl.className = 'controls';
  ctl.innerHTML = `<div class="seg"><span class="seg-label">Type</span>${ITYPES.map(([v, t]) => `<a href="${link('images', { itype: v }, { keepAll: true })}" class="${itype === v ? 'on' : ''}">${t}</a>`).join('')}</div><span class="muted small">The type is a guess from the words of the file's description.</span>`;
  app.appendChild(ctl);
  const c = card(`${plural(entries.length, 'image')}`, `The images of the items under the filters, in date order. Click one to see it large, with its facts.${missing ? ` ${fmt(missing)} listed images are not on this machine.` : ''}${S.cache ? '' : ' Run python3 -I source-viewer/build_cache.py for fast thumbnails.'} The page scans of City of Darkness Revisited open from its facts.`, 'wide');
  app.appendChild(c);
  const body = $('.body', c);
  body.className = 'body wall';
  let shown = 0, lastY = null;
  const more = document.createElement('button');
  more.className = 'more';
  const page = () => {
    const html = [];
    entries.slice(shown, shown + 120).forEach((e, k) => {
      const y = e.item.date.y || 'undated';
      if (y !== lastY) { html.push(`<h3 class="wall-year">${y}</h3>`); lastY = y; }
      const th = e.thumb || (/\.tiff?$/i.test(e.path) ? '' : urlOf(e.path));
      html.push(`<button class="tile-img" data-i="${shown + k}" title="${esc(e.caption)}">${th ? `<img loading="lazy" src="${th}" alt="">` : '<span class="noimg">TIFF</span>'}<span class="cap"><b>${esc(fmtDate(e.item.date))}</b> ${esc(e.caption)}</span></button>`);
    });
    body.insertAdjacentHTML('beforeend', html.join(''));
    shown += 120;
    more.textContent = `Show more (${fmt(entries.length - shown)} left)`;
    if (shown >= entries.length) { more.remove(); io.disconnect(); } else body.after(more);
  };
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) page(); }, { rootMargin: '800px' });
  more.onclick = page;
  page();
  if (shown < entries.length) io.observe(more);
  body.addEventListener('click', (ev) => { const b = ev.target.closest('.tile-img'); if (b) openLightbox(entries, +b.dataset.i); });
  if (!entries.length) body.innerHTML = '<p class="empty">No images under these filters.</p>';
}

// ---------- Help ----------
function viewHelp() {
  const c = document.createElement('div');
  c.className = 'card wide prose help';
  c.innerHTML = `
  <h2>What this is</h2>
  <p>A local tool to explore the research of the repo: the ${fmt(S.idx.sources.length)} <code>SOURCE.md</code> files of <code>primary-sources/</code> and <code>secondary-sources/</code>, with ${fmt(S.idx.items.length)} items and ${fmt(S.idx.facts.length)} facts. It reads the files each time it opens (${S.loadMs} ms to parse), so it is never out of date. It changes nothing.</p>
  <h2>How to explore</h2>
  <ul>
    <li><b>Filters apply on every tab.</b> Click a bar, a topic chip, a name or a year to add a filter. The chips under the top bar show the filters; click a chip to remove it. The URL keeps them, so Back works and you can bookmark a view.</li>
    <li><b>Search</b> (press <kbd>/</kbd>) finds words in the facts, the quotes, the pages and the item titles, in English or 中文. All words must match; put a phrase in "quotes".</li>
    <li><b>Overview</b>: the shape of the data under the filters. With a filter, a faint bar shows the count with no filters.</li>
    <li><b>Timeline</b>: two dates. <i>When the record was made</i> is the item's "Date of the record". <i>Years the facts name</i> are the years written in the fact text, for example a 1987 newspaper that tells of a fire in 1953. Drag across the bars to filter. Below: topics over time, and the chronicle of the records in date order.</li>
    <li><b>Facts</b>: the facts as cards, with facets and counts on the left.</li>
    <li><b>Matrix</b>: which topics the facts name together. A red cell: the two topics share more facts than chance would give; blue: fewer. Click a cell for the facts with both topics. The side lists the strongest and the weakest ties. The other filters apply, so you can compare, for example, the primary facts with the secondary ones.</li>
    <li><b>Sources</b>: one row per SOURCE.md, then a page per source and a page per item, with its files, page scans and facts. On an item page, <kbd>←</kbd> <kbd>→</kbd> go to the record made just before or after, in any source.</li>
    <li><b>Names</b>: the streets, places, organizations, papers and people that the facts name with an English (中文) pair.</li>
    <li><b>Images</b>: the scans and photos of the items, in date order, with their facts.</li>
    <li><b>Random</b> (or <kbd>r</kbd>): one random fact at a time, with all its context. <b>Next</b>, <kbd>Space</kbd> or <kbd>→</kbd> draws again; <kbd>←</kbd> goes back. Each fact under the filters has the same chance, so the draws show the true mix of the data. The tally on the right compares your draws with the pool. To draw only from the vices, filter to a topic first, for example Gambling.</li>
  </ul>
  <h2>How to read the data</h2>
  <ul>
    <li><b>Kind</b>: ${KINDS.map((k) => `${kindBadge(k)} ${esc(KIND_HELP[k])}`).join('; ')}. The tree of the file sets the claim of its facts: facts in <code>secondary-sources/</code> are secondary.</li>
    <li><b>Checked</b>: from the Status line of each item: ${CHECKS.map((c) => `<i>${c}</i> (${esc(CHECK_HELP[c])})`).join(', ')}.</li>
    <li><b>Topics</b> are keyword rules, not a reading: a fact has a topic if its text or quote has one of the topic's words (English or Chinese). Hover a topic chip to see the words that matched. The four vices are separate topics: Gangs &amp; triads, Drugs, Gambling, and Prostitution &amp; sex trade. They miss some facts and catch some wrong ones. The rules are in <code>source-viewer/topics.js</code>.</li>
    <li><b>Dates</b> come from free text ("15-21 December 1986", "photos 1870s-1984", "道光… = 8 August 1846"). The viewer takes the first date. An item with no date gets the date of its citation, or of its folder.</li>
    <li><b>Years the facts name</b> are found in the text; a count like "1800 people" is skipped, but some mistakes stay.</li>
    <li><b>Names</b> come from the rule of the repo that puts the Chinese beside the English name. A name in a quote counts when its Chinese is there (3 or more characters).</li>
    <li><b>Folder notes</b>: the older files keep facts outside items (for example the essays of <i>City of Darkness Revisited</i>). They show as one item, "Folder notes", with their sections.</li>
  </ul>
  <h2>Files and images</h2>
  <p>The copyrighted files are in the <code>local/</code> folders, on this Mac only. <code>python3 -I source-viewer/build_cache.py</code> lists the files and makes small thumbnails in <code>source-viewer/cache/</code> (git ignores it). ${S.cache ? `The cache is from ${esc(S.cache.generated)}: ${fmt(Object.keys(S.cache.files).length)} files, ${fmt(S.cache.thumbs.length)} thumbnails. Run the script again after new files arrive.` : '<b>There is no cache now:</b> the images load at full size, and TIFF files do not show.'}</p>`;
  app.appendChild(c);
}

const VIEWS = { overview: viewOverview, timeline: viewTimeline, facts: viewFacts, random: viewRandom, matrix: viewMatrix, sources: viewSources, source: viewSource, item: viewItem, names: viewNames, images: viewImages, help: viewHelp };

// ---------- the search box ----------
const qbox = $('#q');
qbox.addEventListener('input', debounce(() => {
  const r = R();
  const view = FILTER_VIEWS.has(r.view) ? r.view : 'facts';
  const target = link(view, { q: qbox.value.trim() }, { keepAll: FILTER_VIEWS.has(r.view) });
  if (view === r.view) { history.replaceState(null, '', target); render(); } else location.hash = target;
}, 250));
$('#random').addEventListener('click', randomFact);

load().catch((e) => {
  console.error(e);
  $('#loading-status').textContent = 'Could not load the sources: ' + e.message + '. Start the viewer with python3 serve.py from the repo root.';
});
