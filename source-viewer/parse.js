// Parse the SOURCE.md files of primary-sources/ and secondary-sources/ into folders, items and facts.
// Pure functions: the viewer runs them in the browser, and `node source-viewer/check.mjs` runs them in Node.
//
// A folder is one SOURCE.md. An item is a heading whose block has the item fields (Class, Citation or
// Date of the record). The facts are the rows of the fact tables ("Page | Fact | Words in the source" and
// the other forms) and the bullets of the "Key facts" sections of the older files. A fact outside any item
// belongs to the "folder notes" item of its file (id "_notes").

export const KINDS = ['primary', 'retrospective', 'secondary', 'depiction'];

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11,
  november: 11, dec: 12, december: 12,
};
const MON = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const YR = '(1[5-9]\\d\\d|20[0-2]\\d)';

// ---------- dates ----------

// Read a free-text date ("1986-12-08", "15-21 December 1986", "photos 1870s-1984", "道光... = 8 August 1846")
// into {y, m, d, y1, raw}. y is null if the text has no year.
export function parseDate(raw) {
  const out = { raw: raw || '', y: null, m: null, d: null, y1: null };
  if (!raw) return out;
  let s = raw;
  const eq = s.match(/=\s*([^;(]*\b(1[5-9]\d\d|20[0-2]\d)\b)/);
  if (eq) s = eq[1];
  // drop "read 2026-..", "consulted 2026-.." when an earlier date is there
  const cut = s.search(/\b(read|consulted|retrieved|accessed)\b/i);
  if (cut > 0 && new RegExp(YR).test(s.slice(0, cut))) s = s.slice(0, cut);
  const cands = [];
  let m;
  const iso = new RegExp(`\\b${YR}-(\\d\\d)(?:-(\\d\\d))?\\b`, 'g');
  while ((m = iso.exec(s))) cands.push({ i: m.index, y: +m[1], m: +m[2] <= 12 ? +m[2] : null, d: m[3] ? +m[3] : null });
  const dmy = new RegExp(`\\b(\\d{1,2})(?:\\s*[-–]\\s*\\d{1,2})?\\s+${MON}\\s*,?\\s+${YR}\\b`, 'gi');
  while ((m = dmy.exec(s))) cands.push({ i: m.index, y: +m[3], m: MONTHS[m[2].toLowerCase().replace('.', '')], d: +m[1] });
  const mdy = new RegExp(`\\b${MON}\\s+(\\d{1,2}),?\\s+${YR}\\b`, 'gi');
  while ((m = mdy.exec(s))) cands.push({ i: m.index, y: +m[3], m: MONTHS[m[1].toLowerCase().replace('.', '')], d: +m[2] });
  const my = new RegExp(`\\b${MON}\\s+${YR}\\b`, 'gi');
  while ((m = my.exec(s))) cands.push({ i: m.index, y: +m[2], m: MONTHS[m[1].toLowerCase().replace('.', '')], d: null });
  const y = new RegExp(`(?<![\\d$,])(?<!\\d\\.)${YR}(?:s|’s|'s)?(?![\\d,])`, 'g');
  while ((m = y.exec(s))) cands.push({ i: m.index, y: +m[1], m: null, d: null });
  if (!cands.length) return out;
  // the earliest position wins; at one position, the most precise
  cands.sort((a, b) => a.i - b.i || (b.d != null) - (a.d != null) || (b.m != null) - (a.m != null));
  const first = cands[0];
  // a full date that holds the first year (e.g. "15-21 December 1986") gives the month and day
  const precise = cands.find((c) => c.y === first.y && c.m && c.i - first.i < 40) || first;
  Object.assign(out, { y: first.y, m: precise.m, d: precise.d });
  const range = s.match(new RegExp(`${YR}(?:s|-\\d\\d(?:-\\d\\d)?)?\\s*(?:-|–|—|to|until)\\s*(?:\\d{1,2}\\s+${MON}\\s+|${MON}\\s+)?${YR}`, 'i'));
  if (range) {
    const a = +range[1], b = +range[range.length - 1];
    if (a === first.y && b > a) out.y1 = b;
  }
  return out;
}

// Years that a fact talks about: dates and years in its text (not counts like "1800 people").
const NOT_YEAR_AFTER = /^\s*(people|persons|households|families|residents|buildings|square|sq|feet|ft|foot|metres|meters|m\b|km|dollars|yuan|catties|units|shops|flats|structures|cases|hawkers|workers|members|children|pupils|students|beds|lights|tons|tonnes|kg|yards|men|women|homes|rooms|pages|copies|times|votes|signatures|households|dwellings|premises|stores|factories|clinics|dentists|doctors|police|officers|staff|addresses|items|files|photos|photographs)\b/i;
export function aboutYears(text) {
  const years = new Set();
  if (!text) return [];
  const re = /(?<![\d$,.#/])(1[6-9]\d\d|20[0-2]\d)(s)?(?![\d,]|\s*(?:sq|m²|%))/g;
  let m;
  while ((m = re.exec(text))) {
    const yv = +m[1];
    const before = text.slice(Math.max(0, m.index - 14), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 16);
    if (/\$\s*$|HK\$\s*$|No\.\s*$|no\.\s*$|p\.\s*$|pp\.\s*$|page\s*$|leaf\s*$|file\s*$|ref\.?\s*$/i.test(before)) continue;
    if (NOT_YEAR_AFTER.test(after)) continue;
    if (yv < 1840) {
      // early years only with a date word or a preposition before them
      if (!/(in|of|from|to|since|until|by|after|before|around|about|c\.|circa|year|dated|early|late|mid-|–|-)\s*$/i.test(before) && !new RegExp(MON + '\\s*$', 'i').test(before)) continue;
    }
    if (yv > 2026) continue;
    if (m[2]) for (let k = 0; k < 10; k++) years.add(yv + k > 2026 ? yv : yv + k);
    else years.add(yv);
  }
  return [...years].sort((a, b) => a - b);
}

// ---------- markdown helpers ----------

export function splitRow(line) {
  // split a table row on "|" that is not escaped and not inside `code`
  const cells = [];
  let cur = '', code = false;
  const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '`') code = !code;
    if (ch === '|' && !code) { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function stripMd(s) {
  return (s || '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .trim();
}

const TEXT_COL = /^(fact|facts|detail|what it says|key content|what it adds|content|what it gives)$/i;
const QUOTE_COL = /^(words in|quote|exact quote|caption \(exact\)|mark \(exact\))/i;
const PAGE_COL = /^(page|pages|where|pdf p\.|object|file|ref)$/i;
const LABEL_COL = /^(person|record|who|name in the article|item|part|section)$/i;

function tableRoles(header) {
  const h = header.map((c) => stripMd(c));
  const text = h.findIndex((c) => TEXT_COL.test(c));
  if (text < 0) return null;
  if (h.some((c) => /^x, y$/i.test(c))) return null; // map label tables
  const quote = h.findIndex((c, i) => i !== text && QUOTE_COL.test(c));
  const page = h.findIndex((c, i) => i !== text && PAGE_COL.test(c));
  const label = h.findIndex((c, i) => i !== text && i !== page && LABEL_COL.test(c));
  return { h, text, quote, page, label };
}

// ---------- the item fields ----------

const FIELD = /^- \*\*([^*:]+):\*\*\s?(.*)$/;

function readFields(lines, start, end) {
  // "- **Key:** value" bullets, with their indented continuation lines and sub-bullets
  const fields = {};
  const order = [];
  let cur = null;
  for (let i = start; i < end; i++) {
    const line = lines[i];
    const f = line.match(FIELD);
    if (f) {
      cur = f[1].trim();
      if (!(cur in fields)) order.push(cur);
      fields[cur] = fields[cur] ? fields[cur] + '\n' + f[2] : f[2];
      continue;
    }
    if (cur && /^\s{2,}\S/.test(line)) { fields[cur] += '\n' + line; continue; }
    if (line.trim() === '') { continue; }
    cur = null;
  }
  return { fields, order };
}

const FILE_DL = /^\s*- `([^`]+)` \((in git|in `local\/`, not in git)\): (.*?)(?:; (https?:\/\/\S+?))?(?:; (\d[\d,]*|\?) bytes)?(?:;|$)(.*)$/;
const FILE_ND = /^\s*- not downloaded(?: \(([^)]*)\))?: (.*?); (https?:\/\/\S+?)(?:;|$)(.*)$/;
const IMG = /\.(jpe?g|png|gif|webp)(\?|$)/i;
const TIF = /\.tiff?(\?|$)/i;
const PDF = /\.pdf(\?|$)/i;

export function fileKind(name) {
  if (IMG.test(name)) return 'image';
  if (TIF.test(name)) return 'tiff';
  if (PDF.test(name)) return 'pdf';
  if (/\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(name)) return 'audio';
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(name)) return 'video';
  if (/\.(html?|txt|json|csv|xml|md)(\?|$)/i.test(name)) return 'text';
  return 'other';
}

function readFiles(text) {
  const files = [];
  for (const line of (text || '').split('\n')) {
    let m = line.match(FILE_DL);
    if (m) {
      const lic = (m[6] || '').match(/licen[cs]e:\s*(.*)$/i);
      files.push({ name: m[1], where: m[2] === 'in git' ? 'git' : 'local', what: m[3], url: m[4] || '', licence: lic ? lic[1].trim() : '', kind: fileKind(m[1]) });
      continue;
    }
    m = line.match(FILE_ND);
    if (m) {
      const lic = (m[4] || '').match(/licen[cs]e:\s*(.*)$/i);
      files.push({ name: '', where: 'url', what: m[2], url: m[3], licence: lic ? lic[1].trim() : '', note: m[1] || '', kind: fileKind(m[3]) });
    }
  }
  return files;
}

function checkLevel(status) {
  const s = (status || '').toLowerCase();
  if (/second checker checked all|checked all \d+ facts|checked each fact|checked every fact/.test(s)) return 'all checked';
  if (/checker checked a sample|checked a sample/.test(s)) return 'sample checked';
  if (/catalogued, not read|not read/.test(s) && !/^\s*read\b/.test(s)) return 'not read';
  if (/\bread\b/.test(s)) return 'read';
  return 'older notes';
}

function kindOf(tree, cls) {
  const c = (cls || '').toLowerCase();
  if (tree === 'secondary') return c.startsWith('depiction') ? 'depiction' : 'secondary';
  if (c.startsWith('retrospective')) return 'retrospective';
  if (c.startsWith('depiction')) return 'depiction';
  return 'primary';
}

// language of a quote, from its script
export function scriptOf(s) {
  if (!s) return '';
  if (/[\u3040-\u30ff]/.test(s)) return 'Japanese';
  if (/[\u3400-\u9fff]/.test(s)) return 'Chinese';
  if (/[a-z]/i.test(s)) return 'English/Latin';
  return '';
}

// ---------- one file ----------

export function parseSourceFile(md, tree, folder) {
  const lines = md.replace(/\r/g, '').split('\n');
  const heads = [];
  lines.forEach((l, i) => {
    const m = l.match(/^(#{1,6})\s+(.*)$/);
    if (m) heads.push({ i, level: m[1].length, text: m[2].trim() });
  });
  const blockEnd = (k) => (k + 1 < heads.length ? heads[k + 1].i : lines.length);
  const subtreeEnd = (k) => {
    for (let j = k + 1; j < heads.length; j++) if (heads[j].level <= heads[k].level) return heads[j].i;
    return lines.length;
  };

  const h1 = heads.find((h) => h.level === 1);
  const title = h1 ? stripMd(h1.text) : folder;
  const firstH2 = heads.find((h) => h.level >= 2);
  const introEnd = firstH2 ? firstH2.i : lines.length;
  const intro = lines.slice(h1 ? h1.i + 1 : 0, introEnd).join('\n').trim();
  const meta = readFields(lines, h1 ? h1.i + 1 : 0, introEnd).fields;

  const src = {
    id: `${tree}/${folder}`, tree, folder, title, intro, meta,
    dateRaw: meta['Dates'] || meta['Date'] || meta['Date of the record'] || '',
    md, items: [], sections: [], twin: null,
  };
  src.date = parseDate(src.dateRaw.split('\n')[0]);
  if (!src.date.y && meta['Citation']) src.date = parseDate(stripMd(meta['Citation']));
  if (!src.date.y) {
    const fm = folder.match(/-(1[5-9]\d\d|20[0-2]\d)(?:-(1[5-9]\d\d|20[0-2]\d))?$/);
    if (fm) src.date = { raw: folder, y: +fm[1], m: null, d: null, y1: fm[2] ? +fm[2] : null };
  }

  // items: headings (level >= 2) whose own block has item fields
  const itemHeads = [];
  heads.forEach((h, k) => {
    if (h.level < 2) return;
    const { fields } = readFields(lines, h.i + 1, blockEnd(k));
    if (fields['Class'] || fields['Citation'] || fields['Date of the record']) itemHeads.push({ k, h, fields });
  });

  const notes = {
    id: '_notes', key: `${src.id}#_notes`, title: 'Folder notes: ' + title, src, line: 0, endLine: lines.length,
    fields: meta, status: meta['Status'] || '', cls: tree, kind: tree === 'secondary' ? 'secondary' : 'primary',
    date: src.date, dateRaw: src.dateRaw, dateFrom: 'folder', files: readFiles(meta['Files'] || ''), facts: [], leads: [], isNotes: true,
    citation: meta['Citation'] || '', link: meta['Link'] || '',
  };
  for (const { k, h, fields } of itemHeads) {
    const text = stripMd(h.text);
    const idm = text.match(/^([A-Za-z0-9][\w.-]*\d[\w.-]*|[a-z][a-z0-9-]*-[a-z0-9-]+):\s+(.*)$/);
    const status = fields['Status'] || '';
    const cls = (fields['Class'] || '').trim();
    let dateRaw = (fields['Date of the record'] || fields['Date'] || '').split('\n')[0];
    let date = parseDate(dateRaw), dateFrom = 'record';
    if (!date.y && fields['Citation']) { const c = parseDate(stripMd(fields['Citation'])); if (c.y) { date = c; dateFrom = 'citation'; } }
    if (!date.y) { date = { ...src.date }; dateFrom = 'folder'; }
    src.items.push({
      id: idm ? idm[1] : `line-${h.i + 1}`,
      key: '',
      title: idm ? idm[2] : text,
      src, line: h.i, endLine: subtreeEnd(k), level: h.level,
      fields, status, check: checkLevel(status),
      cls: cls.split(/[\s(]/)[0].toLowerCase() || tree,
      clsWhy: (cls.match(/\((.*)\)\s*$/) || [])[1] || '',
      kind: kindOf(tree, cls),
      dateRaw, date, dateFrom,
      citation: stripMd((fields['Citation'] || '').split('\n')[0]),
      link: (fields['Link'] || '').trim(),
      files: readFiles(fields['Files'] || ''),
      leads: (fields['Leads'] || '').split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean),
      facts: [],
    });
  }
  // ids must be unique in a file
  const seen = new Map();
  for (const it of src.items) {
    const n = (seen.get(it.id) || 0) + 1;
    seen.set(it.id, n);
    if (n > 1) it.id = `${it.id}~${n}`;
    it.key = `${src.id}#${it.id}`;
  }
  notes.check = checkLevel(notes.status);

  // the item that holds a line: the innermost item whose subtree has it
  const ranges = src.items.map((it) => [it.line, it.endLine, it]).sort((a, b) => a[0] - b[0]);
  const itemAt = (i) => {
    let found = null;
    for (const [a, b, it] of ranges) if (i > a && i < b) found = it;
    return found;
  };
  const trailAt = (i) => {
    const trail = [];
    for (const h of heads) {
      if (h.i >= i) break;
      while (trail.length && trail[trail.length - 1].level >= h.level) trail.pop();
      trail.push(h);
    }
    return trail.filter((h) => h.level >= 2);
  };
  // the headings above a fact, inside its item
  const sectionOf = (item, i) => trailAt(i).filter((h) => item.isNotes || h.i > item.line).map((h) => stripMd(h.text));

  // facts from tables
  let n = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!/^\|/.test(lines[i]) || !/^\|[\s:|-]*-[\s:|-]*\|?\s*$/.test(lines[i + 1] || '')) continue;
    const roles = tableRoles(splitRow(lines[i]));
    let j = i + 2;
    if (!roles) { while (j < lines.length && /^\|/.test(lines[j])) j++; i = j - 1; continue; }
    const item = itemAt(i) || notes;
    const section = sectionOf(item, i);
    for (; j < lines.length && /^\|/.test(lines[j]); j++) {
      const cells = splitRow(lines[j]);
      const text = cells[roles.text] || '';
      if (!text.trim()) continue;
      const extra = {};
      roles.h.forEach((h, c) => {
        if (c !== roles.text && c !== roles.quote && c !== roles.page && c !== roles.label && cells[c]) extra[h] = cells[c];
      });
      const label = roles.label >= 0 ? cells[roles.label] || '' : '';
      item.facts.push(makeFact(item, n++, {
        text: (label ? label + ': ' : '') + text,
        quote: roles.quote >= 0 ? cells[roles.quote] || '' : '',
        page: roles.page >= 0 ? cells[roles.page] || '' : '',
        extra, section, line: j,
      }));
    }
    i = j - 1;
  }

  // facts from bullets in "Key facts" style sections, outside items (the older files)
  heads.forEach((h, k) => {
    if (h.level < 2 || !/(key facts|^facts|facts and details|^details|what it gives|the comment|the five residents|testimony)/i.test(stripMd(h.text))) return;
    const end = blockEnd(k);
    let cur = null;
    const flush = () => {
      if (!cur) return;
      const item = itemAt(cur.line) || notes;
      if (item !== notes && item.facts.length) { cur = null; return; }
      const raw = cur.text.replace(/\s+/g, ' ').trim();
      const lab = raw.match(/^\*\*([^*]+?):?\*\*:?\s*(.*)$/);
      let page = '';
      if (lab) { const p = lab[1].match(/\(([^)]*\d[^)]*)\)\s*$/); if (p) page = p[1]; }
      const quotes = raw.match(/[“"]([^”"]{6,})[”"]/g) || [];
      item.facts.push(makeFact(item, n++, {
        text: lab ? stripMd(lab[1]) + ': ' + lab[2] : raw,
        quote: quotes.join(' … '), page, extra: {}, section: sectionOf(item, cur.line), line: cur.line, bullet: true,
      }));
      cur = null;
    };
    for (let i = h.i + 1; i < end; i++) {
      const l = lines[i];
      if (/^- /.test(l) && !FIELD.test(l)) { flush(); cur = { line: i, text: l.slice(2) }; }
      else if (cur && /^\s{2,}\S/.test(l)) cur.text += ' ' + l.trim();
      else if (/^\S/.test(l) || /^\|/.test(l)) flush();
    }
    flush();
  });

  src.notes = notes;
  src.allItems = [...src.items, notes].filter((it) => it.facts.length || !it.isNotes || it.files.length);
  // section index (H2) for the folder page
  src.sections = heads.filter((h) => h.level === 2).map((h) => ({ title: stripMd(h.text), line: h.i }));
  const twin = md.match(/\]\(\.\.\/\.\.\/(primary|secondary)-sources\/([^/)]+)\/SOURCE\.md\)/);
  if (twin && twin[2] === folder && twin[1] !== tree) src.twin = `${twin[1]}/${twin[2]}`;
  return src;
}

function makeFact(item, n, f) {
  const text = f.text.trim();
  return {
    id: `${item.key}~${n}`,
    item,
    n,
    text,
    plain: stripMd(text),
    quote: f.quote,
    page: stripMd(f.page),
    extra: f.extra,
    section: f.section,
    line: f.line,
    inferred: /\bINFERRED\b/.test(text),
    lang: scriptOf(f.quote),
    about: aboutYears(stripMd(text)),
    topics: [],
  };
}

// ---------- the whole set ----------

export function buildIndex(files) {
  // files: [{tree, folder, md}]
  const sources = files.map((f) => parseSourceFile(f.md, f.tree, f.folder));
  const byId = new Map(sources.map((s) => [s.id, s]));
  for (const s of sources) {
    if (!s.twin) {
      const other = `${s.tree === 'primary' ? 'secondary' : 'primary'}/${s.folder}`;
      if (byId.has(other)) s.twin = other;
    }
  }
  const items = [];
  const facts = [];
  for (const s of sources) {
    for (const it of s.allItems) {
      items.push(it);
      for (const f of it.facts) facts.push(f);
    }
  }
  return { sources, byId, items, facts };
}
