// ============================================================
// HOLLOWTIDE — the Grove's models. Same plots and footprints
// as the Deep's, rebuilt in bark, thatch, moss and gold.
// Registers itself with models.js; a .glb listed under
// "grove_<id>" in models/manifest.json replaces any of these.
// ============================================================

import * as THREE from 'three';
import { Kit, glowMesh, flame, lantern, registerBuilders, rng } from './models.js';

export const G = {
  bark: 0x7a5636, barkD: 0x5a3d26, barkL: 0xa07c50, birch: 0xe8e2d0,
  leaf: 0x5fae3c, leafD: 0x3f8a2e, leafL: 0x8fd14f, leafG: 0xd6c948, gold: 0xf2c14e, goldL: 0xffe08a,
  moss: 0x6f9a3a, stone: 0x9a9a8c, stoneD: 0x77786c, stoneL: 0xb8b7a6, husk: 0x4a5a56, huskD: 0x39474a,
  thatch: 0xd2b25a, thatchD: 0xb08f3e, wattle: 0xcdbd92, wattleD: 0xa8946a, cream: 0xf0e6c8,
  lily: 0x4f9f4a, petal: 0xffb7cf, petalW: 0xfff3da, honey: 0xf0a52a, copper: 0xb87333,
  skin: 0xe2b48c, dark: 0x3a2a1c, warden: 0x2f6a3c, cloth: 0x4f9a5a,
  sun: 0xffd98a, rune: 0xffd76a, blossom: 0xffc2d8, water: 0x8fe6ff, fire: 0xffa23c, acorn: 0x9a6a3a,
};
const TAU = Math.PI * 2;

// a soft clump of leaves: one big ball and a few smaller ones leaning on it
function clump(k, x, y, z, r, cols = [G.leaf, G.leafD, G.leafL]) {
  k.ball(r, cols[0], x, y, z, { s: [1, 0.82, 1] });
  for (let i = 0; i < 3; i++) {
    const a = k.r() * TAU, d = r * 0.72;
    k.ball(r * (0.55 + k.r() * 0.2), cols[1 + (i % 2)], x + Math.sin(a) * d, y + (k.r() - 0.35) * r * 0.6, z + Math.cos(a) * d, { s: [1, 0.85, 1] });
  }
}
const mossOn = (k, x, y, z, r) => k.ball(r, G.moss, x, y, z, { s: [1.1, 0.45, 1.1], detail: 0 });
function flowers(k, x, z, n = 4, spread = 0.4) {
  for (let i = 0; i < n; i++) {
    const fx = x + (k.r() - 0.5) * spread * 2, fz = z + (k.r() - 0.5) * spread * 2, h = 0.14 + k.r() * 0.14;
    k.cyl(0.012, 0.016, h, G.leafD, fx, 0, fz, { seg: 3 });
    k.ball(0.055, [G.petal, G.petalW, G.gold, G.blossom][i % 4], fx, h + 0.03, fz, { detail: 0 });
  }
}
const basket = (k, x, y, z, r = 0.2, fill = G.acorn) => {
  k.cyl(r, r * 0.78, r * 1.1, G.thatchD, x, y, z, { seg: 7 });
  k.ball(r * 0.86, fill, x, y + r * 1.05, z, { s: [1, 0.5, 1], detail: 0 });
};

const B = {};

// ---------- the All-Tree: eight ages of growth ----------
B.idol = (tier, lvl = 1) => {
  const k = new Kit(1011), grp = new THREE.Group(), crown = new THREE.Group(), spin = [];
  k.jit = 0.14;
  // what is left of him: a split crown of old stone, going green
  k.rock(0.85, G.husk, -0.75, 0.3, 0.35, { s: [1.2, 0.7, 1] }).rock(0.6, G.huskD, 0.8, 0.22, -0.3).rock(0.4, G.husk, 0.5, 0.16, 0.75);
  mossOn(k, -0.75, 0.62, 0.35, 0.5); mossOn(k, 0.8, 0.44, -0.3, 0.34);
  if (lvl < 4) k.ball(0.13, 0x1c2a28, -0.62, 0.42, 0.86, { s: [1.4, 0.7, 0.4], detail: 0 });   // a shut eye
  flowers(k, 0.9, 0.9, 3, 0.3);
  if (lvl >= 5) {
    k.cyl(2.5, 2.7, 0.16, G.stoneD, 0, 0, 0, { seg: 12 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.box(0.34, 0.5 + (i % 2) * 0.16, 0.26, G.stone, Math.sin(a) * 2.5, 0.12, Math.cos(a) * 2.5, { ry: a }); }
  }
  if (lvl === 1) {
    // a green shoot through the crack
    k.beam(0, 0, 0, 0.06, 0.55, 0.02, 0.045, G.leafD, { taper: 0.6 }).beam(0.06, 0.55, 0.02, 0.0, 0.95, 0, 0.03, G.leaf, { taper: 0.5 });
    k.ball(0.2, G.leafL, 0.22, 0.62, 0.04, { s: [1.3, 0.25, 0.7], detail: 0 }).ball(0.17, G.leaf, -0.18, 0.78, 0, { s: [1.3, 0.25, 0.7], detail: 0 });
    k.gem(0.09, G.goldL, 0, 1.06, 0);
  } else {
    const H = [0, 0, 1.5, 2.6, 3.8, 5.2, 6.8, 8.6, 10.6][lvl], R = 0.1 + 0.088 * lvl;
    // trunk in three leaning lengths, flaring into roots
    const p = [[0, 0, 0], [0.08 * lvl * 0.3, H * 0.38, 0.05], [-0.05 * lvl * 0.3, H * 0.72, -0.04], [0.02, H, 0]];
    for (let i = 0; i < 3; i++) k.beam(...p[i], ...p[i + 1], R * (1 - i * 0.2), i % 2 ? G.barkD : G.bark, { taper: 0.8, seg: 7 });
    const roots = lvl >= 3 ? 3 + Math.min(4, lvl - 2) : 0;
    for (let i = 0; i < roots; i++) {
      const a = (i / roots) * TAU + 0.4, L = 0.7 + lvl * 0.2;
      k.beam(0, R * 1.4, 0, Math.sin(a) * L, 0.02, Math.cos(a) * L, R * 0.42, G.barkD, { taper: 2.1, seg: 5 });
    }
    // boughs and the canopy they carry
    const boughs = Math.min(7, lvl), spread = 0.45 + lvl * 0.26, size = 0.42 + lvl * 0.085;
    const ck = new Kit(1012 + lvl); ck.jit = 0.16;
    const top = p[3];
    clump(ck, top[0], H + size * 0.5, top[2], size * 1.15, lvl >= 7 ? [G.leafG, G.leafL, G.gold] : [G.leafL, G.leaf, G.leafD]);
    for (let i = 0; i < boughs; i++) {
      const a = (i / boughs) * TAU + lvl, y0 = H * (0.58 + (i % 3) * 0.1);
      const bx = Math.sin(a) * spread, bz = Math.cos(a) * spread, by = y0 + spread * 0.45 + (i % 2) * 0.3;
      k.beam(0, y0, 0, bx, by, bz, R * 0.34, G.bark, { taper: 0.5, seg: 5 });
      const gold = lvl >= 6 && i % 3 === 0;
      clump(ck, bx, by + size * 0.3, bz, size, gold ? [G.leafG, G.gold, G.leafL] : [G.leaf, G.leafD, G.leafL]);
      if (lvl >= 4 && i % 2 === 0) {                       // lanterns in the boughs
        k.beam(bx * 0.8, by - size * 0.2, bz * 0.8, bx * 0.8, by - size * 0.2 - 0.6, bz * 0.8, 0.012, G.barkD);
        ck.box(0.15, 0.2, 0.15, G.sun, bx * 0.8, by - size * 0.2 - 0.82, bz * 0.8, { glow: true });
      }
    }
    if (lvl >= 6) {                                        // a second, higher storey, so it reads as tall from above
      const n = lvl - 2, sp2 = spread * 0.56;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.5, y0 = H * 0.86, bx = Math.sin(a) * sp2, bz = Math.cos(a) * sp2, by = y0 + sp2 * 0.5;
        k.beam(0, y0, 0, bx, by, bz, R * 0.24, G.bark, { taper: 0.5, seg: 5 });
        clump(ck, bx, by + size * 0.25, bz, size * 0.82, i % 2 ? [G.leafG, G.gold, G.leafL] : [G.leafL, G.leaf, G.leafG]);
      }
    }
    if (lvl >= 8) for (let i = 0; i < 26; i++) {           // in flower
      const a = ck.r() * TAU, rr = ck.r() * (spread + size * 0.7), y = H + (ck.r() - 0.2) * size * 1.7 + (1 - rr / (spread + size)) * size;
      ck.gem(0.09, i % 3 ? G.blossom : G.petalW, Math.sin(a) * rr, y, Math.cos(a) * rr);
    }
    crown.add(ck.build());
    // bands of light climbing the bare trunk
    for (let i = 0, n = lvl >= 8 ? 3 : lvl >= 6 ? 2 : lvl >= 5 ? 1 : 0; i < n; i++) {
      const y = H * (0.2 + i * 0.13), band = glowMesh(new THREE.TorusGeometry(R * (1.75 - i * 0.2) + 0.12, 0.035, 4, 24), i % 2 ? G.gold : G.goldL);
      band.position.y = y; band.rotation.x = Math.PI / 2; grp.add(band); spin.push(band);
    }
    if (lvl >= 7) {
      const ring = glowMesh(new THREE.TorusGeometry(spread + size * 1.2, 0.04, 4, 36), G.goldL);
      ring.position.y = H + size * 0.4; ring.rotation.x = Math.PI / 2; grp.add(ring); spin.push(ring);
      if (lvl >= 8) {
        const r2 = glowMesh(new THREE.TorusGeometry(spread * 0.7 + size, 0.03, 4, 30), G.blossom);
        r2.position.y = H + size * 1.9; r2.rotation.x = Math.PI / 2; grp.add(r2); spin.push(r2);
      }
    }
  }
  grp.add(k.build(), crown);
  return {
    group: grp,
    anim: t => {
      crown.rotation.z = Math.sin(t * 0.55) * 0.012; crown.rotation.x = Math.cos(t * 0.43) * 0.01;
      spin.forEach((r, i) => { r.rotation.z = t * (i % 2 ? -0.35 : 0.25); r.rotation.x = Math.PI / 2 + Math.sin(t * 0.6 + i) * 0.06; });
    },
  };
};

// ---------- buildings ----------
B.yard = tier => {
  const k = new Kit(1021);
  // fallen boughs, stacked, leaves still on some
  for (let i = 0; i < 3; i++) k.log(0.16, 1.7, i % 2 ? G.bark : G.barkL, -0.7, 0.16, -0.5 + i * 0.34, 0.05 * i);
  for (let i = 0; i < 2; i++) k.log(0.15, 1.6, G.barkD, -0.7, 0.45, -0.33 + i * 0.34, -0.04);
  if (tier >= 2) k.log(0.14, 1.5, G.bark, -0.7, 0.72, -0.16, 0.03);
  k.ball(0.22, G.leaf, -1.5, 0.5, -0.2, { detail: 0 }).ball(0.18, G.leafL, 0.15, 0.62, -0.1, { detail: 0 });
  // a handcart and a gathering basket
  k.box(0.9, 0.3, 0.6, G.barkL, 0.9, 0.22, 0.2, { ry: 0.2 });
  for (const sz of [-1, 1]) k.cyl(0.2, 0.2, 0.06, G.barkD, 0.9 + sz * 0.07, 0.02, 0.2 + sz * 0.36, { seg: 8, rx: Math.PI / 2, ry: 0.2 });
  k.beam(1.3, 0.4, 0.3, 1.85, 0.2, 0.42, 0.03, G.barkD);
  k.ball(0.3, G.leafD, 0.9, 0.56, 0.2, { s: [1.2, 0.5, 0.9], detail: 0 });
  basket(k, 0.2, 0, 1.0, 0.24, G.leafL);
  if (tier >= 2) {
    // a drying frame hung with bundles
    for (const x of [-0.6, 1.0]) k.beam(x, 0, -1.3, x, 1.5, -1.3, 0.05, G.barkD);
    k.beam(-0.7, 1.45, -1.3, 1.1, 1.45, -1.3, 0.04, G.bark);
    for (let i = 0; i < 4; i++) k.cyl(0.07, 0.1, 0.42, i % 2 ? G.thatch : G.leafD, -0.4 + i * 0.4, 0.95, -1.3, { seg: 5 });
    flowers(k, 1.5, 0.95, 4, 0.3);
  }
  if (tier >= 3) {
    // a green awning on a tall pole, lantern under it
    k.cyl(0.09, 0.12, 2.5, G.barkD, -1.5, 0, 0.9, { seg: 6 });
    k.box(1.9, 0.06, 1.5, G.cloth, -0.75, 2.2, 0.9, { rz: -0.18 });
    k.beam(-0.1, 0, 1.6, 0.0, 2.02, 1.5, 0.04, G.barkD).beam(-0.1, 0, 0.2, 0.0, 2.02, 0.3, 0.04, G.barkD);
    lantern(k, -1.2, 1.8, 0.9, G.sun);
  }
  return { group: k.build() };
};

B.jetty = tier => {
  const k = new Kit(1031);
  const len = tier >= 2 ? 5.4 : 4.2, z0 = -1.4;
  // same boardwalk, in clean pale wood
  for (let i = 0; i < Math.round(len / 0.34); i++) {
    k.box(1.5, 0.07, 0.3, i % 3 ? G.barkL : G.wattle, (k.r() - 0.5) * 0.05, 0.34, z0 + i * 0.34, { ry: (k.r() - 0.5) * 0.04 });
  }
  for (let z = z0 + 0.4; z < z0 + len; z += 1.25) for (const sx of [-1, 1]) k.cyl(0.08, 0.09, 1.7, G.barkD, sx * 0.72, -1.0, z, { seg: 5 });
  // lily pads and lotus on the water either side
  for (let i = 0; i < 7 + tier * 2; i++) {
    const sx = i % 2 ? 1 : -1, x = sx * (1.25 + k.r() * 1.3), z = z0 + 1.3 + k.r() * (len - 1.2), r = 0.2 + k.r() * 0.18;
    k.cyl(r, r, 0.03, i % 3 ? G.lily : G.leafL, x, -0.27, z, { seg: 7 });
    if (i % 3 === 0) { k.cone(0.09, 0.16, G.petal, x, -0.24, z, { seg: 5 }); k.ball(0.04, G.gold, x, -0.06, z, { glow: true, detail: 0 }); }
  }
  // reed fence at the landward end, a creel of the day's pickings
  for (let i = 0; i < 5; i++) k.cyl(0.02, 0.025, 0.7 + k.r() * 0.3, G.thatchD, -0.6 + i * 0.3, 0.4, -0.7, { seg: 3, rz: (k.r() - 0.5) * 0.2 });
  basket(k, 0.45, 0.38, 0.6, 0.2, G.leafL);
  if (tier >= 2) {
    // a floating bed of cress moored alongside
    const bx = 1.5, bz = 2.2;
    k.box(0.8, 0.14, 1.7, G.barkD, bx, -0.34, bz).box(0.66, 0.06, 1.5, G.leafD, bx, -0.2, bz);
    for (let i = 0; i < 5; i++) k.ball(0.12, i % 2 ? G.leafL : G.leaf, bx + (k.r() - 0.5) * 0.4, -0.1, bz - 0.6 + i * 0.3, { detail: 0 });
    k.beam(0.75, 0.4, 1.6, bx - 0.3, -0.2, bz - 0.3, 0.012, G.thatchD);
    basket(k, -0.4, 0.38, 1.7, 0.2, G.petal);
  }
  if (tier >= 3) {
    // a little thatched pavilion at the end
    const z = z0 + len - 0.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.05, 0.06, 1.1, G.barkD, sx * 0.55, 0.4, z + sz * 0.42, { seg: 5 });
    k.cone(0.95, 0.7, G.thatch, 0, 1.5, z, { seg: 8 });
    lantern(k, 0, 1.12, z, G.sun);
  } else {
    k.beam(0.7, 0.4, z0 + len - 0.2, 0.7, 1.5, z0 + len - 0.2, 0.035, G.barkD);
    lantern(k, 0.7, 1.5, z0 + len - 0.2, G.sun);
  }
  return { group: k.build() };
};

B.hovel = (tier, lvl, seed = 0) => {
  const k = new Kit(1041 + seed * 7);
  const r = tier >= 2 ? 1.15 : 0.95, h = tier >= 3 ? 1.25 : 0.9;
  k.cyl(r, r * 1.04, h, G.wattle, 0, 0, 0, { seg: 10 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; k.box(0.05, h, 0.04, G.wattleD, Math.sin(a) * r, 0, Math.cos(a) * r, { ry: a }); }
  k.cone(r * 1.42, 1.15, G.thatch, 0, h - 0.06, 0, { seg: 10 });
  k.cone(r * 0.75, 0.62, G.thatchD, 0, h + 0.62, 0, { seg: 8 });
  // door facing the Tree, one round window
  k.box(0.44, 0.7, 0.08, G.dark, 0, 0, r - 0.01);
  k.box(0.52, 0.06, 0.1, G.barkD, 0, 0.7, r);
  k.ball(0.13, G.sun, r * 0.72, 0.52, r * 0.7, { glow: true, s: [1, 1, 0.4], detail: 0 });
  mossOn(k, -r * 0.5, h + 0.42, r * 0.35, 0.3);
  flowers(k, -r * 0.9, r * 0.8, 4, 0.3);
  if (tier >= 2) {
    // a kitchen garden and a woodpile
    for (let i = 0; i < 6; i++) k.ball(0.11, i % 2 ? G.leaf : G.leafL, r + 0.4 + (i % 3) * 0.26, 0.08, -0.35 + Math.floor(i / 3) * 0.32, { detail: 0 });
    k.box(1.0, 0.06, 0.8, G.barkD, r + 0.66, 0, -0.2);
    for (let i = 0; i < 3; i++) k.log(0.08, 0.6, G.bark, -r - 0.35, 0.08 + (i === 2 ? 0.14 : 0), -0.2 + (i % 2) * 0.17, 0);
  }
  if (tier >= 3) {
    k.cone(r * 1.52, 0.3, G.thatchD, 0, h - 0.2, 0, { seg: 10 });
    k.ball(0.12, G.sun, -r * 0.72, 0.62, r * 0.7, { glow: true, s: [1, 1, 0.4], detail: 0 });
    k.beam(r * 0.4, 1.0, r + 0.02, r * 0.4, 1.0, r + 0.45, 0.02, G.barkD);
    lantern(k, r * 0.4, 0.72, r + 0.45, G.sun);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.gem(0.05, i % 2 ? G.blossom : G.goldL, Math.sin(a) * r * 1.3, h + 0.08, Math.cos(a) * r * 1.3); }
  }
  return { group: k.build() };
};

B.shrine = tier => {
  const k = new Kit(1051), grp = new THREE.Group();
  k.cyl(1.25, 1.4, 0.14, G.stoneD, 0, 0, 0, { seg: 9 });
  mossOn(k, -0.8, 0.16, 0.6, 0.4); mossOn(k, 0.9, 0.16, -0.3, 0.3);
  // the sunstone on its plinth
  const ph = tier >= 2 ? 0.8 : 0.55, oz = tier >= 3 ? 0.6 : 0;
  k.cyl(0.3, 0.42, ph, G.stone, 0, 0.14, oz, { seg: 6 });
  flowers(k, 0.75, oz + 0.6, 5, 0.35); flowers(k, -0.7, oz + 0.2, 4, 0.3);
  if (tier >= 2) {
    // an arch of two bent boughs, in leaf
    for (const sx of [-1, 1]) k.beam(sx * 1.05, 0.14, -0.5, sx * 0.55, 1.9, -0.5, 0.07, G.bark, { taper: 0.7 }).beam(sx * 0.55, 1.9, -0.5, 0, 2.25, -0.5, 0.05, G.bark, { taper: 0.6 });
    clump(k, 0, 2.3, -0.5, 0.34); clump(k, -0.7, 1.7, -0.5, 0.26); clump(k, 0.7, 1.7, -0.5, 0.26);
  }
  if (tier >= 3) {
    // a ring of low stones and a great sun-wheel behind
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; k.cyl(0.11, 0.15, 0.55 + (i % 2) * 0.2, G.stoneL, Math.sin(a) * 1.15, 0.14, Math.cos(a) * 1.15, { seg: 5 }); }
    const wheel = glowMesh(new THREE.TorusGeometry(0.95, 0.05, 4, 28), G.goldL);
    wheel.position.set(0, 2.5, -0.55); grp.add(wheel);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.beam(Math.sin(a) * 1.0, 2.5 + Math.cos(a) * 1.0, -0.55, Math.sin(a) * 1.3, 2.5 + Math.cos(a) * 1.3, -0.55, 0.025, G.gold, { glow: true, seg: 4 }); }
  }
  grp.add(k.build());
  const stone = glowMesh(new THREE.OctahedronGeometry(tier >= 2 ? 0.36 : 0.28, 0), G.sun);
  stone.scale.set(0.8, 1.5, 0.8); stone.position.set(0, 0.14 + ph + 0.48, oz); grp.add(stone);
  return { group: grp, anim: t => { stone.rotation.y = t * 0.5; stone.position.y = 0.14 + ph + 0.48 + Math.sin(t * 1.4) * 0.05; } };
};

B.tithe = tier => {
  const k = new Kit(1061);
  if (tier < 3) {
    // a granary up on staddle stones, out of reach of mice
    const w = tier >= 2 ? 2.2 : 1.7, y = 0.5;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.cyl(0.1, 0.15, y, G.stone, sx * (w / 2 - 0.2), 0, sz * 0.5, { seg: 6 }); k.cyl(0.22, 0.2, 0.07, G.stoneL, sx * (w / 2 - 0.2), y, sz * 0.5, { seg: 7 }); }
    k.box(w, 0.9, 1.3, G.barkL, 0, y + 0.07, 0);
    for (let i = 0; i < 5; i++) k.box(0.05, 0.86, 0.03, G.barkD, -w / 2 + 0.2 + i * (w - 0.4) / 4, y + 0.08, 0.66);
    k.roof(w + 0.4, 1.8, 0.8, G.thatch, 0, y + 0.95, 0);
    k.box(0.36, 0.5, 0.05, G.dark, 0, y + 0.08, 0.67);
    k.beam(-0.2, 0, 1.25, -0.16, y + 0.1, 0.7, 0.025, G.barkD).beam(0.2, 0, 1.25, 0.16, y + 0.1, 0.7, 0.025, G.barkD);
  } else {
    // a round store-tower with a golden acorn on top
    k.cyl(1.15, 1.25, 0.3, G.stone, 0, 0, 0, { seg: 10 });
    k.cyl(1.0, 1.05, 1.9, G.wattle, 0, 0.3, 0, { seg: 10 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.box(0.06, 1.9, 0.04, G.barkD, Math.sin(a) * 1.02, 0.3, Math.cos(a) * 1.02, { ry: a }); }
    k.cone(1.45, 1.25, G.thatch, 0, 2.15, 0, { seg: 10 }).cone(0.7, 0.6, G.thatchD, 0, 2.95, 0, { seg: 8 });
    k.box(0.44, 0.8, 0.08, G.dark, 0, 0.3, 1.02);
    k.ball(0.16, G.sun, 0.62, 1.5, 0.8, { glow: true, s: [1, 1, 0.4], detail: 0 });
    k.ball(0.16, G.gold, 0, 3.66, 0, { glow: true, s: [1, 1.25, 1], detail: 0 }).cyl(0.17, 0.12, 0.08, G.acorn, 0, 3.76, 0, { seg: 7 });
  }
  // the count: baskets of acorns out front
  const n = 2 + tier;
  for (let i = 0; i < n; i++) basket(k, 1.0 + (i % 2) * 0.42 + (tier >= 3 ? 0.4 : 0), 0, 0.7 + Math.floor(i / 2) * 0.42, 0.19, i % 3 ? G.acorn : G.gold);
  flowers(k, -1.2, 0.9, 3, 0.25);
  return { group: k.build() };
};

B.quarry = tier => {
  const k = new Kit(1071);
  // the old black stone under a quilt of moss
  k.rock(1.2, G.husk, -0.5, 0.7, -0.9, { s: [1.2, 1.2, 0.9] }).rock(0.9, G.stoneD, 0.8, 0.5, -1.0).rock(0.55, G.husk, -1.5, 0.3, -0.2);
  mossOn(k, -0.5, 1.5, -0.9, 0.8); mossOn(k, 0.8, 1.05, -1.0, 0.55); mossOn(k, -1.5, 0.62, -0.2, 0.34);
  if (tier >= 2) { k.rock(1.05, G.huskD, 0.4, 1.3, -1.4, { s: [1.3, 1.2, 0.8] }); mossOn(k, 0.4, 2.1, -1.4, 0.7); }
  // rune-stones, cut small and stood in rows
  const n = 2 + tier * 2;
  for (let i = 0; i < n; i++) {
    const x = -0.2 + (i % 4) * 0.52, z = 0.55 + Math.floor(i / 4) * 0.5, h = 0.5 + (i % 3) * 0.12;
    k.box(0.32, h, 0.16, i % 2 ? G.stone : G.stoneL, x, 0, z, { ry: (k.r() - 0.5) * 0.2, rz: (k.r() - 0.5) * 0.08 });
    k.box(0.04, h * 0.5, 0.02, G.rune, x, h * 0.25, z + 0.09, { glow: true });
    if (i % 2) k.box(0.14, 0.03, 0.02, G.rune, x, h * 0.62, z + 0.09, { glow: true });
  }
  // mallet and bench
  k.box(0.9, 0.08, 0.4, G.barkL, -1.0, 0.42, 0.7).cyl(0.04, 0.05, 0.42, G.barkD, -1.35, 0, 0.7, { seg: 5 }).cyl(0.04, 0.05, 0.42, G.barkD, -0.65, 0, 0.7, { seg: 5 });
  k.cyl(0.07, 0.07, 0.18, G.bark, -1.0, 0.5, 0.7, { seg: 6, rz: Math.PI / 2 }).beam(-1.0, 0.56, 0.7, -0.75, 0.74, 0.76, 0.02, G.barkD);
  if (tier >= 2) {
    // a lean-to over the bench
    for (const x of [-1.5, -0.5]) k.beam(x, 0, 0.3, x, 1.5, 0.3, 0.045, G.barkD);
    k.box(1.4, 0.06, 1.1, G.thatch, -1.0, 1.42, 0.72, { rx: 0.3 });
  }
  if (tier >= 3) {
    // the great stone, carved top to bottom
    k.cyl(0.26, 0.4, 3.0, G.stone, 1.75, 0, 0.2, { seg: 6 });
    for (let i = 0; i < 6; i++) { const a = i * 1.3; k.box(0.2, 0.04, 0.03, G.rune, 1.75 + Math.sin(a) * 0.3, 0.5 + i * 0.4, 0.2 + Math.cos(a) * 0.3, { glow: true, ry: a }); }
    k.gem(0.16, G.sun, 1.75, 3.25, 0.2);
    mossOn(k, 1.75, 0.14, 0.2, 0.55);
  }
  return { group: k.build() };
};

B.cook = tier => {
  const k = new Kit(1081), grp = new THREE.Group(), bubbles = [], fl = [];
  const s = tier >= 3 ? 1.3 : 1;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.rock(0.16, G.stoneD, Math.sin(a) * 0.62 * s, 0.08, Math.cos(a) * 0.62 * s); }
  k.ball(0.6 * s, G.copper, 0, 0.62 * s, 0, { s: [1, 0.82, 1] });
  k.cyl(0.58 * s, 0.54 * s, 0.1, G.copper, 0, 0.92 * s, 0, { seg: 10 });
  k.cyl(0.5 * s, 0.5 * s, 0.03, G.honey, 0, 1.0 * s, 0, { seg: 10, glow: true });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.beam(Math.sin(a) * 1.05 * s, 0, Math.cos(a) * 1.05 * s, 0, 2.0 * s, 0, 0.04, G.barkD); }
  k.beam(0, 2.0 * s, 0, 0, 1.3 * s, 0, 0.015, G.barkD);
  k.beam(0.2, 1.0 * s, 0.1, 0.75, 1.55 * s, 0.3, 0.03, G.barkL);
  // bee skeps
  const skep = (x, z) => { for (let i = 0; i < 4; i++) k.cyl(0.26 - i * 0.055, 0.3 - i * 0.055, 0.13, i % 2 ? G.thatch : G.thatchD, x, 0.3 + i * 0.13, z, { seg: 8 }); k.box(0.5, 0.3, 0.5, G.barkL, x, 0, z); k.box(0.08, 0.06, 0.02, G.dark, x, 0.33, z + 0.3); };
  skep(-1.35, 0.7);
  if (tier >= 2) {
    for (const [x, z] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) k.cyl(0.07, 0.08, 2.1 * s, G.barkD, x, 0, z, { seg: 5 });
    k.roof(3.5, 2.9, 0.7, G.thatch, 0, 2.1 * s, 0);
    skep(1.35, 0.8);
    flowers(k, 0.4, 1.4, 5, 0.5);
  }
  if (tier >= 3) {
    // the long table, laid
    k.box(2.6, 0.08, 0.7, G.barkL, 0, 0.5, -1.3);
    for (const x of [-1.1, 1.1]) k.box(0.1, 0.5, 0.6, G.barkD, x, 0, -1.3);
    for (let i = 0; i < 4; i++) k.ball(0.13, i % 2 ? G.honey : G.thatch, -0.9 + i * 0.6, 0.64, -1.3, { s: [1.2, 0.7, 1], detail: 0 });
    lantern(k, 1.5, 1.75 * s, 1.1, G.sun); lantern(k, -1.5, 1.75 * s, 1.1, G.sun);
  }
  grp.add(k.build());
  for (let i = 0; i < 3; i++) {
    const f = flame(i ? G.fire : G.goldL, 0.14, 0.36), a = i * 2.1;
    f.position.set(Math.sin(a) * 0.3 * s, 0.05, Math.cos(a) * 0.3 * s);
    grp.add(f); fl.push(f);
  }
  for (let i = 0; i < 4; i++) { const b = glowMesh(new THREE.IcosahedronGeometry(0.06 * s, 0), G.goldL); grp.add(b); bubbles.push(b); }
  return {
    group: grp,
    anim: t => {
      fl.forEach((f, i) => { const q = 1 + Math.sin(t * 11 + i * 1.7) * 0.25; f.scale.set(1, q, 1); });
      bubbles.forEach((b, i) => {
        // bees, not bubbles: they circle the kettle
        const a = t * (1.1 + i * 0.3) + i * 1.9, rr = (0.8 + (i % 2) * 0.5) * s;
        b.position.set(Math.sin(a) * rr, 1.3 * s + Math.sin(t * 3 + i) * 0.25, Math.cos(a) * rr);
      });
    },
  };
};

B.circle = tier => {
  const k = new Kit(1091), grp = new THREE.Group();
  const n = tier >= 3 ? 5 : tier === 2 ? 4 : 3, R = 1.75;
  for (let i = 0; i < n; i++) {
    // trilithons: two uprights and a lintel
    const a = (i / n) * TAU + 0.5, h = 1.0 + tier * 0.16;
    for (const d of [-0.2, 0.2]) k.box(0.24, h, 0.2, i % 2 ? G.stone : G.stoneL, Math.sin(a + d) * R, 0, Math.cos(a + d) * R, { ry: a + d, rz: (k.r() - 0.5) * 0.06 });
    k.box(0.98, 0.18, 0.26, G.stoneD, Math.sin(a) * R * 0.985, h, Math.cos(a) * R * 0.985, { ry: a });
    mossOn(k, Math.sin(a) * R, h + 0.2, Math.cos(a) * R, 0.22);
    if (tier >= 2) k.gem(0.07, G.goldL, Math.sin(a) * R, h + 0.42, Math.cos(a) * R);
  }
  flowers(k, 1.0, 1.9, 4, 0.4); flowers(k, -1.6, 0.4, 3, 0.3);
  if (tier >= 3) { k.cyl(0.42, 0.5, 0.36, G.stone, 0, 0, 0, { seg: 8 }).cyl(0.34, 0.34, 0.03, G.gold, 0, 0.36, 0, { seg: 8, glow: true }); }
  grp.add(k.build());
  // a sun laid out on the ground
  const sig = new THREE.Group(), g = new Kit(1092);
  g.ring(0.62, 0.035, G.goldL, 0, 0, 0, { seg: 24 });
  if (tier >= 2) g.ring(1.32, 0.026, G.gold, 0, 0, 0, { seg: 32 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r0 = 0.72, r1 = i % 2 ? 1.0 : 1.25; g.beam(Math.sin(a) * r0, 0, Math.cos(a) * r0, Math.sin(a) * r1, 0, Math.cos(a) * r1, 0.024, G.gold, { glow: true, seg: 4 }); }
  sig.add(g.build()); sig.position.y = 0.05;
  grp.add(sig);
  const fl = flame(G.goldL, 0.2, 0.7); fl.position.y = tier >= 3 ? 0.4 : 0.02; fl.visible = false; grp.add(fl);
  return {
    group: grp,
    anim: (t, ctx) => {
      const hot = ctx && ctx.ritual;
      sig.rotation.y = t * (hot ? 1.2 : 0.1);
      sig.scale.setScalar(1 + Math.sin(t * (hot ? 6 : 1.5)) * (hot ? 0.05 : 0.015));
      fl.visible = !!hot;
      if (hot) { const q = 1 + Math.sin(t * 12) * 0.2; fl.scale.set(1, q, 1); }
    },
  };
};

B.site = (tier, lvl, seed = 0) => {
  const k = new Kit(1101 + seed), w = 1.25;
  for (const [x, z] of [[-w, -w], [w, -w], [-w, w], [w, w]]) { k.cyl(0.05, 0.06, 0.55, G.barkL, x, 0, z, { seg: 5, rz: (k.r() - 0.5) * 0.3 }); k.box(0.02, 0.16, 0.12, G.cloth, x + 0.06, 0.4, z); }
  for (const [a, b, c, d] of [[-w, -w, w, -w], [w, -w, w, w], [w, w, -w, w], [-w, w, -w, -w]]) k.beam(a, 0.42, b, c, 0.38, d, 0.012, G.thatch);
  k.cyl(0.03, 0.03, 0.8, G.barkD, 0, 0, 0, { seg: 5, rz: 0.2 }).box(0.2, 0.26, 0.03, G.stoneD, -0.08, 0, 0, { rz: 0.2 });
  k.ball(0.2, G.leafD, 0.5, 0.06, -0.5, { s: [1, 0.4, 1], detail: 0 });
  flowers(k, -0.6, 0.5, 3, 0.25);
  return { group: k.build() };
};

// ---------- people ----------
const ROBES = [0xe9dfc0, 0x9cc46a, 0xd9b45a, 0x8fc0a0];
B.cultist = (tier, lvl, seed = 0) => {
  const k = new Kit(1200 + seed); k.jit = 0.12;
  const robe = ROBES[seed % ROBES.length];
  k.cyl(0.13, 0.3, 0.64, robe, 0, 0, 0, { seg: 7 });
  k.ball(0.17, G.skin, 0, 0.78, 0.02);
  k.ball(0.19, [G.barkD, G.bark, G.thatchD, G.dark][seed % 4], 0, 0.82, -0.05, { s: [1, 1, 0.9] });      // hair, hood thrown back
  k.cone(0.15, 0.2, robe, 0, 0.6, -0.16, { seg: 5, rx: -2.2 });
  for (const sx of [-1, 1]) {
    k.ball(0.022, G.dark, sx * 0.06, 0.8, 0.17, { detail: 0 });
    k.beam(sx * 0.14, 0.56, 0.02, sx * 0.2, 0.3, 0.14, 0.055, robe, { seg: 5 });
  }
  // a crown of leaves, a rope belt
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.ball(0.05, i % 2 ? G.leaf : G.leafL, Math.sin(a) * 0.17, 0.93, Math.cos(a) * 0.17 - 0.03, { detail: 0 }); }
  k.cyl(0.215, 0.235, 0.05, G.gold, 0, 0.34, 0, { seg: 7 });
  return { group: k.build() };
};

B.deacon = (tier, lvl, seed = 0) => {
  const k = new Kit(1300 + seed); k.jit = 0.08;
  k.cyl(0.15, 0.34, 0.8, G.warden, 0, 0, 0, { seg: 7 });
  k.ball(0.18, G.skin, 0, 0.94, 0.02);
  k.ball(0.2, G.warden, 0, 0.98, -0.05, { s: [1, 1, 0.95] });
  for (const sx of [-1, 1]) {                                // antlers
    k.ball(0.024, G.dark, sx * 0.065, 0.96, 0.18, { detail: 0 });
    k.beam(sx * 0.1, 1.1, 0, sx * 0.26, 1.4, -0.02, 0.022, G.birch, { taper: 0.6 });
    k.beam(sx * 0.2, 1.28, -0.01, sx * 0.36, 1.34, 0.04, 0.016, G.birch, { taper: 0.5 });
    k.beam(sx * 0.26, 1.4, -0.02, sx * 0.3, 1.58, 0.0, 0.014, G.birch, { taper: 0.4 });
  }
  k.cyl(0.2, 0.22, 0.06, G.gold, 0, 0.74, 0, { seg: 8 });
  k.box(0.1, 0.5, 0.02, G.gold, 0, 0.2, 0.26, { rx: -0.22 });
  k.cyl(0.024, 0.024, 1.5, G.barkD, 0.3, 0, 0.1, { seg: 5 }).gem(0.1, G.sun, 0.3, 1.62, 0.1);
  k.ball(0.07, G.leaf, 0.24, 1.5, 0.1, { detail: 0 }).ball(0.07, G.leafL, 0.37, 1.48, 0.1, { detail: 0 });
  k.beam(0.14, 0.7, 0.02, 0.3, 0.75, 0.1, 0.05, G.warden, { seg: 5 });
  return { group: k.build() };
};

// ---------- shore finds ----------
B.driftwood = (tier, lvl, seed = 0) => {
  const k = new Kit(1400 + seed);
  k.log(0.09, 0.95, G.bark, 0, 0.1, 0, 0.3).log(0.06, 0.7, G.barkL, 0.08, 0.13, 0.14, 1.3);
  k.beam(0.2, 0.12, -0.1, 0.5, 0.42, -0.25, 0.035, G.barkD, { taper: 0.4 });
  k.ball(0.18, G.leaf, 0.5, 0.46, -0.25, { detail: 0 }).ball(0.14, G.leafL, -0.35, 0.22, 0.1, { detail: 0 }).ball(0.07, 0xd9483a, 0.25, 0.08, 0.3, { detail: 0 });
  return { group: k.build() };
};
B.trinket = (tier, lvl, seed = 0) => {
  const k = new Kit(1500 + seed);
  basket(k, 0, 0, 0, 0.24, G.acorn);
  k.ball(0.07, G.gold, 0.06, 0.32, 0.04, { glow: true, detail: 0 });
  k.ball(0.06, G.acorn, 0.32, 0.05, 0.18, { detail: 0 }).ball(0.06, G.acorn, -0.28, 0.05, 0.2, { detail: 0 });
  return { group: k.build() };
};
B.school = () => {
  const grp = new THREE.Group(), fish = [], k = new Kit(1600);
  k.ring(0.45, 0.025, 0xeafff8, 0, 0.02, 0, { seg: 16 }).ring(0.75, 0.018, 0xeafff8, 0, 0.02, 0, { seg: 20 });
  k.cyl(0.24, 0.24, 0.02, G.lily, 0.5, 0.0, -0.35, { seg: 7 }).cone(0.07, 0.12, G.petal, 0.5, 0.02, -0.35, { seg: 5 });
  grp.add(k.build());
  for (let i = 0; i < 3; i++) {
    const f = new Kit(1610 + i); f.jit = 0;
    f.ball(0.11, i ? G.gold : 0xf08a3a, 0, 0, 0, { s: [0.5, 0.8, 1.7], detail: 0 }).cone(0.08, 0.14, G.petalW, 0, -0.07, -0.2, { seg: 4, rx: -Math.PI / 2, s: [0.4, 1, 1] });
    const m = f.build(); grp.add(m); fish.push(m);
  }
  return {
    group: grp,
    anim: t => fish.forEach((f, i) => {
      const p = ((t * 0.7 + i * 0.37) % 1), a = i * 2.1 + Math.floor(t * 0.7 + i * 0.37) * 1.3;
      f.position.set(Math.sin(a) * 0.3, Math.sin(p * Math.PI) * 0.5 - 0.12, Math.cos(a) * 0.3);
      f.rotation.set(-(p - 0.5) * 2.4, a, 0);
    }),
  };
};
// The gift: a seed the size of a fist, lit from inside.
B.gift = (tier, lvl, seed = 0) => {
  const k = new Kit(1650 + seed);
  k.ball(0.17, G.goldL, 0, 0.2, 0, { glow: true, s: [0.85, 1.25, 0.85] });
  k.cone(0.08, 0.16, G.gold, 0, 0.36, 0, { seg: 5, glow: true });
  k.ball(0.16, G.leafL, 0.2, 0.08, 0.05, { s: [1.4, 0.2, 0.7], detail: 0 }).ball(0.14, G.leaf, -0.18, 0.07, -0.06, { s: [1.4, 0.2, 0.7], detail: 0 });
  return { group: k.build() };
};

registerBuilders(2, B);

// ---------- things in the water and on the land ----------
// A great lotus riding the swell: the Grove's answer to the tentacles.
export function makeLily(size = 1, seed = 1) {
  const root = new THREE.Group(), k = new Kit(seed * 31), q = rng(seed * 53);
  k.cyl(0.95 * size, 0.95 * size, 0.04, G.lily, 0, 0.02, 0, { seg: 9 });
  k.cyl(0.5 * size, 0.5 * size, 0.04, G.leafL, 0.9 * size, 0.01, 0.5 * size, { seg: 7 });
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 5 : 7, rr = (ring ? 0.2 : 0.4) * size;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.4;
      k.cone(0.16 * size, (ring ? 0.55 : 0.45) * size, ring ? G.petalW : G.petal, Math.sin(a) * rr, 0.06, Math.cos(a) * rr, { seg: 4, rx: Math.cos(a) * (ring ? 0.3 : 0.75), rz: -Math.sin(a) * (ring ? 0.3 : 0.75) });
    }
  }
  k.ball(0.12 * size, G.goldL, 0, 0.3 * size, 0, { glow: true, detail: 0 });
  root.add(k.build());
  const ph = q() * TAU;
  root.userData.anim = (t, wild = 0) => {
    root.position.y = root.userData.y0 + Math.sin(t * 0.9 + ph) * (0.06 + wild * 0.1);
    root.rotation.z = Math.sin(t * 0.7 + ph) * 0.04;
    root.rotation.x = Math.cos(t * 0.6 + ph) * 0.04;
  };
  return root;
}

// One of the kindred, rooted: a pale young tree with a light at its foot.
export function makeKinTree(seed = 1) {
  const k = new Kit(1700 + seed), h = 1.5 + k.r() * 0.7;
  k.cyl(0.05, 0.1, h, G.birch, 0, 0, 0, { seg: 5, rz: (k.r() - 0.5) * 0.14 });
  for (let i = 0; i < 3; i++) k.box(0.1, 0.03, 0.02, G.dark, 0, 0.3 + i * 0.4, 0.07, { ry: k.r() });
  clump(k, 0, h + 0.2, 0, 0.42 + k.r() * 0.14, seed % 2 ? [G.leafG, G.gold, G.leafL] : [G.leafL, G.leaf, G.leafG]);
  k.gem(0.07, G.goldL, 0.2, 0.12, 0.16);
  return k.build();
}

export function makeGroveScenery(kind, seed = 1) {
  const k = new Kit(1800 + seed);
  if (kind === 'rocks') {
    const r = 0.5 + k.r() * 0.4;
    k.rock(r, G.stoneD, 0, 0.3, 0).rock(0.3 + k.r() * 0.2, G.stone, 0.6, 0.15, 0.2).rock(0.2, G.stoneL, -0.4, 0.1, 0.4);
    mossOn(k, 0, 0.3 + r * 0.6, 0, r * 0.7);
    flowers(k, 0.5, 0.6, 3, 0.3);
  } else if (kind === 'crag') {
    const h = 2.5 + k.r() * 2.5;
    k.cyl(0.6, 1.5, h, G.stoneD, 0, -0.8, 0, { seg: 5, ry: k.r() * 3, rz: (k.r() - 0.5) * 0.2 });
    k.rock(1.2, G.stone, 0.9, 0, 0.5).rock(0.9, G.stoneD, -0.8, -0.1, 0.6);
    mossOn(k, 0, h - 0.82, 0, 0.75); mossOn(k, 0.9, 0.75, 0.5, 0.8); mossOn(k, -0.8, 0.5, 0.6, 0.6);
    clump(k, 0.1, h - 0.4, 0, 0.5);
  } else if (kind === 'tree') {
    const h = 1.3 + k.r() * 0.9;
    k.cyl(0.08, 0.16, h, G.bark, 0, 0, 0, { seg: 5, rz: (k.r() - 0.5) * 0.12 });
    clump(k, 0, h + 0.35, 0, 0.6 + k.r() * 0.25);
    if (k.r() > 0.5) clump(k, 0.4, h, 0.2, 0.36, [G.leafD, G.leaf, G.leafG]);
  } else if (kind === 'lamp') {
    k.cyl(0.045, 0.06, 1.5, G.bark, 0, 0, 0, { seg: 5 }).beam(0, 1.45, 0, 0.3, 1.5, 0, 0.022, G.bark);
    lantern(k, 0.3, 1.24, 0, G.sun);
    k.ball(0.09, G.leaf, 0, 1.54, 0, { detail: 0 });
  } else if (kind === 'ribs') {
    // a great fallen log, hollow, full of mushrooms
    k.log(0.42, 3.0, G.bark, 0, 0.36, 0, Math.PI / 2, { seg: 8 });
    k.cyl(0.3, 0.3, 0.04, G.dark, 0, 0.36, 1.5, { seg: 8, rx: Math.PI / 2 });
    mossOn(k, 0, 0.74, 0.4, 0.5); mossOn(k, 0, 0.72, -0.7, 0.4);
    for (let i = 0; i < 5; i++) { const z = -1.1 + i * 0.5; k.cyl(0.02, 0.025, 0.12, G.cream, 0.44, 0.05, z, { seg: 4 }); k.cone(0.07, 0.07, i % 2 ? 0xd9483a : G.honey, 0.44, 0.17, z, { seg: 6 }); }
  } else if (kind === 'tuft') {
    for (let i = 0; i < 4; i++) k.cone(0.05, 0.25 + k.r() * 0.2, i % 2 ? G.leaf : G.leafL, (k.r() - 0.5) * 0.3, 0, (k.r() - 0.5) * 0.3, { seg: 3, rz: (k.r() - 0.5) * 0.5 });
    flowers(k, 0, 0, 2 + Math.floor(k.r() * 3), 0.3);
  } else if (kind === 'post') {
    // cattails in the shallows
    for (let i = 0; i < 4; i++) { const x = (k.r() - 0.5) * 0.5, z = (k.r() - 0.5) * 0.5, h = 1.0 + k.r() * 0.5; k.cyl(0.015, 0.02, h + 0.9, G.leafD, x, -0.9, z, { seg: 3, rz: (k.r() - 0.5) * 0.2 }); k.cyl(0.04, 0.04, 0.2, G.barkD, x, h - 0.2, z, { seg: 5 }); }
  } else if (kind === 'wreck') {
    // the old ship's ribs, now a trellis
    for (let i = 0; i < 6; i++) {
      const z = i * 0.7 - 1.7;
      for (const sx of [-1, 1]) k.beam(sx * 0.2, -0.3, z, sx * (1.1 - Math.abs(i - 2.5) * 0.2), 1.2, z, 0.07, G.barkD);
      if (i % 2) clump(k, (i % 4 ? 1 : -1) * 0.8, 1.2, z, 0.3);
    }
    k.log(0.12, 4.6, G.barkD, 0, -0.2, 0, Math.PI / 2);
  } else if (kind === 'husk') {
    // where he fell: the great head, face down in the shallows, going over to moss and blossom
    k.jit = 0.14;
    k.ball(3.3, G.husk, 0, 0.4, 0, { s: [1.25, 0.8, 1.05] });
    k.ball(2.3, G.huskD, 0.6, 1.9, 1.2, { s: [1, 0.9, 1.05] });
    k.ball(1.5, G.husk, -3.4, 0.5, 1.0).ball(1.3, G.huskD, 3.9, 0.3, 0.2);
    k.box(0.3, 4.8, 3.0, G.huskD, -3.2, -0.6, -2.2, { ry: -0.6, rz: 1.05 });      // a wing, broken across the rocks
    k.box(0.26, 3.6, 2.4, G.husk, 4.0, -0.4, -1.8, { ry: 0.8, rz: -1.2 });
    for (let i = 0; i < 4; i++) { const a = i * 1.5 + 0.4; k.cone(0.24, 1.0, G.stoneD, 0.6 + Math.sin(a) * 1.5, 3.3, 1.2 + Math.cos(a) * 1.5, { seg: 4, rz: Math.sin(a) * 0.7, rx: Math.cos(a) * 0.7 }); }
    k.ball(0.34, 0x1c2a28, 1.3, 2.3, 3.2, { s: [1.3, 0.7, 0.5], detail: 0 }).ball(0.34, 0x1c2a28, -0.4, 2.1, 3.3, { s: [1.3, 0.7, 0.5], detail: 0 });
    mossOn(k, 0.6, 3.6, 1.2, 1.9); mossOn(k, -1.6, 2.6, -0.2, 2.2); mossOn(k, 2.4, 2.4, -0.3, 1.7); mossOn(k, -3.4, 1.8, 1.0, 1.1);
    clump(k, -0.3, 4.3, 0.8, 0.75); clump(k, 1.9, 3.3, 0.2, 0.5, [G.leafG, G.gold, G.leafL]);
    k.cyl(0.07, 0.12, 1.2, G.bark, -0.3, 3.3, 0.8, { seg: 5 });
    for (let i = 0; i < 9; i++) { const a = k.r() * TAU, rr = 1 + k.r() * 2.2; k.gem(0.1, i % 2 ? G.blossom : G.goldL, Math.sin(a) * rr, 2.4 + (3.2 - rr) * 0.45, Math.cos(a) * rr + 0.4); }
  }
  return k.build();
}
