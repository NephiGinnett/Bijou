// ============================================================
// HOLLOWTIDE — all tunable game data: resources, buildings,
// plots, idol tiers, deacons, rituals, quests. No logic here
// beyond tiny cost helpers; the simulation lives in state.js.
// ============================================================

export const RES = ['fish', 'wood', 'stone', 'coin', 'devotion'];

export const RES_INFO = {
  fish:     { name: 'Fish',      color: '#7fd4e8' },
  wood:     { name: 'Driftwood', color: '#c9b48a' },
  stone:    { name: 'Basalt',    color: '#a9b4c4' },
  coin:     { name: 'Tithes',    color: '#f0c260' },
  devotion: { name: 'Devotion',  color: '#7dffb0' },
};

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
export const MARK_BONUS = 0.15;         // per Drowned Mark (prestige), all yields
export const RECRUIT_BASE = { coin: 8, fish: 10 };
export const RECRUIT_GROWTH = 1.16;

// Visual tier a building shows at a given level (models swap at 3 and 6).
export const tierOf = lvl => (lvl >= 6 ? 3 : lvl >= 3 ? 2 : 1);

// ---------- building types ----------
// out/rate: resource and per-worker output per second at level 1.
// base: cost to build (level 1). Each further level multiplies by growth.
// extra: resources that join the cost from a given level upward.
export const TYPES = {
  idol: {
    name: 'The Idol', verb: 'Deepen',
    blurb: 'It was here before the village. It will be here after. Everything you build answers to it.',
  },
  yard: {
    name: "Wrecker's Yard", out: 'wood', rate: 0.30, unlock: 1, growth: 2.05,
    base: { wood: 12 },
    extra: { stone: { from: 4, base: 45 }, coin: { from: 6, base: 400 } },
    blurb: 'The tide brings ships. The flock brings them the rest of the way in.',
    job: 'Wreckers',
  },
  jetty: {
    name: 'Rotting Jetty', out: 'fish', rate: 0.40, unlock: 1, growth: 2.05,
    base: { wood: 20 },
    extra: { stone: { from: 4, base: 40 }, coin: { from: 6, base: 350 } },
    blurb: 'The fish here have too many eyes. They taste fine.',
    job: 'Netters',
  },
  hovel: {
    name: 'Hovel', housing: true, unlock: 1, growth: 2.1,
    base: { wood: 30 },
    extra: { stone: { from: 3, base: 40 }, coin: { from: 5, base: 200 } },
    blurb: 'Four walls, a roof, and a window that faces the water. Always the water.',
  },
  shrine: {
    name: 'Whispering Shrine', out: 'devotion', rate: 0.07, unlock: 2, growth: 2.1,
    base: { wood: 70, fish: 40 },
    extra: { stone: { from: 3, base: 80 }, coin: { from: 5, base: 300 } },
    blurb: 'They kneel. They listen. Sometimes it answers.',
    job: 'Chanters',
  },
  tithe: {
    name: 'Tithe House', out: 'coin', rate: 0.12, unlock: 2, growth: 2.1,
    base: { wood: 90 },
    extra: { stone: { from: 3, base: 70 }, devotion: { from: 5, base: 150 } },
    blurb: 'Faith is free. Membership is not.',
    job: 'Collectors',
  },
  quarry: {
    name: 'Basalt Quarry', out: 'stone', rate: 0.20, unlock: 3, growth: 2.05,
    base: { wood: 260, coin: 40 },
    extra: { devotion: { from: 4, base: 120 } },
    blurb: 'Black stone, cut in shapes nobody remembers agreeing on.',
    job: 'Cutters',
  },
  cook: {
    name: 'Chowder Pot', unlock: 3, growth: 2.2,
    base: { wood: 180, stone: 50 },
    extra: { coin: { from: 3, base: 150 } },
    blurb: 'One pot, always simmering. Nobody asks what else is in it.',
  },
  circle: {
    name: 'Ritual Circle', unlock: 4, growth: 2.3,
    base: { stone: 350, devotion: 120 },
    extra: { coin: { from: 2, base: 400 } },
    blurb: 'Nine stones and a mark on the ground that will not wash away.',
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
export const plotName = id => {
  const p = PLOT[id];
  return TYPES[p.type].name;
};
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
  { cost: { wood: 50, fish: 30 },                                   need: { yard: 1, jetty: 1 },
    grants: 'Whispering Shrine · Tithe House · Deacons' },
  { cost: { wood: 260, fish: 150, devotion: 30 },                    need: { shrine: 1, hovel1: 2 },
    grants: 'Basalt Quarry · Chowder Pot · a second Hovel' },
  { cost: { wood: 1100, fish: 800, stone: 320, devotion: 180, coin: 150 }, need: { quarry: 2, shrine: 3 },
    grants: 'Ritual Circle' },
  { cost: { wood: 4500, fish: 3500, stone: 2000, devotion: 900, coin: 800 }, need: { circle: 1, tithe: 4 },
    grants: 'a third Hovel' },
  { cost: { wood: 17000, fish: 14000, stone: 8500, devotion: 3800, coin: 3600 }, need: { quarry: 5, hovel2: 4 },
    grants: 'deeper building tiers' },
  { cost: { wood: 62000, fish: 55000, stone: 34000, devotion: 15000, coin: 15000 }, need: { shrine: 6, circle: 3 },
    grants: 'deeper building tiers' },
  { cost: { wood: 220000, fish: 200000, stone: 130000, devotion: 60000, coin: 60000 }, need: { jetty: 7, hovel3: 5 },
    grants: 'the Waking' },
];

export const IDOL_TITLES = [
  '', 'A Stone on the Shore', 'The Listening Stone', 'The Squatting God', 'The Lidless',
  'He Who Waits Below', 'The Tide-Father', 'The Drowned Crown', 'The Sleeper, Stirring',
];

// ---------- deacons: the overseers you put on the payroll ----------
// A deacon makes their building haul its own output to the stockpile
// (no more tapping) and multiplies it.
export const DEACONS = {
  yard:   { name: 'Brother Wrack', title: 'Keeper of the Yard',   cost: 90,
            quip: 'Counts every plank. Twice, if it has barnacles.' },
  jetty:  { name: 'Sister Gill',   title: 'Mistress of Nets',     cost: 90,
            quip: 'Has not blinked since the spring tide.' },
  shrine: { name: 'Mother Hush',   title: 'Voice of the Shrine',  cost: 320,
            quip: 'Leads the chant. Nobody taught her the words.' },
  tithe:  { name: 'Deacon Pinch',  title: 'Warden of the Plate',  cost: 450,
            quip: 'Knows what you earn. Knows what you owe.' },
  quarry: { name: 'Old Flint',     title: 'Master of the Cut',    cost: 700,
            quip: 'Says the stone tells him where to strike.' },
};
export const DEACON_MAX = 10;
export const DEACON_GROWTH = 2.3;
export const deaconMult = lvl => (lvl <= 0 ? 1 : 1.5 + 0.5 * lvl);
export const deaconCost = (plotId, toLevel) =>
  ({ coin: roundCost(DEACONS[plotId].cost * Math.pow(DEACON_GROWTH, toLevel - 1)) });

// ---------- rituals ----------
export const RITUALS = {
  plenty: { name: 'Hymn of Plenty', icon: 'fish', cost: 45, dur: 75, cd: 240,
            desc: 'Fish, driftwood and basalt come in doubled.' },
  sermon: { name: 'Tithing Sermon', icon: 'coin', cost: 70, dur: 75, cd: 300,
            desc: 'Tithes are tripled while the sermon lasts.' },
  tide:   { name: 'Call the Tide',  icon: 'wood', cost: 110, cd: 480,
            desc: 'The sea coughs up minutes of every yield at once.' },
  offer:  { name: 'Offer to the Deep', icon: 'devotion', cost: 140, cd: 300,
            desc: 'Give one cultist to the water. The Sleeper remembers: +3% to every yield, forever.' },
};
export const RITUAL_SCALE = 1.5;        // cost growth per idol level past 4
export const OFFER_GROWTH = 1.22;       // offering cost growth per favor already earned

// ---------- quests: the guiding chain ----------
// done(S, calc) -> bool. focus = plot the "Go" button jumps to, or a nav tab.
export const QUESTS = [
  { id: 'comb',    text: 'Comb the shore: gather 3 things the tide left',
    done: S => S.n.pickups >= 3, prog: S => [S.n.pickups, 3], reward: { wood: 10 }, hint: 'Tap the glowing piles on the beach.' },
  { id: 'yard',    text: "Build the Wrecker's Yard",
    done: S => S.b.yard.lvl >= 1, reward: { fish: 10 }, focus: 'yard' },
  { id: 'yardw',   text: 'Put a cultist to work in the Yard',
    done: S => S.b.yard.workers >= 1, reward: { wood: 15 }, focus: 'yard' },
  { id: 'jetty',   text: 'Build the Rotting Jetty',
    done: S => S.b.jetty.lvl >= 1, reward: { coin: 10 }, focus: 'jetty' },
  { id: 'jettyw',  text: 'Put a cultist on the Jetty',
    done: S => S.b.jetty.workers >= 1, reward: { wood: 15 }, focus: 'jetty' },
  { id: 'collect', text: 'Collect a harvest from a building',
    done: S => S.n.collects >= 1, reward: { coin: 10 }, hint: 'Tap the bubble floating over a building.' },
  { id: 'hovel',   text: 'Raise a Hovel for the flock',
    done: S => S.b.hovel1.lvl >= 1, reward: { coin: 15, fish: 20 }, focus: 'hovel1' },
  { id: 'recruit', text: 'Ring the bell: recruit a cultist',
    done: S => S.recruits >= 1, reward: { wood: 30 }, focus: '@flock' },
  { id: 'idol2',   text: 'Deepen the Idol to level 2',
    done: S => S.idol >= 2, reward: { coin: 40 }, focus: 'idol' },
  { id: 'shrine',  text: 'Build the Whispering Shrine',
    done: S => S.b.shrine.lvl >= 1, reward: { coin: 20 }, focus: 'shrine' },
  { id: 'tithe',   text: 'Build the Tithe House',
    done: S => S.b.tithe.lvl >= 1, reward: { fish: 60 }, focus: 'tithe' },
  { id: 'pop6',    text: 'Grow the flock to 6 cultists',
    done: S => S.pop >= 6, prog: S => [S.pop, 6], reward: { coin: 40 }, focus: '@flock' },
  { id: 'deacon',  text: 'Put a Deacon on the payroll',
    done: S => Object.values(S.b).some(b => b.deacon >= 1), reward: { devotion: 20 }, focus: '@flock',
    hint: 'Deacons haul a building\'s yield for you, and double it.' },
  { id: 'hovelL2', text: 'Raise the first Hovel to level 2',
    done: S => S.b.hovel1.lvl >= 2, reward: { coin: 40 }, focus: 'hovel1' },
  { id: 'idol3',   text: 'Deepen the Idol to level 3',
    done: S => S.idol >= 3, reward: { coin: 120 }, focus: 'idol' },
  { id: 'quarry',  text: 'Open the Basalt Quarry',
    done: S => S.b.quarry.lvl >= 1, reward: { coin: 60 }, focus: 'quarry' },
  { id: 'cook',    text: 'Light the Chowder Pot',
    done: S => S.b.cook.lvl >= 1, reward: { fish: 200 }, focus: 'cook' },
  { id: 'hovel2',  text: 'Raise a second Hovel',
    done: S => S.b.hovel2.lvl >= 1, reward: { coin: 80 }, focus: 'hovel2' },
  { id: 'pop12',   text: 'Grow the flock to 12 cultists',
    done: S => S.pop >= 12, prog: S => [S.pop, 12], reward: { devotion: 60 }, focus: '@flock' },
  { id: 'idol4',   text: 'Deepen the Idol to level 4',
    done: S => S.idol >= 4, reward: { coin: 300 }, focus: 'idol' },
  { id: 'circle',  text: 'Raise the Ritual Circle',
    done: S => S.b.circle.lvl >= 1, reward: { devotion: 120 }, focus: 'circle' },
  { id: 'ritual',  text: 'Perform a ritual',
    done: S => S.n.rituals >= 1, reward: { coin: 200 }, focus: '@rituals' },
  { id: 'offer',   text: 'Offer one of the flock to the Deep',
    done: S => S.favor >= 1, reward: { devotion: 200 }, focus: '@rituals' },
  { id: 'idol5',   text: 'Deepen the Idol to level 5',
    done: S => S.idol >= 5, reward: { coin: 1200 }, focus: 'idol' },
];

// ---------- flavor ----------
export const WHISPERS = [
  'The tide remembers your name.',
  'Something large turned over in its sleep.',
  'A gull landed on the idol. It did not leave.',
  'The fish were singing again this morning.',
  'Nobody remembers lighting the lanterns.',
  'The well water tastes of salt. There is no well.',
  'A new face at supper. Everyone insists he was always here.',
  'The stars over the bay are not the usual stars.',
  'Brother Wrack found a door in the sand. He covered it back up.',
  'The idol is warm to the touch today.',
  'Three knocks from under the jetty. Nobody answered.',
  'The fog came in against the wind.',
];

export const CULTIST_NAMES = [
  'Abel', 'Brine', 'Cora', 'Dagny', 'Ezra', 'Fenn', 'Gull', 'Hester', 'Ichabod', 'Jonah',
  'Kelp', 'Lavinia', 'Marsh', 'Nell', 'Obed', 'Prudence', 'Quill', 'Reef', 'Silas', 'Tamsin',
  'Ulric', 'Vesper', 'Wilbur', 'Xanthe', 'Yarrow', 'Zadok',
];
