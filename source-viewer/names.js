// The names index: each "English (中文)" pair and each "中文 (English)" pair in the facts. The repo's rule
// puts the Chinese name beside the English name at its first mention, so these pairs name the places,
// streets, organizations, papers and people of the sources. A name is keyed by its Chinese characters.

const CJK = '[\\u3400-\\u9fff\\u3040-\\u30ff々〇・·]';
const EN_WORD = "[A-Z0-9][\\w'’.&-]*";
const CONNECT = '(?:of|the|and|for|de|du|on|in|to|&|la|le|von|van|Mc)';
const EN_FIRST = new RegExp(`((?:${EN_WORD}\\s+(?:${CONNECT}\\s+)*)*${EN_WORD})\\s*\\((${CJK}{2,}(?:\\s?${CJK}+)*)(?:[,;，、:][^)]*)?\\)`, 'g');
const ZH_FIRST = new RegExp(`(${CJK}{2,})\\s*\\(([A-Z][\\w'’.&-]*(?:\\s+[\\w'’.&-]+){0,5})\\)`, 'g');
const LEAD = /^(?:(?:The|A|An|In|On|At|From|To|By|Of|And|For|With|His|Her|Their|Its|This|That|These|Both|Each|But|Then|When|After|Before|Thus|Also|Near|Behind|Beside|Under|Over|Into|Outside|Inside|Via|Only|INFERRED)\s+)+/;

const GENERIC = new Set(['九龍', '九龍城', '城寨', '城砦', '寨城', '九龍城寨', '九龍城砦', '九龍寨城', '九龍砦城', '香港', '中國', '英國', '政府', '港府']);

export const NAME_TYPES = ['Street or place', 'Organization', 'Press or publication', 'Religion', 'School', 'Other'];

function typeOf(en, zh) {
  if (/\b(Temple|Church|Mission|Chapel|Shrine|Monastery|Gospel|Christian|Buddhist|Catholic)\b/.test(en) || /(廟|堂|教會|宮|寺|庵|觀)$/.test(zh)) return 'Religion';
  if (/\b(School|College|University|Kindergarten|Institute)\b/.test(en) || /(學校|學院|大學|書院|幼稚園|中學|小學|學)$/.test(zh)) return 'School';
  if (/\b(Pao|Po|Daily|News|Times|Post|Journal|Herald|Weekly|Magazine|Press|Evening|Morning|Standard|Gazette|Shimbun)\b/.test(en) || /(報|日報|晚報|周刊|週刊|雜誌|新聞)$/.test(zh)) return 'Press or publication';
  if (/\b(Association|Committee|Council|Board|Society|Department|Office|Bureau|Commission|Authority|Police|Company|Bank|Ltd|Limited|Corporation|Union|Federation|Club|Hospital|Centre|Center|Ministry|Government|Service|Services|Group|Fund|Trust|Party|Agency|Chamber|League|Guild|Station|Secretary|Director|Commissioner|Office)\b/.test(en) || /(會|局|署|處|部|公司|銀行|醫院|中心|政府|隊|所|社|組)$/.test(zh)) return 'Organization';
  if (/\b(Street|Road|Lane|Avenue|Path|Terrace|Square|Village|Tsuen|Estate|Hill|Bay|Wall|Gate|Park|Bridge|District|Building|Mansion|House|Court|Garden|Gardens)\b/.test(en) || /[街道路巷里村邨山灣門橋區樓]$/.test(zh)) return 'Street or place';
  return 'Other';
}

export function buildNames(facts) {
  const byZh = new Map();
  const add = (zh, en, f) => {
    // keep the last sentence ("City. Jackie Pullinger" -> "Jackie Pullinger"), but not after "No." or "St."
    const parts = en.split(/(?<=\.)\s+(?=[A-Z])/);
    let k = parts.length - 1;
    while (k > 0 && /(?:^|\s)(?:No|St|Mt|Dr|Mr|Mrs|Ms|Rd|Co|Ltd|Bros|Jr|Sr|Ft|[A-Z])\.$/.test(parts[k - 1])) k--;
    en = parts.slice(k).join(' ');
    en = en.replace(LEAD, '').replace(/^['‘’"“]+|['‘’"”.,;:]+$/g, '').trim();
    if (/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d/.test(en) || /^\d+(st|nd|rd|th)?\b/.test(en) && !/^No/.test(en)) return;
    if (!en || en.length < 2 || /^[0-9]/.test(en) || /^(INFERRED|Words|Page|Note)$/.test(en)) return;
    let n = byZh.get(zh);
    if (!n) byZh.set(zh, (n = { zh, variants: new Map(), facts: new Set() }));
    n.variants.set(en, (n.variants.get(en) || 0) + 1);
    n.facts.add(f);
  };
  for (const f of facts) {
    const s = f.plain || '';
    let m;
    EN_FIRST.lastIndex = 0;
    while ((m = EN_FIRST.exec(s))) add(m[2].replace(/\s/g, ''), m[1], f);
    ZH_FIRST.lastIndex = 0;
    while ((m = ZH_FIRST.exec(s))) add(m[1], m[2], f);
  }
  // also count the facts that name a known name without the pair: its Chinese in the text or the quote.
  // Only names of 3 or more characters, and not the names of the City itself, which are in most quotes.
  const names = [...byZh.values()];
  const byBigram = new Map();
  for (const n of names) {
    if (n.zh.length < 3 || GENERIC.has(n.zh)) continue;
    const k = n.zh.slice(0, 2);
    if (!byBigram.has(k)) byBigram.set(k, []);
    byBigram.get(k).push(n);
  }
  for (const f of facts) {
    const hay = (f.plain || '') + ' ' + (f.quote || '');
    for (let i = 0; i < hay.length - 2; i++) {
      const c = hay.charCodeAt(i);
      if (c < 0x3400) continue;
      const list = byBigram.get(hay.slice(i, i + 2));
      if (!list) continue;
      for (const n of list) if (hay.startsWith(n.zh, i)) n.facts.add(f);
    }
  }
  const out = names.map((n) => {
    const variants = [...n.variants.entries()].sort((a, b) => b[1] - a[1]);
    const en = variants[0][0];
    return { zh: n.zh, en, variants: variants.map((v) => v[0]), type: typeOf(en, n.zh), count: n.facts.size, facts: [...n.facts] };
  });
  out.sort((a, b) => b.count - a.count || a.en.localeCompare(b.en));
  return out;
}
