// ============================================================
// HOLLOWTIDE — WebAudio: synthesized sfx, surf, and a slow
// generative drone. No audio files.
// ============================================================

let ctx = null, master = null, sfxGain = null, musicGain = null;
let settings = { sfx: true, music: true };
let musicOn = false, bellTimer = null;
let era = 1;
const drones = [];
const SCALES = {
  1: [220, 233.1, 277.2, 293.7, 329.6, 349.2, 415.3, 440],      // never quite resolves
  2: [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3],      // open, major, warm
};
const DRONE = { 1: [55, 55.4, 82.4, 110], 2: [65.4, 65.7, 98, 164.8] };

// The Grove sounds like the same shore on a better day.
export function setEra(e) {
  era = e === 2 ? 2 : 1;
  if (!ctx) return;
  drones.forEach((o, i) => o.frequency.setTargetAtTime(DRONE[era][i], ctx.currentTime, 1.5));
}

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = settings.sfx ? 0.8 : 0; sfxGain.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = settings.music ? 0.5 : 0; musicGain.connect(master);
    return true;
  } catch (e) { return false; }
}

export function applySettings(s) {
  settings = { sfx: s.sfx !== false, music: s.music !== false };
  if (!ctx) return;
  sfxGain.gain.setTargetAtTime(settings.sfx ? 0.8 : 0, ctx.currentTime, 0.05);
  musicGain.gain.setTargetAtTime(settings.music ? 0.5 : 0, ctx.currentTime, 0.3);
}

export function unlock() {
  if (!ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  startMusic();
}

function tone({ f = 440, dur = 0.15, type = 'sine', vol = 0.4, slide = 0, delay = 0, dest = null, attack = 0.01 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g); g.connect(dest || sfxGain);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.2, vol = 0.3, f = 800, q = 1, slide = 0, delay = 0, dest = null, type = 'bandpass' }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay, len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t0); flt.Q.value = q;
  if (slide) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(flt); flt.connect(g); g.connect(dest || sfxGain);
  src.start(t0);
}

const SFX = {
  tap:     () => tone({ f: 520, dur: 0.06, type: 'triangle', vol: 0.16 }),
  open:    () => { tone({ f: 300, dur: 0.09, type: 'triangle', vol: 0.14 }); tone({ f: 450, dur: 0.1, type: 'triangle', vol: 0.1, delay: 0.04 }); },
  deny:    () => { tone({ f: 150, dur: 0.16, type: 'sawtooth', vol: 0.13, slide: -50 }); },
  pickup:  () => { tone({ f: 660, dur: 0.09, type: 'triangle', vol: 0.2 }); tone({ f: 990, dur: 0.14, type: 'sine', vol: 0.16, delay: 0.05 }); },
  splash:  () => { noise({ dur: 0.35, vol: 0.3, f: 1400, slide: -1000, q: 0.7 }); tone({ f: 500, dur: 0.12, vol: 0.12, slide: 300, delay: 0.03 }); },
  collect: () => { [0, 0.05, 0.1].forEach((d, i) => tone({ f: 700 + i * 180, dur: 0.1, type: 'triangle', vol: 0.15, delay: d })); },
  coin:    () => { tone({ f: 1250, dur: 0.07, type: 'square', vol: 0.07 }); tone({ f: 1660, dur: 0.16, type: 'square', vol: 0.07, delay: 0.06 }); },
  build:   () => { [0, 0.11, 0.22].forEach(d => { noise({ dur: 0.07, vol: 0.34, f: 1700, q: 2, delay: d }); tone({ f: 180, dur: 0.08, type: 'square', vol: 0.12, delay: d }); }); tone({ f: 392, dur: 0.3, type: 'triangle', vol: 0.18, delay: 0.3 }); tone({ f: 587, dur: 0.4, type: 'triangle', vol: 0.16, delay: 0.38 }); },
  recruit: () => { [0, 0.5].forEach(d => { tone({ f: 330, dur: 1.4, type: 'sine', vol: 0.26, delay: d }); tone({ f: 662, dur: 1.0, type: 'sine', vol: 0.1, delay: d }); tone({ f: 893, dur: 0.6, type: 'sine', vol: 0.05, delay: d }); }); },
  assign:  () => tone({ f: 380, dur: 0.08, type: 'triangle', vol: 0.16, slide: 120 }),
  claim:   () => { [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: 0.22, type: 'triangle', vol: 0.16, delay: i * 0.07 })); },
  deacon:  () => { [196, 247, 294].forEach((f, i) => tone({ f, dur: 0.7, type: 'sawtooth', vol: 0.07, delay: i * 0.1 })); tone({ f: 1250, dur: 0.2, type: 'square', vol: 0.05, delay: 0.3 }); },
  ritual:  () => { [110, 164.8, 220].forEach(f => tone({ f, dur: 2.2, type: 'sawtooth', vol: 0.09, attack: 0.5 })); tone({ f: 880, dur: 1.6, vol: 0.07, slide: -400, delay: 0.3 }); },
  idol:    () => { tone({ f: 55, dur: 2.6, type: 'sawtooth', vol: 0.3, attack: 0.3 }); tone({ f: 82.4, dur: 2.6, type: 'sawtooth', vol: 0.16, attack: 0.5 }); noise({ dur: 2.2, vol: 0.25, f: 200, slide: 900, q: 0.6 }); [440, 554, 659, 880].forEach((f, i) => tone({ f, dur: 1.4, type: 'sine', vol: 0.11, delay: 0.5 + i * 0.16 })); },
  offer:   () => { tone({ f: 70, dur: 2.4, type: 'sawtooth', vol: 0.28, attack: 0.4, slide: -30 }); noise({ dur: 0.8, vol: 0.4, f: 900, slide: -700, q: 0.6, delay: 1.5 }); tone({ f: 300, dur: 0.5, vol: 0.1, slide: -220, delay: 1.3 }); },
  strike:  () => { noise({ dur: 0.09, vol: 0.3, f: 500, q: 0.8, slide: -300 }); tone({ f: 120, dur: 0.12, type: 'square', vol: 0.14, slide: -50 }); },
  slam:    () => { tone({ f: 60, dur: 0.9, type: 'sawtooth', vol: 0.32, slide: -25 }); noise({ dur: 0.6, vol: 0.4, f: 300, slide: -200, q: 0.5 }); },
  gift:    () => { [659, 880, 1109, 1319, 1760].forEach((f, i) => tone({ f, dur: 0.5, type: 'sine', vol: 0.12, delay: i * 0.08 })); },
  bloom:   () => { [392, 494, 587, 784, 988].forEach((f, i) => tone({ f, dur: 1.6, type: 'triangle', vol: 0.12, delay: i * 0.14, attack: 0.05 })); },
  whisper: () => { noise({ dur: 1.1, vol: 0.07, f: 2600, q: 5, slide: -1200 }); noise({ dur: 0.8, vol: 0.05, f: 3200, q: 7, slide: 800, delay: 0.4 }); },
};

export function play(name) {
  if (!ctx || !settings.sfx) return;
  const f = SFX[name]; if (f) f();
}

// ---------- ambience ----------
function startMusic() {
  if (musicOn || !ctx) return;
  musicOn = true;
  // surf: looped noise through a slow-breathing lowpass
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = b; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 700;
  const g = ctx.createGain(); g.gain.value = 0.5;
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = 0.11; lg.gain.value = 0.32; lfo.connect(lg); lg.connect(g.gain);
  src.connect(flt); flt.connect(g); g.connect(musicGain); src.start(); lfo.start();
  // drone: two detuned low voices and a fifth, barely moving
  for (const [f, v, det] of [[55, 0.16, 0], [55.4, 0.12, 0], [82.4, 0.07, 3], [110, 0.03, -4]]) {
    const o = ctx.createOscillator(), og = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
    lp.type = 'lowpass'; lp.frequency.value = 260; og.gain.value = v;
    o.connect(lp); lp.connect(og); og.connect(musicGain); o.start();
    drones.push(o);
  }
  setEra(era);
  // far-off bell, in a mode that never quite resolves
  const bell = () => {
    if (settings.music && ctx.state === 'running') {
      const scale = SCALES[era];
      const f = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.3 ? 2 : 1);
      tone({ f, dur: 3.5, vol: 0.07, dest: musicGain, attack: 0.02 });
      tone({ f: f * 2.01, dur: 2.2, vol: 0.025, dest: musicGain });
      if (Math.random() < 0.4) tone({ f: f * 1.5, dur: 3, vol: 0.04, dest: musicGain, delay: 0.9 + Math.random() });
    }
    bellTimer = setTimeout(bell, 2600 + Math.random() * 5200);
  };
  bellTimer = setTimeout(bell, 1500);
}
