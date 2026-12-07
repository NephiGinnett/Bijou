// Headless pacing check: a greedy bot plays the simulation and reports
// when each Idol level lands.   node tools/sim.mjs [hours] [active|idle]
//
// "active" taps pickups and bubbles the whole time; "idle" plays actively
// for the first 20 minutes and then only checks in every 30 minutes.

import * as G from '../js/state.js';
import { PLOTS, PRODUCERS, DEACONS, DEACON_MAX, MAX_IDOL, RITUALS, deaconCost } from '../js/data.js';

const hours = Number(process.argv[2] || 12);
const mode = process.argv[3] || 'active';
const S = G.newGame();
const log = [];
const fmt = s => (s < 3600 ? `${(s / 60).toFixed(1)}m` : `${(s / 3600).toFixed(2)}h`);

function act() {
  // quests
  while (G.currentQuest(S).done(S)) G.claimQuest(S);
  // collect everything
  for (const id of PRODUCERS) G.collect(S, id);
  // spend: idol first, then cheapest thing on offer
  for (let guard = 0; guard < 200; guard++) {
    if (G.canUpgradeIdol(S).ok) {
      G.upgradeIdol(S);
      log.push(`${fmt(S.t).padStart(7)}  Idol ${S.idol}   pop ${S.pop}  favor ${S.favor}`);
      continue;
    }
    const c = G.calc(S);
    const opts = [];
    const needs = new Set(G.idolNeeds(S).filter(n => !n.met).map(n => n.id));
    for (const p of PLOTS) {
      if (p.type === 'idol') continue;
      const chk = G.canUpgrade(S, p.id);
      if (chk.ok) opts.push({ w: needs.has(p.id) ? 0 : 1, f: () => G.upgrade(S, p.id) });
    }
    if (S.pop < c.popCap && G.canAfford(S, G.recruitCost(S))) opts.push({ w: 0.5, f: () => G.recruit(S) });
    for (const id of Object.keys(DEACONS)) {
      if (S.idol >= 2 && S.b[id].lvl > 0 && S.b[id].deacon < DEACON_MAX) {
        const cost = deaconCost(id, S.b[id].deacon + 1);
        if (G.canAfford(S, cost)) opts.push({ w: S.b[id].deacon ? 2 : 0.2, f: () => G.hireDeacon(S, id) });
      }
    }
    if (!opts.length) break;
    opts.sort((a, b) => a.w - b.w);
    opts[0].f();
    G.autoAssign(S);
  }
  G.autoAssign(S);
  if (S.b.circle.lvl > 0) for (const id of Object.keys(RITUALS)) {
    // keep enough devotion back for the idol
    const next = G.canUpgradeIdol(S).cost;
    const spare = S.res.devotion - (next?.devotion || 0) * 0.5;
    if (G.ritualReadyIn(S, id) <= 0 && spare >= G.ritualCost(S, id).devotion) G.ritual(S, id);
  }
}

const end = hours * 3600;
let nextPickup = 0, nextAct = 0;
while (S.t < end && S.idol < MAX_IDOL) {
  G.tick(S, 1);
  const active = mode === 'active' || S.t < 20 * 60;
  if (active && S.t >= nextPickup) {
    G.pickup(S, ['wood', 'school', 'trinket', 'wood'][Math.floor(S.t / 7) % 4]);
    nextPickup = S.t + 7;
  }
  if (S.t >= nextAct) { act(); nextAct = S.t + (active ? 5 : 1800); }
}

console.log(`mode=${mode}`);
console.log(log.join('\n'));
const c = G.calc(S);
console.log(`\nend ${fmt(S.t)}  idol ${S.idol}  pop ${S.pop}/${c.popCap}  favor ${S.favor}  quest#${S.q}`);
console.log('res  ', Object.fromEntries(Object.entries(S.res).map(([k, v]) => [k, Math.round(v)])));
console.log('gross', Object.fromEntries(Object.entries(c.gross).map(([k, v]) => [k, +v.toFixed(2)])), 'eat', +c.eat.toFixed(2));
console.log('lvls ', Object.fromEntries(Object.entries(S.b).map(([k, v]) => [k, `${v.lvl}/${v.workers}/d${v.deacon}`])));
