// ============================================================
// HOLLOWTIDE — screens and flow: HUD, quest strip, floating
// pins over buildings, bottom sheets, modals, the fight with
// the Sleeper, the turn of the age, and the main loop.
// Every word shown comes from the current era's theme (W).
// ============================================================

import * as G from './state.js';
import {
  RES, TYPES, PLOTS, PLOT, PRODUCERS, IDOL, MAX_IDOL, DEACONS, DEACON_MAX, RITUALS, FAVOR_BONUS, MARK_BONUS,
  REIGN, BOON, GIFT_EVERY, tierOf, plotUnlock, housingOf, slotsOf, cookFactor, levelMult, deaconMult, deaconCost,
} from './data.js';
import { T, setEra } from './theme.js';
import { World } from './world.js';
import * as audio from './audio.js';
import * as ads from './ads.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const SPEED = Math.max(1, Math.min(500, Number(params.get('speed')) || 1));

let S, world, W = T();
let sheet = null;            // { kind, id }
let sheetHtml = '', pressing = false;
let busy = false;            // the age is turning; hands off
let awayRep = null;
let saveTimer = 0, hudTimer = 0, whisperTimer = 70 + Math.random() * 50;
let giftTimer = 150 + Math.random() * 150;
const thumbURL = {};
let pins = {};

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
const marksWord = n => `Keeper's Mark${n === 1 ? '' : 's'}`;

// ---------- icons (inline svg, no assets) ----------
const SVG = (body, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const ICONS = {
  // the Deep
  fish: SVG('<path d="M2 12c3-5 9-6 14-2l5-4v12l-5-4c-5 4-11 3-14-2z" fill="#7fd4e8"/><circle cx="7.5" cy="11" r="1.4" fill="#0c1a1f"/><circle cx="10.6" cy="10.2" r="0.8" fill="#0c1a1f"/>'),
  wood: SVG('<rect x="2" y="13" width="20" height="5.5" rx="2.7" fill="#a08f6c"/><rect x="4" y="6" width="17" height="5.5" rx="2.7" fill="#c9b48a" transform="rotate(-9 12 9)"/><circle cx="19.4" cy="15.8" r="1.5" fill="#6d5f44"/>'),
  stone: SVG('<path d="M4 17l2-8 6-5 7 4 2 8-5 4H8z" fill="#8894a6"/><path d="M6 9l6 3 7-4M12 12l-4 8" stroke="#5b6676" stroke-width="1.3" fill="none"/>'),
  coin: SVG('<circle cx="12" cy="12" r="9" fill="#f0c260"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="#a87a22" stroke-width="1.4"/><path d="M7.5 12c2-3 7-3 9 0-2 3-7 3-9 0z" fill="#a87a22"/><circle cx="12" cy="12" r="1.3" fill="#f0c260"/>'),
  devotion: SVG('<path d="M1.5 12C5 5.5 19 5.5 22.5 12 19 18.5 5 18.5 1.5 12z" fill="#7dffb0"/><circle cx="12" cy="12" r="4.2" fill="#0d2a20"/><path d="M12 8.2v7.6" stroke="#7dffb0" stroke-width="1.8" stroke-linecap="round"/>'),
  pop: SVG('<path d="M12 2c4.5 0 7 3.6 7 8 0 2-.6 3.2-1.2 4.2L20 22H4l2.2-7.8C5.6 13.2 5 12 5 10c0-4.4 2.5-8 7-8z" fill="#8a6cc8"/><path d="M8.3 10.5c0-2.3 1.6-4 3.7-4s3.7 1.7 3.7 4-1.6 4.3-3.7 4.3-3.7-2-3.7-4.3z" fill="#0c0c14"/><circle cx="10.5" cy="10.6" r=".9" fill="#7dffb0"/><circle cx="13.5" cy="10.6" r=".9" fill="#7dffb0"/>'),
  // the Grove
  harvest: SVG('<path d="M12 8c-4-3-9 0-8 6 .8 5 4 8 8 7 4 1 7.200-2 8-7 1-6-4-9-8-6z" fill="#f08a5a"/><path d="M12 8c0-2 .8-4 2.600-5.400" stroke="#6b4a2a" stroke-width="1.700" fill="none" stroke-linecap="round"/><path d="M13 5.500c2-2.200 5-2.200 6.400-.3-2 2.200-5 2.200-6.400.3z" fill="#7fc45a"/>'),
  branch: SVG('<path d="M3 19.500L19.500 7" stroke="#a07c50" stroke-width="3.200" stroke-linecap="round"/><path d="M10.500 13.800l-1.200-6M14.800 10.500l5.400 1" stroke="#a07c50" stroke-width="2" stroke-linecap="round"/><ellipse cx="8.800" cy="6" rx="3.100" ry="2.100" fill="#7fc45a"/><ellipse cx="20.600" cy="12.400" rx="2.600" ry="1.800" fill="#9fd96a"/><ellipse cx="19.500" cy="5.200" rx="2.900" ry="2" fill="#7fc45a"/>'),
  rune: SVG('<path d="M6 21.500L7.200 6l4.800-3.800L16.800 6 18 21.500z" fill="#a9a998"/><path d="M12 7.500v10M12 9.500l3 3M12 12.500l-3 3" stroke="#ffd76a" stroke-width="1.700" fill="none" stroke-linecap="round"/>'),
  acorn: SVG('<path d="M5.500 10.500c0 6.500 2.800 10.500 6.500 11.500 3.700-1 6.500-5 6.500-11.500z" fill="#d39a52"/><path d="M4 10.800c0-4.300 3.800-6.600 8-6.600s8 2.300 8 6.600z" fill="#7a5636"/><path d="M12 4.200V2" stroke="#7a5636" stroke-width="2.200" stroke-linecap="round"/>'),
  sun: SVG('<circle cx="12" cy="12" r="5" fill="#ffd76a"/><path d="M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2.100 2.100M17.300 17.300l2.100 2.100M4.600 19.400l2.100-2.100M17.300 6.700l2.100-2.100" stroke="#ffd76a" stroke-width="2" stroke-linecap="round"/>'),
  druid: SVG('<path d="M12 3c4.500 0 7 3.500 7 7.500 0 2-.6 3.300-1.200 4.300L20 22H4l2.200-7.200C5.600 13.800 5 12.500 5 10.500 5 6.500 7.500 3 12 3z" fill="#9cc46a"/><circle cx="12" cy="11.200" r="4" fill="#e2b48c"/><circle cx="10.500" cy="11" r=".8" fill="#3a2a1c"/><circle cx="13.500" cy="11" r=".8" fill="#3a2a1c"/><path d="M7.500 7.400c1.500-2 7.500-2 9 0" stroke="#3f8a2e" stroke-width="2.200" fill="none" stroke-linecap="round"/>'),
  // shared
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
  leaf: SVG('<path d="M4 20C4 9 10 4 21 3c-1 11-6 17-17 17z" fill="currentColor"/><path d="M4 20L15 9" stroke="#10181a" stroke-width="1.600" stroke-linecap="round"/>'),
  eye: SVG('<path d="M1.500 12C5 5.500 19 5.500 22.500 12 19 18.500 5 18.500 1.500 12z" fill="currentColor"/><ellipse cx="12" cy="12" rx="1.700" ry="4.300" fill="#06120e"/>'),
  gift: SVG('<rect x="3" y="10" width="18" height="11" rx="2" fill="currentColor"/><rect x="2" y="6.500" width="20" height="4.500" rx="1.500" fill="currentColor" opacity=".75"/><path d="M12 6.500v14.500M12 6.500c-2-4-7-3-5 0M12 6.500c2-4 7-3 5 0" stroke="#10181a" stroke-width="1.600" fill="none"/>'),
  play: SVG('<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>'),
};
// Resource and follower icons change with the era; everything else is shared.
const ic = n => ICONS[W.icons[n] || n] || '';

const costChips = (cost, cls = '') => Object.entries(cost)
  .map(([r, v]) => `<span class="chip ${S.res[r] >= v ? '' : 'lack'} ${cls}">${ic(r)}${fmt(v)}</span>`).join('');
const rewardChips = bundle => Object.entries(bundle).map(([r, v]) => `<span class="chip gain">${ic(r)}+${fmt(v)}</span>`).join('');
// A rewarded placement's button: marked as an ad only when an ad will really play.
const adLabel = text => (ads.isAd() ? `<span class="ad-l">${ic('play')}Watch: ${text}</span>` : text);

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
const modalOpen = () => $('#modal').classList.contains('show');

// ---------- thumbnails ----------
function thumb(id, tier = 1, level = 1) {
  const key = `${S.era}:${id}:${tier}:${id === 'idol' ? level : 0}`;
  if (thumbURL[key]) return `<img class="thumb" src="${thumbURL[key]}" alt="">`;
  if (thumbURL[key] === undefined) {
    thumbURL[key] = null;
    world.thumb(id, tier, level, S.era).then(url => { thumbURL[key] = url; refreshSheet(true); }).catch(() => {});
  }
  return `<div class="thumb ph"></div>`;
}
const plotThumb = id => {
  const p = PLOT[id], st = S.b[id];
  if (p.type === 'idol') return thumb('idol', tierOf(S.idol), S.idol);
  return thumb(p.type, tierOf(Math.max(1, st.lvl)), st.lvl);
};
const typeName = type => W.types[type].name;
const plotName = id => typeName(PLOT[id].type);

// What a level of the Idol opens, read off the plots rather than written out.
function grantsText(lvl) {
  const out = [];
  for (const p of PLOTS) {
    if (p.type !== 'idol' && plotUnlock(p.id) === lvl) out.push(p.unlock ? W.s.another(typeName(p.type)) : typeName(p.type));
  }
  if (lvl === 2) out.push(W.w.Deacons);
  if (lvl === MAX_IDOL) out.push(W.s.finaleGrant);
  return out.length ? out.join(' · ') : W.s.deeperTiers;
}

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
    <div class="res" data-res="${r}" title="${W.res[r]}">
      ${ic(r)}<div class="res-n"><b data-amt="${r}">0</b><i data-rate="${r}"></i></div>
    </div>`).join('');
  $('#nav').innerHTML = `
    <button data-act="nav" data-id="village">${ic('village')}<span>${W.w.Village}</span></button>
    <button data-act="nav" data-id="flock">${ic('flock')}<span>${W.w.Flock}</span><em id="badge-flock"></em></button>
    <button data-act="nav" data-id="rituals">${ic(S.era === 2 ? 'leaf' : 'ritual')}<span>${W.w.Rituals}</span><em id="badge-rituals"></em></button>
    <button data-act="nav" data-id="menu">${ic('menu')}<span>Menu</span></button>`;
  lastQuestHtml = ''; lastPills = '';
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
  // pills: the reign, hunger, buffs, bonuses
  const pills = [];
  if (S.reign) pills.push(`<span class="pill reign" data-act="plot" data-id="idol">${ic('eye')}${W.reign.pill(pct(G.tribute(S)))}</span>`);
  if (S.starving) pills.push(`<span class="pill bad">${ic('fish')}${W.s.starving}</span>`);
  else if (c.gross.fish < c.eat && S.res.fish + S.b.jetty.store < c.eat * 120) pills.push(`<span class="pill warn">${ic('fish')}${W.s.supperShort}</span>`);
  for (const id of ['plenty', 'sermon']) {
    const left = G.buffLeft(S, id);
    if (left > 0) pills.push(`<span class="pill buff">${ic(RITUALS[id].icon)}${W.rituals[id].name} ${fmtTime(left)}</span>`);
  }
  const boon = G.boonLeft(S);
  if (boon > 0) pills.push(`<span class="pill buff">${ic('gift')}${W.w.gift} ×${BOON.mult} ${fmtTime(boon)}</span>`);
  if (c.day > 1.15) pills.push(`<span class="pill buff">${ic('devotion')}${W.w.dayBonus} ×${c.day.toFixed(1)}</span>`);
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
// (They are rebuilt only when the era changes, since the icons do.)
function buildPins() {
  const box = $('#pins');
  box.innerHTML = ''; pins = {};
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
    const pin = pins[p.id], st = S.b[p.id], status = G.plotStatus(S, p.id), TT = TYPES[p.type];
    let cls = '', html = '', bubble = false;
    if (status === 'locked') {
      if (plotUnlock(p.id) === S.idol + 1) { cls = 'lock'; html = `${ic('lock')}${W.w.idolPin} ${plotUnlock(p.id)}`; }
    } else if (status === 'open') {
      cls = 'build' + (G.canAfford(S, G.upgradeCost(S, p.id)) ? ' can' : '');
      html = `${ic('hammer')}${esc(typeName(p.type))}`;
    } else {
      // the Idol also calls for a tap when the age is ready to end
      const finale = p.type === 'idol' && S.idol >= MAX_IDOL && !S._fight;
      const up = G.canUpgrade(S, p.id).ok || finale, cb = c.b[p.id];
      cls = 'lvl' + (up ? ' can' : '');
      html = `${up ? ic(finale && S.reign ? 'eye' : 'up') : ''}${p.type === 'idol' ? W.w.idolPin + ' ' : 'Lv '}${st.lvl}`;
      if (TT.out && !st.deacon && st.store >= Math.max(3, cb.cap * 0.06)) {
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
  if (kind !== 'plot') world.unfocus();
  sheet = { kind, id };
  sheetHtml = '';
  $('#sheet').className = 'open';
  refreshSheet(true);
  $('#sheet-body').scrollTop = 0;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.id === kind));
  audio.play('open');
}
function closeSheet() {
  world.unfocus();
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
    if (S.idol >= MAX_IDOL) return `<div class="note">${W.s.asDeep}</div>`;
    return `<button class="btn wide" disabled>${ic('lock')} ${W.s.needsIdol(st.lvl + 1, S.idol + 1)}</button>`;
  }
  const cost = G.upgradeCost(S, id);
  return `<button class="btn wide primary" data-act="upgrade" data-id="${id}" ${chk.ok ? '' : 'data-soft="1"'}>
      <span class="b-main">${st.lvl ? `Upgrade to level ${st.lvl + 1}` : 'Build'}</span>
      <span class="b-cost">${costChips(cost)}</span>
    </button>${gainsText ? `<div class="note">${gainsText}</div>` : ''}`;
}

function deaconBlock(id) {
  const D = W.deacons[id], st = S.b[id];
  if (!D) return '';
  if (S.idol < 2) return `<div class="card dim"><div class="card-b"><b>${W.w.Deacons}</b><div class="muted">${W.s.deaconLocked}</div></div></div>`;
  if (st.lvl <= 0) return '';
  const lvl = st.deacon, cost = lvl < DEACON_MAX ? deaconCost(id, lvl + 1) : null;
  return `<div class="card deacon">${thumb('deacon')}
    <div class="card-b">
      <b>${esc(D.name)}</b> <span class="muted">· ${esc(D.title)}</span>
      <div class="muted">${lvl ? W.s.deaconOn(lvl, deaconMult(lvl).toFixed(1)) : esc(D.quip)}</div>
      ${cost ? `<button class="btn small ${lvl ? '' : 'primary'}" data-act="deacon" data-id="${id}" ${G.canAfford(S, cost) ? '' : 'data-soft="1"'}>
        ${lvl ? W.s.deaconRaise(deaconMult(lvl + 1).toFixed(1)) : W.s.deaconHire} ${costChips(cost)}</button>` : `<div class="note">${W.s.deaconMax}</div>`}
    </div></div>`;
}

const SHEETS = {
  plot(id) {
    const p = PLOT[id], TT = TYPES[p.type], N = W.types[p.type], st = S.b[id], status = G.plotStatus(S, id), c = G.calc(S);
    if (p.type === 'idol') return SHEETS.idol();
    let body = '';
    const sub = status === 'locked' ? W.w.sealed : st.lvl ? `Level ${st.lvl}` : 'Not yet raised';
    if (status === 'locked') {
      body = `<p class="blurb">${esc(N.blurb)}</p><div class="note">${ic('lock')} ${W.s.lockedNote(plotUnlock(id))}</div>
        <button class="btn wide" data-act="plot" data-id="idol">${W.s.goIdol}</button>`;
    } else if (TT.out) {
      const cb = c.b[id];
      if (st.lvl) {
        const full = !st.deacon && st.store >= cb.cap - 0.5;
        body += `<div class="stats">
            <div class="stat"><span>${W.res[TT.out]}</span><b>${ic(TT.out)}${fmtRate(cb.rate) || '0/s'}</b></div>
            <div class="stat"><span>${N.job}</span>${stepper(id)}</div>
          </div>`;
        if (!st.deacon) {
          body += `<div class="store ${full ? 'full' : ''}"><div class="bar"><i style="width:${pct(Math.min(1, st.store / Math.max(1, cb.cap)))}"></i></div>
            <button class="btn small ${st.store >= 1 ? 'primary' : ''}" data-act="collect" data-id="${id}" ${st.store >= 1 ? '' : 'disabled'}>Collect ${ic(TT.out)}${fmt(st.store)}<span class="muted"> / ${fmt(cb.cap)}</span></button></div>`;
        }
        if (st.workers === 0) body += `<div class="note warn">${W.s.nobodyHere}</div>`;
        body += deaconBlock(id);
        body += upgradeBlock(id, W.s.postGain(Math.round(100 * (levelMult(st.lvl + 1) / levelMult(st.lvl) - 1))));
      } else {
        body += `<p class="blurb">${esc(N.blurb)}</p><div class="note">${W.s.producerNote(ic(TT.out), W.res[TT.out])}</div>${upgradeBlock(id)}`;
      }
    } else if (TT.housing) {
      body += st.lvl
        ? `<div class="stats"><div class="stat"><span>${W.w.beds}</span><b>${ic('pop')}${housingOf(st.lvl)}</b></div><div class="stat"><span>${W.w.Flock}</span><b>${S.pop}/${c.popCap}</b></div></div>
           ${upgradeBlock(id, `${W.w.beds} ${housingOf(st.lvl)} → ${housingOf(st.lvl + 1)}`)}`
        : `<p class="blurb">${esc(N.blurb)}</p><div class="note">${W.s.bedsFor(housingOf(1))}</div>${upgradeBlock(id)}`;
    } else if (p.type === 'cook') {
      const now = 1 - cookFactor(st.lvl), nxt = 1 - cookFactor(st.lvl + 1);
      body += st.lvl
        ? `<div class="stats"><div class="stat"><span>${W.s.eachEats}</span><b>${ic('fish')}−${pct(now)}</b></div><div class="stat"><span>${W.w.supper}</span><b>${fmtRate(-c.eat)}</b></div></div>
           ${upgradeBlock(id, nxt > now ? `Appetite −${pct(now)} → −${pct(nxt)}` : W.s.potMax)}`
        : `<p class="blurb">${esc(N.blurb)}</p><div class="note">${W.s.potNote(pct(nxt))}</div>${upgradeBlock(id)}`;
    } else if (p.type === 'circle') {
      body += st.lvl
        ? `${ritualList()}${upgradeBlock(id, W.s.circleUp)}`
        : `<p class="blurb">${esc(N.blurb)}</p><div class="note">${W.s.circleNote(ic('devotion'))}</div>${upgradeBlock(id)}`;
    }
    if (st.lvl && !TT.out) body = `<p class="blurb">${esc(N.blurb)}</p>` + body;
    return head(plotThumb(id), esc(N.name), sub) + body;
  },

  idol() {
    if (S.reign) return SHEETS.reign();
    const lvl = S.idol, chk = G.canUpgradeIdol(S), next = IDOL[lvl + 1], c = G.calc(S);
    let body = `<p class="blurb">${esc(W.types.idol.blurb)}</p>`;
    body += `<div class="stats">
      <div class="stat"><span>Building cap</span><b>Lv ${lvl}</b></div>
      <div class="stat"><span>All yields</span><b>×${c.mult.toFixed(2)}</b></div>
      ${S.favor ? `<div class="stat"><span>${W.w.favor}</span><b>${S.favor}</b></div>` : ''}
      ${S.marks ? `<div class="stat"><span>Keeper's Marks</span><b>${S.marks}</b></div>` : ''}
    </div>`;
    if (next) {
      const needs = G.idolNeeds(S);
      body += `<div class="card"><div class="card-b"><b>Level ${lvl + 1}: ${esc(W.idolTitles[lvl + 1])}</b>
        <div class="muted">Opens: ${esc(grantsText(lvl + 1))}. Every building may rise to level ${lvl + 1}.</div>
        ${needs.length ? `<div class="needs">${needs.map(n => `<button class="need ${n.met ? 'met' : ''}" data-act="plot" data-id="${n.id}">${n.met ? '✓' : '○'} ${esc(n.name)} Lv ${n.lvl}</button>`).join('')}</div>` : ''}
      </div></div>
      <button class="btn wide primary glow" data-act="idol" ${chk.ok ? '' : 'data-soft="1"'}>
        <span class="b-main">${W.w.deepen}</span><span class="b-cost">${costChips(next.cost)}</span></button>`;
    } else {
      body += `<div class="card"><div class="card-b"><b>${W.s.finaleTitle}</b>
        <div class="muted">${W.s.finaleBody(G.marksOnWake(S), pct(MARK_BONUS))}</div></div></div>
        <button class="btn wide primary glow" data-act="finale-ask"><span class="b-main">${W.s.finaleBtn}</span></button>`;
    }
    return head(plotThumb('idol'), esc(W.types.idol.name), `Level ${lvl} · ${esc(W.idolTitles[lvl])}`) + body;
  },

  // The Idol's sheet once the Sleeper is up: his terms, and the way out.
  reign() {
    const R = W.reign, ri = G.reignInfo(S), n = G.marksOnWake(S), full = S.pop <= REIGN.eatFloor;
    const body = `<p class="blurb">${R.blurb}</p>
      <div class="stats">
        <div class="stat"><span>${R.boon}</span><b>×${ri.boon}</b></div>
        <div class="stat bad"><span>${R.tribute}</span><b>−${pct(ri.tribute)}</b></div>
        <div class="stat"><span>${R.net}</span><b>×${ri.mult.toFixed(2)}</b></div>
      </div>
      <div class="stats">
        <div class="stat"><span>${R.nextRise}</span><b>${ri.nextRise > 0 ? fmtTime(ri.nextRise) : R.atMax}</b></div>
        <div class="stat"><span>${R.nextEat}</span><b>${full ? '—' : fmtTime(ri.nextEat)}</b></div>
        <div class="stat bad"><span>${R.eaten}</span><b>${ic('pop')}${ri.eaten}</b></div>
      </div>
      <div class="note">${R.taken}: <b>${fmt(ri.taken)}</b></div>
      <div class="card"><div class="card-b"><b>${R.turnTitle}</b>
        <div class="muted">${R.turnBody(n, pct(MARK_BONUS))}</div></div></div>
      <button class="btn wide danger glow" data-act="fight-ask" ${S._fight ? 'disabled' : ''}><span class="b-main">${ic('eye')} ${R.turnBtn}</span></button>`;
    return head(thumb('sleeper'), R.title, `${esc(W.idolTitles[MAX_IDOL])}`) + body;
  },

  village() {
    const rows = PLOTS.map(p => {
      const TT = TYPES[p.type], st = S.b[p.id], status = G.plotStatus(S, p.id);
      const chk = G.canUpgrade(S, p.id);
      let right;
      if (status === 'locked') right = `<span class="muted lockline">${ic('lock')}${W.w.idolPin} ${plotUnlock(p.id)}</span>`;
      else if (chk.capped || chk.max) right = `<span class="muted">${chk.max ? W.w.deepest : 'At cap'}</span>`;
      else {
        const cost = p.type === 'idol' ? IDOL[S.idol + 1].cost : G.upgradeCost(S, p.id);
        right = `<button class="btn small ${chk.ok ? 'primary' : ''}" data-act="${p.type === 'idol' ? 'idol' : 'upgrade'}" data-id="${p.id}" ${chk.ok ? '' : 'data-soft="1"'}>
          <span class="b-main">${st.lvl ? ic('up') : ic('hammer')}</span><span class="b-cost">${costChips(cost)}</span></button>`;
      }
      return `<div class="row ${status}" data-act="plot" data-id="${p.id}">${plotThumb(p.id)}
        <div class="row-b"><b>${esc(typeName(p.type))}</b><div class="muted">${status === 'built' ? `Level ${st.lvl}` : status === 'open' ? 'Ready to raise' : W.w.sealed}${TT.out && st.lvl ? ` · ${ic('pop')}${st.workers}/${slotsOf(st.lvl)}` : ''}</div></div>
        ${right}</div>`;
    }).join('');
    return head(`<div class="thumb glyph">${ic('village')}</div>`, W.w.TheVillage, W.s.villageSub(S.idol)) + `<div class="rows">${rows}</div>`;
  },

  flock() {
    const c = G.calc(S), cost = G.recruitCost(S), full = S.pop >= c.popCap;
    const openPosts = PRODUCERS.reduce((n, id) => n + (S.b[id].lvl ? slotsOf(S.b[id].lvl) - S.b[id].workers : 0), 0);
    let body = `<div class="stats">
        <div class="stat"><span>${W.w.Followers}</span><b>${ic('pop')}${S.pop}/${c.popCap}</b></div>
        <div class="stat"><span>${W.w.idle}</span><b>${c.idle}</b></div>
        <div class="stat"><span>${W.w.supper}</span><b>${ic('fish')}${fmtRate(-c.eat)}</b></div>
      </div>
      <button class="btn wide primary" data-act="recruit" ${full ? 'disabled' : G.canAfford(S, cost) ? '' : 'data-soft="1"'}>
        <span class="b-main">${full ? W.s.recruitFull : W.s.recruitBtn}</span>
        ${full ? '' : `<span class="b-cost">${costChips(cost)}</span>`}</button>
      <button class="btn wide" data-act="auto" ${c.idle > 0 && openPosts > 0 ? '' : 'disabled'}>Send the idle to work${c.idle ? ` (${c.idle})` : ''}</button>`;
    const jobs = PRODUCERS.filter(id => S.b[id].lvl > 0);
    body += `<h3>Posts</h3>` + (jobs.length ? `<div class="rows">${jobs.map(id => {
      const type = PLOT[id].type, N = W.types[type];
      return `<div class="row"><div class="thumb glyph">${ic(TYPES[type].out)}</div>
        <div class="row-b"><b>${N.job}</b><div class="muted">${esc(N.name)} · ${fmtRate(c.b[id].rate) || '0/s'}</div></div>${stepper(id)}</div>`;
    }).join('')}</div>` : `<div class="note">${W.s.noJobs}</div>`);
    body += `<h3>${W.w.Deacons}</h3>`;
    if (S.idol < 2) body += `<div class="note">${ic('lock')} ${W.s.deaconsNote}</div>`;
    else body += Object.keys(DEACONS).map(id => S.b[id].lvl > 0 ? deaconBlock(id)
      : `<div class="card dim"><div class="card-b"><b>${esc(W.deacons[id].name)}</b> <span class="muted">· ${esc(W.deacons[id].title)}</span><div class="muted">Waits for the ${esc(plotName(id))}.</div></div></div>`).join('');
    return head(`<div class="thumb glyph">${ic('flock')}</div>`, W.w.TheFlock, W.s.flockSub) + body;
  },

  rituals() {
    if (S.b.circle.lvl <= 0) {
      const locked = G.plotStatus(S, 'circle') === 'locked';
      return head(`<div class="thumb glyph">${ic('ritual')}</div>`, W.w.Rituals, 'The stones are not yet standing')
        + `<div class="note">${ic('lock')} ${locked ? W.s.ritualsLocked(plotUnlock('circle')) : W.s.ritualsOpen}</div>
           <button class="btn wide" data-act="plot" data-id="${locked ? 'idol' : 'circle'}">${locked ? W.s.goIdol : W.s.goCircle}</button>`;
    }
    return head(plotThumb('circle'), W.w.Rituals, W.s.ritualsSub(S.b.circle.lvl, S.favor, pct(S.favor * FAVOR_BONUS))) + ritualList();
  },

  menu() {
    const c = G.calc(S);
    return head(`<div class="thumb glyph">${ic(S.era === 2 ? 'sun' : 'moon')}</div>`, 'Hollowtide', W.tagline) + `
      <div class="toggles">
        <button class="btn ${S.settings.sfx ? 'primary' : ''}" data-act="toggle" data-id="sfx">Sound ${S.settings.sfx ? 'on' : 'off'}</button>
        <button class="btn ${S.settings.music ? 'primary' : ''}" data-act="toggle" data-id="music">Ambience ${S.settings.music ? 'on' : 'off'}</button>
      </div>
      <h3>This age: ${W.w.age}</h3>
      <div class="stats">
        <div class="stat"><span>${W.w.shore}</span><b>${fmtTime(S.t)}</b></div>
        <div class="stat"><span>Ages turned</span><b>${S.wakings}</b></div>
        <div class="stat"><span>Keeper's Marks</span><b>${S.marks}</b></div>
        <div class="stat"><span>Yields</span><b>×${c.mult.toFixed(2)}</b></div>
      </div>
      <div class="stats">${RES.map(r => `<div class="stat"><span>${W.res[r]}</span><b>${ic(r)}${fmt(S.life[r])}</b></div>`).join('')}</div>
      <h3>How it works</h3>
      <ul class="help">${W.s.help.map(l => `<li>${l}</li>`).join('')}</ul>
      <h3>Save</h3>
      <div class="toggles">
        <button class="btn" data-act="export">Copy save code</button>
        <button class="btn" data-act="import">Load save code</button>
      </div>
      <button class="btn wide danger" data-act="reset-ask">Abandon this shore (erase save)</button>
      <div class="note center">Hollowtide · early build${ads.mode() === 'placeholder' ? ' · ad placeholders on' : ''}</div>`;
  },
};

function ritualList() {
  const skipIn = G.skipReadyIn(S);
  return `<div class="rows">${Object.entries(RITUALS).map(([id, R]) => {
    const N = W.rituals[id], cost = G.ritualCost(S, id), cd = G.ritualReadyIn(S, id), on = G.buffLeft(S, id);
    let desc = N.desc;
    if (R.dur) desc += ` Lasts ${fmtTime(G.ritualDuration(S, id))}.`;
    if (id === 'tide') desc = W.s.tideDesc(G.tideMinutes(S));
    const few = id === 'offer' && S.pop <= 2;
    let btn;
    if (cd > 0) {
      // cooling: the wait, and (once the buff has run out) the rewarded way round it
      btn = `<div class="r-btns"><button class="btn small" disabled>${on > 0 ? `Active ${fmtTime(on)}` : fmtTime(cd)}</button>
        ${on <= 0 && skipIn <= 0 ? `<button class="btn small gold" data-act="skip" data-id="${id}">${adLabel('Ready now')}</button>` : ''}</div>`;
    } else {
      btn = `<button class="btn small primary" data-act="ritual" data-id="${id}" ${few ? 'disabled' : G.canAfford(S, cost) ? '' : 'data-soft="1"'}>${costChips(cost)}</button>`;
    }
    return `<div class="row ritual ${on > 0 ? 'active' : ''}"><div class="thumb glyph">${ic(R.icon)}</div>
      <div class="row-b"><b>${esc(N.name)}</b><div class="muted">${esc(desc)}</div></div>${btn}</div>`;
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
  audio.play(S.era === 2 ? 'bloom' : 'idol');
  world.idolPulse();
  banner(W.w.deepens, `Level ${r.lvl} · ${esc(W.idolTitles[r.lvl])}<br><span>${esc(grantsText(r.lvl))}</span>`);
  closeSheet();
  world.focus('idol');
  changed();
}

function doRitual(id) {
  const r = G.ritual(S, id);
  if (!r.ok) return fail(r);
  audio.play(id === 'offer' ? (S.era === 2 ? 'bloom' : 'offer') : 'ritual');
  if (id === 'offer') {
    world.sacrifice();
    closeSheet();
    if (S.era !== 2) world.focus('jetty');
    toast(W.s.offered(pct(S.favor * FAVOR_BONUS)), 'whisper');
  } else if (id === 'tide') {
    world.tideSwell();
    toast(`${W.s.tideGave} ${Object.entries(r.got).map(([k, v]) => `${ic(k)}+${fmt(v)}`).join(' ')}`, 'good');
  } else {
    toast(W.s.ritualRises(esc(W.rituals[id].name)), 'good');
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

// ---------- rewarded placements ----------
// Ask the ad layer; grant only if it says the reward was earned.
async function rewarded(placement, grant) {
  const ok = await ads.showRewarded(placement);
  if (!ok) { toast('No reward this time.', 'bad'); return; }
  grant();
}

function offerGift() {
  audio.play('gift');
  modal(`<h2>${W.s.giftTitle}</h2><p class="muted">${W.s.giftBody(Math.round(BOON.dur / 60))}</p>
    <div class="toggles"><button class="btn" data-act="modal-close">${W.s.giftNo}</button>
    <button class="btn gold" data-act="gift-yes">${adLabel(W.s.giftYes)}</button></div>`);
}

// ---------- the Sleeper ----------
// Pull back to take him in, and clear the level pins out of the way while we look.
function frameBoss(on) { world.frameBoss(on); document.body.classList.toggle('cine', on); }

function showFight(on) {
  $('#hud').classList.toggle('fighting', on);
  const el = $('#fight');
  el.hidden = !on;
  world.fighting = on;
  if (on) {
    const R = W.reign;
    el.innerHTML = `<div class="f-top"><b>${ic('eye')} ${R.fightName}</b><span id="f-pct"></span></div>
      <div class="f-bar"><i id="f-fill"></i></div>
      <div class="f-row"><span>${R.fightHint}</span><button class="btn small" data-act="retreat">${R.retreat}</button></div>`;
    refreshFight();
  }
}
function refreshFight() {
  const f = S._fight; if (!f) return;
  const k = Math.max(0, f.hp / f.max);
  $('#f-fill').style.width = (k * 100).toFixed(1) + '%';
  $('#f-pct').textContent = `${Math.ceil(k * 100)}%`;
}

function doWake() {
  const r = G.wake(S);
  if (!r.ok) return fail(r);
  closeModal(); closeSheet();
  audio.play('idol'); audio.play('slam');
  world.idolPulse();
  frameBoss(true);
  changed();                         // the world sees the reign and he rises
  banner(W.reign.banner, W.reign.bannerSub);
  setTimeout(() => { if (!S._fight) frameBoss(false); }, 7000);
}

function startFight() {
  const r = G.startFight(S);
  if (!r.ok) return fail(r);
  closeModal(); closeSheet();
  audio.play('slam');
  frameBoss(true);
  showFight(true);
  refreshPins();
}

function onStrike(x, y) {
  const r = G.strike(S);
  if (!r.ok) return;
  world.bossHit();
  audio.play('strike');
  floatText(x, y - 12, '✦', 'hit');
  refreshFight();
}

function winFight() {
  busy = true;
  showFight(false);
  audio.play('idol'); audio.play('slam');
  banner(W.reign.won);
  world.bossFall();
  setTimeout(turnAge, 2400);
}

// The age turns. Whatever era this was, the other one begins.
function turnAge() {
  const r = G.ascend(S);
  if (!r.ok) { busy = false; return fail(r); }
  busy = true; closeModal(); closeSheet();
  const grove = r.state.era === 2, fade = $('#fade');
  fade.className = grove ? 'on gold' : 'on';
  if (!grove) { audio.play('idol'); audio.play('offer'); world.idolPulse(); world.tideSwell(); }
  else audio.play('bloom');
  setTimeout(() => {
    S = r.state; G.save(S);
    applyEra(); resetWorld();
    fade.className = grove ? 'gold' : '';
    setTimeout(() => { fade.className = ''; }, 2600);
    modal(`<h2>${W.s.arriveTitle}</h2><p class="muted">${W.s.arriveBody}</p>
      <p>You carry <b>${S.marks}</b> ${marksWord(S.marks)}. All yields ×${(1 + S.marks * MARK_BONUS).toFixed(2)}.</p>
      <button class="btn wide primary" data-act="modal-close">${W.s.arriveBtn}</button>`, { dismiss: false });
    busy = false;
  }, 2600);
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
    audio.play('assign'); toast(`${r.placed} ${r.placed === 1 ? W.w.follower : W.w.followers} sent to work.`, 'good'); changed();
  },
  recruit() {
    const r = G.recruit(S);
    if (!r.ok) return fail(r);
    audio.play('recruit'); toast(W.s.recruited, 'good'); changed();
  },
  deacon(d) {
    const r = G.hireDeacon(S, d.id);
    if (!r.ok) return fail(r);
    audio.play('deacon');
    const name = esc(W.deacons[d.id].name);
    toast(r.hired ? W.s.deaconTook(name, esc(plotName(d.id))) : W.s.deaconMore(name), 'good');
    changed();
  },
  ritual(d) { doRitual(d.id); },
  skip(d) {
    rewarded('ritualSkip', () => {
      if (!G.skipCooldown(S, d.id).ok) return;
      audio.play('claim'); toast(`${esc(W.rituals[d.id].name)} is ready again.`, 'good'); changed();
    });
  },
  'gift-yes'() {
    closeModal();
    rewarded('boon', () => {
      G.grantBoon(S);
      audio.play('claim'); world.idolPulse();
      toast(W.s.giftGot, 'good'); changed();
    });
  },
  away2x() {
    const rep = awayRep;
    rewarded('away2x', () => {
      if (!G.doubleAway(S, rep).ok) return;
      audio.play('claim'); changed();
      if (modalOpen()) showAway(rep);
    });
  },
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
      G.stamp(S);
      audio.applySettings(S.settings); G.save(S); closeModal(); closeSheet(); showFight(false);
      applyEra(); resetWorld(); toast('Save loaded.', 'good');
    } catch (e) { toast('That code does not open anything.', 'bad'); audio.play('deny'); }
  },
  'reset-ask'() {
    modal(`<h2>Abandon this shore?</h2><p class="muted">Everything is erased: every building, every follower, every mark, every age. This cannot be undone.</p>
      <div class="toggles"><button class="btn" data-act="modal-close">Stay</button><button class="btn danger" data-act="reset-go">Erase it all</button></div>`);
  },
  'reset-go'() {
    G.wipe(); S = G.newGame({ settings: S.settings }); G.save(S);
    closeModal(); closeSheet(); showFight(false);
    applyEra(); resetWorld(); showIntro();
  },
  // the end of the age: wake him (the Deep) or let the seed fall (the Grove)
  'finale-ask'() {
    const n = G.marksOnWake(S);
    modal(`<h2>${W.s.finaleAskTitle}</h2><p class="muted">${W.s.finaleAskBody(n, pct(n * MARK_BONUS))}</p>
      <div class="toggles"><button class="btn" data-act="modal-close">Not yet</button><button class="btn primary glow" data-act="finale-go">${W.s.finaleAskYes}</button></div>`);
  },
  'finale-go'() {
    if (busy) return;
    if (S.era === 1) return doWake();
    if (!G.canAscend(S)) return fail({ why: W.m.notReady });
    turnAge();
  },
  'fight-ask'() {
    const R = W.reign;
    modal(`<h2>${R.askTitle}</h2><p class="muted">${R.askBody}</p>
      <div class="toggles"><button class="btn" data-act="modal-close">${R.askNo}</button><button class="btn danger glow" data-act="fight-go">${R.askYes}</button></div>`);
  },
  'fight-go'() { if (!busy) startFight(); },
  retreat() {
    if (!G.retreat(S).ok) return;
    showFight(false); frameBoss(false);
    toast(W.reign.retreated, 'whisper'); audio.play('deny'); changed();
  },
  'modal-close'() { closeModal(); audio.play('tap'); },
  begin() {
    audio.unlock(); audio.applySettings(S.settings); audio.setEra(S.era);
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
  const I = W.intro;
  if (!I) { S.seenIntro = true; return; }
  modal(`<h2>${I.title}</h2><p class="muted">${I.p1}</p><p class="muted">${I.p2}</p>
    <button class="btn wide primary" data-act="intro-done">${I.btn}</button>`, { dismiss: false });
}

function showAway(rep) {
  const gains = Object.entries(rep.gained).filter(([, v]) => v > 0);
  if (rep.span < 60 || (!gains.length && !rep.waiting && !rep.eaten)) return;
  awayRep = rep;
  const k = rep.doubled ? 2 : 1;
  modal(`<h2>While you were away</h2>
    <p class="muted">${W.s.awayPassed(fmtTime(rep.span), rep.capped)}</p>
    ${gains.length ? `<div class="away">${gains.map(([r, v]) => `<span class="chip gain">${ic(r)}+${fmt(v * k)}</span>`).join('')}</div>` : ''}
    ${rep.doubled ? `<p class="muted good-t">Doubled.</p>` : ''}
    ${rep.waiting ? `<p class="muted">${rep.waiting} building${rep.waiting === 1 ? ' has' : 's have'} a harvest waiting to be collected.</p>` : ''}
    ${rep.eaten && W.reign ? `<p class="muted warn-t">${W.reign.awayEaten(rep.eaten)}</p>` : ''}
    ${S.starving ? `<p class="muted warn-t">${W.s.awayHungry}</p>` : ''}
    ${gains.length && !rep.doubled && ads.isReady('away2x') ? `<button class="btn wide gold" data-act="away2x">${adLabel('Double it')}</button>` : ''}
    <button class="btn wide primary" data-act="modal-close">Back to it</button>`);
}

// Dress everything for the save's era: words, colours, icons, the island itself.
function applyEra() {
  W = setEra(S.era);
  document.body.dataset.era = String(S.era);
  if (world) world.setEra(S.era);
  buildHud(); buildPins();
  const tl = $('#splash .tag-line');
  if (tl) tl.textContent = W.tagline;
  audio.setEra(S.era);
}

function resetWorld() {
  world.clear(); document.body.classList.remove("cine");
  world.sync(S);
  for (let i = 0; i < 3; i++) world.spawnPickup(i < 2 ? 'driftwood' : null);
  lastQuestHtml = ''; lastPills = '';
  refreshHud(); refreshPins();
}

// ---------- world hooks ----------
function onPickup(pk, x, y) {
  if (pk.kind === 'gift') { world.removePickup(pk, true); offerGift(); return; }
  const r = G.pickup(S, pk.kind);
  world.removePickup(pk, true);
  audio.play(pk.kind === 'school' ? 'splash' : pk.kind === 'trinket' ? 'coin' : 'pickup');
  floatText(x, y - 14, `${ic(r.res)}+${fmt(r.amt)}`, 'gain');
  changed();
}
function onPlot(id) {
  audio.play('tap');
  const status = G.plotStatus(S, id);
  if (status === 'locked') { toast(`${ic('lock')} ${W.s.lockedToast(esc(plotName(id)), plotUnlock(id))}`); return; }
  world.focus(id, 0.2);
  openSheet('plot', id);
}

// ---------- boot + loop ----------
export async function boot() {
  S = G.load();
  boot.away = null;
  if (S) {
    const away = G.awaySeconds(S);
    if (away > 5) boot.away = G.catchUp(S, away);
  } else {
    S = G.newGame();
  }
  G.stamp(S);
  W = setEra(S.era);
  world = new World($('#c3d'), { onPickup, onPlot, onStrike, onGround: () => { if (sheet) closeSheet(); }, onTaken: () => audio.play(S.era === 2 ? 'pickup' : 'splash') }, S.era);
  applyEra();
  world.sync(S);
  for (let i = 0; i < 3; i++) world.spawnPickup(i < 2 ? 'driftwood' : null);
  refreshHud(); refreshPins();
  $('#splash').classList.add('ready');
  window.__ht = { get S() { return S; }, world, G, ads };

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
  document.addEventListener('visibilitychange', () => { if (document.hidden) { G.stamp(S); G.save(S); } });
  addEventListener('pagehide', () => { G.stamp(S); G.save(S); });

  let last = performance.now();
  const frame = now => {
    let dt = (now - last) / 1000; last = now;
    if (dt > 5) {
      const rep = G.catchUp(S, dt * SPEED);
      if (dt > 90 && !modalOpen() && !$('#splash') && !busy) showAway(rep);
      changed();
      dt = 0.016;
    } else {
      G.tick(S, dt * SPEED);
    }
    G.stamp(S);

    // what the simulation did on its own: the Sleeper feeding
    if (S._events && S._events.length) {
      const evs = S._events; S._events = [];
      for (const ev of evs) {
        if (ev.type === 'devoured') { world.snatch(); toast(W.reign.devoured, 'whisper'); audio.play('slam'); }
      }
      changed();
    }
    // the fight runs on the wall clock
    if (S._fight && !S._fight.won) {
      for (const ev of G.fightTick(S, Math.min(dt, 0.25))) {
        if (ev.type === 'won') { winFight(); break; }
        audio.play('slam'); world.shake = Math.max(world.shake, 0.8);
        if (ev.took) { world.snatch(); toast(W.reign.slam, 'bad'); changed(); }
        else toast(W.reign.heal, 'bad');
      }
      refreshFight();
    }
    // the gift on the shore: now and then, once the opening is done and no boon is running
    if (S.q >= 8 && !busy && !S._fight && G.boonLeft(S) <= 0 && !world.pickups.some(p => p.kind === 'gift')) {
      giftTimer -= dt;
      if (giftTimer <= 0) {
        giftTimer = GIFT_EVERY[0] + Math.random() * (GIFT_EVERY[1] - GIFT_EVERY[0]);
        if (ads.isReady('boon')) world.spawnPickup('gift');
      }
    }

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
      if (!sheet && !modalOpen() && !$('#splash') && !S._fight && !busy) { toast(`<i>${esc(W.whispers[Math.floor(Math.random() * W.whispers.length)])}</i>`, 'whisper'); audio.play('whisper'); }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
