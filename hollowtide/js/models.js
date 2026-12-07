// ============================================================
// HOLLOWTIDE — models. Every building, cultist and prop is
// built in code from primitives (merged to one or two draw
// calls each), and any of them can be replaced by a .glb
// listed in models/manifest.json — see models/README.md.
// This file holds the kit and the Deep's models; the Grove's
// are in models_grove.js and register themselves here.
// ============================================================

import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

// ---------- palette ----------
export const C = {
  stone: 0x66707c, stoneD: 0x474f5a, stoneL: 0x858f9b, basalt: 0x363b46,
  idol: 0x3f5a54, idolD: 0x2c423e,
  wood: 0x6b4a34, woodD: 0x47301f, drift: 0xa39a82, driftD: 0x7c745f,
  roof: 0x32264a, roofD: 0x241a36, thatch: 0x5a5236,
  robe: 0x5a3f8f, robe2: 0x35608a, robe3: 0x7a3a6c, robe4: 0x4b4b6a, deacon: 0x9a2638,
  dark: 0x0a0b12, cloth: 0x5a3a8a, banner: 0x4b2b7a,
  sand: 0x80775e, sandWet: 0x4c5148, turf: 0x34493f, turfL: 0x41584a, dirt: 0x595341,
  sea: 0x17565e, foam: 0xa8d8d0,
  flesh: 0x3c8279, fleshD: 0x2b625e, sucker: 0xc48aa6,
  gold: 0xd9a94a, iron: 0x2a2c33, bone: 0xd6cfb6, fish: 0x8fb7c2,
  glow: 0x7dffb0, glowD: 0x3fd98a, candle: 0xffd98a, fire: 0xff9a3c, ember: 0xffc86b, violet: 0xb48cff,
};

const LIT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 });
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
const UP = new THREE.Vector3(0, 1, 0);

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Kit: collect primitives, bake to merged meshes ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Kit {
  constructor(seed = 1) { this.lit = []; this.glow = []; this.r = rng(seed); this.jit = 0.1; }

  add(geo, color, matrix, glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(matrix);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    _c.set(color);
    if (!glow && this.jit) _c.multiplyScalar(1 + (this.r() - 0.5) * this.jit);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (glow ? this.glow : this.lit).push(g);
    return this;
  }

  mat(x, y, z, o = {}) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    const s = o.s;
    if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.setScalar(s || 1);
    return _m.compose(_p.set(x, y, z), _q, _s);
  }

  // y is always the BASE of the piece for upright shapes.
  box(w, h, d, col, x, y, z, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), col, this.mat(x, y + h / 2, z, o), o.glow); }
  cyl(rt, rb, h, col, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 8), col, this.mat(x, y + h / 2, z, o), o.glow); }
  cone(r, h, col, x, y, z, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.seg || 8), col, this.mat(x, y + h / 2, z, o), o.glow); }
  // y is the CENTRE for these.
  ball(r, col, x, y, z, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 1), col, this.mat(x, y, z, o), o.glow); }
  rock(r, col, x, y, z, o = {}) {
    const q = this.r;
    return this.add(new THREE.DodecahedronGeometry(r, 0), col,
      this.mat(x, y, z, { rx: q() * 3, ry: q() * 3, rz: q() * 3, s: o.s || [1, 0.75 + q() * 0.3, 1] }), o.glow);
  }
  gem(r, col, x, y, z, o = {}) { return this.add(new THREE.OctahedronGeometry(r, 0), col, this.mat(x, y, z, o), o.glow ?? true); }
  // Flat ring lying on the ground (y = height).
  ring(r, tube, col, x, y, z, o = {}) {
    return this.add(new THREE.TorusGeometry(r, tube, 4, o.seg || 24), col, this.mat(x, y, z, { rx: Math.PI / 2, s: o.s }), o.glow ?? true);
  }
  // A bar between two points.
  beam(x1, y1, z1, x2, y2, z2, t, col, o = {}) {
    const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
    const d = b.clone().sub(a), len = d.length();
    _q.setFromUnitVectors(UP, d.normalize());
    _m.compose(a.add(b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.add(new THREE.CylinderGeometry(t * (o.taper ?? 1), t, len, o.seg || 5), col, _m, o.glow);
  }
  // A log lying on its side; y is its centre, ry its heading.
  log(r, len, col, x, y, z, ry = 0, o = {}) {
    return this.add(new THREE.CylinderGeometry(r, r * (o.taper ?? 1), len, o.seg || 6), col, this.mat(x, y, z, { ry, rz: Math.PI / 2 }), o.glow);
  }
  // Pitched roof: a prism with its ridge along x (before ry). y is the eave.
  roof(len, width, height, col, x, y, z, ry = 0) {
    const g = new THREE.CylinderGeometry(1, 1, len, 3, 1, false, Math.PI / 2);
    g.rotateZ(Math.PI / 2);
    g.scale(1, height / 1.5, width / 1.732);
    return this.add(g, col, this.mat(x, y + height / 3, z, { ry }));
  }

  build() {
    const grp = new THREE.Group();
    if (this.lit.length) {
      const m = new THREE.Mesh(mergeGeometries(this.lit), LIT);
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
    }
    if (this.glow.length) grp.add(new THREE.Mesh(mergeGeometries(this.glow), GLOW));
    return grp;
  }
}

export const glowMesh = (geo, color) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, GLOW);
};

export function flame(color, r = 0.16, h = 0.42) {
  const f = glowMesh(new THREE.ConeGeometry(r, h, 5), color);
  f.geometry.translate(0, h / 2, 0);
  return f;
}
const candle = (k, x, y, z, h = 0.22) => k.cyl(0.035, 0.045, h, C.bone, x, y, z, { seg: 5 }).gem(0.05, C.candle, x, y + h + 0.05, z);

export function lantern(k, x, y, z, col = C.glow) {
  k.box(0.14, 0.04, 0.14, C.iron, x, y + 0.2, z).box(0.14, 0.04, 0.14, C.iron, x, y, z);
  k.box(0.1, 0.17, 0.1, col, x, y + 0.035, z, { glow: true });
}

// ---------- builders: each returns { group, anim?(t), parts? } ----------
const B = {};
const ERA_BUILDERS = { 1: B, 2: {} };
export function registerBuilders(era, set) { Object.assign(ERA_BUILDERS[era] || (ERA_BUILDERS[era] = {}), set); }

B.idol = (tier, lvl = 1) => {
  const k = new Kit(11), grp = new THREE.Group(), spin = [], fl = [];
  const big = 1 + 0.07 * (lvl - 1);
  // dais
  if (lvl >= 2) k.cyl(2.2, 2.45, 0.28, C.stoneD, 0, 0, 0, { seg: 10 });
  if (lvl >= 5) k.cyl(1.75, 1.95, 0.26, C.stone, 0, 0.28, 0, { seg: 10 });
  const base = lvl >= 5 ? 0.54 : lvl >= 2 ? 0.28 : 0;
  if (lvl < 3) {
    // a standing stone with one carved eye
    const h = lvl === 1 ? 2.2 : 2.7;
    k.cyl(0.42, 0.7, h, C.idol, 0, base, 0, { seg: 5, ry: 0.4, rz: 0.06 });
    k.rock(0.5, C.idolD, 0.55, base + 0.25, 0.3).rock(0.36, C.stoneD, -0.6, base + 0.2, 0.2);
    k.ball(0.12, C.glow, 0.02, base + h * 0.66, 0.44, { glow: true, s: [1.5, 0.7, 0.5] });
    k.add(new THREE.TorusGeometry(0.25, 0.022, 4, 18), C.glowD, k.mat(0.02, base + h * 0.66, 0.45, { s: [1.3, 0.8, 1], rx: -0.08 }), true);
  } else {
    const s = big, y0 = base;
    // squat body, knees, forearms
    k.cyl(0.72 * s, 1.05 * s, 1.35 * s, C.idol, 0, y0, 0, { seg: 7 });
    k.ball(0.62 * s, C.idolD, 0, y0 + 0.62 * s, 0.42 * s, { s: [1.05, 0.9, 0.8] });
    for (const sx of [-1, 1]) {
      k.ball(0.38 * s, C.idol, sx * 0.72 * s, y0 + 0.36 * s, 0.62 * s);
      k.beam(sx * 0.82 * s, y0 + 1.2 * s, 0.1 * s, sx * 0.76 * s, y0 + 0.66 * s, 0.72 * s, 0.17 * s, C.idolD, { seg: 6 });
      k.ball(0.2 * s, C.idolD, sx * 0.76 * s, y0 + 0.66 * s, 0.8 * s);
    }
    // head and the beard of tentacles
    const hy = y0 + 1.78 * s;
    k.ball(0.66 * s, C.idol, 0, hy, 0.05 * s, { s: [1, 1.12, 1] });
    k.ball(0.4 * s, C.idolD, 0, hy + 0.5 * s, -0.25 * s);
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.34, x = Math.sin(a) * 0.42 * s, z = 0.5 * s + Math.cos(a) * 0.12 * s;
      const len = (0.75 + (i % 2) * 0.28) * s;
      k.beam(x, hy - 0.15 * s, z, x * 1.25, hy - 0.15 * s - len * 0.55, z + 0.2 * s, 0.11 * s, C.idolD, { taper: 0.75, seg: 6 });
      k.beam(x * 1.25, hy - 0.15 * s - len * 0.55, z + 0.2 * s, x * 1.5, hy - 0.15 * s - len, z + 0.08 * s, 0.085 * s, C.idolD, { taper: 0.25, seg: 6 });
    }
    for (const sx of [-1, 1]) k.ball(0.105 * s, C.glow, sx * 0.27 * s, hy + 0.14 * s, 0.6 * s, { glow: true, s: [1.25, 0.7, 0.6] });
    if (lvl >= 5) for (const sx of [-1, 1]) {           // folded wings
      k.box(0.12 * s, 1.5 * s, 0.9 * s, C.idolD, sx * 0.95 * s, y0 + 0.75 * s, -0.5 * s, { ry: sx * 0.5, rz: sx * -0.16 });
      k.cone(0.14 * s, 0.5 * s, C.idolD, sx * 1.12 * s, y0 + 2.2 * s, -0.75 * s, { seg: 4 });
    }
    if (lvl >= 6) for (let i = 0; i < 5; i++) {         // crown
      const a = (i / 5) * Math.PI * 2;
      k.cone(0.09 * s, 0.42 * s, C.stoneL, Math.sin(a) * 0.36 * s, hy + 0.62 * s, Math.cos(a) * 0.36 * s - 0.05 * s, { seg: 4 });
    }
  }
  // braziers
  if (lvl >= 4) for (const sx of [-1, 1]) {
    k.cyl(0.07, 0.11, 0.7, C.iron, sx * 1.7, base > 0.3 ? 0.28 : base, 1.25, { seg: 5 });
    k.cyl(0.24, 0.1, 0.16, C.iron, sx * 1.7, (base > 0.3 ? 0.28 : base) + 0.7, 1.25, { seg: 6 });
    const f = flame(C.glow, 0.17, 0.5);
    f.position.set(sx * 1.7, (base > 0.3 ? 0.28 : base) + 0.84, 1.25);
    grp.add(f); fl.push(f);
  }
  // rune pillars
  if (lvl >= 6) for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a) * 2.95, z = Math.cos(a) * 2.95;
    k.cyl(0.16, 0.22, 1.5, C.basalt, x, 0, z, { seg: 5 });
    k.gem(0.13, C.glow, x, 1.72, z);
  }
  grp.add(k.build());
  if (lvl >= 7) {
    const ringY = base + 3.25 * big;
    const r1 = glowMesh(new THREE.TorusGeometry(1.05 * big, 0.035, 4, 28), C.glow);
    r1.position.y = ringY; r1.rotation.x = Math.PI / 2; grp.add(r1); spin.push(r1);
    if (lvl >= 8) {
      const r2 = glowMesh(new THREE.TorusGeometry(1.45 * big, 0.028, 4, 32), C.violet);
      r2.position.y = ringY - 0.2; r2.rotation.x = Math.PI / 2; grp.add(r2); spin.push(r2);
    }
  }
  return {
    group: grp,
    anim: t => {
      fl.forEach((f, i) => { const s = 1 + Math.sin(t * 9 + i * 2) * 0.18; f.scale.set(1 / s, s, 1 / s); });
      spin.forEach((r, i) => {
        r.rotation.z = t * (i ? -0.5 : 0.7);
        r.rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.12;
        r.position.y += Math.sin(t * 1.3 + i) * 0.0015;
      });
    },
  };
};

B.yard = tier => {
  const k = new Kit(21);
  // log pile
  for (let i = 0; i < 3; i++) k.log(0.17, 1.7, C.drift, -0.7, 0.17, -0.5 + i * 0.36, 0.05 * i);
  for (let i = 0; i < 2; i++) k.log(0.16, 1.6, C.driftD, -0.7, 0.47, -0.32 + i * 0.36, -0.04);
  if (tier >= 2) k.log(0.15, 1.5, C.drift, -0.7, 0.75, -0.14, 0.03);
  // sawhorse and a half-cut plank
  for (const x of [0.55, 1.25]) {
    k.beam(x, 0, -0.25, x, 0.62, 0.05, 0.045, C.wood).beam(x, 0, 0.35, x, 0.62, 0.05, 0.045, C.wood);
  }
  k.log(0.1, 1.3, C.drift, 0.9, 0.7, 0.05, 0);
  // stump and axe
  k.cyl(0.24, 0.28, 0.32, C.woodD, 0.3, 0, 1.0, { seg: 7 });
  k.beam(0.3, 0.32, 1.0, 0.56, 0.74, 1.08, 0.025, C.wood).box(0.16, 0.12, 0.04, C.iron, 0.58, 0.68, 1.08, { rz: -0.5 });
  if (tier >= 2) {
    // the ribs of something that used to float
    for (let i = 0; i < 4; i++) {
      const z = -1.3 - i * 0.02, x = -0.2 + i * 0.5;
      k.beam(x, 0, z, x - 0.1, 0.9, z - 0.25, 0.05, C.woodD).beam(x - 0.1, 0.9, z - 0.25, x, 1.25, z + 0.05, 0.04, C.woodD);
    }
    k.log(0.09, 2.1, C.woodD, 0.55, 0.06, -1.3, 0);
    k.box(0.9, 0.05, 0.3, C.drift, 1.3, 0, 0.9, { ry: 0.4 }).box(0.9, 0.05, 0.3, C.driftD, 1.35, 0.05, 0.95, { ry: 0.55 });
  }
  if (tier >= 3) {
    // crane
    k.cyl(0.11, 0.14, 2.3, C.woodD, -1.5, 0, 0.9, { seg: 6 });
    k.beam(-1.5, 2.2, 0.9, -0.2, 2.75, 0.9, 0.07, C.wood).beam(-1.5, 1.3, 0.9, -0.85, 2.48, 0.9, 0.04, C.wood);
    k.beam(-0.2, 2.75, 0.9, -0.2, 1.5, 0.9, 0.015, C.bone).box(0.5, 0.16, 0.16, C.drift, -0.2, 1.34, 0.9);
    lantern(k, -1.5, 2.3, 0.9);
  }
  return { group: k.build() };
};

B.jetty = tier => {
  const k = new Kit(31);
  const len = tier >= 2 ? 5.4 : 4.2, z0 = -1.4;
  for (let i = 0; i < Math.round(len / 0.34); i++) {
    k.box(1.5, 0.07, 0.3, i % 3 ? C.drift : C.driftD, (k.r() - 0.5) * 0.08, 0.34, z0 + i * 0.34, { ry: (k.r() - 0.5) * 0.06 });
  }
  for (let z = z0 + 0.4; z < z0 + len; z += 1.25) for (const sx of [-1, 1]) {
    k.cyl(0.08, 0.09, 1.7, C.woodD, sx * 0.72, -1.0, z, { seg: 5 });
  }
  // drying rack with the day's catch
  k.beam(-0.55, 0.4, -0.6, -0.55, 1.25, -0.6, 0.035, C.wood).beam(0.55, 0.4, -0.6, 0.55, 1.25, -0.6, 0.035, C.wood);
  k.beam(-0.6, 1.2, -0.6, 0.6, 1.2, -0.6, 0.025, C.wood);
  for (let i = 0; i < 4; i++) k.box(0.08, 0.3, 0.14, C.fish, -0.4 + i * 0.27, 0.86, -0.6, { rz: 0.1 });
  k.cyl(0.2, 0.17, 0.38, C.wood, 0.45, 0.38, 0.6, { seg: 7 });
  if (tier >= 2) {
    // rowboat moored alongside
    const bx = 1.45, bz = 2.2;
    k.box(0.62, 0.2, 1.7, C.woodD, bx, -0.32, bz).box(0.5, 0.1, 1.4, C.wood, bx, -0.14, bz);
    k.cone(0.34, 0.5, C.woodD, bx, -0.38, bz + 1.05, { seg: 4, rx: Math.PI / 2, s: [0.9, 1, 0.6] });
    k.beam(0.75, 0.4, 1.6, bx - 0.25, -0.1, bz - 0.3, 0.012, C.bone);
    k.box(0.4, 0.34, 0.4, C.wood, -0.4, 0.38, 1.7, { ry: 0.3 });
  }
  if (tier >= 3) {
    // net shed at the end, lantern on a pole
    const z = z0 + len - 0.9;
    k.box(1.2, 0.85, 1.0, C.wood, 0, 0.4, z).roof(1.4, 1.3, 0.55, C.roof, 0, 1.25, z);
    k.box(0.3, 0.5, 0.04, C.dark, 0, 0.4, z - 0.51).box(0.22, 0.2, 0.04, C.candle, 0.36, 0.78, z - 0.51, { glow: true });
    k.beam(-0.7, 0.4, z0 + len - 0.1, -0.7, 2.0, z0 + len - 0.1, 0.035, C.woodD);
    k.beam(-0.7, 1.95, z0 + len - 0.1, -0.35, 1.95, z0 + len - 0.1, 0.02, C.woodD);
    lantern(k, -0.35, 1.68, z0 + len - 0.1);
  } else {
    k.beam(0.7, 0.4, z0 + len - 0.2, 0.7, 1.5, z0 + len - 0.2, 0.035, C.woodD);
    lantern(k, 0.7, 1.5, z0 + len - 0.2);
  }
  return { group: k.build() };
};

B.hovel = (tier, lvl, seed = 0) => {
  const k = new Kit(41 + seed * 7);
  const w = tier >= 2 ? 2.2 : 1.8, d = 1.6, h = tier >= 3 ? 1.9 : 1.15;
  k.box(w, h, d, C.wood, 0, 0, 0, { rz: 0.03 });
  for (let i = 0; i < 5; i++) k.box(0.05, h * 0.96, 0.03, C.woodD, -w / 2 + 0.2 + i * (w - 0.4) / 4, 0, d / 2 + 0.01);
  if (tier >= 3) k.box(w + 0.16, 0.1, d + 0.16, C.woodD, 0, 0.98, 0);
  k.roof(w + 0.4, d + 0.5, 0.85, C.roof, 0, h - 0.02, 0);
  k.box(w + 0.44, 0.06, 0.12, C.roofD, 0, h + 0.8, 0);
  // door and windows, always watching the water
  k.box(0.42, 0.72, 0.05, C.dark, -w * 0.2, 0, d / 2 + 0.02);
  k.box(0.32, 0.3, 0.05, C.candle, w * 0.24, 0.48, d / 2 + 0.02, { glow: true });
  k.box(0.38, 0.04, 0.07, C.woodD, w * 0.24, 0.62, d / 2 + 0.03).box(0.04, 0.3, 0.07, C.woodD, w * 0.24, 0.48, d / 2 + 0.03);
  k.box(0.26, 0.55, 0.26, C.stoneD, w * 0.3, h + 0.25, -0.2);
  if (tier >= 2) {
    k.box(0.9, 0.8, 1.2, C.woodD, w / 2 + 0.4, 0, -0.1).box(1.0, 0.07, 1.4, C.roofD, w / 2 + 0.42, 0.82, -0.1, { rz: -0.22 });
    for (let i = 0; i < 4; i++) k.box(0.06, 0.42, 0.06, C.driftD, -w / 2 - 0.3 - (i % 2) * 0.02, 0, -0.5 + i * 0.5);
    k.box(0.04, 0.05, 1.6, C.driftD, -w / 2 - 0.3, 0.28, 0.25);
  }
  if (tier >= 3) {
    k.box(0.3, 0.3, 0.05, C.candle, -w * 0.22, 1.28, d / 2 + 0.02, { glow: true });
    k.box(0.3, 0.3, 0.05, C.candle, w * 0.24, 1.28, d / 2 + 0.02, { glow: true });
    k.beam(-w / 2 - 0.02, 1.5, d / 2, -w / 2 - 0.02, 1.5, d / 2 + 0.4, 0.02, C.iron);
    lantern(k, -w / 2 - 0.02, 1.22, d / 2 + 0.4);
  }
  return { group: k.build() };
};

B.shrine = tier => {
  const k = new Kit(51);
  k.cyl(1.25, 1.4, 0.16, C.stoneD, 0, 0, 0, { seg: 8 });
  // the obelisk
  const oz = tier >= 3 ? 1.0 : 0, oh = tier >= 2 ? 2.0 : 1.7;
  k.cyl(0.14, 0.34, oh, C.basalt, 0, 0.16, oz, { seg: 4, ry: Math.PI / 4 });
  k.cone(0.2, 0.3, C.basalt, 0, 0.16 + oh, oz, { seg: 4, ry: Math.PI / 4 });
  k.ball(0.1, C.glow, 0, 0.16 + oh * 0.62, oz + 0.2, { glow: true, s: [1.3, 0.7, 0.4] });
  k.box(0.03, 0.5, 0.02, C.glowD, 0, 0.5, oz + 0.25, { glow: true });
  candle(k, 0.5, 0.16, oz + 0.5); candle(k, -0.55, 0.16, oz + 0.4, 0.3); candle(k, 0.2, 0.16, oz + 0.75, 0.16);
  k.cyl(0.26, 0.16, 0.12, C.stone, -0.3, 0.16, oz + 0.75, { seg: 7 });
  if (tier === 2) {
    for (const sx of [-1, 1]) k.cyl(0.16, 0.2, 1.7, C.stone, sx * 0.9, 0.16, -0.5, { seg: 6 });
    k.box(2.3, 0.26, 0.42, C.stoneL, 0, 1.86, -0.5).box(1.4, 0.2, 0.34, C.stone, 0, 2.12, -0.5);
    candle(k, -0.9, 0.16, 0.5); candle(k, 0.85, 0.16, 0.4, 0.28);
  }
  if (tier >= 3) {
    // chapel with a spire and one round eye of a window
    k.box(1.7, 1.5, 1.6, C.stone, 0, 0.16, -0.5).roof(1.9, 2.0, 1.5, C.roof, 0, 1.64, -0.5, Math.PI / 2);
    k.box(0.5, 0.9, 0.06, C.dark, 0, 0.16, 0.31).ball(0.2, C.glow, 0, 1.45, 0.3, { glow: true, s: [1, 1, 0.3] });
    k.box(0.5, 0.9, 0.5, C.stoneD, 0, 2.5, -0.9).cone(0.42, 1.3, C.roofD, 0, 3.4, -0.9, { seg: 4, ry: Math.PI / 4 });
    k.gem(0.14, C.glow, 0, 4.85, -0.9);
    for (const sx of [-1, 1]) { candle(k, sx * 0.5, 0.16, 0.5, 0.3); k.box(0.2, 0.42, 0.04, C.glowD, sx * 0.87, 0.75, -0.5, { glow: true, ry: Math.PI / 2 }); }
  }
  return { group: k.build() };
};

B.tithe = tier => {
  const k = new Kit(61);
  if (tier === 1) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.06, 0.06, sz > 0 ? 1.35 : 1.7, C.woodD, sx * 0.95, 0, sz * 0.6, { seg: 5 });
    k.box(2.3, 0.07, 1.6, C.cloth, 0, 1.5, 0, { rx: 0.26 });
    k.box(2.3, 0.2, 0.05, C.banner, 0, 1.22, 0.78);
    k.box(1.7, 0.6, 0.5, C.wood, 0, 0, 0.35).box(1.8, 0.07, 0.6, C.drift, 0, 0.6, 0.35);
  } else {
    const w = tier >= 3 ? 2.6 : 2.2, h = tier >= 3 ? 1.7 : 1.35;
    k.box(w, h, 1.7, C.stone, 0, 0, -0.1).roof(w + 0.3, 2.2, 0.9, C.roof, 0, h, -0.1);
    k.box(0.5, 0.85, 0.06, C.dark, 0, 0, 0.76);
    for (const sx of [-1, 1]) k.box(0.3, 0.34, 0.06, C.candle, sx * 0.72, 0.62, 0.76, { glow: true });
    k.box(0.5, 0.95, 0.04, C.banner, 0, h - 0.1, 0.8).ball(0.1, C.gold, 0, h + 0.36, 0.83, { glow: true, s: [1.3, 0.7, 0.3] });
    k.box(1.2, 0.5, 0.4, C.wood, w / 2 + 0.5, 0, 0.5);
    if (tier >= 3) {
      k.box(0.9, 1.3, 0.9, C.stoneD, -w / 2 + 0.3, h, -0.4).cone(0.75, 0.8, C.roofD, -w / 2 + 0.3, h + 1.3, -0.4, { seg: 4, ry: Math.PI / 4 });
      k.box(0.24, 0.4, 0.05, C.gold, -w / 2 + 0.3, h + 0.55, 0.06, { glow: true });
    }
  }
  // the plate, the chest, the take
  const cx = tier === 1 ? 0 : (tier >= 3 ? 1.8 : 1.6), cy = tier === 1 ? 0.67 : 0.5, cz = tier === 1 ? 0.35 : 0.5;
  k.cyl(0.2, 0.12, 0.08, C.iron, cx - 0.4, cy, cz, { seg: 8 });
  for (let i = 0; i < 3 + tier * 2; i++) k.cyl(0.06, 0.06, 0.03, C.gold, cx - 0.4 + (k.r() - 0.5) * 0.2, cy + 0.08 + i * 0.012, cz + (k.r() - 0.5) * 0.2, { seg: 6, glow: i % 2 === 0 });
  k.box(0.42, 0.26, 0.3, C.woodD, cx + 0.3, cy, cz).box(0.44, 0.06, 0.32, C.gold, cx + 0.3, cy + 0.24, cz);
  return { group: k.build() };
};

B.quarry = tier => {
  const k = new Kit(71);
  k.rock(1.25, C.basalt, -0.5, 0.75, -0.9, { s: [1.2, 1.25, 0.9] }).rock(0.95, C.stoneD, 0.8, 0.55, -1.0).rock(0.6, C.basalt, -1.5, 0.35, -0.2);
  if (tier >= 2) k.rock(1.1, C.basalt, 0.4, 1.35, -1.4, { s: [1.3, 1.2, 0.8] }).rock(0.7, C.stoneD, 1.6, 0.4, -0.4);
  if (tier >= 3) k.rock(1.2, C.basalt, -0.9, 1.9, -1.6, { s: [1.1, 1.3, 0.8] });
  // cut blocks, stacked square by people who can no longer explain why
  const n = 2 + tier * 2;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 3), col = i % 3;
    k.box(0.5, 0.36, 0.42, i % 2 ? C.stone : C.stoneL, 0.5 + col * 0.56 - row * 0.15, row * 0.37, 0.7 + (row % 2) * 0.06, { ry: (k.r() - 0.5) * 0.15 });
  }
  // pick, wedge
  k.beam(-0.9, 0, 0.6, -0.6, 0.75, 0.5, 0.028, C.wood).box(0.5, 0.06, 0.06, C.iron, -0.6, 0.72, 0.5, { rz: 0.4 });
  if (tier >= 2) {
    // scaffold against the face
    for (const x of [-1.3, -0.1]) k.beam(x, 0, 0.0, x, 1.9, -0.25, 0.045, C.woodD);
    k.box(1.5, 0.06, 0.4, C.drift, -0.7, 1.05, -0.12).beam(-1.3, 1.85, -0.25, -0.1, 1.85, -0.25, 0.035, C.woodD);
    k.beam(-1.3, 0.1, 0, -0.1, 1.0, -0.12, 0.025, C.wood);
  }
  if (tier >= 3) {
    // the seams have started to glow
    k.box(0.05, 0.9, 0.04, C.glow, -0.2, 0.7, -0.28, { glow: true, rz: 0.3 });
    k.box(0.04, 0.6, 0.04, C.glow, 0.75, 0.6, -0.5, { glow: true, rz: -0.5 });
    k.box(0.04, 0.5, 0.04, C.glowD, -0.9, 1.6, -0.9, { glow: true, rz: 0.2 });
    k.cyl(0.1, 0.13, 2.4, C.woodD, 1.9, 0, 0.3, { seg: 6 }).beam(1.9, 2.3, 0.3, 0.8, 2.7, 0.5, 0.06, C.wood);
    k.beam(0.8, 2.7, 0.5, 0.8, 1.5, 0.5, 0.014, C.bone).box(0.46, 0.34, 0.4, C.stoneL, 0.8, 1.16, 0.5);
  }
  return { group: k.build() };
};

B.cook = tier => {
  const k = new Kit(81), grp = new THREE.Group(), bubbles = [], fl = [];
  const s = tier >= 3 ? 1.3 : 1;
  // fire ring and the pot
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.rock(0.16, C.stoneD, Math.sin(a) * 0.62 * s, 0.08, Math.cos(a) * 0.62 * s); }
  k.ball(0.62 * s, C.iron, 0, 0.62 * s, 0, { s: [1, 0.82, 1] });
  k.cyl(0.6 * s, 0.56 * s, 0.1, C.iron, 0, 0.92 * s, 0, { seg: 10 });
  k.cyl(0.52 * s, 0.52 * s, 0.03, C.glowD, 0, 1.0 * s, 0, { seg: 10, glow: true });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; k.beam(Math.sin(a) * 1.05 * s, 0, Math.cos(a) * 1.05 * s, 0, 2.0 * s, 0, 0.04, C.woodD); }
  k.beam(0, 2.0 * s, 0, 0, 1.3 * s, 0, 0.015, C.iron);
  k.beam(0.2, 1.0 * s, 0.1, 0.75, 1.55 * s, 0.3, 0.03, C.wood);      // the ladle nobody has washed
  if (tier >= 2) {
    for (const [x, z] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) k.cyl(0.07, 0.08, 2.1 * s, C.woodD, x, 0, z, { seg: 5 });
    k.roof(3.5, 2.9, 0.7, C.thatch, 0, 2.1 * s, 0);
    k.box(1.1, 0.5, 0.5, C.wood, -1.0, 0, 1.0, { ry: 0.2 }).cyl(0.22, 0.2, 0.5, C.wood, 1.15, 0, 0.9, { seg: 7 });
    for (let i = 0; i < 3; i++) k.box(0.09, 0.06, 0.3, C.fish, -1.2 + i * 0.2, 0.5, 1.0, { ry: 0.3 + i * 0.2 });
  }
  if (tier >= 3) {
    k.box(3.0, 0.5, 0.2, C.stoneD, 0, 0, -1.3).cyl(0.22, 0.2, 0.5, C.wood, -1.2, 0, -0.8, { seg: 7 }).cyl(0.22, 0.2, 0.5, C.woodD, 1.2, 0, -0.75, { seg: 7 });
    lantern(k, 1.5, 1.75 * s, 1.1); lantern(k, -1.5, 1.75 * s, 1.1);
  }
  grp.add(k.build());
  for (let i = 0; i < 3; i++) {
    const f = flame(i ? C.fire : C.ember, 0.14, 0.36);
    const a = i * 2.1; f.position.set(Math.sin(a) * 0.3 * s, 0.05, Math.cos(a) * 0.3 * s);
    grp.add(f); fl.push(f);
  }
  for (let i = 0; i < 4; i++) {
    const b = glowMesh(new THREE.IcosahedronGeometry(0.07 * s, 0), C.glow);
    grp.add(b); bubbles.push(b);
  }
  return {
    group: grp,
    anim: t => {
      fl.forEach((f, i) => { const q = 1 + Math.sin(t * 11 + i * 1.7) * 0.25; f.scale.set(1, q, 1); });
      bubbles.forEach((b, i) => {
        const p = (t * 0.45 + i * 0.25) % 1, a = i * 1.9;
        b.position.set(Math.sin(a) * 0.28 * s, 1.02 * s + p * 0.7, Math.cos(a) * 0.28 * s);
        b.scale.setScalar(Math.sin(p * Math.PI) * 1.2 + 0.01);
      });
    },
  };
};

B.circle = tier => {
  const k = new Kit(91), grp = new THREE.Group();
  const n = tier >= 3 ? 9 : tier === 2 ? 7 : 5, R = 1.75;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + 0.3, h = 0.8 + k.r() * 0.5 + tier * 0.12;
    k.cyl(0.13, 0.2, h, i % 2 ? C.basalt : C.stoneD, Math.sin(a) * R, 0, Math.cos(a) * R, { seg: 5, ry: a, rz: (k.r() - 0.5) * 0.14 });
    if (tier >= 2 && i % 2 === 0) k.gem(0.07, C.glow, Math.sin(a) * R, h + 0.16, Math.cos(a) * R);
  }
  if (tier >= 3) { k.box(0.9, 0.34, 0.55, C.basalt, 0, 0, 0).box(0.7, 0.03, 0.4, C.glowD, 0, 0.34, 0, { glow: true }); }
  grp.add(k.build());
  // the mark on the ground that will not wash away
  const sig = new THREE.Group();
  const g = new Kit(92);
  g.ring(1.3, 0.035, C.glow, 0, 0, 0, { seg: 32 });
  if (tier >= 2) g.ring(0.8, 0.028, C.glowD, 0, 0, 0, { seg: 24 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283, b = a + 2.094;
    g.beam(Math.sin(a) * 1.3, 0, Math.cos(a) * 1.3, Math.sin(b) * 1.3, 0, Math.cos(b) * 1.3, 0.022, C.glowD, { glow: true, seg: 4 });
  }
  sig.add(g.build()); sig.position.y = 0.05;
  grp.add(sig);
  const fl = flame(C.violet, 0.2, 0.7); fl.position.y = tier >= 3 ? 0.38 : 0.02; fl.visible = false; grp.add(fl);
  return {
    group: grp,
    anim: (t, ctx) => {
      const hot = ctx && ctx.ritual;
      sig.rotation.y = t * (hot ? 1.4 : 0.12);
      sig.scale.setScalar(1 + Math.sin(t * (hot ? 6 : 1.5)) * (hot ? 0.05 : 0.015));
      fl.visible = !!hot;
      if (hot) { const q = 1 + Math.sin(t * 12) * 0.2; fl.scale.set(1, q, 1); }
    },
  };
};

// Staked-out ground waiting for a building.
B.site = (tier, lvl, seed = 0) => {
  const k = new Kit(101 + seed);
  const w = 1.25;
  for (const [x, z] of [[-w, -w], [w, -w], [-w, w], [w, w]]) k.cyl(0.05, 0.06, 0.5, C.driftD, x, 0, z, { seg: 5, rz: (k.r() - 0.5) * 0.3 });
  for (const [a, b, c, d] of [[-w, -w, w, -w], [w, -w, w, w], [w, w, -w, w], [-w, w, -w, -w]]) k.beam(a, 0.4, b, c, 0.36, d, 0.012, C.bone);
  k.cyl(0.05, 0.05, 0.9, C.woodD, 0, 0, 0, { seg: 5 }).box(0.6, 0.36, 0.05, C.drift, 0, 0.6, 0.04, { rz: 0.05 });
  k.rock(0.2, C.stoneD, 0.6, 0.08, -0.5).rock(0.14, C.stoneD, -0.7, 0.06, 0.4);
  return { group: k.build() };
};

// ---------- people ----------
const ROBES = [C.robe, C.robe2, C.robe3, C.robe4];
B.cultist = (tier, lvl, seed = 0) => {
  const k = new Kit(200 + seed); k.jit = 0.16;
  const robe = ROBES[seed % ROBES.length];
  k.cyl(0.13, 0.3, 0.64, robe, 0, 0, 0, { seg: 7 });
  k.ball(0.2, robe, 0, 0.78, 0, { s: [1, 1.05, 1.05] });
  k.cone(0.13, 0.26, robe, 0, 0.88, -0.1, { seg: 5, rx: -0.7 });
  k.ball(0.14, C.dark, 0, 0.77, 0.1, { s: [1, 1, 0.7] });
  for (const sx of [-1, 1]) {
    k.ball(0.028, C.glow, sx * 0.055, 0.79, 0.2, { glow: true, detail: 0 });
    k.beam(sx * 0.14, 0.56, 0.02, sx * 0.2, 0.3, 0.14, 0.055, robe, { seg: 5 });
  }
  k.cyl(0.215, 0.235, 0.05, 0x2f7a5c, 0, 0.34, 0, { seg: 7 });
  return { group: k.build() };
};

B.deacon = (tier, lvl, seed = 0) => {
  const k = new Kit(300 + seed); k.jit = 0.08;
  k.cyl(0.15, 0.34, 0.8, C.deacon, 0, 0, 0, { seg: 7 });
  k.ball(0.21, C.deacon, 0, 0.94, 0);
  k.cone(0.16, 0.5, C.deacon, 0, 1.04, -0.02, { seg: 4, ry: Math.PI / 4 });
  k.ball(0.15, C.dark, 0, 0.93, 0.1, { s: [1, 1, 0.7] });
  for (const sx of [-1, 1]) k.ball(0.03, C.gold, sx * 0.06, 0.95, 0.2, { glow: true, detail: 0 });
  k.box(0.1, 0.5, 0.02, C.gold, 0, 0.2, 0.26, { rx: -0.22 });
  k.cyl(0.022, 0.022, 1.45, C.woodD, 0.3, 0, 0.1, { seg: 5 }).gem(0.09, C.glow, 0.3, 1.55, 0.1);
  k.beam(0.14, 0.7, 0.02, 0.3, 0.75, 0.1, 0.05, C.deacon, { seg: 5 });
  return { group: k.build() };
};

// A tentacle is a chain of nested joints so it can sway.
export function makeTentacle(size = 1, seed = 1) {
  const root = new THREE.Group(), joints = [];
  const n = 7; let parent = root, r = 0.34 * size;
  const q = rng(seed * 97);
  for (let i = 0; i < n; i++) {
    const len = 0.85 * size * (1 - i * 0.05), r2 = r * 0.78;
    const k = new Kit(seed * 13 + i); k.jit = 0.08;
    k.cyl(i === n - 1 ? 0.02 : r2, r, len, i % 2 ? C.flesh : C.fleshD, 0, 0, 0, { seg: 6 });
    if (i > 0 && i < n - 1) for (let j = 0; j < 2; j++) k.ball(r * 0.3, C.sucker, 0, len * (0.3 + j * 0.42), r * 0.82, { detail: 0, s: [1, 1, 0.5] });
    const j = new THREE.Group();
    j.add(k.build());
    j.position.y = i === 0 ? -0.5 * size : 0.85 * size * (1 - (i - 1) * 0.05) * 0.96;
    parent.add(j); joints.push(j); parent = j; r = r2;
  }
  const ph = q() * 6.283, sp = 0.7 + q() * 0.5;
  root.userData.anim = (t, wild = 0) => {
    for (let i = 0; i < joints.length; i++) {
      const a = (0.1 + i * 0.035) * (1 + wild * 1.6);
      joints[i].rotation.z = Math.sin(t * sp * (1 + wild) + ph + i * 0.7) * a + (i > 3 ? 0.16 : 0);
      joints[i].rotation.x = Math.cos(t * sp * 0.8 + ph * 1.7 + i * 0.5) * a * 0.7;
    }
  };
  return root;
}

// ---------- shore pickups ----------
B.driftwood = (tier, lvl, seed = 0) => {
  const k = new Kit(400 + seed);
  k.log(0.1, 0.95, C.drift, 0, 0.1, 0, 0.3).log(0.085, 0.8, C.driftD, 0.05, 0.12, 0.12, 1.4).log(0.07, 0.6, C.drift, -0.1, 0.25, 0.05, 2.3);
  k.box(0.4, 0.04, 0.16, C.driftD, 0.25, 0.02, -0.25, { ry: 0.8 });
  return { group: k.build() };
};
B.trinket = (tier, lvl, seed = 0) => {
  const k = new Kit(500 + seed);
  k.box(0.42, 0.24, 0.3, C.woodD, 0, 0, 0, { ry: 0.4, rz: 0.12 }).box(0.44, 0.07, 0.32, C.gold, 0, 0.22, 0.01, { ry: 0.4, rz: 0.12 });
  k.cyl(0.05, 0.05, 0.02, C.gold, 0.3, 0.01, 0.15, { seg: 6, glow: true }).cyl(0.05, 0.05, 0.02, C.gold, -0.25, 0.01, 0.2, { seg: 6, glow: true });
  return { group: k.build() };
};
B.school = () => {
  const grp = new THREE.Group(), fish = [];
  const k = new Kit(600);
  k.ring(0.45, 0.025, C.foam, 0, 0.02, 0, { seg: 16 }).ring(0.75, 0.018, C.foam, 0, 0.02, 0, { seg: 20 });
  grp.add(k.build());
  for (let i = 0; i < 3; i++) {
    const f = new Kit(610 + i); f.jit = 0;
    f.ball(0.11, C.fish, 0, 0, 0, { s: [0.5, 0.8, 1.7], detail: 0 }).cone(0.08, 0.14, C.fish, 0, -0.07, -0.2, { seg: 4, rx: -Math.PI / 2, s: [0.4, 1, 1] });
    f.ball(0.02, C.glow, 0.04, 0.03, 0.12, { glow: true, detail: 0 });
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

// A sealed bottle with something bright in it: the gift that washes ashore.
B.gift = (tier, lvl, seed = 0) => {
  const k = new Kit(650 + seed);
  k.cyl(0.13, 0.15, 0.36, 0x54807c, 0, 0.02, 0, { seg: 7, rz: 0.5 });
  k.cyl(0.05, 0.1, 0.16, 0x54807c, -0.2, 0.3, 0, { seg: 6, rz: 0.5 });
  k.cyl(0.055, 0.055, 0.07, C.drift, -0.27, 0.43, 0, { seg: 6, rz: 0.5 });
  k.gem(0.1, C.violet, -0.07, 0.2, 0);
  k.rock(0.14, C.sandWet, 0.2, 0.04, 0.14);
  return { group: k.build() };
};

// ---------- the Sleeper, awake ----------
// Stands in the bay behind the island. Origin at the waterline, facing +z.
B.sleeper = () => {
  const grp = new THREE.Group(), body = new THREE.Group(), k = new Kit(900), beard = [], arms = [];
  k.jit = 0.14;
  // shoulders out of the water, a head too large for them
  k.ball(3.7, C.fleshD, 0, 0.6, -0.4, { s: [1.3, 1.0, 1.0] });
  for (const sx of [-1, 1]) {
    k.ball(1.7, C.flesh, sx * 3.9, 2.5, -0.2);
    k.ball(1.2, C.fleshD, sx * 5.0, 1.2, 0.5);
    // wings, half unfolded
    k.box(0.3, 6.4, 3.4, C.idolD, sx * 4.7, 2.4, -2.9, { ry: sx * 0.55, rz: sx * -0.22 });
    k.box(0.24, 4.6, 2.6, C.idol, sx * 6.6, 2.0, -2.2, { ry: sx * 0.9, rz: sx * -0.42 });
    k.cone(0.34, 1.3, C.idolD, sx * 5.6, 8.5, -3.3, { seg: 4 });
  }
  k.ball(2.5, C.flesh, 0, 5.3, 0.5, { s: [1, 1.12, 1.05] });
  k.ball(1.9, C.fleshD, 0, 7.0, -0.7);
  k.ball(1.1, C.fleshD, 0, 4.2, 1.9, { s: [1.5, 0.7, 0.9] });          // the brow of the mouth
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    k.cone(0.26, 1.2, C.stoneL, Math.sin(a) * 1.25, 8.4, Math.cos(a) * 1.25 - 0.7, { seg: 4 });
  }
  // more eyes than a face should have
  for (const sx of [-1, 1]) {
    k.ball(0.4, C.glow, sx * 1.0, 5.9, 2.72, { glow: true, s: [1.3, 0.7, 0.55] });
    k.ball(0.2, C.glow, sx * 1.8, 6.6, 2.1, { glow: true, s: [1.2, 0.7, 0.6] });
    k.ball(0.14, C.glowD, sx * 0.5, 6.9, 2.5, { glow: true, s: [1.2, 0.7, 0.6] });
  }
  k.ball(0.2, C.violet, 0, 7.5, 2.0, { glow: true, s: [1.1, 0.8, 0.6] });
  body.add(k.build());
  for (let i = 0; i < 6; i++) {
    const t = makeTentacle(1.25 + (i % 2) * 0.25, 70 + i);
    t.position.set((i - 2.5) * 0.62, 4.3, 2.5 - Math.abs(i - 2.5) * 0.16);
    t.rotation.set(Math.PI - 0.5, 0, (i - 2.5) * -0.1);
    body.add(t); beard.push(t);
  }
  for (const sx of [-1, 1]) {
    const t = makeTentacle(3.0, 80 + sx);
    t.position.set(sx * 7.6, 0, 2.6); t.rotation.y = sx * 0.9;
    grp.add(t); arms.push(t);
  }
  grp.add(body);
  return {
    group: grp,
    anim: (t, ctx) => {
      const wild = (ctx && ctx.wild) || 0, hit = (ctx && ctx.hit) || 0;
      body.position.y = Math.sin(t * 0.7) * 0.22;
      body.rotation.z = Math.sin(t * 0.45) * 0.03 + hit * 0.06;
      body.rotation.x = Math.sin(t * 0.33) * 0.025 - hit * 0.12;
      beard.forEach((b, i) => b.userData.anim(t * 1.1 + i, 0.3 + wild));
      arms.forEach((a, i) => a.userData.anim(t * 0.8 + i * 2, 0.4 + wild * 1.2));
    },
  };
};

// ---------- scenery ----------
export function makeScenery(kind, seed = 1) {
  const k = new Kit(700 + seed);
  if (kind === 'rocks') {
    k.rock(0.5 + k.r() * 0.4, C.stoneD, 0, 0.3, 0).rock(0.3 + k.r() * 0.2, C.basalt, 0.6, 0.15, 0.2).rock(0.2, C.stone, -0.4, 0.1, 0.4);
  } else if (kind === 'crag') {
    const h = 2.5 + k.r() * 2.5;
    k.cyl(0.5, 1.5, h, C.basalt, 0, -0.8, 0, { seg: 5, ry: k.r() * 3, rz: (k.r() - 0.5) * 0.2 });
    k.rock(1.2, C.stoneD, 0.9, 0, 0.5).rock(0.9, C.basalt, -0.8, -0.1, 0.6);
  } else if (kind === 'tree') {
    const h = 1.6 + k.r() * 0.8;
    k.cyl(0.07, 0.14, h, C.woodD, 0, 0, 0, { seg: 5, rz: 0.08 });
    for (let i = 0; i < 4; i++) {
      const a = k.r() * 6.283, y = h * (0.5 + k.r() * 0.45), l = 0.5 + k.r() * 0.5;
      k.beam(0, y, 0, Math.sin(a) * l, y + l * 0.6, Math.cos(a) * l, 0.035, C.woodD, { taper: 0.3 });
    }
  } else if (kind === 'lamp') {
    k.cyl(0.045, 0.06, 1.5, C.woodD, 0, 0, 0, { seg: 5 }).beam(0, 1.45, 0, 0.3, 1.5, 0, 0.022, C.woodD);
    lantern(k, 0.3, 1.24, 0);
  } else if (kind === 'ribs') {
    // something very large died here a long time ago
    for (let i = 0; i < 5; i++) {
      const z = i * 0.55 - 1.1, h = 1.3 - Math.abs(i - 2) * 0.22;
      for (const sx of [-1, 1]) {
        k.beam(sx * 0.2, 0.05, z, sx * 0.75, h * 0.7, z, 0.055, C.bone).beam(sx * 0.75, h * 0.7, z, sx * 0.4, h, z, 0.04, C.bone, { taper: 0.4 });
      }
    }
    k.log(0.08, 3.2, C.bone, 0, 0.06, 0, Math.PI / 2);
  } else if (kind === 'tuft') {
    for (let i = 0; i < 4; i++) k.cone(0.05, 0.25 + k.r() * 0.2, C.turfL, (k.r() - 0.5) * 0.3, 0, (k.r() - 0.5) * 0.3, { seg: 3, rz: (k.r() - 0.5) * 0.5 });
  } else if (kind === 'post') {
    k.cyl(0.08, 0.1, 1.6, C.woodD, 0, -1, 0, { seg: 5, rz: (k.r() - 0.5) * 0.2 });
  } else if (kind === 'wreck') {
    for (let i = 0; i < 6; i++) {
      const z = i * 0.7 - 1.7;
      for (const sx of [-1, 1]) k.beam(sx * 0.2, -0.3, z, sx * (1.1 - Math.abs(i - 2.5) * 0.2), 1.2, z, 0.07, C.woodD);
    }
    k.log(0.12, 4.6, C.woodD, 0, -0.2, 0, Math.PI / 2).beam(0, 0, 0.3, 0.9, 3.4, 0.2, 0.09, C.woodD, { taper: 0.6 });
    k.box(0.03, 1.0, 0.9, C.cloth, 0.75, 2.0, 0.2, { rz: -0.26 });
  }
  return k.build();
}

// ---------- GLB drop-ins ----------
const gltfLoader = new GLTFLoader();
let manifestP = null;
const fileCache = new Map();

function manifest() {
  if (!manifestP) {
    manifestP = fetch('./models/manifest.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  }
  return manifestP;
}

function loadFile(file) {
  if (!fileCache.has(file)) {
    fileCache.set(file, new Promise(res => {
      gltfLoader.load('./models/' + file, g => res(g), undefined, err => { console.warn('model failed:', file, err); res(null); });
    }));
  }
  return fileCache.get(file);
}

// Looks for "<id>_<tier>" (falling back through lower tiers) then "<id>".
async function loadOverride(id, tier, fit, era = 1) {
  const man = await manifest();
  const key = era === 2 ? `grove_${id}` : id;     // the Grove's models are listed as "grove_<id>"
  let entry = null;
  for (let t = tier; t >= 2 && !entry; t--) entry = man[`${key}_${t}`];
  entry = entry || man[key];
  if (!entry) return null;
  const spec = typeof entry === 'string' ? { file: entry } : entry;
  const gltf = await loadFile(spec.file);
  if (!gltf) return null;
  const obj = gltf.scene.clone(true);
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  const s = (fit / Math.max(size.x, size.y, size.z, 1e-6)) * (spec.scale || 1);
  const wrap = new THREE.Group();
  obj.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  wrap.add(obj);
  wrap.scale.setScalar(s);
  wrap.rotation.y = spec.rotY || 0;
  wrap.position.set(spec.x || 0, spec.y || 0, spec.z || 0);
  const out = { group: wrap };
  if (gltf.animations && gltf.animations.length) {
    const mixer = new THREE.AnimationMixer(obj);
    mixer.clipAction(gltf.animations[0]).play();
    let last = 0;
    out.anim = t => { mixer.update(Math.min(0.1, Math.max(0, t - last))); last = t; };
  }
  return out;
}

// Returns a holder Group right away with the placeholder in it; if the
// manifest has a .glb for this id, it swaps in when loaded.
export function makeModel(id, { tier = 1, level = 1, seed = 0, era = 1 } = {}) {
  const holder = new THREE.Group();
  const built = ((ERA_BUILDERS[era] || B)[id] || B[id] || B.site)(tier, level, seed);
  holder.add(built.group);
  holder.userData.anim = built.anim || null;
  const box = new THREE.Box3().setFromObject(built.group), size = box.getSize(new THREE.Vector3());
  holder.userData.height = box.max.y;
  holder.userData.ready = loadOverride(id, tier, Math.max(size.x, size.y, size.z), era).then(o => {
    if (!o) return false;
    holder.remove(built.group);
    disposeTree(built.group);
    holder.add(o.group);
    holder.userData.anim = o.anim || null;
    holder.userData.custom = true;
    holder.userData.height = new THREE.Box3().setFromObject(o.group).max.y;
    return true;
  }).catch(() => false);
  return holder;
}

export function disposeTree(obj) {
  obj.traverse(o => { if (o.isMesh && (o.material === LIT || o.material === GLOW)) o.geometry.dispose(); });
}

export const MODEL_IDS = Object.keys(B);
