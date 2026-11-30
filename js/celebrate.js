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
  silver: { kind: 'palierArgent', title: 'Trophée d’argent', big: 'TROPHÉE D’ARGENT', vibe: VIBES.silver, duration: 5500 },
  gold: { kind: 'palierOr', title: 'Trophée d’or', big: 'TROPHÉE D’OR', vibe: VIBES.gold, duration: 6500 },
  rainbow: { kind: 'palierMulticolore', title: 'Trophée multicolore', big: 'TROPHÉE MULTICOLORE', vibe: VIBES.rainbow, duration: 8000 },
};

/** Pluie de confettis qui couvre tout l'écran pendant la célébration (plus longue pour les hauts paliers). */
function confettiRain(tier) {
  const c = window.confetti;
  if (!c) return;
  const base = { disableForReducedMotion: true, zIndex: 85 };
  const colors = { silver: ['#E8EEF2', '#B8C4CC', '#F5F5F0', '#9FB0BA'], gold: ['#F2B90F', '#FFD84D', '#F7931E', '#FFF2B0'] }[tier]
    || ['#ff5f6d', '#ffc371', '#f9f871', '#4ade80', '#60a5fa', '#c084fc'];
  const len = { silver: 1800, gold: 3200, rainbow: 5200 }[tier];
  const end = Date.now() + len;
  (function frame() {
    c({ ...base, particleCount: tier === 'silver' ? 2 : 4, spread: 140, startVelocity: 20, ticks: 300, gravity: 0.7, origin: { x: Math.random(), y: -0.05 }, colors });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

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
  course: ['VROUM !', 'ZOOM !', 'FIUUU !', 'TAC TAC TAC !', 'SWOUSH !'],
  natation: ['SPLASH !', 'PLOUF !', 'GLOU GLOU !', 'FLOP !'],
  jjt: ['OSS !', 'HAJIME !', 'TAP TAP !', 'BAM !'],
  muscu: ['HAN !', 'POWER !', 'GRRR !', 'BOUM !'],
  velo: ['DRING DRING !', 'VROUM !', 'ZIOU !'],
  routine: ['DRING !', 'HOP !', 'ET HOP !', 'STRETCH !', 'DEBOUT !'],
  medal: ['YES !', 'BRAVO !', 'TOP !', 'CLING !', 'BIM !'],
  medalRainbow: ['ARC-EN-CIEL !', 'TRIPLÉ !', 'WAOUH !', 'FABULEUX !'],
  video: ['ACTION !', 'MOTEUR !', 'PLAY !', 'CLAP !'],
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
    case 'medalRainbow': return `<div class="p-rainbow"></div>${stars(8, '🌈')}<i class="p-emoji p-float" style="--x:4%;--y:6%">🏅</i>`;
    case 'video': return `<i class="p-emoji p-ring" style="--x:6%;--y:14%">🎬</i>${stars(4, '▶')}`;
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
  if (document.querySelector('#celebration .celebrate')) return; // la grande célébration a la priorité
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
 * Grande célébration de palier, en plein écran : rayons, trophée géant, tapir, onomatopée, confettis,
 * puis le trophée « se range » dans le bloc semaine (getTarget renvoie l'élément cible).
 * Un toucher la fait partir plus tôt.
 */
export function celebrateTier(tier, { vibrations, getTarget, sub = '' } = {}) {
  const t = TIER_TEXT[tier];
  if (!t) return Promise.resolve();
  const root = document.getElementById('celebration');
  document.getElementById('wink').innerHTML = ''; // pas de petit tapir par-dessus
  const pose = tier === 'silver' ? 'flex' : 'trophee';
  const entry = pickNoRepeat('tier-entry', ['v-hop', 'v-drop', 'v-spin', 'v-zoom']);
  const trophyIn = pickNoRepeat('tier-trophy', ['t-pop', 't-fall', 't-slide']);
  const pow = pickNoRepeat('pow-' + tier, ONOMATO[tier]);
  const sparks = Array.from({ length: 14 }, (_, i) => `<i style="--i:${i};--x:${(i * 37) % 100}%;--y:${(i * 53) % 90}%">${i % 3 ? '✦' : '★'}</i>`).join('');
  root.innerHTML = `
    <div class="celebrate fs ${tier} ${entry} ${trophyIn}" role="dialog" aria-label="${t.title}" style="--dur:${t.duration}ms">
      <div class="fs-rays" aria-hidden="true"></div>
      <div class="fs-glow" aria-hidden="true"></div>
      <div class="fs-sparks" aria-hidden="true">${sparks}</div>
      <div class="fs-pow" aria-hidden="true">${pow}</div>
      <div class="stage">
        <div class="halo"></div>
        <div class="burst">${Array.from({ length: 12 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
        <span class="big-trophy trophy t-${tier}">🏆</span>
        ${tapirImg(pose, { cls: 'fs-tapir' })}
        <div class="drops"><i></i><i></i><i></i><i></i></div>
      </div>
      <div class="fs-title">${t.big}</div>
      <div class="msg">${pick(t.kind)}</div>
      <div class="sub">${sub}</div>
      <div class="fs-hint">Touche pour continuer</div>
      <div class="fs-timer" aria-hidden="true"></div>
    </div>`;
  vibrate(t.vibe, vibrations);
  fireConfetti(tier);
  confettiRain(tier);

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
    // petit délai avant d'accepter le toucher, pour ne pas fermer par erreur avec le doigt encore posé
    setTimeout(() => el.addEventListener('click', finish), 700);
    setTimeout(finish, reduced() ? 2500 : t.duration);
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

/** Médaille multicolore du jour : scène du tapir avec halo arc-en-ciel et petite gerbe de confettis. */
export function rainbowMedalScene(message, { vibrations } = {}) {
  tapirScene({ kind: 'medalRainbow', message, duration: 6000 });
  vibrate([60, 40, 60, 40, 120], vibrations);
  const c = window.confetti;
  if (!c) return;
  const colors = ['#ff5f6d', '#ffc371', '#f9f871', '#4ade80', '#60a5fa', '#c084fc'];
  c({ disableForReducedMotion: true, zIndex: 85, particleCount: 70, spread: 70, angle: 115, startVelocity: 45, origin: { x: 0.9, y: 0.85 }, colors });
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
