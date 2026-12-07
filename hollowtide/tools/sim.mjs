// Headless pacing check: a greedy bot plays the simulation and reports
// when each Idol level lands.   node tools/sim.mjs [hours] [active|idle] [ages]
//
// "active" taps pickups and bubbles the whole time; "idle" plays actively
// for the first 20 minutes and then only checks in every 30 minutes.
// With ages > 1 the bot also plays through the end of each age: in the Deep
// it wakes the Sleeper, profits under him for 20 minutes, then casts him
// down; in the Grove it lets the seed fall as soon as the Tree flowers.

import * as G from '../js/state.js';
import { PLOTS, PRODUCERS, DEACONS, DEACON_MAX, MAX_IDOL, RITUALS, deaconCost } from '../js/data.js';

const hours = Number(process.argv[2] || 12);
const mode = process.argv[3] || 'active';
const ages = Number(process.argv[4] || 1);
let S = G.newGame();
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
      log.push(`${fmt(S.t).padStart(7)}  ${S.era === 2 ? 'Tree' : 'Idol'} ${S.idol}   pop ${S.pop}  favor ${S.favor}`);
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

function report() {
  const c = G.calc(S);
  console.log(`\nend ${fmt(S.t)}  era ${S.era}  idol ${S.idol}  pop ${S.pop}/${c.popCap}  favor ${S.favor}  marks ${S.marks}  quest#${S.q}`);
  console.log('res  ', Object.fromEntries(Object.entries(S.res).map(([k, v]) => [k, Math.round(v)])));
  console.log('gross', Object.fromEntries(Object.entries(c.gross).map(([k, v]) => [k, +v.toFixed(2)])), 'eat', +c.eat.toFixed(2));
  console.log('lvls ', Object.fromEntries(Object.entries(S.b).map(([k, v]) => [k, `${v.lvl}/${v.workers}/d${v.deacon}`])));
}

function playAge() {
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
  return S.idol >= MAX_IDOL;
}

// The bot's fight: four taps a second until he falls.
function castDown() {
  G.startFight(S);
  let won = false, secs = 0;
  while (!won && secs < 3600) {
    for (let i = 0; i < 4; i++) G.strike(S);
    won = G.fightTick(S, 1).some(e => e.type === 'won');
    G.tick(S, 1); secs++;
  }
  return { won, secs, lost: S._fight.lost };
}

console.log(`mode=${mode}`);
for (let age = 1; age <= ages; age++) {
  log.length = 0;
  const done = playAge();
  console.log(`\n— age ${age}: ${S.era === 2 ? 'the Grove' : 'the Deep'} (marks ${S.marks}, yields x${G.yieldMult(S).toFixed(2)}) —`);
  console.log(log.join('\n'));
  report();
  if (!done || age === ages) break;
  if (S.era === 1) {
    G.wake(S);
    const pop0 = S.pop, dev0 = S.life.devotion;
    for (let i = 0; i < 20 * 60; i++) { G.tick(S, 1); if (i % 5 === 0) act(); }
    const info = G.reignInfo(S);
    console.log(`reign 20m: tribute ${(info.tribute * 100).toFixed(0)}%  net x${info.mult.toFixed(2)}  eaten ${info.eaten}  pop ${pop0}->${S.pop}  devotion +${Math.round(S.life.devotion - dev0)}  taken ${Math.round(info.taken)}`);
    const f = castDown();
    console.log(`fight: ${f.won ? 'won' : 'NOT won'} in ${f.secs}s, lost ${f.lost} of the flock`);
  }
  const r = G.ascend(S);
  if (!r.ok) { console.log('ascend refused:', r.why); break; }
  console.log(`the age turns: +${r.got} marks`);
  S = r.state;
}
