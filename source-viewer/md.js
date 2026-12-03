// A small Markdown renderer for the SOURCE.md files: headings, paragraphs, lists, tables, code, bold,
// italic, links and bare URLs. It escapes all HTML first. Links to other SOURCE.md files go to the
// viewer's own pages.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// a link target in a SOURCE.md, as a viewer route or a file path
export function linkTarget(href, tree, folder) {
  if (/^https?:/i.test(href)) return { href, ext: true };
  const m = href.match(/(?:\.\.\/)*(?:\.\.\/)?(primary|secondary)-sources\/([^/#)]+)\/(?:SOURCE\.md)?(?:#.*)?$/);
  if (m) return { href: `#/source/${m[1]}/${m[2]}` };
  if (/^SOURCE\.md|^#/.test(href)) return { href: `#/source/${tree}/${folder}` };
  if (/^(\.\.\/)+(docs|data|src|tools)\//.test(href) || /README\.md$/.test(href)) {
    return { href: '/' + href.replace(/^(\.\.\/)+/, ''), ext: true };
  }
  // a file of the folder
  return { href: `/${tree}-sources/${folder}/${href.replace(/^\.\//, '')}`, ext: true };
}

export function inline(s, ctx = {}) {
  // code spans first, so their contents stay as they are
  const codes = [];
  let t = String(s ?? '').replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = esc(t);
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const L = linkTarget(href.replace(/&amp;/g, '&'), ctx.tree, ctx.folder);
    return `<a href="${esc(L.href)}"${L.ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
  });
  t = t.replace(/(^|[\s(;,])((?:https?):\/\/[^\s<>"')\]]+[^\s<>"')\].,;:])/g, (_, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url}</a>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  t = t.replace(/\bINFERRED\b/g, '<mark class="inf">INFERRED</mark>');
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return t;
}

function splitCells(line) {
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

export function renderMd(md, ctx = {}) {
  const lines = String(md || '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  const para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '), ctx)}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { flush(); i++; continue; }
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) { flush(); const lv = Math.min(6, h[1].length + (ctx.shift || 0)); out.push(`<h${lv}>${inline(h[2], ctx)}</h${lv}>`); i++; continue; }
    if (/^\|/.test(l) && /^\|[\s:|-]*-[\s:|-]*\|?\s*$/.test(lines[i + 1] || '')) {
      flush();
      const head = splitCells(l);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(splitCells(lines[i++]));
      out.push('<div class="tablewrap"><table class="md"><thead><tr>' + head.map((c) => `<th>${inline(c, ctx)}</th>`).join('') +
        '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c, ctx)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      flush();
      // a list, with nesting by indent
      const stack = [];
      let html = '';
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && stack.length))) {
        const li = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (!li) { html = html.replace(/<\/li>$/, ' ' + inline(lines[i].trim(), ctx) + '</li>'); i++; continue; }
        const ind = li[1].length;
        const tag = /\d/.test(li[2]) ? 'ol' : 'ul';
        if (!stack.length || ind > stack[stack.length - 1].ind) {
          if (stack.length) html = html.replace(/<\/li>$/, '');
          stack.push({ ind, tag });
          html += `<${tag}>`;
        } else {
          while (stack.length > 1 && ind < stack[stack.length - 1].ind) {
            const s = stack.pop();
            html += `</${s.tag}></li>`;
          }
        }
        html += `<li>${inline(li[3], ctx)}</li>`;
        i++;
      }
      while (stack.length) { const s = stack.pop(); html += `</${s.tag}>` + (stack.length ? '</li>' : ''); }
      out.push(html);
      continue;
    }
    if (/^>\s?/.test(l)) { flush(); const q = []; while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${renderMd(q.join('\n'), ctx)}</blockquote>`); continue; }
    if (/^```/.test(l)) { flush(); const c = []; i++; while (i < lines.length && !/^```/.test(lines[i])) c.push(lines[i++]); i++; out.push(`<pre>${esc(c.join('\n'))}</pre>`); continue; }
    if (/^<!--/.test(l)) { i++; continue; }
    para.push(l.trim());
    i++;
  }
  flush();
  return out.join('\n');
}
