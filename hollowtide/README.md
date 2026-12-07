# HOLLOWTIDE

*Tend the flock. Feed the deep.*

A cult-village idle builder for phones. The tide leaves you on a black shore
beside a standing stone with one carved eye, and three hooded strangers are
already calling you Keeper. Gather what washes up, build, recruit, put
deacons on the payroll, and deepen the Idol until whatever sleeps under the
bay starts to stir.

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
8. **Wake the Sleeper** (Idol 8): the tide takes the village and you start
   over with Drowned Marks, each +15% to all yields forever.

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

## Project layout

```
index.html              entry, import map, static shell
css/style.css           all UI styling
js/data.js              every number and name: buildings, costs, idol tiers,
                        deacons, rituals, quests, flavor text
js/state.js             save/load and the simulation (pure logic, no DOM)
js/models.js            procedural model builders + the GLB drop-in loader
js/world.js             three.js scene: island, sea, plots, cultists,
                        pickups, camera and touch input, effects
js/ui.js                HUD, quest strip, pins, bottom sheets, main loop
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

All balance lives in `js/data.js`. To see what a change does to pacing,
run the bot:

```bash
node tools/sim.mjs 24 active   # taps everything, checks in every 5s
node tools/sim.mjs 48 idle     # plays 20 minutes, then checks in every 30
```

It prints when each Idol level lands. Current targets: Idol 2 in a couple
of minutes, Idol 4 around half an hour, Idol 5 around an hour, Idol 8 in
roughly 7 hours of active play or 15 of idle.

## Not built yet

Expeditions, random visitors and omens, research, more deacon abilities, a
second resource tier past Idol 8, and an offline service worker.
