// The people of the City in the week of 15 to 21 December 1986, on the definitive structure.
//
// SOURCED: "28,200 occupants residing in 8800 separate apartments" in January 1987 (City of
// Darkness Revisited, p340), and "just over 33,000" with the people who worked in the City but
// lived elsewhere (p339): thus about 4,800 come in to work each day. Police on the beat (pp251,
// 283), the 10 sweepers of the Urban Services Department (市政總署) (p104), the refuse collectors
// (p93), the meter readers (p98), and patients from outside (p242).
// INFERRED: the size of each household (from the floor area of its flat), the share of each
// role, the age of each person, and which workplace each worker goes to.
//
// The crowd has no names: no source names these people. Only the real people of
// data/people.json have names and stories; data/routines.json gives their homes, workplaces and
// weeks.
import { mulberry32 } from '../util.js';
import { mainsTap } from './routines.js';

export const RESIDENTS = 28200;
export const DAY_WORKERS = 4800;

// The roles of the residents. Their shares follow from the households (makeHousehold); the
// shares here are only the old guesses, kept for the checks. "Most residents work in the urban
// areas", outside the City (Chan Hip Ping (陳協平), p180).
export const ROLES = {
  child: { label: 'young child', share: 0.08, ages: [1, 5] },
  student: { label: 'schoolchild', share: 0.2, ages: [6, 18] },
  worker_out: { label: 'works outside the City', share: 0.27, ages: [17, 60] },
  worker_in: { label: 'factory or workshop hand in the City', share: 0.08, ages: [15, 65] },
  shopkeeper: { label: 'keeps a shop or a business in the City', share: 0.04, ages: [25, 70] },
  homemaker: { label: 'homemaker', share: 0.15, ages: [22, 65] },
  elder: { label: 'elder', share: 0.18, ages: [62, 90] },
  carrier: { label: 'water carrier, paid to carry drinking water up the stairs (p108)', share: 0, ages: [22, 55] },
  // The women of the one-woman brothels (the 1986 study, p63; see SEX_TRADE below).
  sex_worker: { label: 'woman who sells sex in her own room, a one-woman brothel (1986 study, p63; INFERRED)', share: 0, ages: [25, 58] },
};

// ---- the sex trade of 1986 (John, 2026-12-04) ----
// "prostitutes are still found waiting for customers especially on Lung Shing Road (龍城路)", and
// 10 arrests for one-woman brothels in the first seven months of 1986 (Redevelopment of Kowloon
// Walled City: a feasibility study, August 1986, p63). "By 1990 only the older ones were left"
// (a policeman, City of Darkness Revisited, p251); the police in 1987: vice "has improved
// compared with before" (大公報, 19 January 1987). No source counts the people. The estimate
// (INFERRED): about 18 one-woman rooms (data/room_uses.json: A81 and V01-V17), each with one
// woman who lives in it; 2 in 3 of them also wait for men on Lung Shing Road in the evening; 7
// more women come from outside to wait there (about 25 women in all); and 6 pimps or minders.
// The sources also tell of child prostitutes in 1985 (p251): the model does not show them.
export const SEX_TRADE = { street_woman: 7, pimp: 6 };

// The people who come in from outside. n: how many. The day workers are 33,000 less 28,200
// (pp339-340). Six police, "two people on each of the three beats a day" (p251), and the 10 sweepers (p104).
// The patients: "I treat around 30 patients a day, though when it's busy it can be as many as
// 50", "mostly from outside" (p187), and there were "more than 80 of us - both doctors and
// dentists" (p187): about 2,400 a day. The others are INFERRED.
export const OUTSIDERS = {
  day_worker: { label: 'workshop hand who lives outside the City', n: DAY_WORKERS, ages: [16, 60] },
  police: { label: 'police constable on the beat (pp251, 283)', n: 6, ages: [22, 45] },
  sweeper: { label: 'street sweeper of the Urban Services Department (p104)', n: 10, ages: [30, 62] },
  refuse: { label: 'refuse collector of the Urban Services Department (p104)', n: 3, ages: [25, 60] },
  meter: { label: 'electricity meter reader (p98)', n: 2, ages: [25, 50] },
  patient: { label: 'patient from outside the City (pp187, 242)', n: 2400, ages: [3, 85] },
  // Taxi drivers at the cafés by Tung Tsing Road (東正道) (p294): how many is INFERRED.
  taxi: { label: 'taxi driver (p294)', n: 40, ages: [25, 60] },
  // Porters: "men carrying sacks of flour" were "an everyday sight" (p249). How many is INFERRED.
  porter: { label: 'porter (p249)', n: 24, ages: [20, 55] },
  // "A few heroin addicts remained in the City until the end" (p260). How many, their ages and
  // that they are men are INFERRED; Wong Wai Chung was "in my early twenties" (p259).
  addict: { label: 'heroin addict (pp258-260)', n: 12, ages: [20, 45] },
  // Former addicts who pray at the daily prayer of the St Stephen's Society (p263): "After I gave
  // up taking drugs, I still went to the Walled City to pray for drug addicts, and pay them
  // visits" (Wong Wai Chung, p261). How many is INFERRED ("a dozen pairs of eyes", p259).
  former_addict: { label: 'former heroin addict of the St Stephen\u2019s Society (pp261, 263)', n: 10, ages: [20, 45] },
  // the sex trade (SEX_TRADE above; INFERRED counts)
  street_woman: { label: 'woman from outside who waits for men on Lung Shing Road (1986 study, p63; INFERRED)', n: SEX_TRADE.street_woman, ages: [28, 58] },
  pimp: { label: 'pimp or minder of the sex trade (INFERRED)', n: SEX_TRADE.pimp, ages: [25, 50] },
};

// Workers in a workplace: one for each so many m² of floor (INFERRED). A workshop of 480 sq ft
// (45 m²) had seven full-time workers (Lam Leung Po (林良寶), room_research B50).
const M2_PER_WORKER = {
  plastics: 5, metal: 5, garment: 4, foodfac: 5, works: 6, shop: 14, eating: 7, office: 10,
  storage: 40, services: 12, dentist: 12, clinic: 12, medicine: 14, school: 15, religion: 20,
  community: 15, vice: 12,
};
// The categories whose owner or keeper is a 'shopkeeper'; the others take 'worker_in'.
const KEEPER = new Set(['shop', 'eating', 'office', 'medicine', 'services', 'dentist', 'clinic', 'storage']);

const pick = (r, a) => a[Math.floor(r() * a.length)];
const between = (r, a, b) => Math.round(a + r() * (b - a));

// The trade of a worker (INFERRED shares): outside the City, in a workshop of the City, or a
// shop or a business of the City. More women than men worked in the factories.
function workRole(r, sex) {
  const q = r();
  if (sex === 'm') return q < 0.68 ? 'worker_out' : q < 0.88 ? 'worker_in' : 'shopkeeper';
  return q < 0.62 ? 'worker_out' : q < 0.9 ? 'worker_in' : 'shopkeeper';
}

// The members of a household of n people: [{ role, age, sex, rel }], with .kind. The kinds come
// from the sources; their shares are INFERRED (no source counts them):
// - one person alone: an old woman or man (many lived alone, p309; a widower whose family is
//   in China, p233), or a worker;
// - an old couple;
// - old women who share a flat: "many of these are unmarried amahs who got together and bought
//   houses in the Walled City to use as communal residences" (Chan Hip Ping (陳協平), p178);
// - workers who share a room: "eight single men lived in a room of 200 square feet" (p289);
// - families: a couple and their children, often with a grandparent who minds the children,
//   for "it was common for both Walled City parents to work full-time" (p54).
// The elders: "About a third of the Walled City residents are over 60 years old" (p178), but the pastors
// counted "more than 600" elders in about 1979 (CNEC): the sources do not agree. The model
// gives about a fifth.
export function makeHousehold(n, r) {
  const M = [];
  const add = (role, age, sex, rel) => M.push({ role, age, sex, rel });
  if (n === 1) {
    if (r() < 0.72) add('elder', between(r, 62, 90), r() < 0.62 ? 'f' : 'm', 'lives alone');
    else { const sex = r() < 0.82 ? 'm' : 'f'; add(workRole(r, sex), between(r, 19, 60), sex, 'lives alone'); }
    M.kind = 'alone';
    return M;
  }
  const q = r();
  if (n === 2 && q < 0.36) {
    add('elder', between(r, 64, 88), 'm', 'husband'); add('elder', between(r, 61, 85), 'f', 'wife');
    M.kind = 'old couple';
    return M;
  }
  if ((n === 2 && q < 0.5) || (n === 3 && q < 0.08)) {
    for (let i = 0; i < n; i++) add('elder', between(r, 60, 86), 'f', 'shares the flat');
    M.kind = 'old women';
    return M;
  }
  if ((n === 2 && q < 0.6) || (n >= 3 && q < 0.14)) {
    const sex = r() < 0.88 ? 'm' : 'f';
    for (let i = 0; i < n; i++) add(workRole(r, sex), between(r, 18, 56), sex, 'shares the flat');
    M.kind = 'sharers';
    return M;
  }
  // a family
  const single = n === 2 && r() < 0.3;
  const fa = between(r, 26, 57), mo = Math.max(21, fa - between(r, 0, 8));
  const grand = !single && ((n >= 5 && r() < 0.8) || (n === 4 && r() < 0.5) || (n === 3 && r() < 0.3));
  let nk = n - (single ? 1 : 2) - (grand ? 1 : 0);
  if (n === 2 && !single) nk = 0;
  // the ages of the children: a gap of 1 to 3 years between them; the eldest at most 24 and
  // born when the mother was 19 or more, the youngest born when she was 42 or less
  const kids = [];
  const gaps = Array.from({ length: Math.max(0, nk - 1) }, () => between(r, 1, 3)), span = gaps.reduce((t, g) => t + g, 0);
  const lo = Math.max(0, mo - 42) + span, hi = Math.max(lo, Math.min(24, mo - 19));
  let a = Math.round(hi - (hi - lo) * r() ** 1.6);
  for (let i = 0; i < nk; i++) { kids.push(Math.max(0, a)); a -= gaps[i] || 0; }
  const small = kids.some((x) => x < 6);
  // with a grandparent to mind the children, the mother works more often (p54)
  const momRole = r() < (small ? (grand ? 0.3 : 0.6) : grand ? 0.15 : 0.35) ? 'homemaker' : workRole(r, 'f');
  if (!single || r() < 0.2) add(workRole(r, 'm'), fa, 'm', single ? 'father' : nk ? 'father' : 'husband');
  if (!single || M.length === 0) add(single ? (r() < 0.3 ? 'homemaker' : workRole(r, 'f')) : momRole, mo, 'f', nk ? 'mother' : 'wife');
  if (grand) { const sex = r() < 0.66 ? 'f' : 'm'; add('elder', Math.max(62, mo + between(r, 22, 32)), sex, sex === 'f' ? 'grandmother' : 'grandfather'); }
  for (const age of kids) {
    const sex = r() < 0.5 ? 'f' : 'm', rel = sex === 'f' ? 'daughter' : 'son';
    const role = age < 6 ? 'child' : age <= 16 ? 'student' : age <= 18 ? (r() < 0.45 ? 'student' : workRole(r, sex)) : workRole(r, sex);
    add(role, Math.max(1, age), sex, rel);
  }
  M.kind = nk ? 'family' : 'couple';
  return M;
}

export function buildPopulation(S, uses, nav, routines, people, seed = 1986) {
  const rng = mulberry32(seed);
  const persons = [];
  const placeOf = (key) => {
    if (!key) return null;
    if (key.startsWith('roof:')) {
      const b = +key.slice(5), node = nav.roof(b);
      return node >= 0 ? { kind: 'roof', node, b, k: S.list[b].n, key } : null;
    }
    const [b, k, u] = key.split(':').map(Number), node = nav.unit(b, k, u);
    return node >= 0 ? { kind: 'unit', node, b, k, u, key, cat: uses.get(b, k, u)?.cat } : null;
  };

  // ---- the homes and the workplaces ----
  // The homes of the real people (data/routines.json) take no household of the crowd: the
  // sources say who lived there.
  const realHomes = new Set(Object.values(routines?.people || {}).map((R) => R.home).filter(Boolean));
  const realKeys = new Set(Object.values(routines?.people || {}).flatMap((R) => [R.home, R.work, ...Object.values(R.places || {})]).filter(Boolean));
  const homes = [], works = [], oneWoman = []; // oneWoman: the rooms of the one-woman brothels
  const SEXW = /prostitut|brothel/i;
  for (const [key, r] of uses.at) {
    if (r.cat === 'home' && realHomes.has(key)) continue;
    const p = placeOf(key);
    if (!p) continue;
    const [b, k, u] = key.split(':').map(Number), B = S.list[b];
    p.area = k >= B.n ? 6 : B.phaseOf(k).plan.units.find((x) => x.id === u)?.area || 10;
    if (r.cat === 'home') homes.push(p);
    else if (r.cat === 'vice' && SEXW.test(`${uses.places.get(r.place)?.use || ''} ${uses.places.get(r.place)?.name || ''}`)) oneWoman.push(p);
    else works.push(p);
  }

  // ---- the families who live in their shop ----
  // "Just a simple partition separated Lee Pui Yuen's store from a small living area at the back
  // of the shop, where Lee slept with his wife and son" (Lee Pui Yuen (李培元), p94); a dentist,
  // his wife and three children: "We have to sleep on the floor" of the clinic (Cheng Koon Yiu
  // (鄭冠耀), p245). How many families did so is INFERRED: about 1 in 5 of the shops, eating
  // houses and clinics of 8 m² or more, not those of the real people. The family is a family
  // or a couple, and one of them keeps the shop.
  const LIVED = new Set(['shop', 'eating', 'medicine', 'dentist', 'clinic']);
  for (const w of works) {
    if (!LIVED.has(w.cat) || realKeys.has(w.key) || w.k >= S.list[w.b].n || w.area < 8 || rng() >= 0.2) continue;
    w.lived = true;
    homes.push(w);
  }

  // ---- the households: their sizes follow the floor area of the flat ----
  let want = homes.map((h) => (h.lived ? Math.min(5, Math.max(2, h.area / 8)) : Math.min(9, Math.max(1, h.area / 6))));
  const scale = RESIDENTS / want.reduce((s, v) => s + v, 0);
  const sizes = want.map((v) => Math.max(1, Math.round(v * scale + (rng() - 0.5))));
  let total = sizes.reduce((s, v) => s + v, 0);
  for (let q = 0; total !== RESIDENTS && q < 1e6; q++) {
    const i = Math.floor(rng() * sizes.length);
    if (total > RESIDENTS && sizes[i] > 1) { sizes[i]--; total--; } else if (total < RESIDENTS && sizes[i] < 10) { sizes[i]++; total++; }
  }
  // ---- the lodgers ----
  // "about 10 000 families will be cleared from the walled city" (Legislative Council (立法局),
  // 18 February 1987), from "8800 separate apartments" (p340): some flats held two households.
  // A mother: "I rented one of the rooms, with a window, out for a while - for $35 a month"
  // (Chung Lo Ying, p157). Which flats, and who the
  // lodgers are, is INFERRED: a second household in about 1 flat in 7, in the flats of the larger
  // households; the lodgers are 1, 2 or 3 people.
  const flats = homes.filter((h) => !h.lived).length, extra = Math.round(flats * (10000 / 8800 - 1));
  const cand = homes.map((h, i) => ({ i, key: sizes[i] + rng() * 3 })).filter((c) => !homes[c.i].lived && sizes[c.i] >= 4).sort((a, b) => b.key - a.key);
  const lodge = new Map();
  for (const { i } of cand.slice(0, extra)) {
    const q = rng(), n = Math.min(sizes[i] - 2, q < 0.5 ? 1 : q < 0.85 ? 2 : 3);
    lodge.set(i, n);
    sizes[i] -= n;
  }
  // The members of each household: a family, a couple, old people, workers who share a flat,
  // or one person alone (makeHousehold). The roles follow from the members.
  const households = [];
  const addHousehold = (home, n) => {
    const hr = mulberry32(Math.floor(rng() * 4294967296)), id = households.length;
    let members = makeHousehold(n, hr);
    for (let t = 0; home.lived && members.kind !== 'family' && members.kind !== 'couple' && t < 20; t++) members = makeHousehold(n, hr);
    const hh = { id, home, kind: members.kind, members: [], seed: hr() };
    for (const M of members) {
      hh.members.push(persons.length);
      persons.push({ id: persons.length, kind: 'resident', role: M.role, age: M.age, sex: M.sex, rel: M.rel, home, hh: id, seed: rng() });
    }
    households.push(hh);
    return hh;
  };
  homes.forEach((home, i) => {
    const main = addHousehold(home, sizes[i]);
    if (lodge.has(i)) { const L = addHousehold(home, lodge.get(i)); L.host = main.id; main.lodger = L.id; }
  });

  // ---- the water carriers ----
  // "A small workforce" carried drinking water from the standpipes till the end (p108), and some
  // were paid "suppliers" (p108, caption). How many, and for which homes, is INFERRED: 30
  // carriers, for one in five of the households with no mains tap (routines.js mainsTap);
  // each home goes to the nearest carrier.
  const men = persons.filter((p) => p.role === 'worker_out' && p.sex === 'm' && p.age >= 22 && p.age <= 55), carriers = [];
  for (let i = 0; i < 30 && men.length; i++) {
    const p = men.splice(Math.floor(rng() * men.length), 1)[0];
    p.role = 'carrier'; p.clients = [];
    carriers.push(p);
  }
  const at = (pl) => S.list[pl.b];
  for (const h of households) {
    if (!carriers.length || mainsTap(h.home.b) || rng() >= 0.2) continue;
    const B = at(h.home);
    let best = null, bd = Infinity;
    for (const c of carriers) { const C = at(c.home), d = Math.hypot(C.cx - B.cx, C.cz - B.cz); if (d < bd && c.hh !== h.id) { bd = d; best = c; } }
    if (best) { h.carrier = best.id; best.clients.push(h.id); }
  }

  // ---- the Old People's Centre (172:2:1) ----
  // "184 members" (p305), many of them old women who lived alone or in shared flats (p309);
  // "most members come and go as they please", and some come every day (p305); "about 50" are
  // Christians (p305). Which elders are members is INFERRED.
  const olds = persons.filter((p) => p.role === 'elder');
  for (let i = olds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [olds[i], olds[j]] = [olds[j], olds[i]]; }
  const members = [...olds.filter((p) => p.sex === 'f').slice(0, 138), ...olds.filter((p) => p.sex === 'm').slice(0, 46)];
  members.forEach((p, q) => { p.centre = q % 5 < 2 ? 'daily' : 'some'; if (q % 4 === 0) p.worship = true; });
  // "anyone absent for a day or more would arouse concern among friends and staff, setting in
  // motion a discreet check-up at their home" (p306): each member who comes on some days has a
  // friend among the members who come each day (INFERRED).
  const daily = members.filter((p) => p.centre === 'daily');
  members.filter((p) => p.centre === 'some').forEach((p, q) => { const f = daily[q % daily.length]; if (f) (f.checks ||= []).push({ id: p.id, hh: p.hh }); });
  // The Sunday chapel of the Salvation Army (救世軍): "On Sundays, our premises become a chapel and
  // we usually have 10 to 20 people attending our services" (p301). Which people is INFERRED:
  // 15 old people who do not worship at the Centre.
  olds.filter((p) => !p.worship).slice(-15).forEach((p) => { p.chapel = true; });
  // The amateur Chinese orchestra: "twice a week their plangent, melancholy music echoed through
  // the rancid alleys" (p15). INFERRED: it plays in the room of the Chiu Chow Music Club
  // (157:3:0, data/room_uses.json A19), with 16 men of 35 or more.
  persons.filter((p) => p.sex === 'm' && p.age >= 35 && p.home && (p.seed * 977) % 1 < 0.004).slice(0, 16).forEach((p) => { p.music = true; });

  // ---- the workplaces: owners and keepers, then the workers of the City, then the day workers ----
  // The jobs of the City: the residents who work in it, and the 4,800 who come in (pp339-340),
  // in "700 businesses" (p110). The seats of each workplace follow its floor area (M2_PER_WORKER),
  // scaled so that all these jobs have a seat.
  const seats = [], nIn = persons.filter((p) => p.role === 'worker_in' || p.role === 'shopkeeper').length;
  const raw = works.map((w) => w.area / (M2_PER_WORKER[w.cat] || 12)), f = (nIn + DAY_WORKERS) / raw.reduce((t, v) => t + v, 0);
  works.forEach((w, q) => {
    const n = Math.max(1, Math.round(raw[q] * f));
    w.cap = n;
    for (let i = 0; i < n; i++) seats.push(w);
  });
  for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
  for (const w of works) w.free = w.cap;
  const keeperSeats = seats.filter((w) => KEEPER.has(w.cat)), handSeats = seats.filter((w) => !KEEPER.has(w.cat));
  const popSeat = (st) => { while (st.length) { const w = st.pop(); if (w.free > 0) { w.free--; return w; } } return null; };
  // "Many workshops were family workshops: with no money for staff, all the workers were
  // family members" (林羅平, Ming Pao Weekly 2024). A second member of a household who works in
  // the City joins the family's workplace (7 in 10, INFERRED), as a keeper of a shop or a hand.
  for (const h of households) {
    let fam = null;
    // a family that lives in its shop keeps it
    if (h.home.lived) {
      const mem = h.members.map((i) => persons[i]);
      const k = mem.find((p) => p.role === 'shopkeeper' || p.role === 'worker_in') || mem.find((p) => p.role === 'worker_out' || p.role === 'homemaker') || mem.find((p) => p.role === 'elder');
      if (k) { k.role = 'shopkeeper'; k.work = h.home; h.home.free--; h.home.owner = k.id; fam = h.home; }
    }
    for (const i of h.members) {
      const p = persons[i];
      if (p.work || (p.role !== 'shopkeeper' && p.role !== 'worker_in')) continue;
      if (fam && h.kind !== 'sharers' && rng() < 0.7) {
        p.work = fam; fam.free--;
        p.role = KEEPER.has(fam.cat) ? 'shopkeeper' : 'worker_in';
        continue;
      }
      p.work = p.role === 'shopkeeper' ? popSeat(keeperSeats) || popSeat(handSeats) : popSeat(handSeats) || popSeat(keeperSeats);
      if (!p.work) p.role = 'worker_out';
      else if (p.work.owner === undefined) p.work.owner = p.id; // the first resident in it owns it (INFERRED)
      else if (!fam) fam = p.work;
    }
  }
  const O = OUTSIDERS;
  for (let i = 0; i < O.day_worker.n; i++) {
    const work = popSeat(handSeats) || popSeat(keeperSeats) || pick(rng, works);
    persons.push({ id: persons.length, kind: 'outsider', role: 'day_worker', age: Math.round(16 + rng() * 44), sex: rng() < 0.5 ? 'f' : 'm', home: null, work, seed: rng() });
  }
  const MEN = new Set(['police', 'refuse', 'taxi', 'porter', 'addict', 'former_addict']);
  for (const role of ['police', 'sweeper', 'refuse', 'meter', 'patient', 'taxi', 'porter', 'addict', 'former_addict'])
    for (let i = 0; i < O[role].n; i++) {
      const [a0, a1] = O[role].ages;
      persons.push({ id: persons.length, kind: 'outsider', role, age: Math.round(a0 + rng() * (a1 - a0)), sex: MEN.has(role) ? 'm' : rng() < 0.5 ? 'f' : 'm', home: null, seed: rng(), shift: i % 3, n: i });
    }

  // ---- the real people (data/routines.json, data/people.json) ----
  const byId = new Map((people?.people || []).map((p) => [p.id, p]));
  for (const [pid, R] of Object.entries(routines?.people || {})) {
    const P = byId.get(pid);
    if (!P) continue;
    const places = {};
    for (const [name, key] of Object.entries(R.places || {})) places[name] = placeOf(key);
    const f = R.figure || {};
    persons.push({
      id: persons.length, kind: 'real', role: 'real', real: pid, person: P, routine: R,
      age: f.age ?? 40, sex: /^f/i.test(f.sex || '') ? 'f' : 'm', home: placeOf(R.home), work: placeOf(R.work), places, seed: rng(),
    });
  }
  // ---- the sex trade (SEX_TRADE): last, with a random stream of its own, thus the other people
  // of the model do not change ----
  const rs = mulberry32(19861204);
  oneWoman.forEach((home, q) => {
    const id = households.length;
    home.owner = persons.length;
    persons.push({
      id: persons.length, kind: 'resident', role: 'sex_worker', age: Math.round(25 + Math.pow(rs(), 0.6) * 33), sex: 'f', rel: 'lives alone',
      home, work: home, hh: id, seed: rs(), street: q % 3 !== 2, // 2 in 3 wait on Lung Shing Road too
    });
    households.push({ id, home, kind: 'alone', members: [persons.length - 1], seed: rs() });
  });
  for (const role of ['street_woman', 'pimp'])
    for (let i = 0; i < OUTSIDERS[role].n; i++) {
      const [a0, a1] = OUTSIDERS[role].ages;
      persons.push({ id: persons.length, kind: 'outsider', role, age: Math.round(a0 + rs() * (a1 - a0)), sex: role === 'pimp' ? 'm' : 'f', home: null, seed: rs(), n: i });
    }
  return { persons, homes, works, households };
}
