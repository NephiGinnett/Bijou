// ============================================================
// HOLLOWTIDE — the 3D village: island, sea, buildings on their
// plots, cultists walking their rounds, things washed ashore,
// camera + touch input, and effects. Reads game state, never
// writes it — taps are reported through hooks.
// ============================================================

import * as THREE from 'three';
import { PLOTS, PLOT, TYPES, tierOf, PRODUCERS, DEACONS } from './data.js';
import { plotStatus } from './state.js';
import { C, GLOW, Kit, makeModel, makeTentacle, makeScenery, rng, disposeTree } from './models.js';

const IDOL_X = PLOT.idol.x, IDOL_Z = PLOT.idol.z;
const RING = 3.0;                 // the worn path around the idol
const SEA_Y = -0.32;
const TAU = Math.PI * 2;
const BODY = 1.4;                 // cultists are drawn a little larger than life so they read on a phone
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);

// Shoreline radius at a bearing (0 = due south, toward the open sea).
export const shoreR = a => 11.2 + 0.9 * Math.sin(2 * a + 0.6) + 0.5 * Math.sin(3 * a + 2.1) + 0.3 * Math.sin(7 * a);

const SKY = {
  day:   { bg: 0x2f4d55, hemiSky: 0xa9c4c8, hemiGnd: 0x2b3431, hemi: 1.25, sun: 0xffe9cc, sunI: 1.7, glow: 0.95, idol: 10 },
  night: { bg: 0x0a1322, hemiSky: 0x4a60a0, hemiGnd: 0x10171f, hemi: 1.0, sun: 0x9bb2ff, sunI: 0.8, glow: 1.35, idol: 34 },
};
const DAY_LENGTH = 420;

const PICKUP_GEM = { driftwood: C.glow, school: 0x8fe6ff, trinket: C.gold };

export class World {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.t = 0;
    this.dayT = 0;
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
    this.idolLight = new THREE.PointLight(C.glow, 12, 16, 1.5);
    this.idolLight.position.set(IDOL_X, 3.2, IDOL_Z + 0.8);
    this.scene.add(this.idolLight);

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
  buildIsland() {
    const SEG = 64;
    const rings = [
      { f: 0.0, y: 0.0, c: C.turf }, { f: 0.3, y: 0.0, c: C.turf }, { f: 0.55, y: 0.0, c: C.turfL },
      { f: 0.74, y: 0.0, c: C.turf }, { f: 0.85, y: 0.0, c: C.dirt }, { f: 0.92, y: -0.05, c: C.sand },
      { f: 1.0, y: -0.26, c: C.sand }, { f: 1.1, y: -0.6, c: C.sandWet }, { f: 1.32, y: -1.6, c: 0x1a2c30 },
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
    this.scene.add(ground);

    // worn paths: a ring round the idol and a spoke to every plot
    const k = new Kit(6); k.jit = 0.12;
    k.ring(RING, 0.38, C.dirt, IDOL_X, 0.012, IDOL_Z, { glow: false, seg: 28, s: [1, 1, 0.03] });
    for (const p of PLOTS) {
      if (p.type === 'idol') continue;
      const dx = p.x - IDOL_X, dz = p.z - IDOL_Z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
      const len = d - RING - 1.3;
      const steps = Math.max(2, Math.round(len / 0.7));
      for (let i = 0; i < steps; i++) {
        const u = RING + 0.2 + (i + 0.5) * (len / steps), w = 0.5 + k.r() * 0.2;
        k.box(w, 0.02, len / steps * 0.8, C.dirt, IDOL_X + Math.sin(a) * u + (k.r() - 0.5) * 0.12, 0.004, IDOL_Z + Math.cos(a) * u + (k.r() - 0.5) * 0.12, { ry: a + (k.r() - 0.5) * 0.3 });
      }
    }
    const paths = k.build();
    paths.children.forEach(m => { m.castShadow = false; });
    this.scene.add(paths);
  }

  buildSea() {
    const g = new THREE.PlaneGeometry(260, 260, 64, 64);
    g.rotateX(-Math.PI / 2);
    this.seaBase = g.attributes.position.array.slice();
    this.sea = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: C.sea, flatShading: true, roughness: 0.42, metalness: 0.15 }));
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
    this.foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: C.foam, transparent: true, opacity: 0.3, depthWrite: false }));
    this.foam.position.y = SEA_Y + 0.07;
    this.scene.add(this.foam);
  }

  buildScenery() {
    const q = rng(77), add = (kind, x, z, ry = 0, s = 1, y = 0) => {
      const m = makeScenery(kind, Math.floor(q() * 1000));
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s);
      this.scene.add(m); return m;
    };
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
      const kind = placed < 8 ? 'rocks' : placed < 13 ? 'tree' : 'tuft';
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
      color: C.glow, size: 0.14, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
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
    this.shock = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: C.glow, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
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

  burst(x, y, z, color = C.glow, n = 10, power = 1) {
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
    this.first = false;
  }

  syncPlot(S, p) {
    const st = S.b[p.id], status = plotStatus(S, p.id);
    const built = status === 'built';
    const tier = built ? tierOf(st.lvl) : 1;
    const key = p.type === 'idol' ? `idol:${S.idol}` : built ? `b:${tier}` : `site:${status}`;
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
      P.model = makeModel(id, { tier, level: p.type === 'idol' ? S.idol : st.lvl, seed: PLOTS.indexOf(p) });
      if (!built) P.model.visible = status !== 'locked';
      P.grp.add(P.model);
      P.key = key;
    }
    if (!this.first && st.lvl > P.lvl) {
      P.bounce = 1;
      this.burst(p.x, 1.2, p.z, p.type === 'idol' ? C.glow : C.candle, p.type === 'idol' ? 26 : 14, p.type === 'idol' ? 1.6 : 1);
    }
    P.lvl = st.lvl;
    // the deacon stands watch by the door
    const want = !!DEACONS[p.id] && st.deacon > 0 && built;
    if (want && !P.deacon) {
      P.deacon = makeModel('deacon', { seed: PLOTS.indexOf(p) });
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
    const grp = makeModel('cultist', { seed });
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
  sacrifice() {
    const a = this.agents.find(x => x.job === null) || this.agents[this.agents.length - 1];
    if (!a) return;
    this.agents.splice(this.agents.indexOf(a), 1);
    const jb = this.S.b.jetty.lvl > 0, jp = PLOT.jetty;
    const tip = jb ? { x: jp.x, y: 0.41, z: jp.z + (tierOf(this.S.b.jetty.lvl) >= 2 ? 3.6 : 2.5) } : { x: 1.5, y: -0.2, z: shoreR(0.13) + 0.3 };
    const spot = { ...tip, front: jb ? this.frontOf(jp) : { x: tip.x, z: tip.z - 2 } };
    a.pts = this.route(a, spot, '@deep'); a.state = 'walk'; a.speed = 2.3; a.tip = tip;
    this.doomed.push(a);
  }

  syncTentacles(S) {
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
    for (let i = 0; i < 6; i++) { const a = -1 + i * 0.4; this.burst(Math.sin(a) * shoreR(a), 0.1, Math.cos(a) * shoreR(a), C.foam, 5, 0.8); }
  }

  takeDoomed(a) {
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
    const model = makeModel(kind, { seed: this.pickupSeq });
    const k = new Kit(1); k.gem(0.24, PICKUP_GEM[kind], 0, 0, 0);
    const gem = k.build();
    const k2 = new Kit(1); k2.ring(0.62, 0.035, PICKUP_GEM[kind], 0, 0.05, 0, { seg: 20 });
    const halo = k2.build();
    model.scale.setScalar(1.45);
    grp.add(model, gem, halo);
    grp.position.set(x, kind === 'school' ? SEA_Y + 0.08 : 0, z);
    grp.rotation.y = Math.random() * TAU;
    grp.scale.setScalar(0.01);
    this.scene.add(grp);
    const pk = { id: ++this.pickupSeq, kind, x, z, y: grp.position.y, grp, model, gem, halo, age: 0, life: 45 + Math.random() * 20 };
    this.pickups.push(pk);
    return pk;
  }

  removePickup(pk, taken) {
    const i = this.pickups.indexOf(pk);
    if (i < 0) return;
    this.pickups.splice(i, 1);
    if (taken) this.burst(pk.x, pk.y + 0.4, pk.z, PICKUP_GEM[pk.kind], 9);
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
    if (!this.spanSet || portrait !== this.portrait) {      // first layout, or the phone was turned
      this.cam.span = portrait ? 20.5 : 27;
      this.cam.tx = 0; this.cam.tz = portrait ? 1.4 : 2.2;
      this.spanSet = false; this.focusTween = null;
    }
    this.portrait = portrait;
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
    this.spanSet = true;
  }

  // Glide to a plot. `lift` (0..0.4) shows it that far above screen centre,
  // so an open sheet doesn't cover it.
  focus(id, lift = 0) {
    const p = PLOT[id]; if (!p) return;
    const c = this.cam;
    if (c.span > 20) { c.span = this.portrait ? 16 : 20; this.placeCamera(); }
    const off = lift * this.h * this.upp / Math.sin(c.pitch);
    const tx = p.x - (-Math.sin(c.yaw)) * off, tz = p.z - (-Math.cos(c.yaw)) * off;
    const x0 = c.tx, z0 = c.tz;
    const tw = { t: 0, dur: 0.45, fn: u => { const e = easeOut(u); c.tx = lerp(x0, tx, e); c.tz = lerp(z0, tz, e); } };
    this.focusTween = tw;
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
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 9) this.pan(dx, dy);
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
      if (ptrs.size === 0 && moved <= 9 && performance.now() - downAt < 600 && e.type === 'pointerup' && start) {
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
    this.t += dt; this.dayT += dt;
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
    const k = clamp(0.5 + 0.8 * Math.cos((this.dayT / DAY_LENGTH) * TAU), 0, 1);   // 1 = day, 0 = night
    const e = k * k * (3 - 2 * k), D = SKY.day, N = SKY.night;
    this.night = 1 - e;
    this.scene.background.set(N.bg).lerp(_col.set(D.bg), e);
    this.scene.fog.color.copy(this.scene.background);
    this.hemi.color.set(N.hemiSky).lerp(_col.set(D.hemiSky), e);
    this.hemi.groundColor.set(N.hemiGnd).lerp(_col.set(D.hemiGnd), e);
    this.hemi.intensity = lerp(N.hemi, D.hemi, e);
    this.sun.color.set(N.sun).lerp(_col.set(D.sun), e);
    this.sun.intensity = lerp(N.sunI, D.sunI, e);
    GLOW.color.setScalar(lerp(N.glow, D.glow, e));
    const lvl = this.S ? this.S.idol : 1;
    this.idolLight.intensity = lerp(N.idol, D.idol, e) * (0.6 + lvl * 0.12) * (1 + Math.sin(t * 2.1) * 0.08 + this.wild * 0.6);

    // sea
    const pos = this.sea.geometry.attributes.position, base = this.seaBase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      pos.array[i * 3 + 1] = Math.sin(x * 0.21 + t * 0.9) * 0.16 + Math.cos(z * 0.27 + t * 0.7) * 0.13 + Math.sin((x + z) * 0.11 + t * 0.4) * 0.1;
    }
    pos.needsUpdate = true;
    this.foam.material.opacity = 0.22 + Math.sin(t * 0.9) * 0.1;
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

    // tentacles
    for (const T of this.tentacles) T.userData.anim(t, this.wild);
    if (this.surgeT.visible) this.surgeT.userData.anim(t * 1.4, 1);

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
  async thumb(id, tier = 1, level = 1) {
    const key = `${id}:${tier}:${id === 'idol' ? level : 0}`;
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
      const m = makeModel(id, { tier, level, seed: 3 });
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
