# HOLLOWTIDE

*Tend the flock. Feed the deep.*

A cult-village idle builder for phones. The tide leaves you on a black shore
beside a standing stone with one carved eye, and three hooded strangers are
already calling you Keeper. Gather what washes up, build, recruit, put
deacons on the payroll, and deepen the Idol until whatever sleeps under the
bay wakes. Then decide how long you can afford to keep him — and see what
grows where he falls.

Runs entirely in the browser. No engine, no build step, no external
requests: three.js is vendored and every model and sound is made in code.
Portrait-first, touch-first, and installable to a home screen.

## Run it

**Windows:** double-click `start-game.bat`.

Or from a terminal:

```bash
cd hollowtide
python -m http.server 8000    # "python3" on Mac/Linux
# open http://localhost:8000
```

Any static server works (ES modules need http://, not file://).
Add `?speed=20` to the URL to run the simulation fast while testing.

## Install it, and play offline

On Android, open the game in Chrome and use **Add to Home screen** (or the
install prompt): it opens full screen with its own icon, like an app.

`sw.js` keeps a copy of every file, so after one launch the game opens with no
signal. It asks the network first (4 s, then the saved copy), so a new deploy
shows up on the next launch with no version number to bump. A file added
later is saved the first time the game loads it; add it to `CORE` in `sw.js`
too if it must be there before then.

Icons: `icon.svg` is the source; `icons/` holds the PNGs Android and the Play
Store ask for (192 and 512, plus "maskable" ones with the art pulled in from
the edges so round launchers don't clip it). Change the SVG, then re-render
all five.

## The loop

1. **Comb the shore.** Driftwood, fish and trinkets wash up; tap them.
2. **Build.** Every building has a fixed plot around the Idol. Tap a
   staked-out plot to raise it.
3. **Staff it.** Cultists posted to a building produce its resource.
   Untended buildings fill a small store; tap the bubble to collect.
4. **Feed them.** Every cultist eats fish. Run out and all yields drop
   60% until supper is back.
5. **Hire deacons.** A deacon hauls a building's yield for you (no more
   bubbles, and it keeps flowing while you're away) and multiplies it.
   Raise their zeal with tithes for more.
6. **Deepen the Idol.** Each Idol level opens new buildings and raises the
   level cap on all of them. It asks for resources *and* for certain
   buildings to be upgraded first.
7. **Rituals** (Idol 4): spend devotion on doubled harvests, tripled
   tithes, an instant tide of resources, or an offering to the Deep, where
   one cultist walks into the water for a permanent +3% to every yield.
8. **Wake the Sleeper** (Idol 8). He really does come up, and he stays.
   See below.

A quest strip under the resources walks through all of it, and keeps
handing out goals after the tutorial ends. The flock works for up to 8
hours while the game is closed.

| | |
|---|---|
| Fish | eaten by the flock; also a build cost |
| Driftwood | the main building material |
| Basalt | from the Quarry (Idol 3); mid and late upgrades |
| Tithes | recruit cultists, hire and promote deacons |
| Devotion | Idol upgrades and rituals; idle cultists chant a trickle of it |

## The Sleeper, and what grows after

Waking him does not end the game. He rises behind the island and **reigns**:

- every yield is **tripled**;
- he takes **tribute** out of everything, starting at nothing and rising
  5% every four minutes (up to 90%), so the net bonus peaks at once and
  falls from there — break-even comes a little under an hour in;
- he **eats a follower** every three minutes (he stops at six). This keeps
  happening while the game is closed, and the away report says so.

Tap the Idol at any time to **turn on him**. That is a short tap fight:
every tap hurts him, the flock chips in on its own (more followers and
more offerings made = faster), and every six seconds he snatches someone.
You can fall back and try later. When he goes down the age ends: you earn
**Keeper's Marks** (+10% to all yields each, forever) and a new game
starts in the other era.

**The Grove** is the second era: the same loop on the same island in high
summer, with its own names, models, palette and music, and a few rules
turned around.

| | the Deep | the Grove |
|---|---|---|
| Centre | the Idol | the All-Tree, growing out of his husk |
| People | cultists, deacons | druids ("the kindred"), wardens |
| Goods | fish, driftwood, basalt, tithes, devotion | harvest, windfall, runestone, acorns, sunlight |
| Clock | devotion +50% at night | sunlight +50% by day |
| Offering | one walks into the sea | one takes root; a pale tree grows on the shore |
| In the water | tentacles | lotus |
| Ending | wake him, profit, cast him down | let the All-Tree's seed fall |

When the All-Tree reaches its eighth stage the seed falls, the sea takes it
down to something waiting, and the next age is the Deep again, a little
richer in Marks. The two eras take turns for as long as you like.

## Rewarded-ad hooks

`js/ads.js` is the only place the game talks about ads. Every placement is
opt-in and gives something extra; nothing is locked behind one.

| placement | where | reward |
|---|---|---|
| `away2x` | the "while you were away" report | doubles what was gathered |
| `boon` | a gift that washes up every 8–12 minutes | all yields ×2 for 10 minutes (stacks to 30) |
| `ritualSkip` | "Ready now" on a ritual that is cooling down | that ritual is ready at once (one skip per 10 minutes) |

Three modes:

- **free** (the default on the web): no ad, the reward is simply given.
- **placeholder** (`?ads=test`): a fake three-second ad card, to see where
  placements sit and how often they come up.
- **native**: an app shell defines `window.HollowtideAds` before the game
  loads and the game calls it:

  ```js
  window.HollowtideAds = {
    showRewarded(placement) { /* show it */ return Promise.resolve(true /* earned */); },
    isReady(placement) { return true; },   // optional; hides the button when false
  };
  ```

`ads.stats` counts asks and rewards per placement. The away clock only ever
moves forward (the save keeps the latest time it has seen), so setting the
phone's clock back and forth does not mint resources.

## Project layout

```
index.html              entry, import map, static shell
manifest.webmanifest    install: name, colours, icons
sw.js                   offline play
icons/                  PNG icons rendered from icon.svg
css/style.css           all UI styling
js/data.js              every number: buildings, costs, idol tiers, deacons,
                        rituals, quests, the reign, the fight, the boon
js/theme.js             every word, once per era (names, quests, flavor)
js/state.js             save/load and the simulation (pure logic, no DOM)
js/models.js            the Deep's procedural models + the GLB drop-in loader
js/models_grove.js      the Grove's models
js/world.js             three.js scene: island, sea, plots, followers,
                        pickups, the Sleeper, camera and touch input, effects
js/ui.js                HUD, quest strip, pins, bottom sheets, main loop
js/ads.js               rewarded-ad door (free / placeholder / native)
js/audio.js             WebAudio sfx, surf and drone (no audio files)
models/                 drop .glb files here (see models/README.md)
tools/sim.mjs           headless pacing bot
vendor/                 three.js r170 (MIT)
```

## Replacing placeholders with real models

See **models/README.md**: drop `.glb` files into `models/`, list them in
`models/manifest.json`, reload. Models are auto-scaled and grounded, and
buildings can have separate looks for levels 1, 3 and 6.

## Tuning

All balance lives in `js/data.js`, all text in `js/theme.js`. To see what a
change does to pacing, run the bot:

```bash
node tools/sim.mjs 24 active     # taps everything, checks in every 5s
node tools/sim.mjs 48 idle       # plays 20 minutes, then checks in every 30
node tools/sim.mjs 40 active 3   # plays through three ages
```

It prints when each Idol level lands, then lives under the Sleeper for
twenty minutes, fights him and carries on into the next age. Where it
stands now: the first age reaches Idol 8 in about 6½ hours of active play
(16 idle); the fight takes under a minute; the second age, with the Marks
from the first, takes about 2 hours active (6 idle).

## Not built yet

Expeditions, random visitors and omens, research, more deacon abilities,
and the app shell itself (a native wrapper, a real ad SDK behind
`window.HollowtideAds`, consent and a privacy policy).
