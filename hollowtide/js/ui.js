// ============================================================
// HOLLOWTIDE — screens and flow: HUD, quest strip, floating
// pins over buildings, bottom sheets, modals, the main loop.
// ============================================================

import * as G from './state.js';
import {
  RES, RES_INFO, TYPES, PLOTS, PLOT, PRODUCERS, IDOL, IDOL_TITLES, MAX_IDOL, DEACONS, DEACON_MAX, RITUALS,
  WHISPERS, FAVOR_BONUS, MARK_BONUS, tierOf, plotUnlock, plotName, housingOf, slotsOf, cookFactor, levelMult,
  deaconMult, deaconCost, levelCost,
} from './data.js';
import { World } from './world.js';
import * as audio from './audio.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const SPEED = Math.max(1, Math.min(500, Number(params.get('speed')) || 1));

let S, world;
let sheet = null;            // { kind, id }
let sheetHtml = '', pressing = false;
let saveTimer = 0, hudTimer = 0, whisperTimer = 70 + Math.random() * 50;
const thumbURL = {};
const pins = {};

// ---------- formatting ----------
export function fmt(n) {
  if (!Number.isFinite(n)) return '0';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return String(Math.floor(n + 1e-9));
  const units = ['K', 'M', 'B', 'T', 'Qa'];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) { n /= 1000; u++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : String(Math.floor(n))) + units[u];
}
const fmtRate = r => {
  const a = Math.abs(r), s = r < 0 ? '−' : '+';
  if (a < 0.005) return '';
  return s + (a < 10 ? a.toFixed(2) : a < 100 ? a.toFixed(1) : fmt(a)) + '/s';
};
const fmtTime = s => {
  s = Math.ceil(s);
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return `${s}s`;
};
const pct = v => `${Math.round(v * 100)}%`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- icons (inline svg, no assets) ----------
const SVG = (body, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const ICONS = {
  fish: SVG('<path d="M2 12c3-5 9-6 14-2l5-4v12l-5-4c-5 4-11 3-14-2z" fill="#7fd4e8"/><circle cx="7.5" cy="11" r="1.4" fill="#0c1a1f"/><circle cx="10.6" cy="10.2" r="0.8" fill="#0c1a1f"/>'),
  wood: SVG('<rect x="2" y="13" width="20" height="5.5" rx="2.7" fill="#a08f6c"/><rect x="4" y="6" width="17" height="5.5" rx="2.7" fill="#c9b48a" transform="rotate(-9 12 9)"/><circle cx="19.4" cy="15.8" r="1.5" fill="#6d5f44"/>'),
  stone: SVG('<path d="M4 17l2-8 6-5 7 4 2 8-5 4H8z" fill="#8894a6"/><path d="M6 9l6 3 7-4M12 12l-4 8" stroke="#5b6676" stroke-width="1.3" fill="none"/>'),
  coin: SVG('<circle cx="12" cy="12" r="9" fill="#f0c260"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="#a87a22" stroke-width="1.4"/><path d="M7.5 12c2-3 7-3 9 0-2 3-7 3-9 0z" fill="#a87a22"/><circle cx="12" cy="12" r="1.3" fill="#f0c260"/>'),
  devotion: SVG('<path d="M1.5 12C5 5.5 19 5.5 22.5 12 19 18.5 5 18.5 1.5 12z" fill="#7dffb0"/><circle cx="12" cy="12" r="4.2" fill="#0d2a20"/><path d="M12 8.2v7.6" stroke="#7dffb0" stroke-width="1.8" stroke-linecap="round"/>'),
  pop: SVG('<path d="M12 2c4.5 0 7 3.6 7 8 0 2-.6 3.2-1.2 4.2L20 22H4l2.2-7.8C5.600 13.2 5 12 5 10c0-4.400 2.500-8 7-8z" fill="#8a6cc8"/><path d="M8.300 10.500c0-2.300 1.600-4 3.700-4s3.700 1.700 3.700 4-1.600 4.300-3.700 4.300-3.700-2-3.700-4.300z" fill="#0c0c14"/><circle cx="10.500" cy="10.600" r=".9" fill="#7dffb0"/><circle cx="13.500" cy="10.600" r=".9" fill="#7dffb0"/>'),
  hammer: SVG('<path d="M13 3l8 5-2.200 3.400-3-1.900L8 20.500a2 2 0 0 1-3.300-2.200L12.400 7.600l-1.700-1.100z" fill="currentColor"/>'),
  up: SVG('<path d="M12 3l8 9h-5v9H9v-9H4z" fill="currentColor"/>'),
  lock: SVG('<rect x="5" y="10.500" width="14" height="10.500" rx="2" fill="currentColor"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.200"/>'),
  flock: SVG('<circle cx="8" cy="8" r="3.400" fill="currentColor"/><path d="M1.500 21c0-4.400 2.800-7 6.500-7s6.500 2.600 6.500 7z" fill="currentColor"/><circle cx="17" cy="9" r="2.700" fill="currentColor" opacity=".7"/><path d="M14.500 14.300c.8-.4 1.600-.6 2.500-.6 3 0 5.500 2.200 5.500 6.300h-6.300" fill="currentColor" opacity=".7"/>'),
  village: SVG('<path d="M2 12l6-6 6 6v9H2z" fill="currentColor"/><path d="M13 9l4-4 5 5v11h-7v-9z" fill="currentColor" opacity=".7"/>'),
  ritual: SVG('<circle cx="12" cy="12" r="9.200" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M12 3.500l7.400 12.800H4.600z" fill="none" stroke="currentColor" stroke-width="1.600"/><circle cx="12" cy="12.600" r="2" fill="currentColor"/>'),
  menu: SVG('<path d="M4 6.500h16M4 12h16M4 17.500h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>'),
  close: SVG('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>'),
  scroll: SVG('<path d="M6 3h11a3 3 0 0 1 3 3v2h-3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2h3z" fill="currentColor"/><path d="M9 8h5M9 12h5" stroke="#10181a" stroke-width="1.600" stroke-linecap="round"/>'),
  moon: SVG('<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z" fill="currentColor"/>'),
};
const ic = n => ICONS[n] || '';

const costChips = (cost, cls = '') => Object.entries(cost)
  .map(([r, v]) => `<span class="chip ${S.res[r] >= v ? '' : 'lack'} ${cls}">${ic(r)}${fmt(v)}</span>`).join('');
const rewardChips = bundle => Object.entries(bundle).map(([r, v]) => `<span class="chip gain">${ic(r)}+${fmt(v)}</span>`).join('');

// ---------- small feedback ----------
function toast(msg, cls = '') {
  const box = $('#toasts'), el = document.createElement('div');
  el.className = 'toast ' + cls; el.innerHTML = msg;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, cls === 'whisper' ? 4200 : 2400);
}

function floatText(x, y, html, cls = '') {
  const el = document.createElement('div');
  el.className = 'float ' + cls; el.innerHTML = html;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  $('#floats').appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

function banner(title, sub = '') {
  const el = $('#banner');
  el.innerHTML = `<div class="banner-in"><div class="banner-title">${title}</div>${sub ? `<div class="banner-sub">${sub}</div>` : ''}</div>`;
  el.className = 'show';
  clearTimeout(banner.t);
  banner.t = setTimeout(() => { el.className = ''; }, 3600);
}

function modal(html, { dismiss = true } = {}) {
  const el = $('#modal');
  el.innerHTML = `<div class="modal-card">${html}</div>`;
  el.className = 'show';
  el.dataset.dismiss = dismiss ? '1' : '';
}
function closeModal() { const el = $('#modal'); el.className = ''; el.innerHTML = ''; }

// ---------- thumbnails ----------
function thumb(id, tier = 1, level = 1) {
  const key = `${id}:${tier}:${id === 'idol' ? level : 0}`;
  if (thumbURL[key]) return `<img class="thumb" src="${thumbURL[key]}" alt="">`;
  if (thumbURL[key] === undefined) {
    thumbURL[key] = null;
    world.thumb(id, tier, level).then(url => { thumbURL[key] = url; refreshSheet(true); }).catch(() => {});
  }
  return `<div class="thumb ph"></div>`;
}
const plotThumb = id => {
  const p = PLOT[id], st = S.b[id];
  if (p.type === 'idol') return thumb('idol', tierOf(S.idol), S.idol);
  return thumb(p.type, tierOf(Math.max(1, st.lvl)), st.lvl);
};

// ---------- after anything changes ----------
function changed() {
  world.sync(S);
  refreshHud();
  refreshSheet(true);
  refreshPins();
  saveTimer = Math.min(saveTimer, 1.5);
}

function fail(res) {
  if (res && res.why) toast(esc(res.why), 'bad');
  audio.play('deny');
}

// ---------- HUD ----------
function buildHud() {
  $('#topbar').innerHTML = RES.map(r => `
    <div class="res" data-res="${r}" title="${RES_INFO[r].name}">
      ${ic(r)}<div class="res-n"><b data-amt="${r}">0</b><i data-rate="${r}"></i></div>
    </div>`).join('');
  $('#nav').innerHTML = `
    <button data-act="nav" data-id="village">${ic('village')}<span>Village</span></button>
    <button data-act="nav" data-id="flock">${ic('flock')}<span>Flock</span><em id="badge-flock"></em></button>
    <button data-act="nav" data-id="rituals">${ic('ritual')}<span>Rituals</span><em id="badge-rituals"></em></button>
    <button data-act="nav" data-id="menu">${ic('menu')}<span>Menu</span></button>`;
}

let lastQuestHtml = '', lastPills = '';
function refreshHud() {
  const c = G.calc(S);
  for (const r of RES) {
    const amt = $(`[data-amt="${r}"]`), rate = $(`[data-rate="${r}"]`);
    const a = fmt(S.res[r]);
    if (amt.textContent !== a) amt.textContent = a;
    // what the village makes per second, collected or not (supper already taken out)
    const net = c.gross[r] - (r === 'fish' ? c.eat : 0), rt = fmtRate(net);
    if (rate.textContent !== rt) { rate.textContent = rt; rate.className = net < 0 ? 'neg' : ''; }
  }
  // quest strip
  const q = G.currentQuest(S), done = q.done(S);
  let prog = '';
  if (q.prog && !done) { const [a, b] = q.prog(S); prog = ` <span class="q-prog">${fmt(Math.min(a, b))}/${fmt(b)}</span>`; }
  const qh = `
    <div class="q-ic">${ic('scroll')}</div>
    <div class="q-body"><div class="q-text">${esc(q.text)}${prog}</div>
      ${done ? `<div class="q-rew">${rewardChips(q.reward)}</div>` : q.hint ? `<div class="q-hint">${esc(q.hint)}</div>` : ''}</div>
    ${done ? `<button class="btn claim" data-act="claim">Claim</button>` : q.focus ? `<button class="btn ghost" data-act="go">Go</button>` : ''}`;
  if (qh !== lastQuestHtml && !pressing) { $('#quest').innerHTML = qh; lastQuestHtml = qh; }
  $('#quest').classList.toggle('done', done);
  // pills: buffs, hunger, bonuses
  const pills = [];
  if (S.starving) pills.push(`<span class="pill bad">${ic('fish')}Starving — yields −60%</span>`);
  else if (c.gross.fish < c.eat && S.res.fish + S.b.jetty.store < c.eat * 120) pills.push(`<span class="pill warn">${ic('fish')}Supper is running short</span>`);
  for (const id of ['plenty', 'sermon']) {
    const left = G.buffLeft(S, id);
    if (left > 0) pills.push(`<span class="pill buff">${ic(RITUALS[id].icon)}${RITUALS[id].name} ${fmtTime(left)}</span>`);
  }
  if (c.mult > 1.001) pills.push(`<span class="pill">${ic('devotion')}Yields ×${c.mult.toFixed(2)}</span>`);
  if (c.idle > 0 && PRODUCERS.some(id => S.b[id].lvl > 0 && S.b[id].workers < slotsOf(S.b[id].lvl))) pills.push(`<span class="pill warn" data-act="nav" data-id="flock">${ic('pop')}${c.idle} idle</span>`);
  const ph = pills.join('');
  if (ph !== lastPills && !pressing) { $('#pills').innerHTML = ph; lastPills = ph; }
  // nav badges
  const bf = $('#badge-flock');
  const canRecruit = S.pop < c.popCap && G.canAfford(S, G.recruitCost(S));
  bf.textContent = `${S.pop}/${c.popCap}`;
  bf.className = canRecruit ? 'hot' : '';
  const br = $('#badge-rituals');
  const ready = S.b.circle.lvl > 0 && Object.keys(RITUALS).some(id => G.ritualReadyIn(S, id) <= 0 && G.canAfford(S, G.ritualCost(S, id)) && (id !== 'offer' || S.pop > 2));
  br.textContent = ready ? '!' : '';
  br.className = ready ? 'hot dot' : 'dot';
}

// ---------- pins floating over the plots ----------
// Each pin keeps its elements for good and only has text/classes updated,
// so a finger already on a bubble never has it swapped out from under it.
function buildPins() {
  const box = $('#pins');
  for (const p of PLOTS) {
    const el = document.createElement('div'), out = TYPES[p.type].out;
    el.className = 'pin'; el.dataset.plot = p.id;
    el.innerHTML = `<button class="bubble" data-act="collect" data-id="${p.id}" hidden>${out ? ic(out) : ''}<b></b></button><div class="tag" hidden></div>`;
    box.appendChild(el);
    pins[p.id] = { el, bubble: el.firstChild, num: el.querySelector('b'), tag: el.lastChild, sig: '' };
  }
}

function refreshPins() {
  const c = G.calc(S);
  for (const p of PLOTS) {
    const pin = pins[p.id], st = S.b[p.id], status = G.plotStatus(S, p.id), T = TYPES[p.type];
    let cls = '', html = '', bubble = false;
    if (status === 'locked') {
      if (plotUnlock(p.id) === S.idol + 1) { cls = 'lock'; html = `${ic('lock')}Idol ${plotUnlock(p.id)}`; }
    } else if (status === 'open') {
      cls = 'build' + (G.canAfford(S, G.upgradeCost(S, p.id)) ? ' can' : '');
      html = `${ic('hammer')}${esc(T.name)}`;
    } else {
      const up = G.canUpgrade(S, p.id).ok, cb = c.b[p.id];
      cls = 'lvl' + (up ? ' can' : '');
      html = `${up ? ic('up') : ''}${p.type === 'idol' ? 'Idol ' : 'Lv '}${st.lvl}`;
      if (T.out && !st.deacon && st.store >= Math.max(3, cb.cap * 0.06)) {
        bubble = true;
        const n = fmt(st.store);
        if (pin.num.textContent !== n) pin.num.textContent = n;
        pin.bubble.classList.toggle('full', st.store >= cb.cap - 0.5);
      }
    }
    if (pin.bubble.hidden === bubble) pin.bubble.hidden = !bubble;
    const sig = cls + '|' + html;
    if (sig !== pin.sig) {
      pin.sig = sig;
      pin.tag.className = 'tag ' + cls; pin.tag.innerHTML = html; pin.tag.hidden = !html;
    }
  }
}

function placePins() {
  const far = world.cam.span > 27;
  for (const p of PLOTS) {
    const s = world.pinOf(p.id), el = pins[p.id].el;
    const x = Math.max(58, Math.min(world.w - 58, s.x));
    el.style.transform = `translate(${x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
    el.classList.toggle('far', far);
  }
}

// ---------- sheets ----------
function openSheet(kind, id = null) {
  sheet = { kind, id };
  sheetHtml = '';
  $('#sheet').className = 'open';
  refreshSheet(true);
  $('#sheet-body').scrollTop = 0;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.id === kind));
  audio.play('open');
}
function closeSheet() {
  sheet = null;
  $('#sheet').className = '';
  document.querySelectorAll('#nav button').forEach(b => b.classList.remove('on'));
}

function refreshSheet(force = false) {
  if (!sheet) return;
  if (pressing && !force) return;
  const html = SHEETS[sheet.kind](sheet.id);
  if (html === sheetHtml) return;
  sheetHtml = html;
  $('#sheet-body').innerHTML = html;
}

const head = (thumbHtml, title, sub) => `
  <div class="sh-head">${thumbHtml}
    <div class="sh-title"><h2>${title}</h2><div class="sh-sub">${sub}</div></div>
    <button class="x" data-act="close" aria-label="Close">${ic('close')}</button>
  </div>`;

function stepper(id) {
  const st = S.b[id], slots = slotsOf(st.lvl), c = G.calc(S);
  return `<div class="stepper">
    <button class="sq" data-act="assign" data-id="${id}" data-d="-1" ${st.workers <= 0 ? 'disabled' : ''}>−</button>
    <div class="st-n">${ic('pop')}<b>${st.workers}</b>/${slots}</div>
    <button class="sq" data-act="assign" data-id="${id}" data-d="1" ${st.workers >= slots || c.idle <= 0 ? 'disabled' : ''}>+</button>
  </div>`;
}

function upgradeBlock(id, gainsText) {
  const st = S.b[id], chk = G.canUpgrade(S, id);
  if (chk.capped) {
    if (S.idol >= MAX_IDOL) return `<div class="note">As deep as it goes.</div>`;
    return `<button class="btn wide" disabled>${ic('lock')} Level ${st.lvl + 1} needs Idol ${S.idol + 1}</button>`;
  }
  const cost = G.upgradeCost(S, id);
  return `<button class="btn wide primary" data-act="upgrade" data-id="${id}" ${chk.ok ? '' : 'data-soft="1"'}>
      <span class="b-main">${st.lvl ? `Upgrade to level ${st.lvl + 1}` : 'Build'}</span>
      <span class="b-cost">${costChips(cost)}</span>
    </button>${gainsText ? `<div class="note">${gainsText}</div>` : ''}`;
}

function deaconBlock(id) {
  const D = DEACONS[id], st = S.b[id];
  if (!D) return '';
  if (S.idol < 2) return `<div class="card dim"><div class="card-b"><b>Deacon</b><div class="muted">Overseers answer the call at Idol level 2.</div></div></div>`;
  if (st.lvl <= 0) return '';
  const lvl = st.deacon, cost = lvl < DEACON_MAX ? deaconCost(id, lvl + 1) : null;
  return `<div class="card deacon">${thumb('deacon')}
    <div class="card-b">
      <b>${esc(D.name)}</b> <span class="muted">· ${esc(D.title)}</span>
      <div class="muted">${lvl ? `Zeal ${lvl} · hauls the yield for you · ×${deaconMult(lvl).toFixed(1)}` : esc(D.quip)}</div>
      ${cost ? `<button class="btn small ${lvl ? '' : 'primary'}" data-act="deacon" data-id="${id}" ${G.canAfford(S, cost) ? '' : 'data-soft="1"'}>
        ${lvl ? `Raise zeal → ×${deaconMult(lvl + 1).toFixed(1)}` : 'Hire: auto-collect, yield ×2'} ${costChips(cost)}</button>` : `<div class="note">Zeal beyond measure.</div>`}
    </div></div>`;
}

const SHEETS = {
  plot(id) {
    const p = PLOT[id], T = TYPES[p.type], st = S.b[id], status = G.plotStatus(S, id), c = G.calc(S);
    if (p.type === 'idol') return SHEETS.idol();
    let body = '';
    const sub = status === 'locked' ? 'Sealed' : st.lvl ? `Level ${st.lvl}` : 'Not yet raised';
    if (status === 'locked') {
      body = `<p class="blurb">${esc(T.blurb)}</p><div class="note">${ic('lock')} Deepen the Idol to level ${plotUnlock(id)} to raise this.</div>
        <button class="btn wide" data-act="plot" data-id="idol">Go to the Idol</button>`;
    } else if (T.out) {
      const cb = c.b[id], R = RES_INFO[T.out];
      if (st.lvl) {
        const full = !st.deacon && st.store >= cb.cap - 0.5;
        body += `<div class="stats">
            <div class="stat"><span>${R.name}</span><b>${ic(T.out)}${fmtRate(cb.rate) || '0/s'}</b></div>
            <div class="stat"><span>${T.job}</span>${stepper(id)}</div>
          </div>`;
        if (!st.deacon) {
          body += `<div class="store ${full ? 'full' : ''}"><div class="bar"><i style="width:${pct(Math.min(1, st.store / Math.max(1, cb.cap)))}"></i></div>
            <button class="btn small ${st.store >= 1 ? 'primary' : ''}" data-act="collect" data-id="${id}" ${st.store >= 1 ? '' : 'disabled'}>Collect ${ic(T.out)}${fmt(st.store)}<span class="muted"> / ${fmt(cb.cap)}</span></button></div>`;
        }
        if (st.workers === 0) body += `<div class="note warn">Nobody works here. Press + to send a cultist.</div>`;
        body += deaconBlock(id);
        body += upgradeBlock(id, `+1 post · +${Math.round(100 * (levelMult(st.lvl + 1) / levelMult(st.lvl) - 1))}% yield per cultist`);
      } else {
        body += `<p class="blurb">${esc(T.blurb)}</p><div class="note">Cultists posted here bring in ${ic(T.out)} <b>${R.name}</b>.</div>${upgradeBlock(id)}`;
      }
    } else if (T.housing) {
      body += st.lvl
        ? `<div class="stats"><div class="stat"><span>Beds</span><b>${ic('pop')}${housingOf(st.lvl)}</b></div><div class="stat"><span>Flock</span><b>${S.pop}/${c.popCap}</b></div></div>
           ${upgradeBlock(id, `Beds ${housingOf(st.lvl)} → ${housingOf(st.lvl + 1)}`)}`
        : `<p class="blurb">${esc(T.blurb)}</p><div class="note">Beds for ${housingOf(1)} more cultists.</div>${upgradeBlock(id)}`;
    } else if (p.type === 'cook') {
      const now = 1 - cookFactor(st.lvl), nxt = 1 - cookFactor(st.lvl + 1);
      body += st.lvl
        ? `<div class="stats"><div class="stat"><span>Each cultist eats</span><b>${ic('fish')}−${pct(now)}</b></div><div class="stat"><span>Supper</span><b>${fmtRate(-c.eat)}</b></div></div>
           ${upgradeBlock(id, nxt > now ? `Appetite −${pct(now)} → −${pct(nxt)}` : 'The pot can stretch no further, but it can be grander.')}`
        : `<p class="blurb">${esc(T.blurb)}</p><div class="note">A proper pot stretches the catch: every cultist eats ${pct(nxt)} less.</div>${upgradeBlock(id)}`;
    } else if (p.type === 'circle') {
      body += st.lvl
        ? `${ritualList()}${upgradeBlock(id, 'Rituals last longer; the Tide gives a minute more.')}`
        : `<p class="blurb">${esc(T.blurb)}</p><div class="note">Spend ${ic('devotion')} Devotion on rituals: doubled harvests, tripled tithes, and offerings to the Deep.</div>${upgradeBlock(id)}`;
    }
    if (st.lvl && !T.out) body = `<p class="blurb">${esc(T.blurb)}</p>` + body;
    return head(plotThumb(id), esc(T.name), sub) + body;
  },

  idol() {
    const lvl = S.idol, chk = G.canUpgradeIdol(S), next = IDOL[lvl + 1], c = G.calc(S);
    let body = `<p class="blurb">${esc(TYPES.idol.blurb)}</p>`;
    body += `<div class="stats">
      <div class="stat"><span>Building cap</span><b>Lv ${lvl}</b></div>
      <div class="stat"><span>All yields</span><b>×${c.mult.toFixed(2)}</b></div>
      ${S.favor ? `<div class="stat"><span>Favor</span><b>${S.favor}</b></div>` : ''}
      ${S.marks ? `<div class="stat"><span>Drowned Marks</span><b>${S.marks}</b></div>` : ''}
    </div>`;
    if (next) {
      const needs = G.idolNeeds(S);
      body += `<div class="card"><div class="card-b"><b>Level ${lvl + 1}: ${esc(IDOL_TITLES[lvl + 1])}</b>
        <div class="muted">Opens: ${esc(next.grants)}. Every building may rise to level ${lvl + 1}.</div>
        ${needs.length ? `<div class="needs">${needs.map(n => `<button class="need ${n.met ? 'met' : ''}" data-act="plot" data-id="${n.id}">${n.met ? '✓' : '○'} ${esc(n.name)} Lv ${n.lvl}</button>`).join('')}</div>` : ''}
      </div></div>
      <button class="btn wide primary glow" data-act="idol" ${chk.ok ? '' : 'data-soft="1"'}>
        <span class="b-main">Deepen the Idol</span><span class="b-cost">${costChips(next.cost)}</span></button>`;
    } else {
      body += `<div class="card"><div class="card-b"><b>The Sleeper is stirring.</b>
        <div class="muted">Wake it and the tide takes the village: everything is washed away, and you begin again on a clean shore, carrying <b>${G.marksOnWake(S)}</b> Drowned Mark${G.marksOnWake(S) === 1 ? '' : 's'} (each +${pct(MARK_BONUS)} to all yields, forever).</div></div></div>
        <button class="btn wide primary glow" data-act="wake-ask"><span class="b-main">Wake the Sleeper</span></button>`;
    }
    return head(plotThumb('idol'), 'The Idol', `Level ${lvl} · ${esc(IDOL_TITLES[lvl])}`) + body;
  },

  village() {
    const rows = PLOTS.map(p => {
      const T = TYPES[p.type], st = S.b[p.id], status = G.plotStatus(S, p.id);
      const chk = G.canUpgrade(S, p.id);
      let right;
      if (status === 'locked') right = `<span class="muted lockline">${ic('lock')}Idol ${plotUnlock(p.id)}</span>`;
      else if (chk.capped || chk.max) right = `<span class="muted">${chk.max ? 'Deepest' : 'At cap'}</span>`;
      else {
        const cost = p.type === 'idol' ? IDOL[S.idol + 1].cost : G.upgradeCost(S, p.id);
        right = `<button class="btn small ${chk.ok ? 'primary' : ''}" data-act="${p.type === 'idol' ? 'idol' : 'upgrade'}" data-id="${p.id}" ${chk.ok ? '' : 'data-soft="1"'}>
          <span class="b-main">${st.lvl ? ic('up') : ic('hammer')}</span><span class="b-cost">${costChips(cost)}</span></button>`;
      }
      return `<div class="row ${status}" data-act="plot" data-id="${p.id}">${plotThumb(p.id)}
        <div class="row-b"><b>${esc(T.name)}</b><div class="muted">${status === 'built' ? `Level ${st.lvl}` : status === 'open' ? 'Ready to raise' : 'Sealed'}${T.out && st.lvl ? ` · ${ic('pop')}${st.workers}/${slotsOf(st.lvl)}` : ''}</div></div>
        ${right}</div>`;
    }).join('');
    return head(`<div class="thumb glyph">${ic('village')}</div>`, 'The Village', `Idol level ${S.idol} · buildings rise no higher than the Idol`) + `<div class="rows">${rows}</div>`;
  },

  flock() {
    const c = G.calc(S), cost = G.recruitCost(S), full = S.pop >= c.popCap;
    const openPosts = PRODUCERS.reduce((n, id) => n + (S.b[id].lvl ? slotsOf(S.b[id].lvl) - S.b[id].workers : 0), 0);
    let body = `<div class="stats">
        <div class="stat"><span>Cultists</span><b>${ic('pop')}${S.pop}/${c.popCap}</b></div>
        <div class="stat"><span>Idle, chanting</span><b>${c.idle}</b></div>
        <div class="stat"><span>Supper</span><b>${ic('fish')}${fmtRate(-c.eat)}</b></div>
      </div>
      <button class="btn wide primary" data-act="recruit" ${full ? 'disabled' : G.canAfford(S, cost) ? '' : 'data-soft="1"'}>
        <span class="b-main">${full ? 'No beds left: raise a Hovel' : 'Ring the bell: recruit a cultist'}</span>
        ${full ? '' : `<span class="b-cost">${costChips(cost)}</span>`}</button>
      <button class="btn wide" data-act="auto" ${c.idle > 0 && openPosts > 0 ? '' : 'disabled'}>Send the idle to work${c.idle ? ` (${c.idle})` : ''}</button>`;
    const jobs = PRODUCERS.filter(id => S.b[id].lvl > 0);
    body += `<h3>Posts</h3>` + (jobs.length ? `<div class="rows">${jobs.map(id => {
      const T = TYPES[PLOT[id].type];
      return `<div class="row"><div class="thumb glyph">${ic(T.out)}</div>
        <div class="row-b"><b>${T.job}</b><div class="muted">${esc(T.name)} · ${fmtRate(c.b[id].rate) || '0/s'}</div></div>${stepper(id)}</div>`;
    }).join('')}</div>` : `<div class="note">Raise a Yard or a Jetty and there will be work to hand out.</div>`);
    body += `<h3>Deacons</h3>`;
    if (S.idol < 2) body += `<div class="note">${ic('lock')} Overseers answer the call at Idol level 2. They haul a building's yield for you, and double it.</div>`;
    else body += Object.keys(DEACONS).map(id => S.b[id].lvl > 0 ? deaconBlock(id)
      : `<div class="card dim"><div class="card-b"><b>${esc(DEACONS[id].name)}</b> <span class="muted">· ${esc(DEACONS[id].title)}</span><div class="muted">Waits for the ${esc(plotName(id))}.</div></div></div>`).join('');
    return head(`<div class="thumb glyph">${ic('flock')}</div>`, 'The Flock', 'Idle hands chant. Busy hands feed the Deep.') + body;
  },

  rituals() {
    if (S.b.circle.lvl <= 0) {
      const locked = G.plotStatus(S, 'circle') === 'locked';
      return head(`<div class="thumb glyph">${ic('ritual')}</div>`, 'Rituals', 'The stones are not yet standing')
        + `<div class="note">${ic('lock')} ${locked ? `Deepen the Idol to level ${plotUnlock('circle')}, then raise the Ritual Circle.` : 'Raise the Ritual Circle to begin.'}</div>
           <button class="btn wide" data-act="plot" data-id="${locked ? 'idol' : 'circle'}">${locked ? 'Go to the Idol' : 'Go to the Circle'}</button>`;
    }
    return head(plotThumb('circle'), 'Rituals', `Circle level ${S.b.circle.lvl} · Favor ${S.favor} (+${pct(S.favor * FAVOR_BONUS)} yields)`) + ritualList();
  },

  menu() {
    const c = G.calc(S);
    return head(`<div class="thumb glyph">${ic('moon')}</div>`, 'Hollowtide', 'Tend the flock. Feed the deep.') + `
      <div class="toggles">
        <button class="btn ${S.settings.sfx ? 'primary' : ''}" data-act="toggle" data-id="sfx">Sound ${S.settings.sfx ? 'on' : 'off'}</button>
        <button class="btn ${S.settings.music ? 'primary' : ''}" data-act="toggle" data-id="music">Ambience ${S.settings.music ? 'on' : 'off'}</button>
      </div>
      <h3>This cycle</h3>
      <div class="stats">
        <div class="stat"><span>Time on the shore</span><b>${fmtTime(S.t)}</b></div>
        <div class="stat"><span>Wakings</span><b>${S.wakings}</b></div>
        <div class="stat"><span>Yields</span><b>×${c.mult.toFixed(2)}</b></div>
      </div>
      <div class="stats">${RES.map(r => `<div class="stat"><span>${RES_INFO[r].name}</span><b>${ic(r)}${fmt(S.life[r])}</b></div>`).join('')}</div>
      <h3>How it works</h3>
      <ul class="help">
        <li>Tap what the tide leaves on the beach. Tap bubbles over buildings to collect.</li>
        <li>Recruit cultists, give them posts, keep them fed.</li>
        <li>Deacons collect for you and multiply a building's yield.</li>
        <li>Deepen the Idol to unlock buildings and raise every level cap.</li>
        <li>The flock keeps working while you are away, for up to 8 hours.</li>
      </ul>
      <h3>Save</h3>
      <div class="toggles">
        <button class="btn" data-act="export">Copy save code</button>
        <button class="btn" data-act="import">Load save code</button>
      </div>
      <button class="btn wide danger" data-act="reset-ask">Abandon this shore (erase save)</button>
      <div class="note center">Hollowtide · early build</div>`;
  },
};

function ritualList() {
  return `<div class="rows">${Object.entries(RITUALS).map(([id, R]) => {
    const cost = G.ritualCost(S, id), cd = G.ritualReadyIn(S, id), on = G.buffLeft(S, id);
    let desc = R.desc;
    if (R.dur) desc += ` Lasts ${fmtTime(G.ritualDuration(S, id))}.`;
    if (id === 'tide') desc = `The sea coughs up ${G.tideMinutes(S)} minutes of every yield at once.`;
    const few = id === 'offer' && S.pop <= 2;
    const btn = cd > 0
      ? `<button class="btn small" disabled>${on > 0 ? `Active ${fmtTime(on)}` : fmtTime(cd)}</button>`
      : `<button class="btn small primary" data-act="ritual" data-id="${id}" ${few ? 'disabled' : G.canAfford(S, cost) ? '' : 'data-soft="1"'}>${costChips(cost)}</button>`;
    return `<div class="row ritual ${on > 0 ? 'active' : ''}"><div class="thumb glyph">${ic(R.icon)}</div>
      <div class="row-b"><b>${esc(R.name)}</b><div class="muted">${esc(desc)}</div></div>${btn}</div>`;
  }).join('')}</div>`;
}

// ---------- actions ----------
function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; }

function doCollect(id, at) {
  const r = G.collect(S, id);
  if (!r.ok) return;
  audio.play(r.res === 'coin' ? 'coin' : 'collect');
  const s = at || world.pinOf(id);
  floatText(s.x, s.y - 10, `${ic(r.res)}+${fmt(r.amt)}`, 'gain');
  changed();
}

function doUpgrade(id) {
  const r = G.upgrade(S, id);
  if (!r.ok) return fail(r);
  audio.play('build');
  toast(r.built ? `${esc(plotName(id))} raised.` : `${esc(plotName(id))} is now level ${r.lvl}.`, 'good');
  changed();
  // once the opening quests have taught the stepper, new buildings staff themselves
  if (r.built && S.q >= 5 && TYPES[PLOT[id].type].out && G.calc(S).idle > 0) { G.assign(S, id, 1); changed(); }
}

function doIdol() {
  const r = G.upgradeIdol(S);
  if (!r.ok) return fail(r);
  audio.play('idol');
  world.idolPulse();
  banner(`The Idol deepens`, `Level ${r.lvl} · ${esc(IDOL_TITLES[r.lvl])}<br><span>${esc(IDOL[r.lvl].grants)}</span>`);
  closeSheet();
  world.focus('idol');
  changed();
}

function doRitual(id) {
  const r = G.ritual(S, id);
  if (!r.ok) return fail(r);
  audio.play(id === 'offer' ? 'offer' : 'ritual');
  if (id === 'offer') {
    world.sacrifice();
    closeSheet();
    world.focus('jetty');
    toast(`One of the flock walks into the water. The Sleeper's favor grows: all yields +${pct(S.favor * FAVOR_BONUS)}.`, 'whisper');
  } else if (id === 'tide') {
    world.tideSwell();
    toast(`The tide gives: ${Object.entries(r.got).map(([k, v]) => `${ic(k)}+${fmt(v)}`).join(' ')}`, 'good');
  } else {
    toast(`${esc(RITUALS[id].name)} rises from the circle.`, 'good');
  }
  changed();
}

function goFocus(focus) {
  if (!focus) return;
  if (focus === '@flock') return openSheet('flock');
  if (focus === '@rituals') return openSheet('rituals');
  world.focus(focus, 0.2);
  openSheet('plot', focus);
}

const ACTIONS = {
  nav(d) { if (sheet && sheet.kind === d.id) closeSheet(); else openSheet(d.id); },
  close() { closeSheet(); audio.play('tap'); },
  plot(d) { world.focus(d.id, 0.2); openSheet('plot', d.id); },
  collect(d, el) { doCollect(d.id, el.classList.contains('bubble') ? centerOf(el) : null); },
  upgrade(d) { doUpgrade(d.id); },
  idol() { doIdol(); },
  assign(d) {
    const r = G.assign(S, d.id, Number(d.d));
    if (!r.ok) return fail(r);
    audio.play('assign'); changed();
  },
  auto() {
    const r = G.autoAssign(S);
    if (!r.ok) return fail(r);
    audio.play('assign'); toast(`${r.placed} cultist${r.placed === 1 ? '' : 's'} sent to work.`, 'good'); changed();
  },
  recruit() {
    const r = G.recruit(S);
    if (!r.ok) return fail(r);
    audio.play('recruit'); toast('The bell rings. Someone answers.', 'good'); changed();
  },
  deacon(d) {
    const r = G.hireDeacon(S, d.id);
    if (!r.ok) return fail(r);
    audio.play('deacon');
    toast(r.hired ? `${esc(DEACONS[d.id].name)} takes charge of the ${esc(plotName(d.id))}.` : `${esc(DEACONS[d.id].name)} grows more zealous.`, 'good');
    changed();
  },
  ritual(d) { doRitual(d.id); },
  claim() {
    const el = $('#quest .claim');
    const r = G.claimQuest(S);
    if (!r.ok) return;
    audio.play('claim');
    if (el) { const c = centerOf(el); floatText(c.x, c.y + 30, rewardChips(r.reward), 'gain big'); }
    changed();
  },
  go() { goFocus(G.currentQuest(S).focus); },
  toggle(d) {
    S.settings[d.id] = !S.settings[d.id];
    audio.applySettings(S.settings); audio.play('tap'); changed();
  },
  export() {
    const code = G.exportCode(S);
    const done = () => toast('Save code copied.', 'good');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => showCode(code));
    else showCode(code);
  },
  import() {
    modal(`<h2>Load a save code</h2><p class="muted">This replaces the village on this device.</p>
      <textarea id="code-in" rows="5" placeholder="Paste the code here"></textarea>
      <div class="toggles"><button class="btn" data-act="modal-close">Cancel</button><button class="btn primary" data-act="import-go">Load</button></div>`);
  },
  'import-go'() {
    try {
      S = G.importCode($('#code-in').value);
      audio.applySettings(S.settings); G.save(S); closeModal(); closeSheet(); resetWorld(); toast('Save loaded.', 'good');
    } catch (e) { toast('That code does not open anything.', 'bad'); audio.play('deny'); }
  },
  'reset-ask'() {
    modal(`<h2>Abandon this shore?</h2><p class="muted">Everything is erased: buildings, flock, marks. This cannot be undone.</p>
      <div class="toggles"><button class="btn" data-act="modal-close">Stay</button><button class="btn danger" data-act="reset-go">Erase it all</button></div>`);
  },
  'reset-go'() { G.wipe(); S = G.newGame({ settings: S.settings }); G.save(S); closeModal(); closeSheet(); resetWorld(); showIntro(); },
  'wake-ask'() {
    const n = G.marksOnWake(S);
    modal(`<h2>Wake the Sleeper?</h2><p class="muted">The tide takes the village and the flock with it. You begin again on a clean shore with <b>${n}</b> more Drowned Mark${n === 1 ? '' : 's'}: +${pct(n * MARK_BONUS)} to all yields, forever.</p>
      <div class="toggles"><button class="btn" data-act="modal-close">Not yet</button><button class="btn primary glow" data-act="wake-go">Wake it</button></div>`);
  },
  'wake-go'() {
    const r = G.wake(S);
    if (!r.ok) return fail(r);
    closeModal(); closeSheet();
    audio.play('idol'); audio.play('offer');
    world.idolPulse(); world.tideSwell();
    $('#fade').className = 'on';
    setTimeout(() => {
      S = r.state; G.save(S); resetWorld();
      $('#fade').className = '';
      modal(`<h2>The tide goes out.</h2><p class="muted">A clean shore. A stone, standing where a stone has always stood. Three figures in hoods who do not remember walking here.</p>
        <p>You carry <b>${S.marks}</b> Drowned Mark${S.marks === 1 ? '' : 's'}. All yields ×${(1 + S.marks * MARK_BONUS).toFixed(2)}.</p>
        <button class="btn wide primary" data-act="modal-close">Begin again</button>`);
    }, 2600);
  },
  'modal-close'() { closeModal(); audio.play('tap'); },
  begin() {
    audio.unlock(); audio.applySettings(S.settings);
    $('#splash').classList.add('gone');
    setTimeout(() => $('#splash').remove(), 900);
    if (!S.seenIntro) showIntro();
    else if (boot.away) showAway(boot.away);
  },
  'intro-done'() { S.seenIntro = true; closeModal(); G.save(S); audio.play('whisper'); },
};

function showCode(code) {
  modal(`<h2>Your save code</h2><textarea rows="5" readonly onclick="this.select()">${esc(code)}</textarea>
    <button class="btn wide" data-act="modal-close">Done</button>`);
}

function showIntro() {
  modal(`<h2>The tide brought you here.</h2>
    <p class="muted">A black shore. A standing stone with one eye carved in it. Three strangers in hoods, already calling you <i>Keeper</i>.</p>
    <p class="muted">Gather what washes up. Build. Bring more of them. Whatever sleeps under the bay is listening, and it is patient.</p>
    <button class="btn wide primary" data-act="intro-done">Tend the flock</button>`, { dismiss: false });
}

function showAway(rep) {
  const gains = Object.entries(rep.gained).filter(([, v]) => v > 0);
  if (rep.span < 60 || (!gains.length && !rep.waiting)) return;
  modal(`<h2>While you were away</h2>
    <p class="muted">${fmtTime(rep.span)} passed on the shore${rep.capped ? ' (the flock only keeps at it for 8 hours)' : ''}.</p>
    ${gains.length ? `<div class="away">${gains.map(([r, v]) => `<span class="chip gain">${ic(r)}+${fmt(v)}</span>`).join('')}</div>` : ''}
    ${rep.waiting ? `<p class="muted">${rep.waiting} building${rep.waiting === 1 ? ' has' : 's have'} a harvest waiting to be collected.</p>` : ''}
    ${S.starving ? `<p class="muted warn-t">The flock went hungry. Put more hands on the Jetty.</p>` : ''}
    <button class="btn wide primary" data-act="modal-close">Back to it</button>`);
}

function resetWorld() {
  world.clear();
  world.sync(S);
  for (let i = 0; i < 3; i++) world.spawnPickup(i < 2 ? 'driftwood' : null);
  lastQuestHtml = ''; lastPills = '';
  refreshHud(); refreshPins();
}

// ---------- world hooks ----------
function onPickup(pk, x, y) {
  const r = G.pickup(S, pk.kind);
  world.removePickup(pk, true);
  audio.play(pk.kind === 'school' ? 'splash' : pk.kind === 'trinket' ? 'coin' : 'pickup');
  floatText(x, y - 14, `${ic(r.res)}+${fmt(r.amt)}`, 'gain');
  changed();
}
function onPlot(id) {
  audio.play('tap');
  const status = G.plotStatus(S, id);
  if (status === 'locked') { toast(`${ic('lock')} ${esc(plotName(id))}: deepen the Idol to level ${plotUnlock(id)}.`); return; }
  world.focus(id, 0.2);
  openSheet('plot', id);
}

// ---------- boot + loop ----------
export async function boot() {
  S = G.load();
  boot.away = null;
  if (S) {
    const away = (Date.now() - S.last) / 1000;
    if (away > 5) boot.away = G.catchUp(S, away);
  } else {
    S = G.newGame();
  }
  S.last = Date.now();
  buildHud(); buildPins();
  world = new World($('#c3d'), { onPickup, onPlot, onGround: () => { if (sheet) closeSheet(); }, onTaken: () => audio.play('splash') });
  world.sync(S);
  for (let i = 0; i < 3; i++) world.spawnPickup(i < 2 ? 'driftwood' : null);
  refreshHud(); refreshPins();
  $('#splash').classList.add('ready');
  window.__ht = { get S() { return S; }, world, G };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) {
      if (e.target.id === 'modal' && $('#modal').dataset.dismiss) closeModal();
      return;
    }
    const f = ACTIONS[el.dataset.act];
    if (f) { e.stopPropagation(); f(el.dataset, el); }
  });
  document.addEventListener('pointerdown', e => { if (e.target.closest('#sheet, #quest, #pills')) pressing = true; }, true);
  const release = () => { if (pressing) { pressing = false; setTimeout(() => { refreshSheet(); refreshHud(); refreshPins(); }, 30); } };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { S.last = Date.now(); G.save(S); } });
  addEventListener('pagehide', () => { S.last = Date.now(); G.save(S); });

  let last = performance.now();
  const frame = now => {
    let dt = (now - last) / 1000; last = now;
    if (dt > 5) {
      const rep = G.catchUp(S, dt * SPEED);
      if (dt > 90 && !$('#modal').classList.contains('show') && !$('#splash')) showAway(rep);
      changed();
      dt = 0.016;
    } else {
      G.tick(S, dt * SPEED);
    }
    S.last = Date.now();
    world.ritualActive = G.buffLeft(S, 'plenty') > 0 || G.buffLeft(S, 'sermon') > 0;
    world.update(Math.min(dt, 0.1));
    placePins();
    hudTimer -= dt;
    if (hudTimer <= 0) { hudTimer = 0.25; refreshHud(); refreshPins(); refreshSheet(); }
    saveTimer -= dt;
    if (saveTimer <= 0) { saveTimer = 10; G.save(S); }
    whisperTimer -= dt;
    if (whisperTimer <= 0) {
      whisperTimer = 80 + Math.random() * 90;
      if (!sheet && !$('#modal').classList.contains('show') && !$('#splash')) { toast(`<i>${esc(WHISPERS[Math.floor(Math.random() * WHISPERS.length)])}</i>`, 'whisper'); audio.play('whisper'); }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
