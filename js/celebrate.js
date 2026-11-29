// Animations : paliers de trophée, clin d'œil du tapir, toasts, vibrations.

import { tapirImg } from './tapir.js';
import { pick } from './messages.js';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function vibrate(pattern, enabled) {
  if (!enabled || !('vibrate' in navigator)) return;
  try { navigator.vibrate(pattern); } catch { /* ignoré */ }
}

export const VIBES = {
  session: 35,
  silver: [80, 60, 80],
  gold: [120, 70, 120, 70, 200],
  rainbow: [150, 60, 150, 60, 150, 60, 400],
};

function fireConfetti(tier) {
  const c = window.confetti;
  if (!c) return;
  const base = { disableForReducedMotion: true, zIndex: 85 };
  if (tier === 'silver') {
    c({ ...base, particleCount: 60, spread: 60, origin: { y: 0.6 }, colors: ['#E8EEF2', '#B8C4CC', '#F5F5F0', '#9FB0BA'] });
  } else if (tier === 'gold') {
    c({ ...base, particleCount: 140, spread: 90, origin: { y: 0.6 }, colors: ['#F2B90F', '#FFD84D', '#F7931E', '#FFF2B0'] });
    setTimeout(() => c({ ...base, particleCount: 80, angle: 60, spread: 70, origin: { x: 0 } }), 300);
    setTimeout(() => c({ ...base, particleCount: 80, angle: 120, spread: 70, origin: { x: 1 } }), 450);
  } else {
    const colors = ['#ff5f6d', '#ffc371', '#f9f871', '#4ade80', '#60a5fa', '#c084fc'];
    const end = Date.now() + 2600;
    (function frame() {
      c({ ...base, particleCount: 7, angle: 60, spread: 65, origin: { x: 0, y: 0.7 }, colors });
      c({ ...base, particleCount: 7, angle: 120, spread: 65, origin: { x: 1, y: 0.7 }, colors });
      c({ ...base, particleCount: 4, spread: 160, startVelocity: 25, origin: { x: Math.random(), y: -0.1 }, gravity: 0.8, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
  }
}

const TIER_TEXT = {
  silver: { kind: 'palierArgent', title: 'Trophée d’argent', vibe: VIBES.silver, duration: 4200 },
  gold: { kind: 'palierOr', title: 'Trophée d’or', vibe: VIBES.gold, duration: 5200 },
  rainbow: { kind: 'palierMulticolore', title: 'Trophée multicolore', vibe: VIBES.rainbow, duration: 6200 },
};

// ---------- Catalogue de scènes ----------
// Chaque situation tire au hasard une entrée, des accessoires et une onomatopée, sans répéter la précédente.

const last = new Map();
/** Tire un élément au hasard, différent du précédent tirage pour la même clé. */
export function pickNoRepeat(key, list) {
  if (list.length <= 1) return list[0];
  let v;
  do { v = list[Math.floor(Math.random() * list.length)]; } while (v === last.get(key));
  last.set(key, v);
  return v;
}

const ONOMATO = {
  course: ['VROUM !', 'ZOOM !', 'FIUUU !', 'TAC TAC TAC !'],
  natation: ['SPLASH !', 'PLOUF !', 'GLOU GLOU !'],
  jjt: ['OSS !', 'HAJIME !', 'TAP TAP !'],
  muscu: ['HAN !', 'POWER !', 'GRRR !'],
  velo: ['DRING DRING !', 'VROUM !'],
  routine: ['DRING !', 'HOP !', 'ET HOP !'],
  medal: ['YES !', 'BRAVO !', 'TOP !'],
  hello: ['COUCOU !', 'HÉ !', 'YO !'],
  generic: ['BOUM !', 'YES !', 'POW !', 'HOP !'],
  silver: ['WOUHOU !', 'ARGENT !', 'CLING !'],
  gold: ['EN OR !', 'BINGO !', 'CHAMPION !'],
  rainbow: ['LÉGENDAIRE !', 'WAOUH !', 'COSMIQUE !'],
};

/** Accessoires dessinés autour du tapir selon la situation. */
function propsHtml(kind, extra = '') {
  const stars = (n, ch = '✦') => Array.from({ length: n }, (_, i) => `<i class="p-star" style="--i:${i}">${ch}</i>`).join('');
  switch (kind) {
    case 'course': return `<div class="p-speed"><i></i><i></i><i></i><i></i></div>${stars(3)}`;
    case 'velo': return `<div class="p-speed"><i></i><i></i><i></i><i></i></div><i class="p-emoji" style="--x:10%;--y:70%">🚲</i>`;
    case 'natation': return `<div class="p-waves"></div>${Array.from({ length: 6 }, (_, i) => `<i class="p-bubble" style="--i:${i}"></i>`).join('')}`;
    case 'jjt': return `${stars(5, '✸')}<i class="p-emoji" style="--x:8%;--y:20%">🥋</i>`;
    case 'muscu': return `${stars(4, '💥')}`;
    case 'routine': return `<i class="p-emoji p-ring" style="--x:6%;--y:16%">⏰</i>${stars(4)}`;
    case 'medal': return `${stars(6, '⭐')}<i class="p-emoji p-float" style="--x:4%;--y:10%">${extra}</i>`;
    case 'hello': return `<i class="p-emoji p-wave" style="--x:8%;--y:18%">👋</i>`;
    default: return stars(5, '✨');
  }
}

/** Devine le type de scène à partir d'une activité. */
export function sceneKindFor(activity) {
  if (!activity) return 'generic';
  const id = String(activity.id || '');
  const lbl = String(activity.label || '').toLowerCase();
  if (id === 'course' || /course|run|footing|trail/.test(lbl)) return 'course';
  if (id === 'jjt' || /jiu|judo|lutte|grappling|bjj/.test(lbl)) return 'jjt';
  if (/nata|nage|piscine|swim/.test(lbl)) return 'natation';
  if (/muscu|halt|fitness|crossfit|renfo/.test(lbl)) return 'muscu';
  if (/vélo|velo|bike|cycl/.test(lbl)) return 'velo';
  if (activity.equivalentTo === 'course') return 'course';
  return 'generic';
}

const ENTRANCES = ['corner', 'bottom', 'left', 'drop', 'peek'];
let sceneTimer = null;

/**
 * Petite scène du tapir dans un coin de l'écran (séance validée, médaille, retour…).
 * Le message reste affiché ~5 s ; un toucher la fait partir plus tôt.
 */
export function tapirScene({ kind = 'generic', message = '', extra = '', duration = 5200, pose = 'flex' } = {}) {
  const root = document.getElementById('wink');
  const entrance = pickNoRepeat('entrance', ENTRANCES);
  const pow = pickNoRepeat('pow-' + kind, ONOMATO[kind] || ONOMATO.generic);
  const side = entrance === 'left' ? 'side-left' : 'side-right';
  root.className = side;
  root.innerHTML = `
    <div class="scene e-${entrance} k-${kind}" style="--dur:${duration}ms" role="status">
      ${message ? `<div class="bubble">${message}</div>` : ''}
      <div class="scene-stage">
        <div class="scene-props">${propsHtml(kind, extra)}</div>
        ${tapirImg(pose, { cls: 'scene-tapir' })}
        <span class="scene-pow">${pow}</span>
      </div>
    </div>`;
  const el = root.firstElementChild;
  const end = () => { if (root.firstElementChild === el) root.innerHTML = ''; };
  el.addEventListener('click', () => { el.classList.add('leave'); setTimeout(end, 350); });
  clearTimeout(sceneTimer);
  sceneTimer = setTimeout(end, reduced() ? Math.min(duration, 4000) : duration);
}

/** Le tapir de l'en-tête réagit quand on le touche. */
export function headerReact(img) {
  if (!img) return;
  const anims = ['r-wiggle', 'r-flex', 'r-jump', 'r-spin'];
  const a = pickNoRepeat('header', anims);
  img.classList.remove(...anims);
  void img.offsetWidth;
  img.classList.add(a);
  setTimeout(() => img.classList.remove(a), 1000);
}

/**
 * Grande célébration de palier : tapir + trophée au centre + confettis,
 * puis le trophée « se range » dans le bloc semaine (getTarget renvoie l'élément cible).
 */
export function celebrateTier(tier, { vibrations, getTarget, sub = '' } = {}) {
  const t = TIER_TEXT[tier];
  if (!t) return Promise.resolve();
  const root = document.getElementById('celebration');
  const pose = tier === 'silver' ? 'flex' : 'trophee';
  const entry = pickNoRepeat('tier-entry', ['v-hop', 'v-drop', 'v-spin', 'v-zoom']);
  const trophyIn = pickNoRepeat('tier-trophy', ['t-pop', 't-fall', 't-slide']);
  const pow = pickNoRepeat('pow-' + tier, ONOMATO[tier]);
  root.innerHTML = `
    <div class="celebrate ${tier} ${entry} ${trophyIn}" role="dialog" aria-label="${t.title}">
      <div class="stage">
        <div class="halo"></div>
        <div class="burst">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
        ${tapirImg(pose)}
        <div class="drops"><i></i><i></i><i></i><i></i></div>
        <span class="big-trophy trophy t-${tier}">🏆</span>
        <span class="tier-pow">${pow}</span>
      </div>
      <div class="msg">${pick(t.kind)}</div>
      <div class="sub">${sub}</div>
    </div>`;
  vibrate(t.vibe, vibrations);
  fireConfetti(tier);

  return new Promise((resolve) => {
    const el = root.firstElementChild;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      flyTrophy(el.querySelector('.big-trophy'), tier, getTarget && getTarget());
      el.classList.add('out');
      setTimeout(() => { root.innerHTML = ''; resolve(); }, 800);
    };
    el.addEventListener('click', finish);
    setTimeout(finish, reduced() ? 1800 : t.duration);
  });
}

function flyTrophy(src, tier, target) {
  if (!src || !target || reduced()) return;
  const a = src.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!b.width) return;
  const fly = document.createElement('span');
  fly.className = `flying-trophy trophy t-${tier}`;
  fly.textContent = '🏆';
  fly.style.left = `${a.left}px`;
  fly.style.top = `${a.top}px`;
  document.body.appendChild(fly);
  requestAnimationFrame(() => {
    const scale = Math.max(0.25, b.height / a.height);
    fly.style.transformOrigin = 'top left';
    fly.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${scale})`;
  });
  setTimeout(() => {
    fly.remove();
    target.classList.add('medal-pop');
    setTimeout(() => target.classList.remove('medal-pop'), 800);
  }, 850);
}

/** Le tapir fait un clin d'œil depuis le coin de l'écran. */
export function wink(message, opts = {}) {
  tapirScene({ kind: 'medal', message: `${message} 😉`, ...opts });
}

let toastTimer = null;
/** Petit message en bas de l'écran, avec action facultative (ex. « Annuler »). */
export function toast(message, action) {
  const root = document.getElementById('toast');
  root.innerHTML = `<div class="toast-inner"><span>${message}</span>${action ? `<button type="button">${action.label}</button>` : ''}</div>`;
  root.classList.add('show');
  if (action) root.querySelector('button').onclick = () => { hide(); action.run(); };
  clearTimeout(toastTimer);
  function hide() { root.classList.remove('show'); }
  toastTimer = setTimeout(hide, action ? 7000 : 4200);
}

export function popMedal(el) {
  if (!el) return;
  el.classList.remove('medal-pop');
  void el.offsetWidth;
  el.classList.add('medal-pop');
}
