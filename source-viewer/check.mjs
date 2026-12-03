// Parse all SOURCE.md files with the viewer's parser and print the counts.
//   node source-viewer/check.mjs            the counts
//   node source-viewer/check.mjs --dates    the record dates that give no year
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex, KINDS } from './parse.js';
import { tagTopics, TOPICS } from './topics.js';
import { buildNames } from './names.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [];
for (const tree of ['primary', 'secondary']) {
  const dir = join(ROOT, `${tree}-sources`);
  for (const folder of readdirSync(dir).sort()) {
    const p = join(dir, folder, 'SOURCE.md');
    if (existsSync(p)) files.push({ tree, folder, md: readFileSync(p, 'utf8') });
  }
}
const t0 = Date.now();
const idx = buildIndex(files);
tagTopics(idx.facts);
const names = buildNames(idx.facts);
const ms = Date.now() - t0;
const count = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {});
console.log(`${idx.sources.length} folders, ${idx.items.length} items, ${idx.facts.length} facts (${ms} ms)`);
console.log('facts by kind', count(idx.facts, (f) => f.item.kind));
console.log('items by kind', count(idx.items, (i) => i.kind));
console.log('facts by check', count(idx.facts, (f) => f.item.check));
console.log('facts by lang', count(idx.facts, (f) => f.lang || '-'));
console.log('inferred', idx.facts.filter((f) => f.inferred).length);
console.log('items with a year', idx.items.filter((i) => i.date.y).length, 'of', idx.items.length);
console.log('facts with about years', idx.facts.filter((f) => f.about.length).length);
console.log('facts with a topic', idx.facts.filter((f) => f.topics.length).length);
console.log('topics', Object.fromEntries(TOPICS.map((t) => [t.name, idx.facts.filter((f) => f.topics.includes(t.name)).length])));
console.log('names', names.length, names.slice(0, 15).map((n) => `${n.en} (${n.zh}) ${n.count}`).join('; '));
console.log('notes items with facts', idx.items.filter((i) => i.isNotes && i.facts.length).map((i) => `${i.src.id} ${i.facts.length}`).join(', '));
const files2 = idx.items.flatMap((i) => i.files);
console.log('files', files2.length, count(files2, (f) => `${f.where}:${f.kind}`));
if (process.argv.includes('--dates')) {
  for (const it of idx.items) if (!it.date.y) console.log('  no year:', it.key, JSON.stringify(it.dateRaw));
}
if (process.argv.includes('--sample')) {
  for (let k = 0; k < 12; k++) {
    const f = idx.facts[Math.floor(Math.random() * idx.facts.length)];
    console.log('\n', f.item.key, '|', f.page, '|', f.text.slice(0, 160), '|', f.quote.slice(0, 80), '| about', f.about.join(','), '| topics', f.topics.join(','));
  }
}
if (!idx.facts.length) process.exit(1);
