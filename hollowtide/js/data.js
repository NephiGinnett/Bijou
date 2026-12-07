// ============================================================
// HOLLOWTIDE — every number: resources, buildings, plots,
// idol tiers, deacons, rituals, quests, the reign and the ads.
// No names here: each era's words live in theme.js, and the
// simulation lives in state.js.
// ============================================================

export const RES = ['fish', 'wood', 'stone', 'coin', 'devotion'];

// ---------- balance knobs ----------
export const MAX_IDOL = 8;
export const BASE_HOUSING = 3;          // cultists who will sleep on the sand
export const START_POP = 3;
export const EAT_PER_SEC = 0.04;        // fish per cultist per second
export const STARVE_MULT = 0.4;         // output multiplier while starving (jetty exempt)
export const CHANT_RATE = 0.012;        // devotion/s from each idle (unassigned) cultist
export const STORE_SECONDS = 150;       // an untended building holds this many seconds of full output
export const OFFLINE_CAP = 8 * 3600;    // seconds of away-time that count
export const FAVOR_BONUS = 0.03;        // per offering, all yields
export const MARK_BONUS = 0.10;         // per Keeper's Mark (prestige), all yields
export const RECRUIT_BASE = { coin: 8, fish: 10 };
export const RECRUIT_GROWTH = 1.16;

// The sky turns on simulated time. Each era's faith likes a different hour:
// the cult chants best in the dark, the grove drinks the noon sun.
export const DAY_LENGTH = 420;
export const DAY_BONUS = 0.5;           // extra devotion at the era's favoured hour

// ---------- the Sleeper's reign (era 1, after the Idol is fully deepened) ----------
// He multiplies every yield, then takes a growing cut of it and eats the flock.
export const REIGN = {
  boon: 3,                 // all yields, the moment he rises
  step: 0.05,              // tribute added...
  stepEvery: 240,          // ...every this many seconds
  max: 0.9,
  eatEvery: 180,           // seconds between followers eaten
  eatFloor: 6,             // he leaves this many alive
};
// Turning on him. `hp` is his hold on the shore; taps and the flock wear it down.
export const FIGHT = {
  hp: 100, hpPerCycle: 40, // extra hold each time he has been cast down before
  tap: 0.35,
  perFollower: 0.012,      // hold per second, per follower
  perFavor: 0.006,
  slamEvery: 6,            // seconds between slams; each takes a follower
  slamFloor: 5,            // with this few left he heals instead
  heal: 3,
};

// ---------- rewarded-ad placements (see ads.js) ----------
export const BOON = { mult: 2, dur: 600, max: 1800 };   // the gift that washes ashore
export const GIFT_EVERY = [480, 720];                    // seconds between gifts, once the last has run out
export const AD_SKIP_CD = 600;                           // one ritual-cooldown skip per this many seconds

// Visual tier a building shows at a given level (models swap at 3 and 6).
export const tierOf = lvl => (lvl >= 6 ? 3 : lvl >= 3 ? 2 : 1);

// ---------- building types ----------
// out/rate: resource and per-worker output per second at level 1.
// base: cost to build (level 1). Each further level multiplies by growth.
// extra: resources that join the cost from a given level upward.
export const TYPES = {
  idol: {},
  yard: {
    out: 'wood', rate: 0.30, unlock: 1, growth: 2.05,
    base: { wood: 12 },
    extra: { stone: { from: 4, base: 45 }, coin: { from: 6, base: 400 } },
  },
  jetty: {
    out: 'fish', rate: 0.40, unlock: 1, growth: 2.05,
    base: { wood: 20 },
    extra: { stone: { from: 4, base: 40 }, coin: { from: 6, base: 350 } },
  },
  hovel: {
    housing: true, unlock: 1, growth: 2.1,
    base: { wood: 30 },
    extra: { stone: { from: 3, base: 40 }, coin: { from: 5, base: 200 } },
  },
  shrine: {
    out: 'devotion', rate: 0.07, unlock: 2, growth: 2.1,
    base: { wood: 70, fish: 40 },
    extra: { stone: { from: 3, base: 80 }, coin: { from: 5, base: 300 } },
  },
  tithe: {
    out: 'coin', rate: 0.12, unlock: 2, growth: 2.1,
    base: { wood: 90 },
    extra: { stone: { from: 3, base: 70 }, devotion: { from: 5, base: 150 } },
  },
  quarry: {
    out: 'stone', rate: 0.20, unlock: 3, growth: 2.05,
    base: { wood: 260, coin: 40 },
    extra: { devotion: { from: 4, base: 120 } },
  },
  cook: {
    unlock: 3, growth: 2.2,
    base: { wood: 180, stone: 50 },
    extra: { coin: { from: 3, base: 150 } },
  },
  circle: {
    unlock: 4, growth: 2.3,
    base: { stone: 350, devotion: 120 },
    extra: { coin: { from: 2, base: 400 } },
  },
};

// Chowder Pot: each level trims how much every cultist eats.
export const cookFactor = lvl => Math.max(0.45, 1 - 0.07 * lvl);
// Hovel capacity by level.
export const housingOf = lvl => (lvl <= 0 ? 0 : 3 + 2 * lvl);
// Worker slots by level.
export const slotsOf = lvl => (lvl <= 0 ? 0 : lvl + 1);
// Per-worker rate multiplier by level.
export const levelMult = lvl => 1 + 0.25 * (lvl - 1);

// ---------- plots: fixed spots on the island ----------
// x/z in world units; the idol sits at the origin, the sea is +z.
export const PLOTS = [
  { id: 'idol',   type: 'idol',   x:  0.0, z: -0.6 },
  { id: 'yard',   type: 'yard',   x: -6.4, z:  4.2 },
  { id: 'jetty',  type: 'jetty',  x: -1.2, z:  9.6 },
  { id: 'hovel1', type: 'hovel',  x:  6.6, z:  1.6 },
  { id: 'shrine', type: 'shrine', x: -6.4, z: -4.4 },
  { id: 'tithe',  type: 'tithe',  x: -8.6, z:  0.0 },
  { id: 'quarry', type: 'quarry', x: -2.0, z: -8.4 },
  { id: 'cook',   type: 'cook',   x:  4.8, z:  6.0 },
  { id: 'hovel2', type: 'hovel',  x:  7.6, z: -3.4, unlock: 3 },
  { id: 'circle', type: 'circle', x:  0.4, z:  4.6 },
  { id: 'hovel3', type: 'hovel',  x:  3.6, z: -7.4, unlock: 5 },
];
export const PLOT = Object.fromEntries(PLOTS.map(p => [p.id, p]));
export const plotUnlock = id => PLOT[id].unlock ?? TYPES[PLOT[id].type].unlock ?? 1;
export const PRODUCERS = PLOTS.filter(p => TYPES[p.type].out).map(p => p.id);

// Cost to bring a plot's building TO `level` (1 = build).
export function levelCost(type, level) {
  const T = TYPES[type];
  const out = {};
  for (const [r, v] of Object.entries(T.base)) out[r] = roundCost(v * Math.pow(T.growth, level - 1));
  for (const [r, e] of Object.entries(T.extra || {})) {
    if (level >= e.from) out[r] = (out[r] || 0) + roundCost(e.base * Math.pow(T.growth, level - e.from));
  }
  return out;
}

export function roundCost(v) {
  if (v < 100) return Math.ceil(v);
  const mag = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.ceil(v / mag) * mag;
}

// ---------- the Idol ----------
// IDOL[n] = what it takes to reach level n. `need` = plot levels required first.
export const IDOL = [
  null, null,
  { cost: { wood: 50, fish: 30 },                                   need: { yard: 1, jetty: 1 } },
  { cost: { wood: 260, fish: 150, devotion: 30 },                    need: { shrine: 1, hovel1: 2 } },
  { cost: { wood: 1100, fish: 800, stone: 320, devotion: 180, coin: 150 }, need: { quarry: 2, shrine: 3 } },
  { cost: { wood: 4500, fish: 3500, stone: 2000, devotion: 900, coin: 800 }, need: { circle: 1, tithe: 4 } },
  { cost: { wood: 17000, fish: 14000, stone: 8500, devotion: 3800, coin: 3600 }, need: { quarry: 5, hovel2: 4 } },
  { cost: { wood: 62000, fish: 55000, stone: 34000, devotion: 15000, coin: 15000 }, need: { shrine: 6, circle: 3 } },
  { cost: { wood: 220000, fish: 200000, stone: 130000, devotion: 60000, coin: 60000 }, need: { jetty: 7, hovel3: 5 } },
];

// ---------- deacons: the overseers you put on the payroll ----------
// A deacon makes their building haul its own output to the stockpile
// (no more tapping) and multiplies it.
export const DEACONS = {
  yard:   { cost: 90 },
  jetty:  { cost: 90 },
  shrine: { cost: 320 },
  tithe:  { cost: 450 },
  quarry: { cost: 700 },
};
export const DEACON_MAX = 10;
export const DEACON_GROWTH = 2.3;
export const deaconMult = lvl => (lvl <= 0 ? 1 : 1.5 + 0.5 * lvl);
export const deaconCost = (plotId, toLevel) =>
  ({ coin: roundCost(DEACONS[plotId].cost * Math.pow(DEACON_GROWTH, toLevel - 1)) });

// ---------- rituals ----------
export const RITUALS = {
  plenty: { icon: 'fish',     cost: 45,  dur: 75, cd: 240 },   // food, wood, stone doubled
  sermon: { icon: 'coin',     cost: 70,  dur: 75, cd: 300 },   // coin tripled
  tide:   { icon: 'wood',     cost: 110, cd: 480 },            // minutes of every yield at once
  offer:  { icon: 'devotion', cost: 140, cd: 300 },            // give up a follower: +3% forever
};
export const RITUAL_SCALE = 1.5;        // cost growth per idol level past 4
export const OFFER_GROWTH = 1.22;       // offering cost growth per favor already earned

// ---------- quests: the guiding chain ----------
// done(S) -> bool. focus = plot the "Go" button jumps to, or a nav tab.
// The wording for each id is in theme.js.
export const QUESTS = [
  { id: 'comb', done: S => S.n.pickups >= 3, prog: S => [S.n.pickups, 3], reward: { wood: 10 } },
  { id: 'yard', done: S => S.b.yard.lvl >= 1, reward: { fish: 10 }, focus: 'yard' },
  { id: 'yardw', done: S => S.b.yard.workers >= 1, reward: { wood: 15 }, focus: 'yard' },
  { id: 'jetty', done: S => S.b.jetty.lvl >= 1, reward: { coin: 10 }, focus: 'jetty' },
  { id: 'jettyw', done: S => S.b.jetty.workers >= 1, reward: { wood: 15 }, focus: 'jetty' },
  { id: 'collect', done: S => S.n.collects >= 1, reward: { coin: 10 } },
  { id: 'hovel', done: S => S.b.hovel1.lvl >= 1, reward: { coin: 15, fish: 20 }, focus: 'hovel1' },
  { id: 'recruit', done: S => S.recruits >= 1, reward: { wood: 30 }, focus: '@flock' },
  { id: 'idol2', done: S => S.idol >= 2, reward: { coin: 40 }, focus: 'idol' },
  { id: 'shrine', done: S => S.b.shrine.lvl >= 1, reward: { coin: 20 }, focus: 'shrine' },
  { id: 'tithe', done: S => S.b.tithe.lvl >= 1, reward: { fish: 60 }, focus: 'tithe' },
  { id: 'pop6', done: S => S.pop >= 6, prog: S => [S.pop, 6], reward: { coin: 40 }, focus: '@flock' },
  { id: 'deacon', done: S => Object.values(S.b).some(b => b.deacon >= 1), reward: { devotion: 20 }, focus: '@flock' },
  { id: 'hovelL2', done: S => S.b.hovel1.lvl >= 2, reward: { coin: 40 }, focus: 'hovel1' },
  { id: 'idol3', done: S => S.idol >= 3, reward: { coin: 120 }, focus: 'idol' },
  { id: 'quarry', done: S => S.b.quarry.lvl >= 1, reward: { coin: 60 }, focus: 'quarry' },
  { id: 'cook', done: S => S.b.cook.lvl >= 1, reward: { fish: 200 }, focus: 'cook' },
  { id: 'hovel2', done: S => S.b.hovel2.lvl >= 1, reward: { coin: 80 }, focus: 'hovel2' },
  { id: 'pop12', done: S => S.pop >= 12, prog: S => [S.pop, 12], reward: { devotion: 60 }, focus: '@flock' },
  { id: 'idol4', done: S => S.idol >= 4, reward: { coin: 300 }, focus: 'idol' },
  { id: 'circle', done: S => S.b.circle.lvl >= 1, reward: { devotion: 120 }, focus: 'circle' },
  { id: 'ritual', done: S => S.n.rituals >= 1, reward: { coin: 200 }, focus: '@rituals' },
  { id: 'offer', done: S => S.favor >= 1, reward: { devotion: 200 }, focus: '@rituals' },
  { id: 'idol5', done: S => S.idol >= 5, reward: { coin: 1200 }, focus: 'idol' },
];
