// ============================================================
// HOLLOWTIDE — rewarded ads, behind one small door. The game
// only ever asks "show a rewarded ad for <placement>" and gets
// back whether the reward was earned. Three ways to answer:
//
//   free         (default on the web) no ad; the reward is
//                simply granted. Buttons carry no "watch" mark.
//   placeholder  (?ads=test) a fake three-second ad card, to
//                see where placements sit and how they feel.
//   native       an app shell provides the real thing by
//                defining, before the game loads:
//                  window.HollowtideAds = {
//                    showRewarded(placement) -> Promise<boolean>,
//                    isReady?(placement) -> boolean,
//                  }
//                (e.g. a Capacitor plugin wrapping AdMob.)
//
// Every placement is opt-in and gives something extra; nothing
// in the game is withheld until an ad is watched.
// ============================================================

export const PLACEMENTS = {
  away2x:     'Double what the flock brought in while the game was closed.',
  boon:       'The gift on the shore: all yields x2 for ten minutes (stacks to thirty).',
  ritualSkip: 'Make one ritual ready again at once (one skip every ten minutes).',
};

const forced = new URLSearchParams(location.search).get('ads');
const bridge = () => (window.HollowtideAds && typeof window.HollowtideAds.showRewarded === 'function' ? window.HollowtideAds : null);

export const mode = () => (bridge() ? 'native' : forced === 'test' ? 'placeholder' : 'free');
export const isAd = () => mode() !== 'free';
export function isReady(placement) {
  const b = bridge();
  if (b && typeof b.isReady === 'function') { try { return !!b.isReady(placement); } catch (e) { return false; } }
  return true;
}

// Counts per placement, for tuning where ads earn their keep.
export const stats = {};
const count = (placement, what) => { const s = stats[placement] || (stats[placement] = { asked: 0, rewarded: 0 }); s[what] += 1; };

let busy = false;
export async function showRewarded(placement) {
  if (busy) return false;
  busy = true; count(placement, 'asked');
  let ok = false;
  try {
    const m = mode();
    if (m === 'native') ok = !!(await bridge().showRewarded(placement));
    else if (m === 'placeholder') ok = await placeholder(placement);
    else ok = true;
  } catch (e) { console.warn('rewarded ad failed', placement, e); ok = false; }
  busy = false;
  if (ok) count(placement, 'rewarded');
  return ok;
}

function placeholder(placement) {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.id = 'adwall';
    el.innerHTML = `<div class="ad-card"><div class="ad-tag">Ad placeholder</div>
      <div class="ad-name">${placement}</div><div class="ad-what">${PLACEMENTS[placement] || ''}</div>
      <div class="ad-bar"><i></i></div><button class="btn small ad-skip">Close (no reward)</button></div>`;
    document.body.appendChild(el);
    const done = ok => { clearTimeout(timer); el.remove(); resolve(ok); };
    const timer = setTimeout(() => done(true), 3000);
    el.querySelector('.ad-skip').addEventListener('click', e => { e.stopPropagation(); done(false); });
    requestAnimationFrame(() => el.classList.add('run'));
  });
}
