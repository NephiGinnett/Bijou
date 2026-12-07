# Dropping in real 3D models

Everything in Hollowtide is built in code from primitives, so the game runs
with no assets at all. Any of it can be replaced by a `.glb`: put the file in
this folder, add a line to `manifest.json`, reload. No code changes. The
menu thumbnails re-render from whatever model is loaded.

## manifest.json

```json
{
  "hovel":    "hovel.glb",
  "hovel_2":  "hovel_big.glb",
  "hovel_3":  { "file": "hovel_grand.glb", "scale": 1.15, "rotY": 3.14 },
  "cultist":  "cultist.glb",
  "idol_3":   { "file": "sleeper.glb", "y": -0.1 }
}
```

- The key is a **model id** from the table below.
- A plain string is the filename. An object adds optional tuning:
  `scale` (multiplies the auto-fit, default 1), `rotY` (radians),
  `x` / `y` / `z` (offset in world units).
- **Auto-fit:** the model is scaled so its largest dimension matches the
  placeholder's, centred on its footprint and dropped onto the ground. So
  the scale and origin your generator exports with don't matter.
- **Facing:** the front of a model should face **+Z**. Buildings are turned
  to face the Idol; the jetty points out to sea along +Z.
- **Tiers:** buildings change look at level 3 and level 6. `hovel` is used
  for every level; `hovel_2` takes over from level 3 and `hovel_3` from
  level 6 if they exist. Supplying only the base id is fine.
- A missing or broken file keeps the placeholder (and logs a warning), so
  it's safe to add models one at a time.
- Static meshes are what the game expects. Cultists are animated in code
  (hop, sway, bow), so an un-rigged figure works. If a file carries an
  animation clip, the first one loops.

## Model ids

| id | what it is | tiers | rough footprint (w × d × h) |
|---|---|---|---|
| `idol` | the standing stone (Idol 1–2) | `idol_2` = carved squatting god (3–5), `idol_3` = winged, crowned (6–8) | 2.5 × 2.5 × 2.5 → 5 × 5 × 4.5 |
| `yard` | Wrecker's Yard: driftwood piles, sawhorse | `_2` ship ribs, `_3` crane | 3 × 3 × 1.5 |
| `jetty` | Rotting Jetty: plank pier on posts | `_2` rowboat, `_3` net shed | 2 × 5 × 2 |
| `hovel` | crooked shack, lit window | `_2` lean-to, `_3` two storeys | 2.5 × 2 × 2 |
| `shrine` | obelisk and candles | `_2` stone arch, `_3` chapel with spire | 2.5 × 2.5 × 2 → 5 |
| `tithe` | Tithe House: offering stall | `_2` counting house, `_3` with vault tower | 2.5 × 2 × 2 |
| `quarry` | basalt outcrop, cut blocks | `_2` scaffold, `_3` crane, glowing seams | 3.5 × 3 × 2.5 |
| `cook` | Chowder Pot: cauldron on a tripod | `_2` thatched canopy, `_3` cook hall | 3 × 2.5 × 2.5 |
| `circle` | Ritual Circle: standing stones | `_2` seven stones, `_3` nine and an altar | 3.6 × 3.6 × 1.5 |
| `site` | staked-out empty plot | – | 2.5 × 2.5 × 1 |
| `cultist` | hooded robed figure | – | 0.6 × 0.6 × 1 |
| `deacon` | overseer: red robe, mitre, staff | – | 0.7 × 0.7 × 1.6 |
| `driftwood` | shore pickup: tangle of pale logs | – | 1 × 1 × 0.4 |
| `trinket` | shore pickup: small washed-up chest | – | 0.5 × 0.4 × 0.3 |
| `school` | sea pickup: ripple with leaping fish | – | 1.5 × 1.5 × 0.5 |

Tentacles, the island, the sea and scattered scenery (crags, dead trees,
lamps, the whale ribs, the wreck) are procedural only for now.

## Prompts that suit the look

Keep one style string on every prompt so the set matches, e.g.
*"low-poly stylized game asset, chunky flat-shaded shapes, dark teal and
purple palette, eldritch seaside cult village, single object, centered, no
ground plane"*.

- **idol** — weathered standing stone with a single carved glowing green eye
- **idol_2** — squat stone idol of a tentacle-faced sea god sitting on a
  round dais, glowing green eyes
- **idol_3** — towering winged tentacle-faced stone god with a spiked crown,
  green braziers at its feet
- **hovel** — crooked fisherman's shack of grey planks, steep purple slate
  roof, one warm lit window, stone chimney
- **jetty** — rotting wooden pier on crooked posts with a fish-drying rack
  and a hanging lantern
- **yard** — pile of pale driftwood logs, a sawhorse, an axe in a stump
- **shrine** — black basalt obelisk with a glowing green eye sigil, ringed
  by melted candles
- **tithe** — small market stall with a purple awning, an iron offering
  bowl and a chest of gold coins
- **quarry** — outcrop of black basalt with squared-off cut blocks and a
  pickaxe
- **cook** — huge iron cauldron of glowing green stew hanging from a wooden
  tripod over a fire
- **circle** — ring of crooked standing stones around a glowing green
  sigil on the ground
- **cultist** — small chibi hooded cultist in a dark purple robe, face
  hidden in shadow, two glowing green eyes
- **deacon** — taller chibi cult priest in a blood-red robe and pointed
  mitre, holding a staff topped with a green gem
