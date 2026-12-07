// ============================================================
// HOLLOWTIDE — the 3D village: island, sea, buildings on their
// plots, cultists walking their rounds, things washed ashore,
// camera + touch input, and effects. Reads game state, never
// writes it — taps are reported through hooks.
// ============================================================

import * as THREE from 'three';
import { PLOTS, PLOT, TYPES, tierOf, PRODUCERS, DEACONS } from './data.js';
import { plotStatus, dayLight } from './state.js';
import { C, GLOW, Kit, makeModel, makeTentacle, makeScenery, rng, disposeTree } from './models.js';
import { makeLily, makeKinTree, makeGroveScenery } from './models_grove.js';

const IDOL_X = PLOT.idol.x, IDOL_Z = PLOT.idol.z;
const RING = 3.0;                 // the worn path around the idol
const SEA_Y = -0.32;
const TAP_SLOP = 12;          // CSS px a finger may stray and still count as a tap
const TAU = Math.PI * 2;
const BODY = 1.4;                 // cultists are drawn a little larger than life so they read on a phone
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);

// Shoreline radius at a bearing (0 = due south, toward the open sea).
export const shoreR = a => 11.2 + 0.9 * Math.sin(2 * a + 0.6) + 0.5 * Math.sin(3 * a + 2.1) + 0.3 * Math.sin(7 * a);

// How each era dresses the same island: 1 = the Deep, 2 = the Grove.
const LOOK = {
  1: {
    day:   { bg: 0x2f4d55, hemiSky: 0xa9c4c8, hemiGnd: 0x2b3431, hemi: 1.25, sun: 0xffe9cc, sunI: 1.7, glow: 0.95, idol: 10 },
    night: { bg: 0x0a1322, hemiSky: 0x4a60a0, hemiGnd: 0x10171f, hemi: 1.0, sun: 0x9bb2ff, sunI: 0.8, glow: 1.35, idol: 34 },
    ground: { turf: C.turf, turfL: C.turfL, dirt: C.dirt, sand: C.sand, wet: C.sandWet, deep: 0x1a2c30 },
    sea: C.sea, foam: C.foam, foamA: 0.3, mote: C.glow, light: C.glow, burst: C.candle, fx: C.glow,
    gem: { driftwood: C.glow, school: 0x8fe6ff, trinket: C.gold, gift: C.violet },
  },
  2: {
    day:   { bg: 0x8fc9d6, hemiSky: 0xfff4d6, hemiGnd: 0x55733a, hemi: 1.45, sun: 0xfff1c4, sunI: 2.2, glow: 1.0, idol: 3 },
    night: { bg: 0x1b2647, hemiSky: 0x7f8fd0, hemiGnd: 0x24351f, hemi: 1.05, sun: 0xbfd0ff, sunI: 0.9, glow: 1.4, idol: 24 },
    ground: { turf: 0x5a9a3c, turfL: 0x74b24a, dirt: 0xa08a55, sand: 0xdcc78c, wet: 0xa9a274, deep: 0x2d6f72 },
    sea: 0x2a9fb0, foam: 0xf2fff8, foamA: 0.5, mote: 0xffe08a, light: 0xffd98a, burst: 0xffe08a, fx: 0xffe08a,
    gem: { driftwood: 0xc8f06a, school: 0x8fe6ff, trinket: 0xf2c14e, gift: 0xffffff },
  },
};
const REIGN_SKY = 0x1b4a38, REIGN_SEA = 0x1f7458;
const BOSS = { x: 1.0, z: -16.5 };      // where the Sleeper stands, and where his husk lies after

export class World {
  constructor(canvas, hooks = {}, era = 1) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.era = era === 2 ? 2 : 1;
    this.look = LOOK[this.era];
    this.t = 0;
    this.dayOverride = null;      // 0..1 to pin the hour (screenshots); otherwise the sim's clock decides
    this.boss = null; this.bossHitK = 0; this.reignK = 0; this.fighting = false; this.rain = 0;
    this.kinTrees = []; this.rooting = new Set();
    this.plots = {};
    this.agents = [];
    this.doomed = [];
    this.pickups = [];
    this.tentacles = [];
    this.parts = [];
    this.tweens = [];
    this.pickupTimer = 0.2;
    this.pickupSeq = 0;
    this.ritualActive = false;
    this.shake = 0;
    this.wild = 0;
    this.S = null;
    this.first = true;

    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.2;

    const SKY = this.look;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY.day.bg);
    this.scene.fog = new THREE.Fog(SKY.day.bg, 60, 150);
    this.camera = new THREE.PerspectiveCamera(35, 1, 5, 320);
    this.cam = { tx: 0, tz: 1.4, span: 18, yaw: 0.42, pitch: 0.86 };
    this.spanSet = false;

    this.hemi = new THREE.HemisphereLight(SKY.day.hemiSky, SKY.day.hemiGnd, SKY.day.hemi);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(SKY.day.sun, SKY.day.sunI);
    this.sun.position.set(-13, 22, 9);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -19; sc.right = 19; sc.top = 19; sc.bottom = -19; sc.near = 1; sc.far = 70;
    this.sun.shadow.mapSize.set(1536, 1536);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.idolLight = new THREE.PointLight(this.look.light, 12, 16, 1.5);
    this.idolLight.position.set(IDOL_X, 3.2, IDOL_Z + 0.8);
    this.scene.add(this.idolLight);
    this.bossLight = new THREE.PointLight(0x8dffd0, 0, 30, 1.2);   // so he reads at night
    this.bossLight.position.set(BOSS.x, 9.5, BOSS.z + 8);
    this.scene.add(this.bossLight);

    this.land = new THREE.Group();
    this.scene.add(this.land);
    this.buildIsland();
    this.buildSea();
    this.buildScenery();
    this.buildMotes();
    this.buildFxPool();
    this.bindInput();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ---------- static world ----------
  // The same island in a different season: swap the ground, scenery and colours.
  setEra(era) {
    era = era === 2 ? 2 : 1;
    if (era === this.era) return;
    this.era = era; this.look = LOOK[era];
    for (const o of [...this.land.children]) {
      this.land.remove(o);
      if (o.userData.ground) { o.geometry.dispose(); o.material.dispose(); } else disposeTree(o);
    }
    this.buildIsland();
    this.buildScenery();
    this.sea.material.color.set(this.look.sea);
    this.foam.material.color.set(this.look.foam);
    this.motes.material.color.set(this.look.mote);
    this.idolLight.color.set(this.look.light);
    this.shock.material.color.set(this.look.fx);
    this.thumbs = new Map();
    this.reignK = 0;
  }

  buildIsland() {
    const SEG = 64, L = this.look.ground;
    const rings = [
      { f: 0.0, y: 0.0, c: L.turf }, { f: 0.3, y: 0.0, c: L.turf }, { f: 0.55, y: 0.0, c: L.turfL },
      { f: 0.74, y: 0.0, c: L.turf }, { f: 0.85, y: 0.0, c: L.dirt }, { f: 0.92, y: -0.05, c: L.sand },
      { f: 1.0, y: -0.26, c: L.sand }, { f: 1.1, y: -0.6, c: L.wet }, { f: 1.32, y: -1.6, c: L.deep },
    ];
    const q = rng(5), pos = [], col = [], idx = [], c = new THREE.Color();
    rings.forEach((rg, ri) => {
      for (let s = 0; s < SEG; s++) {
        const a = (s / SEG) * TAU, R = shoreR(a) * rg.f * (ri > 0 && ri < 4 ? 1 + (q() - 0.5) * 0.06 : 1);
        pos.push(Math.sin(a) * R, rg.y, Math.cos(a) * R);
        c.set(rg.c).multiplyScalar(0.88 + q() * 0.24);
        col.push(c.r, c.g, c.b);
      }
    });
    for (let ri = 0; ri < rings.length - 1; ri++) for (let s = 0; s < SEG; s++) {
      const a = ri * SEG + s, b = ri * SEG + (s + 1) % SEG, d = a + SEG, e = b + SEG;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
    ground.receiveShadow = true;
    ground.userData.ground = true;
    this.land.add(ground);

    // worn paths: a ring round the idol and a spoke to every plot
    const k = new Kit(6); k.jit = 0.12;
    k.ring(RING, 0.38, L.dirt, IDOL_X, 0.012, IDOL_Z, { glow: false, seg: 28, s: [1, 1, 0.03] });
    for (const p of PLOTS) {
      if (p.type === 'idol') continue;
      const dx = p.x - IDOL_X, dz = p.z - IDOL_Z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
      const len = d - RING - 1.3;
      const steps = Math.max(2, Math.round(len / 0.7));
      for (let i = 0; i < steps; i++) {
        const u = RING + 0.2 + (i + 0.5) * (len / steps), w = 0.5 + k.r() * 0.2;
        k.box(w, 0.02, len / steps * 0.8, L.dirt, IDOL_X + Math.sin(a) * u + (k.r() - 0.5) * 0.12, 0.004, IDOL_Z + Math.cos(a) * u + (k.r() - 0.5) * 0.12, { ry: a + (k.r() - 0.5) * 0.3 });
      }
    }
    const paths = k.build();
    paths.children.forEach(m => { m.castShadow = false; });
    this.land.add(paths);
  }

  buildSea() {
    const g = new THREE.PlaneGeometry(260, 260, 64, 64);
    g.rotateX(-Math.PI / 2);
    this.seaBase = g.attributes.position.array.slice();
    // How much of the swell each vertex gets. Open water gets all of it; it
    // dies away toward the shore, so waves lap the sand and never climb onto
    // the turf (which sits level with the highest crest out at sea).
    const sb = this.seaBase, amp = this.seaAmp = new Float32Array(sb.length / 3);
    for (let i = 0; i < amp.length; i++) {
      const x = sb[i * 3], z = sb[i * 3 + 2], r = Math.hypot(x, z), R = shoreR(Math.atan2(x, z));
      amp[i] = 0.1 + 0.9 * clamp((r - R * 0.8) / (R * 0.2 + 6), 0, 1);
    }
    this.sea = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: this.look.sea, flatShading: true, roughness: 0.42, metalness: 0.15 }));
    this.sea.position.y = SEA_Y;
    this.sea.receiveShadow = true;
    this.scene.add(this.sea);
    // foam where the island meets the water
    const SEG = 64, pos = [], idx = [];
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * TAU, R = shoreR(a);
      pos.push(Math.sin(a) * R * 0.985, 0, Math.cos(a) * R * 0.985, Math.sin(a) * (R + 0.55), 0, Math.cos(a) * (R + 0.55));
    }
    for (let s = 0; s < SEG; s++) { const a = s * 2, b = ((s + 1) % SEG) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx);
    this.foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: this.look.foam, transparent: true, opacity: 0.3, depthWrite: false }));
    this.foam.position.y = SEA_Y + 0.07;
    this.scene.add(this.foam);
  }

  buildScenery() {
    const grove = this.era === 2;
    const q = rng(77), add = (kind, x, z, ry = 0, s = 1, y = 0) => {
      const m = (grove ? makeGroveScenery : makeScenery)(kind, Math.floor(q() * 1000));
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s);
      this.land.add(m); return m;
    };
    if (grove) add('husk', BOSS.x, BOSS.z, 0.25, 1, SEA_Y - 0.5);
    // crags along the landward rim, to frame the village
    for (const a of [2.35, 2.75, 3.1, 3.45, 3.85, 4.25]) {
      const R = shoreR(a) * (0.93 + q() * 0.08);
      add('crag', Math.sin(a) * R, Math.cos(a) * R, q() * 6, 0.9 + q() * 0.5);
    }
    // sea stacks out in the fog
    for (const [x, z, s] of [[-22, 14, 2.2], [26, 6, 2.8], [18, 24, 1.8], [-30, -4, 3], [-12, 30, 2.4], [34, -14, 3.2]]) add('crag', x, z, q() * 6, s, -0.5);
    add('wreck', 17.5, 13.5, 0.7, 1.25, -0.2);
    add('ribs', 8.6, 6.6, 0.9, 0.9);
    const free = (x, z, rad = 2.3) => PLOTS.every(p => Math.hypot(p.x - x, p.z - z) > rad) && Math.hypot(x - IDOL_X, z - IDOL_Z) > 4.2;
    let placed = 0;
    for (let i = 0; i < 400 && placed < 40; i++) {
      const a = q() * TAU, R = shoreR(a) * (0.25 + q() * 0.6), x = Math.sin(a) * R, z = Math.cos(a) * R;
      if (!free(x, z)) continue;
      const kind = placed < (grove ? 5 : 8) ? 'rocks' : placed < (grove ? 16 : 13) ? 'tree' : 'tuft';
      add(kind, x, z, q() * 6, kind === 'tuft' ? 1 + q() : 0.7 + q() * 0.5); placed++;
    }
    for (const a of [0.55, -0.75, 1.5, -1.75, 2.6, -2.7]) {
      const x = IDOL_X + Math.sin(a) * 4.6, z = IDOL_Z + Math.cos(a) * 4.6;
      if (free(x, z, 1.9)) add('lamp', x, z, a + 1.6);
    }
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * 0.42 + q() * 0.2, R = shoreR(a) + 0.8 + q() * 1.6;
      if (Math.abs(Math.sin(a) * R - PLOT.jetty.x) > 2.2) add('post', Math.sin(a) * R, Math.cos(a) * R, 0, 1, 0);
    }
  }

  buildMotes() {
    const n = 90, pos = new Float32Array(n * 3), q = rng(9);
    this.moteSeed = [];
    for (let i = 0; i < n; i++) {
      const a = q() * TAU, R = q() * 13;
      pos[i * 3] = Math.sin(a) * R; pos[i * 3 + 1] = q() * 5; pos[i * 3 + 2] = Math.cos(a) * R;
      this.moteSeed.push(q() * 6.28, 0.15 + q() * 0.3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({
      color: this.look.mote, size: 0.14, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.scene.add(this.motes);
  }

  buildFxPool() {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    this.partMats = {};
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(geo, null);
      m.visible = false; this.scene.add(m);
      this.parts.push({ m, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
    }
    const rg = new THREE.RingGeometry(0.86, 1, 40); rg.rotateX(-Math.PI / 2);
    this.shock = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: this.look.fx, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.shock.position.y = 0.12; this.shock.visible = false;
    this.scene.add(this.shock);
    this.surgeT = makeTentacle(2.3, 99);
    this.surgeT.visible = false;
    this.scene.add(this.surgeT);
  }

  partMat(color) {
    if (!this.partMats[color]) this.partMats[color] = new THREE.MeshBasicMaterial({ color, transparent: true });
    return this.partMats[color];
  }

  burst(x, y, z, color = this.look.fx, n = 10, power = 1) {
    let made = 0;
    for (const p of this.parts) {
      if (p.life > 0) continue;
      const a = Math.random() * TAU, sp = (0.6 + Math.random() * 1.4) * power;
      p.m.material = this.partMat(color);
      p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(0.6 + Math.random() * 0.8);
      p.vx = Math.sin(a) * sp; p.vz = Math.cos(a) * sp; p.vy = (1.6 + Math.random() * 2.2) * power;
      p.life = p.max = 0.6 + Math.random() * 0.5;
      if (++made >= n) break;
    }
  }

  tween(dur, fn, done) { this.tweens.push({ t: 0, dur, fn, done }); }

  // ---------- state -> scene ----------
  sync(S) {
    this.S = S;
    for (const p of PLOTS) this.syncPlot(S, p);
    this.syncAgents(S);
    this.syncTentacles(S);
    this.syncBoss(S);
    this.syncGrove(S);
    this.first = false;
  }

  syncPlot(S, p) {
    const st = S.b[p.id], status = plotStatus(S, p.id);
    const built = status === 'built';
    const tier = built ? tierOf(st.lvl) : 1;
    const key = this.era + (p.type === 'idol' ? `idol:${S.idol}` : built ? `b:${tier}` : `site:${status}`);
    let P = this.plots[p.id];
    if (!P) {
      P = this.plots[p.id] = { id: p.id, grp: new THREE.Group(), key: null, lvl: st.lvl, model: null, deacon: null, bounce: 0 };
      P.grp.position.set(p.x, 0, p.z);
      P.grp.rotation.y = this.facing(p);
      this.scene.add(P.grp);
    }
    if (P.key !== key) {
      if (P.model) { P.grp.remove(P.model); disposeTree(P.model); }
      const id = p.type === 'idol' ? 'idol' : built ? p.type : 'site';
      P.model = makeModel(id, { tier, level: p.type === 'idol' ? S.idol : st.lvl, seed: PLOTS.indexOf(p), era: this.era });
      if (!built) P.model.visible = status !== 'locked';
      P.grp.add(P.model);
      P.key = key;
    }
    if (!this.first && st.lvl > P.lvl) {
      P.bounce = 1;
      this.burst(p.x, 1.2, p.z, p.type === 'idol' ? this.look.fx : this.look.burst, p.type === 'idol' ? 26 : 14, p.type === 'idol' ? 1.6 : 1);
    }
    P.lvl = st.lvl;
    // the deacon stands watch by the door
    const want = !!DEACONS[p.id] && st.deacon > 0 && built;
    if (want && !P.deacon) {
      P.deacon = makeModel('deacon', { seed: PLOTS.indexOf(p), era: this.era });
      P.deacon.scale.setScalar(BODY);
      const f = this.frontOf(p, 1.55), side = 1.15;
      const dx = IDOL_X - p.x, dz = IDOL_Z - p.z, d = Math.hypot(dx, dz) || 1;
      P.deacon.position.set(f.x + (-dz / d) * side, p.id === 'jetty' ? 0 : 0, f.z + (dx / d) * side);
      P.deacon.rotation.y = Math.atan2(IDOL_X - P.deacon.position.x, IDOL_Z - P.deacon.position.z);
      this.scene.add(P.deacon);
      if (!this.first) this.burst(P.deacon.position.x, 1, P.deacon.position.z, C.gold, 12);
    } else if (!want && P.deacon) { this.scene.remove(P.deacon); disposeTree(P.deacon); P.deacon = null; }
  }

  // Buildings turn to face the idol; the jetty always points out to sea.
  facing(p) {
    if (p.type === 'idol' || p.type === 'jetty' || p.type === 'circle') return 0;
    return Math.atan2(IDOL_X - p.x, IDOL_Z - p.z);
  }

  frontOf(p, dist = 2.0) {
    if (p.type === 'jetty') return { x: p.x, z: p.z - 1.9 };
    const dx = IDOL_X - p.x, dz = IDOL_Z - p.z, d = Math.hypot(dx, dz) || 1;
    return { x: p.x + (dx / d) * dist, z: p.z + (dz / d) * dist };
  }

  // A place an agent can be: a job site, or the ring of chanters at the idol.
  spotAt(placeId) {
    if (!placeId) {
      const a = Math.random() * TAU, R = RING + 0.45 + Math.random() * 0.9;
      return { x: IDOL_X + Math.sin(a) * R, y: 0, z: IDOL_Z + Math.cos(a) * R, front: { x: IDOL_X + Math.sin(a) * RING, z: IDOL_Z + Math.cos(a) * RING }, face: { x: IDOL_X, z: IDOL_Z } };
    }
    const p = PLOT[placeId], front = this.frontOf(p);
    if (p.type === 'jetty') {
      const tier = tierOf(this.S.b.jetty.lvl);
      return { x: p.x + (Math.random() - 0.5) * 0.9, y: 0.41, z: p.z - 0.9 + Math.random() * (tier >= 2 ? 3.2 : 2.6), front, face: { x: p.x + (Math.random() < 0.5 ? -4 : 4), z: p.z + 2 } };
    }
    const dx = IDOL_X - p.x, dz = IDOL_Z - p.z, d = Math.hypot(dx, dz) || 1;
    const side = (Math.random() - 0.5) * 2.6, out = 1.5 + Math.random() * 0.7;
    return { x: p.x + (dx / d) * out + (-dz / d) * side, y: 0, z: p.z + (dz / d) * out + (dx / d) * side, front, face: { x: p.x, z: p.z } };
  }

  route(a, spot, toPlace) {
    const pts = [];
    const from = a.spot;
    if (from && a.place !== toPlace) {
      const a0 = Math.atan2(from.front.x - IDOL_X, from.front.z - IDOL_Z), a1 = Math.atan2(spot.front.x - IDOL_X, spot.front.z - IDOL_Z);
      let d = a1 - a0; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
      pts.push({ x: from.front.x, y: 0, z: from.front.z });
      if (Math.abs(d) > 0.85) {
        const steps = Math.ceil(Math.abs(d) / 0.45);
        for (let i = 0; i <= steps; i++) {
          const ang = a0 + (d * i) / steps;
          pts.push({ x: IDOL_X + Math.sin(ang) * RING, y: 0, z: IDOL_Z + Math.cos(ang) * RING });
        }
      }
      pts.push({ x: spot.front.x, y: 0, z: spot.front.z });
    }
    pts.push({ x: spot.x, y: spot.y, z: spot.z });
    return pts;
  }

  syncAgents(S) {
    const want = [];
    for (const id of PRODUCERS) for (let i = 0; i < S.b[id].workers; i++) want.push(id);
    while (want.length < S.pop) want.push(null);
    want.length = Math.min(want.length, S.pop);
    // keep whoever already holds a wanted job; re-task the rest
    const need = want.slice(), loose = [];
    for (const a of this.agents) {
      const i = need.indexOf(a.job);
      if (i >= 0) need.splice(i, 1); else loose.push(a);
    }
    for (const job of need) {
      let a = loose.pop();
      if (!a) a = this.spawnAgent();
      a.job = job; a.timer = 0; a.state = 'stay';
    }
    for (const a of loose) {           // more bodies than flock: quietly gone
      this.scene.remove(a.grp); disposeTree(a.grp);
      this.agents.splice(this.agents.indexOf(a), 1);
    }
  }

  spawnAgent() {
    const seed = Math.floor(Math.random() * 1000);
    const grp = makeModel('cultist', { seed, era: this.era });
    const s = this.spotAt(null);
    // newcomers walk up from the beach
    const a = { grp, x: s.x, y: 0, z: s.z, job: null, place: null, spot: s, pts: [], state: 'stay', timer: Math.random() * 2, phase: Math.random() * 6, speed: 1.35 + Math.random() * 0.5, face: 0, seed };
    if (!this.first) { const b = 0.3 + Math.random() * 0.6; a.x = Math.sin(b) * (shoreR(b) - 0.6); a.z = Math.cos(b) * (shoreR(b) - 0.6); a.spot = null; }
    grp.position.set(a.x, 0, a.z);
    this.scene.add(grp);
    this.agents.push(a);
    return a;
  }

  // One of the flock is chosen. Call BEFORE sync, after the state has changed.
  // In the Deep they walk to the end of the jetty; in the Grove they walk out and take root.
  sacrifice() {
    const a = this.agents.find(x => x.job === null) || this.agents[this.agents.length - 1];
    if (!a) return;
    this.agents.splice(this.agents.indexOf(a), 1);
    if (this.era === 2) {
      const i = Math.max(0, this.S.favor - 1), g = this.groveSpot(i);
      this.rooting.add(i);
      const spot = { x: g.x, y: 0, z: g.z, front: { x: g.x * 0.86, z: g.z * 0.86 } };
      a.pts = this.route(a, spot, '@root'); a.state = 'walk'; a.speed = 2.1; a.tip = spot; a.rootIdx = i;
      this.doomed.push(a);
      return;
    }
    const jb = this.S.b.jetty.lvl > 0, jp = PLOT.jetty;
    const tip = jb ? { x: jp.x, y: 0.41, z: jp.z + (tierOf(this.S.b.jetty.lvl) >= 2 ? 3.6 : 2.5) } : { x: 1.5, y: -0.2, z: shoreR(0.13) + 0.3 };
    const spot = { ...tip, front: jb ? this.frontOf(jp) : { x: tip.x, z: tip.z - 2 } };
    a.pts = this.route(a, spot, '@deep'); a.state = 'walk'; a.speed = 2.3; a.tip = tip;
    this.doomed.push(a);
  }

  // The Sleeper takes one where they stand. Same contract as sacrifice().
  snatch() {
    const a = this.agents.find(x => x.job === null) || this.agents[this.agents.length - 1];
    if (!a) return;
    this.agents.splice(this.agents.indexOf(a), 1);
    a.tip = { x: a.x, y: a.y, z: a.z };
    this.takeDoomed(a);
  }

  // Where the n-th rooted druid stands: scattered clear of plots and paths.
  groveSpot(i) {
    if (!this.groveSpots) {
      const q = rng(4242), out = [];
      const nearPath = (x, z) => PLOTS.some(p => {
        if (p.type === 'idol') return false;
        const ax = p.x - IDOL_X, az = p.z - IDOL_Z, u = clamp(((x - IDOL_X) * ax + (z - IDOL_Z) * az) / (ax * ax + az * az), 0, 1);
        return Math.hypot(x - IDOL_X - ax * u, z - IDOL_Z - az * u) < 1.0;
      });
      for (let n = 0; n < 900 && out.length < 48; n++) {
        const a = q() * TAU, R = shoreR(a) * (0.42 + q() * 0.44), x = Math.sin(a) * R, z = Math.cos(a) * R;
        if (PLOTS.some(p => Math.hypot(p.x - x, p.z - z) < 2.5) || Math.hypot(x - IDOL_X, z - IDOL_Z) < 4.7) continue;
        if (nearPath(x, z) || out.some(o => Math.hypot(o.x - x, o.z - z) < 1.5)) continue;
        out.push({ x, z });
      }
      this.groveSpots = out;
    }
    return this.groveSpots[i % this.groveSpots.length];
  }

  plantKin(i, grow) {
    const g = this.groveSpot(i), t = makeKinTree(i);
    t.position.set(g.x, 0, g.z); t.rotation.y = i * 2.4;
    this.scene.add(t); this.kinTrees[i] = t;
    if (grow) { t.scale.setScalar(0.01); this.tween(2.2, u => t.scale.setScalar(Math.max(0.01, easeOut(u)))); }
    return t;
  }

  syncGrove(S) {
    if (this.era !== 2) return;
    const n = Math.min(S.favor, this.groveSpot(0) ? this.groveSpots.length : 0);
    for (let i = 0; i < n; i++) if (!this.kinTrees[i] && !this.rooting.has(i)) this.plantKin(i, false);
  }

  syncBoss(S) {
    const want = this.era === 1 && !!S.reign;
    if (want && !this.boss) {
      const m = this.boss = makeModel('sleeper', {});
      const rest = SEA_Y - 0.3;
      m.position.set(BOSS.x, rest, BOSS.z);
      this.scene.add(m);
      if (!this.first) {                 // he rises
        m.position.y = -15; this.shake = 1.3; this.wild = 1;
        this.tween(5, u => {
          m.position.y = lerp(-15, rest, easeOut(u));
          this.shake = Math.max(this.shake, 0.6 * (1 - u)); this.wild = Math.max(this.wild, 1 - u * 0.5);
          if (Math.random() < 0.5) this.burst(BOSS.x + (Math.random() - 0.5) * 12, 0.2, BOSS.z + 2 + Math.random() * 3, this.look.foam, 3, 1.6);
        });
        this.tween(9, u => { this.wild = Math.max(this.wild, 0.5 * (1 - u)); });
      } else { this.reignK = 1; Object.assign(this.cam, this.homeView()); this.focusTween = null; }
    } else if (!want && this.boss && !this.bossFalling) {
      this.scene.remove(this.boss); disposeTree(this.boss); this.boss = null;
    }
  }

  bossHit() {
    if (!this.boss) return;
    this.bossHitK = 1; this.shake = Math.max(this.shake, 0.18);
    this.burst(BOSS.x + (Math.random() - 0.5) * 5, 4 + Math.random() * 4, BOSS.z + 3, Math.random() < 0.5 ? C.glow : C.violet, 5, 1.5);
  }

  // He goes over backwards into the bay. `done` fires when the water closes.
  bossFall(done) {
    const m = this.boss; if (!m) { done && done(); return; }
    this.bossFalling = true; this.shake = 1.4; this.wild = 1;
    const y0 = m.position.y;
    this.shock.visible = true; this.shock.position.set(BOSS.x, 0.2, BOSS.z + 2);
    this.tween(2.2, u => { this.shock.scale.setScalar(1 + easeOut(u) * 26); this.shock.material.opacity = 0.9 * (1 - u); }, () => { this.shock.visible = false; });
    this.tween(4.2, u => {
      m.rotation.x = -easeOut(Math.min(1, u * 1.6)) * 1.1;
      m.position.y = lerp(y0, -17, u * u);
      this.shake = Math.max(this.shake, 1.0 * (1 - u)); this.wild = 1;
      if (Math.random() < 0.7) this.burst(BOSS.x + (Math.random() - 0.5) * 14, 0.3, BOSS.z + (Math.random() - 0.3) * 8, this.look.foam, 4, 2.2);
    }, () => {
      this.bossFalling = false;
      if (this.boss === m) { this.scene.remove(m); disposeTree(m); this.boss = null; }
      done && done();
    });
  }

  // Where the camera rests: on the village, or, while he reigns, pulled back
  // far enough that his head stands over the far shore.
  homeView() {
    const p = this.portrait;
    return this.boss && !this.bossFalling ? { tx: 0.3, tz: p ? -1.7 : -1.0, span: p ? 24.5 : 32 } : { tx: 0, tz: p ? 1.4 : 2.2, span: p ? 20.5 : 27 };
  }

  // Pull the camera back so the island and the thing behind it both fit.
  frameBoss(on) {
    if (on === !!this.framed) return;
    this.framed = on;
    const c = this.cam;
    if (on) { this.camBefore = (this.focusTween && this.focusTween.to) || this.focusHome || { tx: c.tx, tz: c.tz, span: c.span }; this.focusHome = null; }
    const to = on ? (this.portrait ? { tx: 0.6, tz: -5.2, span: 29 } : { tx: 0.6, tz: -17.4, span: 56 }) : this.boss && !this.bossFalling ? this.homeView() : (this.camBefore || this.homeView());
    const from = { tx: c.tx, tz: c.tz, span: c.span };
    this.focusTween = { t: 0, dur: 0.9, fn: u => { const e = easeOut(u); c.tx = lerp(from.tx, to.tx, e); c.tz = lerp(from.tz, to.tz, e); c.span = lerp(from.span, to.span, e); } };
  }

  syncTentacles(S) {
    if (this.era === 2) {              // lotus on the swell instead
      const q = rng(4321 + this.tentacles.length * 17);
      while (this.tentacles.length < 2 + S.idol) {
        const i = this.tentacles.length;
        const a = [0.6, -0.5, 1.45, -1.4, 0.1, 2.3, -2.3, 1.0, -0.95, 1.9][i % 10] + (q() - 0.5) * 0.25;
        const R = shoreR(a) + 3.2 + q() * 4.5;
        const t = makeLily(0.9 + q() * 0.8, 40 + i);
        t.userData.y0 = SEA_Y + 0.1;
        t.position.set(Math.sin(a) * R, t.userData.y0, Math.cos(a) * R);
        t.rotation.y = q() * TAU;
        if (!this.first) { t.scale.setScalar(0.01); this.tween(1.6, u => t.scale.setScalar(Math.max(0.01, easeOut(u)))); }
        this.scene.add(t); this.tentacles.push(t);
      }
      return;
    }
    const want = 1 + S.idol;
    const q = rng(1234 + this.tentacles.length * 17);
    while (this.tentacles.length < want) {
      const i = this.tentacles.length;
      const a = [0.5, -0.55, 1.35, -1.5, 0.05, 2.2, -2.4, 0.95, -1.0][i % 9] + (q() - 0.5) * 0.2;
      const R = shoreR(a) + 4.5 + q() * 4 + (i > 4 ? 3 : 0);
      const t = makeTentacle(0.9 + q() * 0.7 + i * 0.07, 40 + i);
      t.position.set(Math.sin(a) * R, SEA_Y, Math.cos(a) * R);
      t.rotation.y = q() * TAU;
      if (!this.first) { t.scale.setScalar(0.01); this.tween(1.6, u => t.scale.setScalar(Math.max(0.01, easeOut(u)))); }
      this.scene.add(t); this.tentacles.push(t);
    }
  }

  // Drop everything that mirrors game state, ready for a fresh sync.
  clear() {
    const drop = o => { if (o) { this.scene.remove(o); disposeTree(o); } };
    for (const id in this.plots) { drop(this.plots[id].grp); drop(this.plots[id].deacon); }
    this.plots = {};
    for (const a of this.agents) drop(a.grp);
    for (const a of this.doomed) drop(a.grp);
    for (const t of this.tentacles) drop(t);
    for (const pk of this.pickups) drop(pk.grp);
    for (const t of this.kinTrees) drop(t);
    drop(this.boss); this.boss = null; this.bossFalling = false;
    this.kinTrees = []; this.rooting = new Set();
    this.fighting = false; this.framed = false; this.camBefore = null; this.focusHome = null; this.rain = 0;
    {                                         // ease back in on the new shore
      const c = this.cam, from = { tx: c.tx, tz: c.tz, span: c.span }, to = this.homeView();
      this.focusTween = { t: 0, dur: 1.2, fn: u => { const e = easeOut(u); c.tx = lerp(from.tx, to.tx, e); c.tz = lerp(from.tz, to.tz, e); c.span = lerp(from.span, to.span, e); } };
    }
    this.agents = []; this.doomed = []; this.tentacles = []; this.pickups = [];
    this.first = true; this.pickupTimer = 0.5;
  }

  // ---------- big moments ----------
  idolPulse() {
    this.shake = 0.7; this.wild = 1;
    this.shock.visible = true;
    this.shock.position.set(IDOL_X, 0.12, IDOL_Z);
    this.tween(1.5, u => { this.shock.scale.setScalar(1 + easeOut(u) * 14); this.shock.material.opacity = 0.8 * (1 - u); }, () => { this.shock.visible = false; });
    this.tween(4, u => { this.wild = 1 - u; });
  }

  tideSwell() {
    this.wild = Math.max(this.wild, 0.7);
    this.tween(3.2, u => { this.sea.position.y = SEA_Y + Math.sin(u * Math.PI) * 0.22; this.foam.position.y = this.sea.position.y + 0.07; this.wild = Math.max(this.wild, 0.7 * (1 - u)); });
    for (let i = 0; i < 6; i++) { const a = -1 + i * 0.4; this.burst(Math.sin(a) * shoreR(a), 0.1, Math.cos(a) * shoreR(a), this.look.foam, 5, 0.8); }
    if (this.era === 2) this.rain = 3.2;
  }

  takeDoomed(a) {
    if (this.era === 2 && a.rootIdx !== undefined) {
      // they stop, and stay: the druid sinks into the turf as the tree comes up
      const i = a.rootIdx, tip = a.tip;
      this.plantKin(i, true);
      this.burst(tip.x, 0.4, tip.z, this.look.fx, 16, 1.1);
      this.tween(1.6, u => {
        a.grp.scale.setScalar(Math.max(0.01, BODY * (1 - easeOut(u))));
        a.grp.position.y = -u * 0.3; a.grp.rotation.y += 0.12;
      }, () => {
        this.scene.remove(a.grp); disposeTree(a.grp);
        this.rooting.delete(i);
        this.burst(tip.x, 1.6, tip.z, 0xc8f06a, 12, 0.9);
        this.hooks.onTaken && this.hooks.onTaken();
      });
      return;
    }
    const T = this.surgeT, tip = a.tip;
    T.position.set(tip.x + 0.9, SEA_Y, tip.z + 0.7);
    T.rotation.y = Math.atan2(tip.x - T.position.x, tip.z - T.position.z) + Math.PI / 2;
    T.visible = true; T.scale.setScalar(0.01);
    this.shake = 0.5; this.wild = Math.max(this.wild, 0.9);
    this.burst(tip.x, 0.2, tip.z + 0.4, C.foam, 14, 1.2);
    this.tween(2.6, u => {
      const up = u < 0.3 ? easeOut(u / 0.3) : u > 0.7 ? 1 - easeOut((u - 0.7) / 0.3) : 1;
      T.scale.setScalar(Math.max(0.01, up));
      a.grp.position.y = tip.y + (u < 0.45 ? easeOut(u / 0.45) * 1.9 : 1.9 - easeOut((u - 0.45) / 0.55) * 4.2);
      a.grp.position.x = lerp(tip.x, T.position.x - 0.2, Math.min(1, u * 1.6));
      a.grp.position.z = lerp(tip.z, T.position.z, Math.min(1, u * 1.6));
      a.grp.rotation.z = u * 5;
      this.wild = Math.max(this.wild, 0.9 * (1 - u));
    }, () => {
      T.visible = false;
      this.scene.remove(a.grp); disposeTree(a.grp);
      this.burst(T.position.x, 0.1, T.position.z, C.glow, 16, 1.3);
      this.hooks.onTaken && this.hooks.onTaken();
    });
  }

  // ---------- pickups ----------
  spawnPickup(kind) {
    const S = this.S;
    if (!kind) {
      const r = Math.random();
      const wWood = S && S.idol <= 1 ? 0.62 : 0.45, wFish = 0.3;
      kind = r < wWood ? 'driftwood' : r < wWood + wFish ? 'school' : 'trinket';
    }
    // Prefer a spot the player can see right now (clear of the HUD), so there
    // is always something on screen worth a tap; fall back to any free spot.
    let x = 0, z = 0, fallback = null;
    for (let tries = 0; tries < 60; tries++) {
      const a = (Math.random() - 0.5) * 3.3;
      const R = kind === 'school' ? shoreR(a) + 1.5 + Math.random() * 2.2 : shoreR(a) * (0.885 + Math.random() * 0.09);
      const cx = Math.sin(a) * R, cz = Math.cos(a) * R;
      const clearPlots = PLOTS.every(p => Math.hypot(p.x - cx, p.z - cz) > (p.type === 'jetty' ? 2.6 : 1.9));
      const clearOthers = this.pickups.every(o => Math.hypot(o.x - cx, o.z - cz) > 1.6);
      const offJetty = !(Math.abs(cx - PLOT.jetty.x) < 1.8 && cz > PLOT.jetty.z - 2);
      if (!(clearPlots && clearOthers && offJetty)) continue;
      if (!fallback) fallback = [cx, cz];
      const sp = this.project(cx, 0.3, cz);
      if (sp.x > 30 && sp.x < this.w - 30 && sp.y > 150 && sp.y < this.h - 100) { fallback = [cx, cz]; break; }
    }
    if (fallback) [x, z] = fallback;
    const grp = new THREE.Group();
    const model = makeModel(kind, { seed: this.pickupSeq, era: this.era });
    const tint = this.look.gem[kind], gift = kind === 'gift';
    const k = new Kit(1); k.gem(gift ? 0.32 : 0.24, tint, 0, 0, 0);
    const gem = k.build();
    const k2 = new Kit(1); k2.ring(gift ? 0.8 : 0.62, 0.035, tint, 0, 0.05, 0, { seg: 20 });
    const halo = k2.build();
    model.scale.setScalar(1.45);
    grp.add(model, gem, halo);
    grp.position.set(x, kind === 'school' ? SEA_Y + 0.08 : 0, z);
    grp.rotation.y = Math.random() * TAU;
    grp.scale.setScalar(0.01);
    this.scene.add(grp);
    const pk = { id: ++this.pickupSeq, kind, x, z, y: grp.position.y, grp, model, gem, halo, tint, age: 0, life: gift ? 75 : 45 + Math.random() * 20 };
    this.pickups.push(pk);
    return pk;
  }

  removePickup(pk, taken) {
    const i = this.pickups.indexOf(pk);
    if (i < 0) return;
    this.pickups.splice(i, 1);
    if (taken) this.burst(pk.x, pk.y + 0.4, pk.z, pk.tint, pk.kind === 'gift' ? 22 : 9, pk.kind === 'gift' ? 1.5 : 1);
    const s0 = pk.grp.scale.x;
    this.tween(0.22, u => pk.grp.scale.setScalar(Math.max(0.01, s0 * (1 - u))), () => { this.scene.remove(pk.grp); disposeTree(pk.grp); });
  }

  // ---------- camera ----------
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const portrait = w < h;
    const turned = this.portrait === undefined || portrait !== this.portrait;   // first layout, or the phone was turned
    this.portrait = portrait;
    if (turned) {
      Object.assign(this.cam, this.homeView());
      this.spanSet = false; this.focusTween = null; this.focusHome = null;
    }
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }

  placeCamera() {
    const c = this.cam, tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const d = Math.max(c.span / (2 * tanH * this.camera.aspect), (c.span * 0.82) / (2 * tanH));
    this.dist = d;
    this.upp = (2 * d * tanH) / this.h;       // world units per CSS pixel at the target
    const sx = (Math.random() - 0.5) * this.shake * 0.35, sy = (Math.random() - 0.5) * this.shake * 0.35;
    this.camera.position.set(
      c.tx + Math.sin(c.yaw) * Math.cos(c.pitch) * d + sx,
      0.8 + Math.sin(c.pitch) * d + sy,
      c.tz + Math.cos(c.yaw) * Math.cos(c.pitch) * d);
    this.camera.lookAt(c.tx + sx, 0.8 + sy, c.tz);
    this.scene.fog.near = d + 6; this.scene.fog.far = d + 95;
    this.sun.target.position.set(0, 0, 0);
  }

  pan(dxPx, dyPx) {
    const c = this.cam, u = this.upp;
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.tx += -rx * dxPx * u + fx * dyPx * u / Math.sin(c.pitch);
    c.tz += -rz * dxPx * u + fz * dyPx * u / Math.sin(c.pitch);
    const r = Math.hypot(c.tx, c.tz), max = 12.5;
    if (r > max) { c.tx *= max / r; c.tz *= max / r; }
    this.focusTween = null;
  }

  zoom(factor) {
    this.cam.span = clamp(this.cam.span * factor, 8, 36);
    this.spanSet = true; this.focusHome = null;
  }

  // Glide to a plot. `lift` (0..0.4) shows it that far above screen centre,
  // so an open sheet doesn't cover it.
  focus(id, lift = 0) {
    const p = PLOT[id]; if (!p) return;
    const c = this.cam;
    if (!this.focusHome && !this.framed) this.focusHome = (this.focusTween && this.focusTween.to) || { tx: c.tx, tz: c.tz, span: c.span };
    const s0 = c.span, s1 = c.span > 20 ? (this.portrait ? 16 : 20) : c.span;
    c.span = s1; this.placeCamera();           // measure the lift at the zoom we are heading for
    const off = lift * this.h * this.upp / Math.sin(c.pitch);
    c.span = s0; this.placeCamera();
    const tx = p.x - (-Math.sin(c.yaw)) * off, tz = p.z - (-Math.cos(c.yaw)) * off;
    const x0 = c.tx, z0 = c.tz;
    const tw = { t: 0, dur: 0.45, fn: u => { const e = easeOut(u); c.tx = lerp(x0, tx, e); c.tz = lerp(z0, tz, e); c.span = lerp(s0, s1, e); } };
    this.focusTween = tw;
  }

  // Glide back to where the camera was before focus() took it (unless the
  // player has since moved it themselves).
  unfocus() {
    const to = this.focusHome; this.focusHome = null;
    if (!to || this.framed) return;
    const c = this.cam, from = { tx: c.tx, tz: c.tz, span: c.span };
    this.focusTween = { t: 0, dur: 0.45, to, fn: u => { const e = easeOut(u); c.tx = lerp(from.tx, to.tx, e); c.tz = lerp(from.tz, to.tz, e); c.span = lerp(from.span, to.span, e); } };
  }

  project(x, y, z) {
    const v = this._v || (this._v = new THREE.Vector3());
    v.set(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, vis: v.z < 1 };
  }

  // Where a plot's floating pin should sit, in CSS pixels.
  pinOf(id) {
    const p = PLOT[id], P = this.plots[id];
    const h = (P && P.model && P.model.visible ? P.model.userData.height : 0.6) || 0.6;
    return this.project(p.x, Math.min(h, p.type === 'idol' ? 5.2 : 3.4) + 0.35, p.type === 'jetty' ? p.z + 0.6 : p.z);
  }

  pxPerUnit() { return 1 / this.upp; }

  // ---------- input ----------
  bindInput() {
    const el = this.canvas, ptrs = new Map();
    let moved = 0, downAt = 0, pinch = 0, start = null;
    const mid = () => { const a = [...ptrs.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { moved = 0; downAt = performance.now(); start = { x: e.clientX, y: e.clientY }; }
      if (ptrs.size === 2) { pinch = mid().d; moved = 99; }
    });
    el.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (ptrs.size === 1) {
        // A finger never holds still, so judge by how far it has strayed
        // from where it landed, not by how much it has wobbled on the way.
        const was = moved;
        if (start) moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
        if (moved > TAP_SLOP) { if (was <= TAP_SLOP && start) this.pan(e.clientX - start.x, e.clientY - start.y); else this.pan(dx, dy); }
        p.x = e.clientX; p.y = e.clientY;
      } else if (ptrs.size === 2) {
        const before = mid();
        p.x = e.clientX; p.y = e.clientY;
        const after = mid();
        this.pan(after.x - before.x, after.y - before.y);
        if (pinch > 0 && after.d > 0) this.zoom(pinch / after.d);
        pinch = after.d;
      }
    });
    const up = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size === 0 && moved <= TAP_SLOP && performance.now() - downAt < 600 && e.type === 'pointerup' && start) {
        const r = el.getBoundingClientRect();
        this.tap(start.x - r.left, start.y - r.top);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }

  tap(x, y) {
    const ppu = this.pxPerUnit();
    // things on the shore first — they are small and time-limited
    let best = null, bd = Math.max(34, ppu * 0.9);
    for (const pk of this.pickups) {
      const s = this.project(pk.x, pk.y + 0.35, pk.z), d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = pk; }
    }
    if (best) { this.hooks.onPickup && this.hooks.onPickup(best, x, y); return; }
    if (this.fighting) { this.hooks.onStrike && this.hooks.onStrike(x, y); return; }
    let hit = null; bd = 1e9;
    for (const p of PLOTS) {
      const P = this.plots[p.id]; if (!P) continue;
      const h = P.model && P.model.visible ? Math.min(P.model.userData.height || 1, 3) : 0.6;
      const s = this.project(p.x, h * 0.45, p.type === 'jetty' ? p.z + 0.6 : p.z);
      const rad = Math.max(30, ppu * (p.type === 'idol' ? 2.3 : 1.75));
      const d = Math.hypot(s.x - x, (s.y - y) * 0.85);
      if (d < rad && d < bd) { bd = d; hit = p.id; }
    }
    if (hit) this.hooks.onPlot && this.hooks.onPlot(hit, x, y);
    else this.hooks.onGround && this.hooks.onGround(x, y);
  }

  // ---------- frame ----------
  update(dt) {
    this.t += dt;
    const t = this.t;

    // tweens
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; tw.t += dt;
      const u = Math.min(1, tw.t / tw.dur); tw.fn(u);
      if (u >= 1) { this.tweens.splice(i, 1); tw.done && tw.done(); }
    }
    if (this.focusTween) {
      const tw = this.focusTween; tw.t += dt;
      const u = Math.min(1, tw.t / tw.dur); tw.fn(u);
      if (u >= 1) this.focusTween = null;
    }

    // sky
    const e = this.dayOverride ?? (this.S ? dayLight(this.S.t) : 1);     // 1 = day, 0 = night
    const D = this.look.day, N = this.look.night;
    this.night = 1 - e;
    // while the Sleeper reigns the whole bay goes the colour of old bronze
    this.reignK += ((this.boss && !this.bossFalling ? 1 : 0) - this.reignK) * Math.min(1, dt * 0.5);
    this.scene.background.set(N.bg).lerp(_col.set(D.bg), e);
    if (this.reignK > 0.002 || this.seaTinted) {
      this.scene.background.lerp(_col.set(REIGN_SKY), 0.6 * this.reignK);
      this.sea.material.color.set(this.look.sea).lerp(_col.set(REIGN_SEA), 0.75 * this.reignK);
      this.seaTinted = this.reignK > 0.002;
    }
    this.scene.fog.color.copy(this.scene.background);
    this.hemi.color.set(N.hemiSky).lerp(_col.set(D.hemiSky), e).lerp(_col.set(0x9dffc0), 0.3 * this.reignK);
    this.hemi.groundColor.set(N.hemiGnd).lerp(_col.set(D.hemiGnd), e);
    this.hemi.intensity = lerp(N.hemi, D.hemi, e);
    this.sun.color.set(N.sun).lerp(_col.set(D.sun), e);
    this.sun.intensity = lerp(N.sunI, D.sunI, e);
    GLOW.color.setScalar(lerp(N.glow, D.glow, e));
    const lvl = this.S ? this.S.idol : 1;
    this.idolLight.intensity = lerp(N.idol, D.idol, e) * (0.6 + lvl * 0.12) * (1 + Math.sin(t * 2.1) * 0.08 + this.wild * 0.6);

    // sea
    const pos = this.sea.geometry.attributes.position, base = this.seaBase, amp = this.seaAmp;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      pos.array[i * 3 + 1] = (Math.sin(x * 0.21 + t * 0.9) * 0.16 + Math.cos(z * 0.27 + t * 0.7) * 0.13 + Math.sin((x + z) * 0.11 + t * 0.4) * 0.1) * amp[i];
    }
    pos.needsUpdate = true;
    this.foam.material.opacity = this.look.foamA * (0.73 + Math.sin(t * 0.9) * 0.33);
    this.foam.scale.setScalar(1 + Math.sin(t * 0.9) * 0.008);

    // motes
    const mp = this.motes.geometry.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      let y = mp.array[i * 3 + 1] + this.moteSeed[i * 2 + 1] * dt;
      if (y > 5.5) y = 0.1;
      mp.array[i * 3 + 1] = y;
      mp.array[i * 3] += Math.sin(t * 0.6 + this.moteSeed[i * 2]) * dt * 0.12;
    }
    mp.needsUpdate = true;
    this.motes.material.opacity = 0.35 + this.night * 0.5;

    // buildings
    const ctx = { ritual: this.ritualActive };
    for (const id in this.plots) {
      const P = this.plots[id];
      if (P.model && P.model.userData.anim) P.model.userData.anim(t, ctx);
      if (P.bounce > 0) {
        P.bounce = Math.max(0, P.bounce - dt * 1.6);
        const b = P.bounce, s = 1 + Math.sin(b * Math.PI * 3) * 0.14 * b;
        P.grp.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      }
      if (P.deacon) P.deacon.rotation.z = Math.sin(t * 1.3 + P.grp.position.x) * 0.03;
    }

    // tentacles (or lotus), and the Sleeper if he is up
    for (const T of this.tentacles) T.userData.anim(t, this.wild);
    if (this.surgeT.visible) this.surgeT.userData.anim(t * 1.4, 1);
    this.bossLight.intensity = this.boss ? lerp(34, 9, e) * (this.fighting ? 1.25 : 1) * (1 + this.bossHitK * 0.5) * Math.min(1, this.reignK * 3 + (this.bossFalling ? 1 : 0)) : 0;
    if (this.boss) {
      this.bossHitK = Math.max(0, this.bossHitK - dt * 4);
      const anim = this.boss.userData.anim;
      if (anim) anim(t, { wild: this.wild + (this.fighting ? 0.7 : 0), hit: this.bossHitK });
    }
    if (this.rain > 0) {               // Call the Rain: a quick bright shower over the island
      this.rain -= dt;
      for (let n = 0, made = 0; n < this.parts.length && made < 3; n++) {
        const p = this.parts[n]; if (p.life > 0) continue;
        const a = Math.random() * TAU, R = Math.random() * 10;
        p.m.material = this.partMat(0xbfefff);
        p.m.position.set(Math.sin(a) * R, 6 + Math.random() * 2, Math.cos(a) * R); p.m.visible = true; p.m.scale.setScalar(0.7);
        p.vx = 0.4; p.vz = 0; p.vy = -7; p.life = p.max = 0.75; made++;
      }
    }

    this.updateAgents(dt, t);
    this.updatePickups(dt, t);

    // particles
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.vy -= 5.5 * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.m.rotation.x += dt * 5; p.m.rotation.y += dt * 4;
      p.m.scale.setScalar(Math.max(0.01, p.life / p.max));
    }

    this.shake = Math.max(0, this.shake - dt * 0.9);
    this.placeCamera();
    this.renderer.render(this.scene, this.camera);
  }

  updateAgents(dt, t) {
    const move = a => {
      const p = a.pts[0];
      if (!p) return true;
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), stepLen = a.speed * dt;
      a.y = lerp(a.y, p.y, Math.min(1, dt * 6));
      if (d <= stepLen) { a.x = p.x; a.z = p.z; a.pts.shift(); return a.pts.length === 0; }
      a.x += (dx / d) * stepLen; a.z += (dz / d) * stepLen;
      a.face = Math.atan2(dx, dz);
      return false;
    };
    const pose = (a, walking) => {
      const g = a.grp;
      a.phase += dt * (walking ? 11 : 2.4);
      const hop = walking ? Math.abs(Math.sin(a.phase)) * 0.11 : 0;
      g.position.set(a.x, a.y + hop, a.z);
      let d = a.face - g.rotation.y; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
      g.rotation.y += d * Math.min(1, dt * 9);
      if (walking) { g.rotation.z = Math.sin(a.phase) * 0.09; g.rotation.x = 0; g.scale.setScalar(BODY); }
      else if (a.job) { g.rotation.x = Math.max(0, Math.sin(a.phase * 2.2)) * 0.3; g.rotation.z = 0; g.scale.setScalar(BODY); }
      else { g.rotation.x = 0; g.rotation.z = Math.sin(a.phase) * 0.1; g.scale.set(BODY, BODY * (1 + Math.sin(a.phase * 2) * 0.05), BODY); }
    };
    for (const a of this.agents) {
      if (a.state === 'walk') {
        if (move(a)) {
          a.state = 'stay'; a.timer = 3 + Math.random() * 6;
          if (a.spot && a.spot.face) a.face = Math.atan2(a.spot.face.x - a.x, a.spot.face.z - a.z);
        }
        pose(a, true);
      } else {
        a.timer -= dt;
        if (a.timer <= 0) {
          // workers mostly keep to their post, with the odd trip to the idol
          const to = a.job && this.S.b[a.job].lvl > 0 && Math.random() > 0.18 ? a.job : null;
          const spot = this.spotAt(to);
          a.pts = this.route(a, spot, to);
          a.place = to; a.spot = spot; a.state = 'walk';
        }
        pose(a, false);
      }
    }
    for (let i = this.doomed.length - 1; i >= 0; i--) {
      const a = this.doomed[i];
      if (move(a)) { this.doomed.splice(i, 1); a.grp.position.set(a.x, a.y, a.z); this.takeDoomed(a); }
      else pose(a, true);
    }
  }

  updatePickups(dt, t) {
    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0) {
      if (this.pickups.length < 5) this.spawnPickup();
      this.pickupTimer = 4.5 + Math.random() * 3.5;
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      if (pk.age < 0.4) pk.grp.scale.setScalar(Math.max(0.01, easeOut(pk.age / 0.4)));
      if (pk.model.userData.anim) pk.model.userData.anim(t + pk.id);
      pk.gem.position.y = 1.25 + Math.sin(t * 3 + pk.id) * 0.14;
      pk.halo.scale.setScalar(0.75 + ((t * 0.8 + pk.id * 0.37) % 1) * 0.7);
      pk.gem.rotation.y = t * 2;
      if (pk.kind === 'school') pk.grp.position.y = SEA_Y + 0.1 + Math.sin(t * 0.9 + pk.x * 0.21) * 0.1;
      if (pk.age > pk.life) this.removePickup(pk, false);
    }
  }

  // ---------- thumbnails for the UI ----------
  async thumb(id, tier = 1, level = 1, era = this.era) {
    const key = `${era}:${id}:${tier}:${id === 'idol' ? level : 0}`;
    this.thumbs = this.thumbs || new Map();
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    const job = (async () => {
      if (!this.thumbR) {
        const R = this.thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        R.setSize(168, 168, false);
        R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
        const sc = this.thumbScene = new THREE.Scene();
        sc.add(new THREE.HemisphereLight(0xbfd6da, 0x27302e, 1.5));
        const d = new THREE.DirectionalLight(0xfff0d8, 2); d.position.set(-3, 6, 4); sc.add(d);
        this.thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      }
      const m = makeModel(id, { tier, level, seed: 3, era });
      await m.userData.ready;
      const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      const dist = r / Math.sin(THREE.MathUtils.degToRad(15)) * 1.02;
      this.thumbCam.position.set(c.x + dist * 0.5, c.y + dist * 0.5, c.z + dist * 0.72);
      this.thumbCam.lookAt(c);
      const g0 = GLOW.color.r; GLOW.color.setScalar(1.1);
      this.thumbScene.add(m);
      this.thumbR.render(this.thumbScene, this.thumbCam);
      const url = this.thumbR.domElement.toDataURL('image/png');
      this.thumbScene.remove(m); disposeTree(m);
      GLOW.color.setScalar(g0);
      return url;
    })();
    this.thumbs.set(key, job);
    return job;
  }
}

const _col = new THREE.Color();
