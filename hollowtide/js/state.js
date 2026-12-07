// ============================================================
// HOLLOWTIDE — game state + simulation. Pure logic: no DOM,
// no three.js, so tools/sim.mjs can run it headless in node.
// ============================================================

import {
  RES, TYPES, PLOTS, PLOT, PRODUCERS, IDOL, MAX_IDOL, QUESTS, DEACONS, DEACON_MAX, RITUALS,
  BASE_HOUSING, START_POP, EAT_PER_SEC, STARVE_MULT, CHANT_RATE, STORE_SECONDS, OFFLINE_CAP,
  FAVOR_BONUS, MARK_BONUS, RECRUIT_BASE, RECRUIT_GROWTH, RITUAL_SCALE, OFFER_GROWTH,
  DAY_LENGTH, DAY_BONUS, REIGN, FIGHT, BOON, AD_SKIP_CD,
  levelCost, roundCost, plotUnlock, cookFactor, housingOf, slotsOf, levelMult,
  deaconMult, deaconCost,
} from './data.js';
import { themeOf } from './theme.js';

const KEY = 'hollowtide.save.v1';
const zeroRes = () => Object.fromEntries(RES.map(r => [r, 0]));

// ---------- lifecycle ----------
export function newGame(carry = {}) {
  const S = {
    v: 2,
    era: carry.era === 2 ? 2 : 1, // 1 = the Deep (cult), 2 = the Grove (druids); they take turns
    t: 0,                       // simulated seconds this age
    last: Math.max(carry.last || 0, Date.now()),   // latest wall clock seen, for away-time
    res: { ...zeroRes(), fish: 40 },
    life: zeroRes(),            // lifetime gains this cycle
    idol: 1,
    pop: START_POP,
    recruits: 0,
    b: {},
    buffs: {},                  // ritual id -> sim time it ends
    cds: {},                    // ritual id -> sim time it is ready again
    favor: 0,                   // offerings made this cycle
    marks: carry.marks || 0,    // Keeper's Marks (prestige), carried through every age
    wakings: carry.wakings || 0, // ages turned
    reign: null,                // { since, taken, eaten, nextEat } once the Sleeper is awake
    boon: 0,                    // sim time the gift's x2 runs out
    adCd: {},                   // placement -> sim time it may be used again
    starving: false,
    q: 0,                       // index into QUESTS, then counts generated quests
    gq: null,                   // current generated quest, once the chain runs out
    n: { pickups: 0, collects: 0, rituals: 0, taps: 0 },
    settings: carry.settings || { sfx: true, music: true },
    seenIntro: !!carry.seenIntro,
  };
  for (const p of PLOTS) S.b[p.id] = { lvl: 0, workers: 0, store: 0, deacon: 0 };
  S.b.idol.lvl = 1;
  return S;
}

export function serialize(S) {
  return JSON.stringify(S, (k, v) => (k.startsWith('_') ? undefined : v));
}

export function hydrate(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!data || typeof data !== 'object' || !data.res || !data.b) throw new Error('Not a Hollowtide save.');
  const S = newGame({ era: data.era });
  for (const k of Object.keys(S)) {
    if (data[k] === undefined) continue;
    if (S[k] && typeof S[k] === 'object' && !Array.isArray(S[k]) && k !== 'b' && k !== 'gq') {
      S[k] = { ...S[k], ...data[k] };
    } else if (k !== 'b') {
      S[k] = data[k];
    }
  }
  for (const p of PLOTS) if (data.b[p.id]) S.b[p.id] = { ...S.b[p.id], ...data.b[p.id] };
  for (const r of RES) {
    if (!Number.isFinite(S.res[r])) S.res[r] = 0;
    if (!Number.isFinite(S.life[r])) S.life[r] = 0;
  }
  S.idol = Math.max(1, Math.min(MAX_IDOL, S.idol | 0));
  S.b.idol.lvl = S.idol;
  S.era = S.era === 2 ? 2 : 1;
  S.v = 2;
  if (S.era !== 1 || S.idol < MAX_IDOL || !S.reign || typeof S.reign !== 'object') S.reign = null;
  if (S.reign) S.reign = { since: S.t, taken: 0, eaten: 0, nextEat: S.t + REIGN.eatEvery, ...S.reign };
  if (!Number.isFinite(S.boon)) S.boon = 0;
  if (!Number.isFinite(S.last)) S.last = Date.now();
  return S;
}

// Away-time is measured from the latest clock the save has ever seen, so
// winding the device clock forward and back again earns nothing twice.
export function awaySeconds(S, now = Date.now()) {
  return Math.max(0, (now - S.last) / 1000);
}
export function stamp(S, now = Date.now()) { if (now > S.last) S.last = now; }

export function save(S) {
  try { localStorage.setItem(KEY, serialize(S)); return true; } catch (e) { return false; }
}
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? hydrate(raw) : null;
  } catch (e) { console.warn('save unreadable', e); return null; }
}
export function wipe() { try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
export const exportCode = S => btoa(unescape(encodeURIComponent(serialize(S))));
export const importCode = code => hydrate(decodeURIComponent(escape(atob(code.trim()))));

// ---------- helpers ----------
export function gain(S, res, amt) {
  if (!(amt > 0)) return;
  S.res[res] += amt;
  S.life[res] += amt;
}
export function gainAll(S, bundle) { for (const [r, v] of Object.entries(bundle)) gain(S, r, v); }
export const canAfford = (S, cost) => Object.entries(cost).every(([r, v]) => S.res[r] >= v);
export function pay(S, cost) {
  if (!canAfford(S, cost)) return false;
  for (const [r, v] of Object.entries(cost)) S.res[r] -= v;
  return true;
}
const buffOn = (S, id) => (S.buffs[id] || 0) > S.t;

const W = S => themeOf(S.era);
const clamp01 = v => Math.max(0, Math.min(1, v));

// 1 at high noon, 0 in the dead of night; long plateaus, short dusks.
export function dayLight(t) {
  const k = clamp01(0.5 + 0.8 * Math.cos((t / DAY_LENGTH) * Math.PI * 2));
  return k * k * (3 - 2 * k);
}
// The cult's devotion runs deepest at night; the grove's sunlight at noon.
export function dayBonus(S) {
  const e = dayLight(S.t);
  return 1 + DAY_BONUS * (S.era === 2 ? e : 1 - e);
}

// The Sleeper's cut, 0..REIGN.max, climbing in steps for as long as he reigns.
export function tribute(S) {
  if (!S.reign) return 0;
  return Math.min(REIGN.max, Math.floor((S.t - S.reign.since) / REIGN.stepEvery) * REIGN.step);
}
export function reignInfo(S) {
  if (!S.reign) return null;
  const tr = tribute(S), since = S.t - S.reign.since;
  return {
    boon: REIGN.boon, tribute: tr, mult: REIGN.boon * (1 - tr),
    nextRise: tr >= REIGN.max - 1e-9 ? 0 : REIGN.stepEvery - (since % REIGN.stepEvery),
    nextEat: Math.max(0, S.reign.nextEat - S.t),
    taken: S.reign.taken, eaten: S.reign.eaten,
  };
}
export const boonLeft = S => Math.max(0, (S.boon || 0) - S.t);

export function yieldMult(S) {
  let m = (1 + FAVOR_BONUS * S.favor) * (1 + MARK_BONUS * S.marks);
  if (S.reign) m *= REIGN.boon * (1 - tribute(S));
  if (boonLeft(S) > 0) m *= BOON.mult;
  return m;
}

function buffFor(S, res) {
  if (res === 'coin') return buffOn(S, 'sermon') ? 3 : 1;
  if (res === 'fish' || res === 'wood' || res === 'stone') return buffOn(S, 'plenty') ? 2 : 1;
  return 1;
}

// Snapshot of every derived number the UI and the tick need.
export function calc(S) {
  const mult = yieldMult(S), day = dayBonus(S);
  let popCap = BASE_HOUSING, assigned = 0;
  const b = {};
  const flow = zeroRes();     // reaches the stockpile on its own, per second
  const gross = zeroRes();    // everything being produced, tended or not
  for (const p of PLOTS) {
    const T = TYPES[p.type], st = S.b[p.id];
    if (T.housing) popCap += housingOf(st.lvl);
    if (!T.out) continue;
    assigned += st.workers;
    if (st.lvl <= 0) { b[p.id] = { rate: 0, per: 0, slots: 0, cap: 0 }; continue; }
    const hungry = S.starving && T.out !== 'fish' ? STARVE_MULT : 1;
    const basePer = T.rate * levelMult(st.lvl) * mult * deaconMult(st.deacon);
    const per = basePer * buffFor(S, T.out) * hungry * (T.out === 'devotion' ? day : 1);
    const slots = slotsOf(st.lvl);
    const rate = per * st.workers;
    b[p.id] = { rate, per, slots, cap: Math.ceil(basePer * slots * STORE_SECONDS), auto: st.deacon > 0 };
    gross[T.out] += rate;
    if (st.deacon > 0) flow[T.out] += rate;
  }
  const idle = Math.max(0, S.pop - assigned);
  const chant = idle * CHANT_RATE * mult * day * (S.starving ? STARVE_MULT : 1);
  const eat = S.pop * EAT_PER_SEC * cookFactor(S.b.cook.lvl);
  flow.devotion += chant; gross.devotion += chant;
  flow.fish -= eat;
  return { b, flow, gross, popCap, idle, assigned, eat, chant, mult, day };
}

// One follower is gone: an idle one if there is one, else from the fullest roster.
function loseOne(S) {
  if (calc(S).idle <= 0) {
    const from = PRODUCERS.reduce((a, pid) => (S.b[pid].workers > S.b[a].workers ? pid : a));
    S.b[from].workers = Math.max(0, S.b[from].workers - 1);
  }
  S.pop = Math.max(0, S.pop - 1);
}
const emit = (S, ev) => { (S._events || (S._events = [])).push(ev); };

// ---------- the tick ----------
function step(S, dt) {
  const c = calc(S);
  for (const id of PRODUCERS) {
    const st = S.b[id], cb = c.b[id];
    if (st.lvl <= 0 || cb.rate <= 0) continue;
    const out = TYPES[PLOT[id].type].out, amt = cb.rate * dt;
    if (st.deacon > 0) gain(S, out, amt);
    else st.store = Math.min(Math.max(cb.cap, st.store), st.store + amt);
  }
  gain(S, 'devotion', c.chant * dt);
  // Supper: the stockpile first, then whatever is drying on the jetty racks.
  let need = c.eat * dt;
  const fromPile = Math.min(S.res.fish, need);
  S.res.fish -= fromPile; need -= fromPile;
  if (need > 1e-9) {
    const j = S.b.jetty, fromRack = Math.min(j.store, need);
    j.store -= fromRack; need -= fromRack;
  }
  S.starving = need > 1e-6;
  S.t += dt;
  if (S.reign) {
    // what he skimmed off the top, for the ledger
    const tr = tribute(S);
    if (tr > 0) { let g = 0; for (const r of RES) g += c.gross[r]; S.reign.taken += g * dt * tr / (1 - tr); }
    if (S._fight) S.reign.nextEat = Math.max(S.reign.nextEat, S.t + 30);
    while (S.t >= S.reign.nextEat) {
      S.reign.nextEat += REIGN.eatEvery;
      if (S.pop > REIGN.eatFloor) { loseOne(S); S.reign.eaten += 1; emit(S, { type: 'devoured' }); }
    }
  }
}

export function tick(S, dt) {
  let left = Math.max(0, dt);
  while (left > 1e-6) {
    const d = Math.min(1, left);
    step(S, d); left -= d;
  }
}

// Away-time: coarse steps, capped. Returns what the flock brought in.
export function catchUp(S, seconds) {
  const span = Math.min(OFFLINE_CAP, Math.max(0, seconds));
  const before = { ...S.res };
  const stored = Object.fromEntries(PRODUCERS.map(id => [id, S.b[id].store]));
  const eaten0 = S.reign ? S.reign.eaten : 0;
  let left = span;
  while (left > 1e-6) { const d = Math.min(5, left); step(S, d); left -= d; }
  const gained = {};
  for (const r of RES) {
    const d = S.res[r] - before[r];
    if (Math.abs(d) >= 1) gained[r] = d;
  }
  let waiting = 0;
  for (const id of PRODUCERS) if (S.b[id].store - stored[id] >= 1) waiting++;
  S._events = [];             // nobody was watching
  return { span, capped: seconds > OFFLINE_CAP, gained, waiting, eaten: S.reign ? S.reign.eaten - eaten0 : 0 };
}
// Rewarded placement: the flock's away haul, once more.
export function doubleAway(S, rep) {
  if (!rep || rep.doubled) return { ok: false };
  for (const [r, v] of Object.entries(rep.gained)) if (v > 0) gain(S, r, v);
  rep.doubled = true;
  return { ok: true };
}

// ---------- building actions ----------
export function plotStatus(S, id) {
  const p = PLOT[id], st = S.b[id];
  if (p.type === 'idol') return 'built';
  if (S.idol < plotUnlock(id)) return 'locked';
  return st.lvl > 0 ? 'built' : 'open';
}
export const upgradeCost = (S, id) => levelCost(PLOT[id].type, S.b[id].lvl + 1);
export const levelCap = S => S.idol;

export function canUpgrade(S, id) {
  if (id === 'idol') return canUpgradeIdol(S);
  const status = plotStatus(S, id), st = S.b[id];
  if (status === 'locked') return { ok: false, why: W(S).m.needIdol(plotUnlock(id)) };
  if (st.lvl >= levelCap(S)) return { ok: false, why: W(S).m.capped(st.lvl), capped: true };
  const cost = upgradeCost(S, id);
  if (!canAfford(S, cost)) return { ok: false, why: 'Not enough gathered yet.', cost, poor: true };
  return { ok: true, cost };
}

export function upgrade(S, id) {
  if (id === 'idol') return upgradeIdol(S);
  const chk = canUpgrade(S, id);
  if (!chk.ok) return chk;
  pay(S, chk.cost);
  const st = S.b[id];
  st.lvl += 1;
  return { ok: true, lvl: st.lvl, built: st.lvl === 1 };
}

export const plotName = (S, id) => W(S).types[PLOT[id].type].name;

export function idolNeeds(S) {
  const next = IDOL[S.idol + 1];
  if (!next) return [];
  return Object.entries(next.need || {}).map(([id, lvl]) => ({
    id, lvl, name: plotName(S, id), met: S.b[id].lvl >= lvl,
  }));
}

export function canUpgradeIdol(S) {
  if (S.idol >= MAX_IDOL) return { ok: false, why: W(S).m.idolMax, max: true };
  const next = IDOL[S.idol + 1];
  const unmet = idolNeeds(S).filter(n => !n.met);
  if (unmet.length) return { ok: false, why: `First: ${unmet.map(n => `${n.name} level ${n.lvl}`).join(', ')}.`, cost: next.cost, unmet };
  if (!canAfford(S, next.cost)) return { ok: false, why: 'Not enough gathered yet.', cost: next.cost, poor: true };
  return { ok: true, cost: next.cost };
}

export function upgradeIdol(S) {
  const chk = canUpgradeIdol(S);
  if (!chk.ok) return chk;
  pay(S, chk.cost);
  S.idol += 1;
  S.b.idol.lvl = S.idol;
  return { ok: true, lvl: S.idol, idol: true };
}

// ---------- the flock ----------
export function recruitCost(S) {
  const g = Math.pow(RECRUIT_GROWTH, S.recruits);
  return { coin: roundCost(RECRUIT_BASE.coin * g), fish: roundCost(RECRUIT_BASE.fish * g) };
}

export function recruit(S) {
  const c = calc(S);
  if (S.pop >= c.popCap) return { ok: false, why: W(S).m.noBeds, full: true };
  const cost = recruitCost(S);
  if (!pay(S, cost)) return { ok: false, why: W(S).m.recruitPoor, poor: true };
  S.pop += 1; S.recruits += 1;
  return { ok: true };
}

export function assign(S, id, d) {
  const st = S.b[id], T = TYPES[PLOT[id].type];
  if (!T.out || st.lvl <= 0) return { ok: false, why: 'Nothing to do there yet.' };
  if (d > 0) {
    const c = calc(S);
    if (c.idle <= 0) return { ok: false, why: W(S).m.noIdle };
    if (st.workers >= slotsOf(st.lvl)) return { ok: false, why: 'Every post is filled. Upgrade for more.' };
    st.workers += 1;
  } else {
    if (st.workers <= 0) return { ok: false, why: 'Nobody works there.' };
    st.workers -= 1;
  }
  return { ok: true };
}

// Hand every idle cultist a job: nets first if supper is short, then
// whichever building has the emptiest roster.
export function autoAssign(S) {
  let placed = 0;
  for (let guard = 0; guard < 500; guard++) {
    const c = calc(S);
    if (c.idle <= 0) break;
    const open = PRODUCERS.filter(id => S.b[id].lvl > 0 && S.b[id].workers < slotsOf(S.b[id].lvl));
    if (!open.length) break;
    let pick;
    const fishNet = c.gross.fish - c.eat;
    if (open.includes('jetty') && fishNet < c.eat * 0.5) pick = 'jetty';
    else pick = open.reduce((a, id) => {
      const fa = S.b[a].workers / slotsOf(S.b[a].lvl), fb = S.b[id].workers / slotsOf(S.b[id].lvl);
      return fb < fa ? id : a;
    });
    S.b[pick].workers += 1; placed++;
  }
  return { ok: placed > 0, placed, why: placed ? '' : 'Nobody idle, or no open posts.' };
}

export function collect(S, id) {
  const st = S.b[id], T = TYPES[PLOT[id].type];
  if (!T.out || st.store < 1) return { ok: false };
  const amt = Math.floor(st.store);
  st.store -= amt;
  gain(S, T.out, amt);
  S.n.collects += 1;
  return { ok: true, res: T.out, amt };
}

export function hireDeacon(S, id) {
  const st = S.b[id];
  if (!DEACONS[id]) return { ok: false, why: W(S).m.noDeacon };
  if (S.idol < 2) return { ok: false, why: W(S).m.deaconLocked };
  if (st.lvl <= 0) return { ok: false, why: 'Build it first.' };
  if (st.deacon >= DEACON_MAX) return { ok: false, why: W(S).m.deaconMax };
  const cost = deaconCost(id, st.deacon + 1);
  if (!pay(S, cost)) return { ok: false, why: W(S).m.deaconPoor, poor: true };
  st.deacon += 1;
  if (st.store >= 1) { gain(S, TYPES[PLOT[id].type].out, st.store); st.store = 0; }
  return { ok: true, lvl: st.deacon, hired: st.deacon === 1 };
}

// ---------- pickups washed up on the shore ----------
export function pickupValue(S, kind) {
  const c = calc(S);
  if (kind === 'gift') return { res: null, amt: 0 };
  const res = kind === 'trinket' ? 'coin' : kind === 'school' ? 'fish' : 'wood';
  const floor = res === 'coin' ? 2 + S.idol : 4 + 2 * S.idol;
  return { res, amt: Math.ceil(Math.max(floor, c.gross[res] * 8)) };
}
export function pickup(S, kind) {
  const v = pickupValue(S, kind);
  gain(S, v.res, v.amt);
  S.n.pickups += 1;
  return { ok: true, ...v };
}

// ---------- rituals ----------
export function ritualCost(S, id) {
  const R = RITUALS[id];
  let c = R.cost * Math.pow(RITUAL_SCALE, Math.max(0, S.idol - 4));
  if (id === 'offer') c = R.cost * Math.pow(OFFER_GROWTH, S.favor);
  return { devotion: roundCost(c) };
}
export const ritualDuration = (S, id) => (RITUALS[id].dur ? RITUALS[id].dur + 15 * (S.b.circle.lvl - 1) : 0);
export const tideMinutes = S => 2 + S.b.circle.lvl;
export const ritualReadyIn = (S, id) => Math.max(0, (S.cds[id] || 0) - S.t);
export const buffLeft = (S, id) => Math.max(0, (S.buffs[id] || 0) - S.t);

export function ritual(S, id) {
  const R = RITUALS[id];
  if (!R) return { ok: false };
  if (S.b.circle.lvl <= 0) return { ok: false, why: W(S).m.needCircle };
  if (ritualReadyIn(S, id) > 0) return { ok: false, why: W(S).m.cooling };
  if (id === 'offer' && S.pop <= 2) return { ok: false, why: W(S).m.tooFew };
  const cost = ritualCost(S, id);
  if (!pay(S, cost)) return { ok: false, why: W(S).m.noDevotion, poor: true };
  S.cds[id] = S.t + R.cd;
  S.n.rituals += 1;
  const out = { ok: true, id };
  if (R.dur) S.buffs[id] = S.t + ritualDuration(S, id);
  if (id === 'tide') {
    const c = calc(S), secs = tideMinutes(S) * 60, got = {};
    for (const pid of PRODUCERS) {
      const res = TYPES[PLOT[pid].type].out, amt = c.b[pid].rate * secs;
      if (amt >= 1) { gain(S, res, amt); got[res] = (got[res] || 0) + amt; }
    }
    out.got = got;
  }
  if (id === 'offer') {
    loseOne(S);
    S.favor += 1;
    out.favor = S.favor;
  }
  return out;
}

// Rewarded placement: one ritual is ready again at once.
export const skipReadyIn = S => Math.max(0, (S.adCd.skip || 0) - S.t);
export function skipCooldown(S, id) {
  if (!RITUALS[id] || ritualReadyIn(S, id) <= 0 || skipReadyIn(S) > 0) return { ok: false };
  S.cds[id] = S.t;
  S.adCd.skip = S.t + AD_SKIP_CD;
  return { ok: true };
}
// Rewarded placement: the gift on the shore. Stacks up to BOON.max.
export function grantBoon(S) {
  S.boon = Math.min(S.t + BOON.max, Math.max(S.boon || 0, S.t) + BOON.dur);
  return { ok: true, left: boonLeft(S) };
}

// ---------- quests ----------
function genQuest(S) {
  // the end of the age comes before any busywork
  if (S.reign) return { kind: 'fell', reward: {} };
  if (S.idol >= MAX_IDOL && S.era === 2) return { kind: 'fell', reward: {} };
  if (S.idol >= MAX_IDOL) return { kind: 'wake', reward: { coin: roundCost(120 * Math.pow(1.9, S.idol)) } };
  const k = S.q - QUESTS.length;
  const coin = roundCost(120 * Math.pow(1.9, S.idol));
  const dev = roundCost(40 * Math.pow(1.8, S.idol));
  const built = PLOTS.filter(p => p.type !== 'idol' && S.b[p.id].lvl > 0 && S.b[p.id].lvl < S.idol);
  const open = PLOTS.filter(p => p.type !== 'idol' && S.b[p.id].lvl === 0 && S.idol >= plotUnlock(p.id));
  const kinds = ['lvl', 'pop', 'idol', 'favor'];
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[(k + i) % kinds.length];
    if (kind === 'lvl' && (open.length || built.length)) {
      const p = open[0] || built.reduce((a, b) => (S.b[b.id].lvl < S.b[a.id].lvl ? b : a));
      return { kind, plot: p.id, target: S.b[p.id].lvl + 1, reward: { coin } };
    }
    if (kind === 'pop' && S.pop < calc(S).popCap) {
      return { kind, target: Math.min(calc(S).popCap, S.pop + 3), reward: { devotion: dev } };
    }
    if (kind === 'idol' && S.idol < MAX_IDOL) return { kind, target: S.idol + 1, reward: { coin: coin * 3 } };
    if (kind === 'favor' && S.b.circle.lvl > 0) return { kind, target: S.favor + 2, reward: { coin } };
  }
  return { kind: 'idol', target: S.idol + 1, reward: { coin: coin * 3 } };
}

export function currentQuest(S) {
  const G = W(S).g;
  if (S.q < QUESTS.length) return { ...QUESTS[S.q], ...W(S).quests[QUESTS[S.q].id] };
  if (S.gq && S.gq.kind !== 'fell' && S.gq.kind !== 'wake' && (S.reign || (S.era === 2 && S.idol >= MAX_IDOL))) S.gq = null;
  if (!S.gq) S.gq = genQuest(S);
  const g = S.gq;
  const base = { id: 'gen' + S.q, reward: g.reward, generated: true };
  switch (g.kind) {
    case 'lvl': return { ...base, focus: g.plot,
      text: g.target === 1 ? G.raise(plotName(S, g.plot)) : G.raiseTo(plotName(S, g.plot), g.target),
      done: s => s.b[g.plot].lvl >= g.target };
    case 'pop': return { ...base, focus: '@flock', text: G.pop(g.target),
      done: s => s.pop >= g.target, prog: s => [s.pop, g.target] };
    case 'idol': return { ...base, focus: 'idol', text: G.idol(g.target),
      done: s => s.idol >= g.target };
    case 'favor': return { ...base, focus: '@rituals', text: G.favor(g.target),
      done: s => s.favor >= g.target, prog: s => [s.favor, g.target] };
    case 'wake': return { ...base, focus: 'idol', text: G.finale, done: s => !!s.reign };
    default: return { ...base, focus: 'idol', text: G.fell, done: () => false };
  }
}

export function claimQuest(S) {
  const q = currentQuest(S);
  if (!q.done(S)) return { ok: false };
  gainAll(S, q.reward);
  S.q += 1; S.gq = null;
  return { ok: true, reward: q.reward };
}

// ---------- the end of an age ----------
export function marksOnWake(S) {
  return Math.max(1, Math.floor(Math.sqrt(S.life.devotion / 4000)) + Math.floor(S.favor / 5));
}

// Era 1: the Sleeper rises and reigns. Nothing is reset; that comes when he falls.
export function wake(S) {
  if (S.era !== 1 || S.reign) return { ok: false };
  if (S.idol < MAX_IDOL) return { ok: false, why: W(S).m.notReady };
  S.reign = { since: S.t, taken: 0, eaten: 0, nextEat: S.t + REIGN.eatEvery };
  return { ok: true };
}

// Turning on him. The fight lives outside the save: close the game and he wins by default.
export const fightHp = S => FIGHT.hp + FIGHT.hpPerCycle * Math.floor(S.wakings / 2);
export const flockDps = S => FIGHT.perFollower * S.pop + FIGHT.perFavor * S.favor;
export function startFight(S) {
  if (!S.reign) return { ok: false };
  const hp = fightHp(S);
  S._fight = { hp, max: hp, slam: FIGHT.slamEvery, t: 0, taps: 0, lost: 0, won: false };
  return { ok: true };
}
export function strike(S) {
  const f = S._fight;
  if (!f || f.hp <= 0) return { ok: false };
  f.hp = Math.max(0, f.hp - FIGHT.tap); f.taps += 1;
  return { ok: true, dmg: FIGHT.tap };
}
// Real seconds, not sim seconds. Returns what happened: slams and the win.
export function fightTick(S, dt) {
  const f = S._fight, ev = [];
  if (!f || f.won) return ev;
  f.t += dt;
  f.hp = Math.max(0, f.hp - flockDps(S) * dt);
  f.slam -= dt;
  if (f.hp > 0 && f.slam <= 0) {
    f.slam += FIGHT.slamEvery;
    if (S.pop > FIGHT.slamFloor) { loseOne(S); f.lost += 1; ev.push({ type: 'slam', took: true }); }
    else { f.hp = Math.min(f.max, f.hp + FIGHT.heal); ev.push({ type: 'slam', took: false }); }
  }
  if (f.hp <= 0) { f.won = true; ev.push({ type: 'won' }); }
  return ev;
}
export function retreat(S) {
  if (!S._fight || S._fight.won) return { ok: false };
  S._fight = null;
  if (S.reign) S.reign.nextEat = Math.max(S.reign.nextEat, S.t + 60);
  return { ok: true };
}

// The age turns: the Deep gives way to the Grove when the Sleeper is cast
// down, and the Grove to the Deep when the All-Tree's seed falls.
export function canAscend(S) {
  return S.era === 1 ? !!(S._fight && S._fight.won) : S.idol >= MAX_IDOL;
}
export function ascend(S) {
  if (!canAscend(S)) return { ok: false, why: W(S).m.notReady };
  const got = marksOnWake(S);
  const N = newGame({
    era: S.era === 1 ? 2 : 1, marks: S.marks + got, wakings: S.wakings + 1,
    settings: S.settings, seenIntro: true, last: S.last,
  });
  return { ok: true, got, state: N };
}
