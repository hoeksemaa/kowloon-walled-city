// Topics by keyword rules (John, 2026-12-02: keyword rules, not AI tags). A fact has a topic if its text or
// its quote has one of the words of the topic. English words match at word edges (a "\w*" is a prefix
// match); Chinese words match anywhere. The viewer shows the words that matched, so each tag can be checked.

const T = (name, en, zh = []) => ({ name, en, zh });

export const TOPICS = [
  T('Water', ['water\\w*', 'wells', 'well water', 'standpipes?', 'taps?', 'hydrants?', 'pumps?', 'pumping'],
    ['食水', '水喉', '自來水', '水井', '水管', '水費', '水錶', '供水', '制水', '街喉', '水泵']),
  T('Electricity & light', ['electric\\w*', 'power supply', 'power lines?', 'power cuts?', 'CLP', 'China Light', 'wiring', 'wires?', 'lamps?', 'street ?lights?', 'lighting', 'light bulbs?', 'neon', 'generators?'],
    ['電力', '電燈', '中華電力', '電線', '電錶', '供電', '停電', '偷電', '街燈', '光管']),
  T('Fire', ['fires?', 'blaze\\w*', 'firem[ae]n', 'fire services?', 'fire brigade', 'arson\\w*', 'burn(?:ed|t|ing|s)?', 'fire escapes?'],
    ['火警', '火災', '失火', '消防', '縱火', '焚', '起火', '大火']),
  T('Police & crime', ['police\\w*', 'policing', 'constables?', 'robber\\w*', 'crimes?', 'criminal\\w*', 'arrest\\w*', 'raids?', 'raided', 'murder\\w*', 'theft\\w*', 'thie(?:f|ves)', 'corrupt\\w*', 'ICAC', 'patrol\\w*', 'stabb\\w*'],
    ['警察', '警方', '警署', '差館', '罪案', '犯罪', '拘捕', '搶劫', '掃蕩', '廉政', '劫案', '罪犯', '探員', '警員']),
  // The four vice topics (John, 2026-12-02: gangs, drugs, gambling and prostitution, each with its own words).
  // Bare "vice" is left out: in the facts it is mostly "Vice-Minister" or "Vice-Chairman". 牌九 and 天九 are left
  // out: they also hit 門牌九十八號 and 昨天九龍. The words with simplified characters are for the mainland quotes.
  T('Gangs & triads', ['triads?', 'gangs?', 'gangsters?', '14k', 'Sun Yee On', 'San Yee On', 'Yee On', 'Wo Shing Wo', 'Wo Hop To', 'Wo On Lok', 'King Yee', 'Big Circle', 'secret societ(?:y|ies)', 'protection money', 'underworld', 'mafia', 'thugs?', 'loan ?shark\\w*', 'rackets'],
    ['黑社會', '黑社会', '三合會', '三合会', '十四K', '新義安', '新义安', '和勝和', '和安樂', '大圈仔', '保護費', '保护费', '古惑仔', '爛仔', '字頭', '開片', '黑幫', '黑帮', '幫派', '帮派', '堂口', '紅棍', '四九仔', '陀地']),
  T('Drugs', ['drugs?', 'narcotic\\w*', 'heroin', 'opium', 'divans?', 'addicts?', 'addiction', 'morphine', 'opium dens?', 'drug dens?', 'heroin dens?', 'chasing the dragon', 'junk(?:ies|ie|y)', 'methadone', 'traffick\\w*', 'pushers?', 'drug dealers?', 'red pills?', 'white powder', 'jumping powder', 'mandrax', 'methaqualone', 'cannabis', 'marijuana', 'cocaine', 'barbiturates?', 'amphetamines?', 'detox\\w*', 'syringes?'],
    ['毒品', '白粉', '鴉片', '鸦片', '道友', '吸毒', '販毒', '贩毒', '毒竇', '毒窟', '煙格', '烟格', '粉格', '海洛英', '海洛因', '追龍', '追龙', '戒毒', '煙館', '粉檔', '嗎啡', '毒癮', '毒瘾', '癮君子', '紅丸', '針筒', '毒販', '毒贩', '製毒', '黃賭毒', '黄賭毒', '黄赌毒']),
  T('Gambling', ['gambl\\w*', 'gaming', 'casinos?', 'mah-?jong\\w*', 'fan-?tan', 'dice', 'pai ?gow', 'betting', 'bookmak\\w*'],
    ['賭', '麻雀館', '雀館', '打麻雀', '麻將', '番攤', '投注']),
  T('Prostitution & sex trade', ['brothels?', 'prostitut\\w*', 'whores?', 'sex workers?', 'sex trade', 'sex shows?', 'pimps?', 'procuress\\w*', 'strip-?tease', 'strip shows?', 'strippers?', 'blue films?', 'pornograph\\w*', 'obscen\\w*', 'bar girls?'],
    ['妓', '娼', '色情', '脫衣', '脱衣', '賣淫', '卖淫', '嫖', '淫褻', '艷舞', '一樓一鳳', '真人表演', '龜婆', '私寨', '鳳姐', '應召', '馬伕', '黃賭毒', '黄賭毒', '黄赌毒']),
  T('Dentists & doctors', ['dentists?', 'dental', 'dentistry', 'doctors?', 'clinics?', 'unlicensed', 'unregistered', 'medic\\w*', 'herbal\\w*', 'physicians?', 'pharmac\\w*', 'injections?', 'teeth', 'tooth'],
    ['牙醫', '牙科', '鑲牙', '醫生', '醫務所', '診所', '中醫', '西醫', '無牌', '藥房', '牙齒']),
  T('Health & disease', ['health\\w*', 'hospitals?', 'diseases?', 'illness\\w*', 'sick\\w*', 'cholera', 'tuberculosis', 'epidemic\\w*', 'infect\\w*', 'mental\\w*'],
    ['醫院', '疾病', '病人', '霍亂', '肺癆', '傳染', '健康']),
  T('Sanitation & rubbish', ['sanita\\w*', 'sewage', 'sewers?', 'sewerage', 'drains?', 'drainage', 'rubbish', 'refuse', 'garbage', 'toilets?', 'latrines?', 'hygien\\w*', 'rats?', 'floods?', 'flooding', 'flooded', 'filth\\w*', 'night soil', 'cockroach\\w*'],
    ['衛生', '衞生', '垃圾', '渠', '廁所', '老鼠', '水浸', '污水', '糞', '曱甴']),
  T('Food & eating', ['food\\w*', 'restaurants?', 'caf[eé]s?', 'tea ?houses?', 'fish ?balls?', 'noodles?', 'rice', 'dim sum', 'meat', 'pork', 'bakery', 'bakeries', 'cakes?', 'sweets', 'candy', 'eating houses?', 'cook\\w*', 'kitchens?', 'meals?', 'beef', 'chickens?', 'ducks?', 'tea', 'soup', 'dog ?meat'],
    ['食品', '食物', '飲食', '食店', '飯', '茶樓', '茶餐廳', '魚蛋', '麵', '餅', '糖果', '酒家', '餐廳', '肉', '狗肉']),
  T('Factories & work', ['factor(?:y|ies)', 'workshops?', 'manufactur\\w*', 'industr\\w*', 'workers?', 'labou?r\\w*', 'wages?', 'employ\\w*', 'jobs?', 'looms?', 'weav\\w*', 'plastic\\w*', 'metal\\w*', 'garments?', 'textiles?', 'machines?', 'machinery'],
    ['工廠', '工場', '工人', '工業', '製造', '織', '塑膠', '五金', '製衣', '工作', '機器']),
  T('Shops & trade', ['shops?', 'stores?', 'stalls?', 'hawk\\w*', 'business\\w*', 'trades?', 'trading', 'traders?', 'markets?', 'sell\\w*', 'sold', 'customers?', 'barbers?', 'goods', 'merchants?'],
    ['商店', '店舖', '舖', '鋪', '小販', '生意', '商戶', '商號', '顧客', '市場']),
  T('Buildings & housing', ['buildings?', 'storeys?', 'stor(?:ey|ies)', 'floors?', 'flats?', 'roofs?', 'rooftops?', 'stair\\w*', 'apartments?', 'tenements?', 'huts?', 'squatt\\w*', 'structures?', 'landlords?', 'tenants?', 'blocks?', 'lifts?', 'elevators?', 'houses?', 'homes?', 'rooms?'],
    ['樓宇', '大廈', '樓房', '天台', '樓梯', '單位', '木屋', '寮屋', '屋宇', '房屋', '升降機', '業主', '住宅']),
  T('Streets & lanes', ['streets?', 'lanes?', 'alley\\w*', 'roads?', 'passages?', 'paths?', 'walkways?', 'entrances?'],
    ['街', '巷', '街道', '通道', '路口']),
  T('Population & census', ['population\\w*', 'census\\w*', 'by-census', 'residents?', 'inhabitants?', 'households?', 'registration', 'surveys?', 'surveyed', 'people living'],
    ['人口', '普查', '居民', '住戶', '戶口', '登記', '居住']),
  T('Clearance & demolition', ['clearance\\w*', 'demoli\\w*', 'bulldoz\\w*', 'evict\\w*', 'clear(?:ed|ing)', 'pulled down', 'knocked down', 'move out', 'moved out', 'vacat\\w*'],
    ['清拆', '拆卸', '拆除', '清場', '遷拆', '遷出', '拆樓', '收地']),
  T('Compensation & rehousing', ['compensat\\w*', 'rehous\\w*', 'resettle\\w*', 'ex[ -]gratia', 'allowances?', 'public housing', 'housing estates?', 'Housing Authority', 'Housing Department', 'housing'],
    ['賠償', '補償', '安置', '徙置', '搬遷', '公屋', '房屋署', '房委會', '特惠', '津貼']),
  T('Protest & petitions', ['protest\\w*', 'petition\\w*', 'demonstrat\\w*', 'sit-ins?', 'rall(?:y|ies)', 'complain\\w*', 'objections?', 'opposed', 'oppos\\w*', 'appeals?', 'resist\\w*', 'refus\\w*'],
    ['請願', '抗議', '示威', '靜坐', '不滿', '反對', '投訴', '爭取']),
  T('Sovereignty & China', ['sovereign\\w*', 'jurisdiction\\w*', 'treat(?:y|ies)', 'Convention', 'Beijing', 'Peking', 'Chinese government', 'Chinese authorities', 'Foreign Office', 'Foreign Ministry', 'diplomat\\w*', 'Joint Declaration', 'Xinhua', 'Guangdong', 'Canton', 'Kwangtung', 'Nationalist', 'Kuomintang', 'Communist\\w*', 'protests? from China', 'mainland'],
    ['主權', '管轄', '條約', '外交部', '新華社', '聯合聲明', '北京', '中國政府', '中方', '廣東', '國民政府', '中央']),
  T('Government & officials', ['government\\w*', 'departments?', 'officials?', 'councils?', 'councillors?', 'LegCo', 'Legislative Council', 'District Board', 'Urban Council', 'Governor', 'ordinances?', 'Secretary', 'administration', 'Colonial', 'civil servants?', 'officers?', 'licen[cs]\\w*'],
    ['政府', '港府', '議員', '區議會', '市政局', '立法局', '總督', '署長', '官員', '當局', '牌照']),
  T('Kaifong & associations', ['kai ?fong\\w*', 'associations?', 'committees?', 'welfare', 'mutual aid', 'guilds?', 'clans?', 'chambers? of commerce', 'unions?', 'societ(?:y|ies)'],
    ['街坊', '福利', '委員會', '協會', '互助', '同鄉會', '商會', '工會', '社團']),
  T('Religion & temples', ['temples?', 'church\\w*', 'missions?', 'missionar\\w*', 'christian\\w*', 'gospel', 'priests?', 'pastors?', 'nuns?', 'Tin Hau', 'shrines?', 'worship\\w*', 'gods?', 'goddess', 'Buddh\\w*', 'Tao\\w*', 'Pullinger', 'joss', 'incense', 'prayers?', 'pray\\w*'],
    ['廟', '教會', '天后', '佈道', '福音', '神壇', '拜神', '神像', '佛教', '佛堂', '道觀', '香燭', '禮拜', '基督']),
  T('Schools & children', ['schools?', 'children', 'child', 'kids?', 'pupils?', 'students?', 'teachers?', 'kindergartens?', 'education\\w*', 'youths?', 'boys?', 'girls?', 'babies', 'baby', 'playground\\w*'],
    ['學校', '兒童', '學生', '幼稚園', '小學', '教師', '青年', '童', '孩子', '學童', '老師']),
  T('Old age', ['old people', 'elderly', 'aged', 'old (?:men|man|women|woman)', 'old age', 'pensioners?', "old people's", 'widows?'],
    ['老人', '長者', '老婦', '老翁', '老人家', '寡婦', '婆婆', '伯伯']),
  T('Money & prices', ['HK\\$', '\\$\\s?\\d', 'dollars?', 'price\\w*', 'costs?', 'costing', 'rents?', 'rented', 'rental', 'fees?', 'paid', 'pay', 'payment\\w*', 'cheap\\w*', 'expensive', 'incomes?', 'salar(?:y|ies)', 'loans?', 'debts?', 'mortgage\\w*', 'bought', 'buy\\w*', 'purchas\\w*'],
    ['港元', '萬元', '千元', '百元', '租金', '價錢', '價格', '費用', '收入', '工資', '月薪', '樓價', '買', '賣', '元']),
  T('Walls, Yamen & old fort', ['yamen', 'walls?', 'forts?', 'fortress\\w*', 'garrison\\w*', 'magistrate\\w*', 'cannons?', 'Qing', "Ch'ing", 'Manchu', 'mandarin\\w*', 'almshouse', 'south gate', 'east gate', 'gates?', 'Lung Tsun', 'watchtowers?', 'soldiers?', 'troops?'],
    ['衙門', '城牆', '城門', '寨城', '九龍寨', '炮', '大鵬', '清朝', '龍津', '兵', '官署']),
  T('Kai Tak & aircraft', ['Kai Tak', 'airport\\w*', 'aircraft', 'aeroplanes?', 'airplanes?', 'planes?', 'flight paths?', 'height limit\\w*', 'height restriction\\w*', 'airlines?', 'jets?', 'runway\\w*', 'approach'],
    ['啟德', '機場', '飛機', '航機', '高度限制']),
  T('Weather', ['weather', 'rain\\w*', 'typhoon\\w*', 'storms?', 'temperatures?', 'humid\\w*', 'cold', 'hot', 'winds?', 'windy', 'Observatory', 'sunshine', 'sunny', 'fog\\w*', 'cloud\\w*', 'winter', 'summer', 'heat'],
    ['天氣', '雨', '颱風', '風球', '氣溫', '天文台', '寒冷', '炎熱', '冬至', '寒流']),
  T('Photos, film & media', ['photo\\w*', 'films?', 'filmed', 'filming', 'cameras?', 'TV', 'television', 'documentar\\w*', 'videos?', 'broadcast\\w*', 'radio', 'newspapers?', 'journalists?', 'reporters?', 'magazines?', 'press'],
    ['拍攝', '電影', '攝影', '電視', '記者', '報紙', '電台', '報導', '報道', '相片', '照片']),
  T('Park & heritage', ['parks?', 'heritage', 'museums?', 'gardens?', 'monuments?', 'exhibitions?', 'archaeolog\\w*', 'excavat\\w*', 'relics?', 'preserv\\w*', 'conserv\\w*', 'antiquit\\w*'],
    ['公園', '古蹟', '文物', '博物館', '考古', '保存', '保留', '遺址']),
  T('Family & home life', ['famil(?:y|ies)', 'wives', 'wife', 'husbands?', 'sons?', 'daughters?', 'mothers?', 'fathers?', 'married', 'marriage', 'weddings?', 'born', 'grand(?:mother|father|son|daughter|children|parents)\\w*', 'brothers?', 'sisters?', 'parents?', 'beds?', 'sleep\\w*', 'neighbou?rs?'],
    ['家庭', '太太', '妻子', '丈夫', '兒子', '女兒', '結婚', '母親', '父親', '家人', '一家', '子女', '鄰居']),
  T('Migrants & origins', ['refugees?', 'immigra\\w*', 'illegal immigrants?', 'mainland\\w*', 'Chiu ?Chow', 'Teochew', 'Hakka', 'Fujian\\w*', 'Fukien\\w*', 'Shanghai\\w*', 'identity cards?', 'came from', 'fled', 'escaped'],
    ['難民', '偷渡', '新移民', '潮州', '客家', '福建', '身份證', '大陸', '內地', '逃']),
  T('Death & accidents', ['died', 'dead', 'deaths?', 'killed', 'bod(?:y|ies)', 'corpses?', 'funeral\\w*', 'coffins?', 'suicides?', 'accidents?', 'collaps\\w*', 'injur\\w*', 'hurt', 'wounded', 'fell'],
    ['死', '屍', '喪', '意外', '倒塌', '受傷', '跌', '棺']),
];

// A single-word term is tested once against each distinct word of the facts (fast); a term with a space,
// a hyphen, a "$" or an apostrophe is a regex over the whole text.
const SINGLE = /^[a-z0-9\\w*?()|:[\]é]+$/;
for (const t of TOPICS) {
  const terms = t.en.map((w) => w.toLowerCase());
  const single = terms.filter((w) => SINGLE.test(w) && !/[ $'’-]/.test(w));
  const multi = terms.filter((w) => !single.includes(w));
  t.wordRe = single.length ? new RegExp(`^(?:${single.join('|')})$`) : null;
  t.multiRe = multi.length ? new RegExp(`(?<![\\w$])(?:${multi.join('|')})(?!\\w)`, 'g') : null;
}

// Tag each fact: fact.topics = [names], fact.topicHits = {name: [matched words]}
export function tagTopics(facts) {
  const wordTopics = new Map(); // word -> [topic names]
  const tokens = facts.map((f) => {
    const low = ((f.plain || '') + ' ' + (f.quote || '')).toLowerCase();
    return { low, words: new Set(low.match(/[a-z0-9_é]+/g) || []) };
  });
  for (const { words } of tokens) {
    for (const w of words) {
      if (wordTopics.has(w)) continue;
      const hit = [];
      for (const t of TOPICS) if (t.wordRe && t.wordRe.test(w)) hit.push(t.name);
      wordTopics.set(w, hit);
    }
  }
  facts.forEach((f, k) => {
    const { low, words } = tokens[k];
    const zh = (f.plain || '') + ' ' + (f.quote || '');
    const hits = {};
    for (const w of words) for (const name of wordTopics.get(w)) (hits[name] ||= new Set()).add(w);
    for (const t of TOPICS) {
      if (t.multiRe) {
        t.multiRe.lastIndex = 0;
        let m;
        while ((m = t.multiRe.exec(low))) { (hits[t.name] ||= new Set()).add(m[0]); if (hits[t.name].size > 6) break; }
      }
      if (/[\u3400-\u9fff]/.test(zh)) for (const w of t.zh) if (zh.includes(w)) (hits[t.name] ||= new Set()).add(w);
    }
    f.topics = TOPICS.filter((t) => hits[t.name]).map((t) => t.name);
    f.topicHits = {};
    for (const name of f.topics) f.topicHits[name] = [...hits[name]].slice(0, 6);
  });
}
