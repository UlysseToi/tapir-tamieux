// Tapir Tamieux — moteur de calcul (fonctions pures, testées dans tests/engine.test.js)
// Les points, médailles, pourcentages et trophées sont TOUJOURS recalculés à partir des données brutes.

export const DATA_VERSION = 3;

export const TIERS = ['silver', 'gold', 'rainbow'];

export const MODES = ['maison', 'mixte', 'tournee']; // ordre d'affichage

/** Seuils par défaut des trophées de la semaine (en points). Multicolore = or + RAINBOW_BONUS. */
export const DEFAULT_TIERS = {
  maison: { gold: 43, silver: 27 }, // or : 3 JJT + 2 courses + 5 routines pleines ; argent : 2 JJT + 1 course + 5 routines à 2 pts
  tournee: { gold: 20, silver: 13 }, // or : 5 routines à 2 pts + 2 courses ; argent : 4 routines à 2 pts + 1 course
  mixte: { gold: 35, silver: 22 }, // or : 2 JJT + 2 courses + 3 routines à 3 + 2 à 2 ; argent : 1 JJT + 1 course + 3 à 3 + 2 à 1
};

/**
 * « Recettes » des seuils : ce à quoi correspond chaque total (séances de jiu-jitsu, courses,
 * routines à 3 / 2 / 1 point). Le total en points est calculé à partir de la recette,
 * sauf si l'utilisateur l'a saisi directement (custom: true).
 */
export const RECIPE_KEYS = ['jjt', 'course', 'r3', 'r2', 'r1'];
export const DEFAULT_RECIPES = {
  maison: {
    gold: { jjt: 3, course: 2, r3: 5, r2: 0, r1: 0 },
    silver: { jjt: 2, course: 1, r3: 0, r2: 5, r1: 0 },
  },
  tournee: {
    gold: { jjt: 0, course: 2, r3: 0, r2: 5, r1: 0 },
    silver: { jjt: 0, course: 1, r3: 0, r2: 4, r1: 0 },
  },
  mixte: {
    gold: { jjt: 2, course: 2, r3: 3, r2: 2, r1: 0 },
    silver: { jjt: 1, course: 1, r3: 3, r2: 0, r1: 2 },
  },
};

/** Points d'une recette avec le barème actuel des activités. */
export function recipePoints(settings, r) {
  if (!r) return 0;
  return (
    (r.jjt || 0) * activityPoints(settings, 'jjt') +
    (r.course || 0) * activityPoints(settings, 'course') +
    (r.r3 || 0) * 3 + (r.r2 || 0) * 2 + (r.r1 || 0) * 1
  );
}

export function defaultTiersWithRecipes() {
  const out = {};
  for (const m of Object.keys(DEFAULT_TIERS)) {
    out[m] = { ...DEFAULT_TIERS[m], recipes: structuredCloneSafe(DEFAULT_RECIPES[m]), custom: { gold: false, silver: false } };
  }
  return out;
}

/**
 * Catégories qu'une activité peut demander dans sa fiche de séance (toutes facultatives,
 * sans effet sur les points). La note libre est toujours proposée.
 * - types simples : distance (km), duration, weight (kg), sets (séries), reps (répétitions)
 * - 'choices' : liste de choix multiples définie par l'utilisateur (ex. zones travaillées en muscu)
 * - 'number' : autre nombre avec libellé et unité (ex. dénivelé en m)
 * - 'text' : zone de texte libre avec libellé (ex. « Exercices », « Programme »)
 */
export const SIMPLE_FIELDS = {
  distance: { label: 'Distance', unit: 'km', emoji: '📏' },
  duration: { label: 'Durée', unit: '', emoji: '⏱️' },
  weight: { label: 'Poids', unit: 'kg', emoji: '🏋️' },
  sets: { label: 'Séries', unit: '', emoji: '🔢' },
  reps: { label: 'Répétitions', unit: '', emoji: '🔁' },
};

/**
 * Infos qu'on peut noter à côté de chaque case cochée d'une catégorie « cases à cocher »
 * (ex. muscu : Bras → 4 séries × 12 reps à 20 kg). Stockées dans session.choiceDetails[idCatégorie][choix].
 */
export const DETAIL_METRICS = {
  sets: { label: 'Séries', short: 'séries', key: 'sets' },
  reps: { label: 'Reps', short: 'reps', key: 'reps' },
  weight: { label: 'Poids (kg)', short: 'kg', key: 'weightKg' },
  duration: { label: 'Durée', short: 'durée', key: 'durationMin' },
  distance: { label: 'Distance (km)', short: 'km', key: 'distanceKm' },
  text: { label: 'Info', short: 'info', key: 'text' },
};

/** Identifiant de stockage d'une catégorie dans une séance. */
export function fieldKey(f) {
  return f.type === 'choices' || f.type === 'number' || f.type === 'text' ? f.id : f.type;
}

/** Catégories d'une activité (avec repli pour les anciennes données). */
export function activityFields(a) {
  if (!a) return [];
  if (Array.isArray(a.fields)) return a.fields;
  if (a.id === 'jjt') return [];
  return a.hasDistance ? [{ type: 'distance' }, { type: 'duration' }] : [{ type: 'duration' }];
}

export function hasField(a, type) {
  return activityFields(a).some((f) => f.type === type);
}

/** Modèles proposés à la création d'une activité. */
export const ACTIVITY_TEMPLATES = [
  {
    label: 'Muscu', emoji: '🏋️', equivalentTo: 'course',
    fields: [
      { type: 'choices', id: 'c-zones', label: 'Zones travaillées', options: ['Bras', 'Pecs', 'Dos', 'Épaules', 'Jambes', 'Abdos', 'Fessiers'], details: ['sets', 'reps', 'weight'] },
      { type: 'text', id: 't-exercices', label: 'Exercices' },
      { type: 'duration' },
    ],
  },
  { label: 'Vélo', emoji: '🚴', equivalentTo: 'course', fields: [{ type: 'distance' }, { type: 'duration' }, { type: 'number', id: 'n-denivele', label: 'Dénivelé', unit: 'm' }] },
  { label: 'Escalade', emoji: '🧗', equivalentTo: 'course', fields: [{ type: 'duration' }, { type: 'choices', id: 'c-type', label: 'Type', options: ['Bloc', 'Voie', 'Extérieur'] }] },
  { label: 'Randonnée', emoji: '🥾', equivalentTo: 'course', fields: [{ type: 'distance' }, { type: 'duration' }, { type: 'number', id: 'n-denivele', label: 'Dénivelé', unit: 'm' }] },
];

export const ROUTINE_GROUPS = [
  { id: 'etirement', label: 'Étirements' },
  { id: 'renfo', label: 'Renfo' },
  { id: 'autre', label: 'Autre' },
];

export function defaultSettings() {
  return {
    routine: { enabled: true, name: 'Routine matinale' }, // désactivable et renommable dans les réglages
    routineElements: defaultRoutineElements(),
    activities: [
      { id: 'course', label: 'Course', emoji: '🏃', points: 5, builtin: true, fields: [{ type: 'distance' }, { type: 'duration' }] },
      { id: 'jjt', label: 'Jiu-jitsu', emoji: '🥋', points: 6, builtin: true, fields: [] }, // note seule
      { id: 'natation', label: 'Natation', emoji: '🏊', equivalentTo: 'course', fields: [{ type: 'distance' }, { type: 'duration' }] },
    ],
    tiers: defaultTiersWithRecipes(),
    vibrations: true,
  };
}

export function defaultRoutineElements() {
  return [
    { id: 'yoga', label: 'Yoga', emoji: '🧘', group: 'etirement', hidden: false },
    { id: 'mobilite', label: 'Mobilité', emoji: '🤸', group: 'etirement', hidden: false },
    { id: 'souplesse', label: 'Souplesse', emoji: 'icon:souplesse-grand-ecart.png', group: 'etirement', hidden: false },
    { id: 'abdos', label: 'Abdos', emoji: 'icon:abdos-crunch.png', group: 'renfo', hidden: false },
    { id: 'pompes', label: 'Pompes', emoji: 'icon:pompes-pushup.png', group: 'renfo', hidden: false },
    { id: 'tractions', label: 'Tractions', emoji: 'icon:traction-barre.png', group: 'renfo', hidden: false },
    { id: 'autre', label: 'Autre', emoji: '✨', group: 'autre', hidden: false },
  ];
}

export function defaultData() {
  return { version: DATA_VERSION, settings: defaultSettings(), days: {}, weeks: {}, updatedAt: null };
}

/** Migration des données vers la version courante. Ne perd jamais de champ inconnu. */
export function migrate(input) {
  const data = input && typeof input === 'object' ? structuredCloneSafe(input) : defaultData();
  if (!data.version) data.version = 1;
  const def = defaultSettings();
  data.settings = data.settings || {};
  const s = data.settings;
  if (!Array.isArray(s.routineElements)) s.routineElements = def.routineElements;
  if (!Array.isArray(s.activities)) s.activities = def.activities;
  for (const b of def.activities.filter((a) => a.builtin)) {
    if (!s.activities.some((a) => a.id === b.id)) s.activities.unshift(b);
  }
  // catégories par activité (remplace l'ancien hasDistance) ; le jiu-jitsu n'a que la note
  for (const a of s.activities) {
    if (!Array.isArray(a.fields)) a.fields = a.id === 'jjt' ? [] : activityFields(a).map((f) => ({ ...f }));
    delete a.hasDistance;
  }
  if (typeof s.vibrations !== 'boolean') s.vibrations = true;
  s.routine = { enabled: true, name: 'Routine matinale', ...(s.routine || {}) };
  if (typeof s.routine.enabled !== 'boolean') s.routine.enabled = true;
  if (!String(s.routine.name || '').trim()) s.routine.name = 'Routine matinale';
  data.days = data.days || {};
  data.weeks = data.weeks || {};
  if (!('updatedAt' in data)) data.updatedAt = null;

  // v1 → v2 : 3 modes avec seuils or/argent, routine en groupes (étirements / renfo / autre)
  if (data.version < 2) {
    delete s.idealPoints; // l'ancien barème (argent = 80 %) est remplacé par des seuils explicites
    const defs = defaultRoutineElements();
    const byId = new Map(s.routineElements.map((e) => [e.id, e]));
    const ordered = defs.map((d) => ({ ...d, ...(byId.get(d.id) || {}), group: d.group }));
    const extra = s.routineElements.filter((e) => !defs.some((d) => d.id === e.id));
    s.routineElements = [...ordered.filter((e) => e.id !== 'autre'), ...extra, ...ordered.filter((e) => e.id === 'autre')];
  }
  // v2 → v3 : infos par case cochée (séries, reps, poids) pour les zones de la muscu
  if (data.version < 3) {
    for (const a of s.activities) {
      for (const f of a.fields || []) {
        if (f.type === 'choices' && f.id === 'c-zones' && !Array.isArray(f.details)) f.details = ['sets', 'reps', 'weight'];
      }
    }
  }
  for (const e of s.routineElements) {
    if (!Array.isArray(e.links)) e.links = [];
    if (e.linkId && !e.links.some((l) => l.id === e.linkId && !l.deleted)) e.linkId = null;
  }
  s.tiers = s.tiers || {};
  for (const m of MODES) {
    const t = s.tiers[m] || {};
    s.tiers[m] = {
      gold: Number(t.gold) > 0 ? Number(t.gold) : DEFAULT_TIERS[m].gold,
      silver: Number(t.silver) > 0 ? Number(t.silver) : DEFAULT_TIERS[m].silver,
      recipes: t.recipes || structuredCloneSafe(DEFAULT_RECIPES[m]),
      custom: t.custom || { gold: false, silver: false },
    };
  }
  for (const e of s.routineElements) {
    if (!ROUTINE_GROUPS.some((g) => g.id === e.group)) e.group = 'autre';
    // anciens pictos dessinés remplacés par les pictos fournis
    if (e.emoji === 'icon:grand-ecart') e.emoji = 'icon:souplesse-grand-ecart.png';
    if (e.emoji === 'icon:traction') e.emoji = 'icon:traction-barre.png';
    if (e.id === 'abdos' && e.emoji === '🔥') e.emoji = 'icon:abdos-crunch.png';
    if (e.id === 'pompes' && e.emoji === '💪') e.emoji = 'icon:pompes-pushup.png';
  }
  if (!Array.isArray(data.tierHistory)) data.tierHistory = [];
  // Ancien argent Maison par défaut (29 pts = 2 JJT + 1 course + 4 routines à 3) remplacé par 27 pts
  // (2 JJT + 1 course + 5 routines à 2). Seulement s'il n'a jamais été modifié par l'utilisateur.
  const ms = s.tiers.maison;
  const oldR = ms.recipes && ms.recipes.silver;
  const realChange = data.tierHistory.some((h) => h.previous && MODES.some((m) => h.previous[m] && h.tiers[m] && (h.previous[m].gold !== h.tiers[m].gold || h.previous[m].silver !== h.tiers[m].silver)));
  if (!realChange && ms.silver === 29 && !(ms.custom && ms.custom.silver) && oldR && oldR.jjt === 2 && oldR.course === 1 && oldR.r3 === 4 && !oldR.r2 && !oldR.r1) {
    ms.silver = DEFAULT_TIERS.maison.silver;
    ms.recipes.silver = structuredCloneSafe(DEFAULT_RECIPES.maison.silver);
    data.tierHistory = []; // historique sans vrai changement : inutile
  }
  data.version = DATA_VERSION;
  return data;
}

function structuredCloneSafe(o) {
  return typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o));
}

// ---------- Dates (heure locale) ----------

const pad = (n) => String(n).padStart(2, '0');

export function dateKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date locale à midi (évite les pièges du changement d'heure). */
export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function mondayOf(key) {
  const d = parseKey(key);
  const dow = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - dow);
  return dateKey(d);
}

export function weekDays(monday) {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function todayKey(now = new Date()) {
  return dateKey(now);
}

// ---------- Points ----------

/** 1 point par élément, sans plafond (la « routine pleine » à 3 sert de référence pour la semaine idéale). */
export function routinePoints(nbElements) {
  return Math.max(0, nbElements | 0);
}

export function routineLabel(nbElements) {
  const n = nbElements | 0;
  if (n <= 0) return '';
  if (n > 3) return `routine pleine + ${n - 3} bonus`;
  return ['', 'routine simplifiée', 'routine partielle', 'routine pleine'][n];
}

export function findActivity(settings, id) {
  return settings.activities.find((a) => a.id === id);
}

/** Points d'une séance d'activité, selon le barème actuel. */
export function activityPoints(settings, activityId, _seen = new Set()) {
  const a = findActivity(settings, activityId);
  if (!a) return 0;
  if (typeof a.points === 'number' && isFinite(a.points)) return Math.max(0, a.points);
  if (a.equivalentTo === 'routine') return 1;
  if (a.equivalentTo && !_seen.has(a.id)) {
    _seen.add(a.id);
    return activityPoints(settings, a.equivalentTo, _seen);
  }
  return 0;
}

function routineCount(day) {
  return day && day.routine && Array.isArray(day.routine.elements) ? new Set(day.routine.elements).size : 0;
}

function sessionsOf(day) {
  return day && Array.isArray(day.sessions) ? day.sessions : [];
}

export function dayPoints(data, key) {
  const day = data.days[key];
  if (!day) return 0;
  let p = routinePoints(routineCount(day));
  for (const s of sessionsOf(day)) p += activityPoints(data.settings, s.activity);
  return p;
}

/** Nombre d'activités pour la médaille : routine = 1, chaque séance = 1. */
export function dayActivityCount(data, key) {
  const day = data.days[key];
  if (!day) return 0;
  return (routineCount(day) > 0 ? 1 : 0) + sessionsOf(day).length;
}

export function medalFor(count) {
  if (count >= 3) return 'rainbow';
  if (count >= 2) return 'gold';
  if (count === 1) return 'silver';
  return null;
}

export function dayMedal(data, key) {
  return medalFor(dayActivityCount(data, key));
}

export const MEDAL_EMOJI = { rainbow: '🏅', gold: '🥇', silver: '🥈' };
export const MEDAL_RANK = { null: 0, undefined: 0, silver: 1, gold: 2, rainbow: 3 };

// ---------- Semaines ----------

/** Mode d'une semaine : celui enregistré, sinon celui de la semaine précédente la plus proche, sinon Maison. */
export function weekMode(data, monday) {
  const w = data.weeks[monday];
  if (w && MODES.includes(w.mode)) return w.mode;
  const earlier = Object.keys(data.weeks)
    .filter((k) => k < monday && data.weeks[k] && data.weeks[k].mode)
    .sort();
  return earlier.length ? data.weeks[earlier[earlier.length - 1]].mode : 'maison';
}

/** Points en plus de l'or nécessaires pour le trophée multicolore (or + 1 à or + 3 = toujours l'or). */
export const RAINBOW_BONUS = 4;

/** Seuils { silver, gold, rainbow } d'un mode, d'après les réglages. */
export function tiersFor(settings, mode) {
  const t = (settings.tiers && settings.tiers[mode]) || DEFAULT_TIERS[mode] || DEFAULT_TIERS.maison;
  const gold = Number(t.gold) > 0 ? Number(t.gold) : DEFAULT_TIERS[mode].gold;
  let silver = Number(t.silver) > 0 ? Number(t.silver) : DEFAULT_TIERS[mode].silver;
  if (silver > gold) silver = gold;
  return { silver, gold, rainbow: gold + RAINBOW_BONUS };
}

/**
 * Seuils en vigueur pour une semaine donnée. Quand l'utilisateur valide de nouveaux seuils, ils
 * s'appliquent à partir d'une semaine (data.tierHistory) ; les semaines d'avant gardent les anciens,
 * donc leurs trophées ne changent pas.
 */
export function tiersAt(data, mode, monday) {
  const hist = (data.tierHistory || []).filter((h) => h.from <= monday).sort((a, b) => (a.from < b.from ? -1 : 1));
  const entry = hist.length ? hist[hist.length - 1] : null;
  return tiersFor(entry ? { tiers: entry.tiers } : data.settings, mode);
}

/**
 * Valide de nouveaux seuils (tous les modes) à partir de la semaine `fromMonday`.
 * Retourne la nouvelle liste d'historique. Ne modifie pas `data`.
 */
export function withNewTiers(data, newTiers, fromMonday, at = new Date().toISOString()) {
  const hist = (data.tierHistory || []).map((h) => ({ ...h }));
  if (!hist.length) hist.push({ from: '0000-01-01', tiers: structuredCloneSafe(data.settings.tiers), at: null }); // barème d'origine
  const kept = hist.filter((h) => h.from < fromMonday);
  const previous = kept.length ? kept[kept.length - 1].tiers : data.settings.tiers;
  kept.push({ from: fromMonday, tiers: structuredCloneSafe(newTiers), previous: structuredCloneSafe(previous), at });
  return kept;
}

/** Semaine idéale (= seuil de l'or, base du pourcentage). */
export function idealFor(settings, mode) {
  return tiersFor(settings, mode).gold;
}

export function weekPoints(data, monday) {
  return weekDays(monday).reduce((sum, k) => sum + dayPoints(data, k), 0);
}

/** 'empty' (0 pt) | 'none' (< argent) | 'silver' | 'gold' | 'rainbow' (≥ or + 4). t = { silver, gold, rainbow? }. */
export function tierFor(points, t) {
  if (points <= 0) return 'empty';
  if (points >= (t.rainbow ?? t.gold + RAINBOW_BONUS)) return 'rainbow';
  if (points >= t.gold) return 'gold';
  if (points >= t.silver) return 'silver';
  return 'none';
}

/** Pourcentage affiché (arrondi à l'inférieur : on n'affiche jamais 100 % sans l'or). */
export function percentFor(points, ideal) {
  return Math.floor((points / ideal) * 100);
}

export function weekSummary(data, monday) {
  const mode = weekMode(data, monday);
  const thresholds = tiersAt(data, mode, monday);
  const ideal = thresholds.gold;
  const points = weekPoints(data, monday);
  const days = weekDays(monday).map((k) => ({ key: k, points: dayPoints(data, k), medal: dayMedal(data, k) }));
  return {
    monday,
    mode,
    ideal,
    thresholds,
    points,
    percent: percentFor(points, ideal),
    tier: tierFor(points, thresholds),
    days,
    medals: {
      rainbow: days.filter((d) => d.medal === 'rainbow').length,
      gold: days.filter((d) => d.medal === 'gold').length,
      silver: days.filter((d) => d.medal === 'silver').length,
    },
  };
}

/** Paliers atteints (ordonnés) pour un trophée donné. */
export function reachedTiers(tier) {
  const i = TIERS.indexOf(tier);
  return i < 0 ? [] : TIERS.slice(0, i + 1);
}

/**
 * Paliers à fêter : ceux atteints et jamais fêtés cette semaine.
 * Retourne { toCelebrate: le plus haut nouveau palier ou null, celebrated: nouvelle liste mémorisée }.
 */
export function celebrationFor(alreadyCelebrated, tier) {
  const done = new Set(alreadyCelebrated || []);
  const fresh = reachedTiers(tier).filter((t) => !done.has(t));
  const celebrated = TIERS.filter((t) => done.has(t) || fresh.includes(t));
  return { toCelebrate: fresh.length ? fresh[fresh.length - 1] : null, celebrated };
}

// ---------- Agrégats ----------

export function hasAnyData(data) {
  return Object.keys(data.days).some((k) => dayActivityCount(data, k) > 0);
}

export function totalPoints(data) {
  return Object.keys(data.days).reduce((s, k) => s + dayPoints(data, k), 0);
}

export function firstDayKey(data) {
  const keys = Object.keys(data.days).filter((k) => dayActivityCount(data, k) > 0).sort();
  return keys[0] || null;
}

/** Liste des lundis du premier jour saisi jusqu'à la semaine courante (incluse), plus récent en premier. */
export function allWeeks(data, today) {
  const first = firstDayKey(data);
  const current = mondayOf(today);
  const start = first ? mondayOf(first) : current;
  const weeks = [];
  for (let m = current; m >= start; m = addDays(m, -7)) weeks.push(m);
  return weeks;
}

export function trophyCounts(data, today) {
  const c = { silver: 0, gold: 0, rainbow: 0 };
  for (const m of allWeeks(data, today)) {
    const t = weekSummary(data, m).tier;
    if (t in c) c[t]++;
  }
  return c;
}

/** Statistiques de course d'une semaine : distance totale, allure moyenne pondérée (min/km). */
export function weekRunStats(data, monday, activityId = 'course') {
  let km = 0;
  let paceKm = 0;
  let paceMin = 0;
  let count = 0;
  for (const k of weekDays(monday)) {
    for (const s of sessionsOf(data.days[k])) {
      if (s.activity !== activityId) continue;
      count++;
      const d = Number(s.distanceKm) || 0;
      km += d;
      if (d > 0 && Number(s.durationMin) > 0) {
        paceKm += d;
        paceMin += Number(s.durationMin);
      }
    }
  }
  return { count, km: Math.round(km * 100) / 100, pace: paceKm > 0 ? paceMin / paceKm : null };
}

// ---------- Liens vidéo de la routine et compteurs ----------

/** Liens (vidéos) encore visibles d'un élément de routine. */
export function liveLinks(el) {
  return ((el && el.links) || []).filter((l) => !l.deleted);
}

/** Lien en cours d'un élément de routine (ou null). */
export function currentLink(el) {
  if (!el || !el.linkId) return null;
  return liveLinks(el).find((l) => l.id === el.linkId) || null;
}

/** Normalise une adresse saisie (ajoute https:// si besoin). Retourne null si ce n'est pas une adresse. */
export function normalizeUrl(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  for (const cand of [s, 'https://' + s]) {
    try {
      const u = new URL(cand);
      if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')) return u.href;
    } catch { /* essai suivant */ }
  }
  return null;
}

/**
 * Compteurs d'un élément de routine selon le lien (vidéo) utilisé chaque jour (day.routine.links[idÉlément]).
 * Une « série » = des jours consécutifs (parmi les jours où l'élément est fait) avec le même lien :
 * changer de vidéo remet le compteur à 0, revenir à une ancienne vidéo repart aussi de 0.
 * Retourne { current, done, runs, per: { idLien: { total, passages, best, last } } }.
 * - current : nombre de fois d'affilée avec le lien en cours (0 si on vient d'en changer)
 * - done : nombre total de jours où l'élément a été fait
 */
export function linkStats(data, elId) {
  const el = (data.settings.routineElements || []).find((e) => e.id === elId);
  const runs = [];
  let done = 0;
  for (const k of Object.keys(data.days).sort()) {
    const r = data.days[k] && data.days[k].routine;
    if (!r || !Array.isArray(r.elements) || !r.elements.includes(elId)) continue;
    done++;
    const lid = (r.links && r.links[elId]) || null;
    const last = runs[runs.length - 1];
    if (last && last.linkId === lid) { last.count++; last.to = k; } else runs.push({ linkId: lid, count: 1, from: k, to: k });
  }
  const per = {};
  for (const run of runs) {
    if (!run.linkId) continue;
    const p = (per[run.linkId] = per[run.linkId] || { total: 0, passages: 0, best: 0, last: null });
    p.total += run.count;
    p.passages++;
    p.best = Math.max(p.best, run.count);
    p.last = run.to;
  }
  const lastRun = runs[runs.length - 1];
  const cur = el && el.linkId;
  const current = cur && lastRun && lastRun.linkId === cur ? lastRun.count : 0;
  return { current, done, runs, per };
}

// ---------- Compteurs pour les statistiques ----------

/** Jours (clés) compris entre from et to inclus (from null = depuis le début). */
function daysIn(data, from, to) {
  return Object.keys(data.days).filter((k) => (!from || k >= from) && (!to || k <= to)).sort();
}

/**
 * Compteurs sur une période : routines, éléments de routine, séances par activité.
 * Retourne { routines, routineElements: { id: n }, activities: { id: { count, km, min } } }.
 */
export function periodCounts(data, from = null, to = null) {
  const out = { routines: 0, routineElements: {}, activities: {} };
  for (const k of daysIn(data, from, to)) {
    const day = data.days[k];
    const els = day && day.routine && Array.isArray(day.routine.elements) ? [...new Set(day.routine.elements)] : [];
    if (els.length) out.routines++;
    for (const id of els) out.routineElements[id] = (out.routineElements[id] || 0) + 1;
    for (const s of sessionsOf(day)) {
      const a = (out.activities[s.activity] = out.activities[s.activity] || { count: 0, km: 0, min: 0 });
      a.count++;
      a.km += Number(s.distanceKm) || 0;
      a.min += Number(s.durationMin) || 0;
    }
  }
  for (const a of Object.values(out.activities)) a.km = Math.round(a.km * 100) / 100;
  return out;
}

/**
 * Statistiques par case cochée (ex. par exercice de muscu) pour une catégorie d'une activité :
 * { choix: { sessions, sets, reps, maxWeight, lastWeight, last } }.
 * reps = total des répétitions (séries × reps quand les deux sont notés).
 */
export function choiceStats(data, activityId, fieldId, from = null, to = null) {
  const out = {};
  for (const k of daysIn(data, from, to)) {
    for (const s of sessionsOf(data.days[k])) {
      if (s.activity !== activityId) continue;
      const picked = (s.choices && s.choices[fieldId]) || [];
      const det = (s.choiceDetails && s.choiceDetails[fieldId]) || {};
      for (const opt of picked) {
        const o = (out[opt] = out[opt] || { sessions: 0, sets: 0, reps: 0, maxWeight: null, lastWeight: null, last: null });
        o.sessions++;
        o.last = k;
        const d = det[opt] || {};
        const sets = Number(d.sets) || 0;
        const reps = Number(d.reps) || 0;
        o.sets += sets;
        o.reps += sets && reps ? sets * reps : reps;
        const w = Number(d.weightKg);
        if (w > 0) {
          o.maxWeight = o.maxWeight == null ? w : Math.max(o.maxWeight, w);
          o.lastWeight = w;
        }
      }
    }
  }
  return out;
}

// ---------- Durées et allure ----------

/** Accepte « 38 », « 38:20 » (min:s), « 1:05:30 » (h:min:s), « 1h05 », « 45min ». Retourne des minutes ou null. */
export function parseDuration(input) {
  if (input == null) return null;
  const s = String(input).trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d+)\s*h\s*(\d{1,2})?\s*(?:min|m)?$/))) return Number(m[1]) * 60 + Number(m[2] || 0);
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*(?:min|mn|m)?$/))) return Number(m[1]);
  if ((m = s.match(/^(\d+):(\d{1,2})$/))) return Number(m[1]) + Number(m[2]) / 60;
  if ((m = s.match(/^(\d+):(\d{1,2}):(\d{1,2})$/))) return Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) / 60;
  return null;
}

export function formatDuration(min) {
  if (min == null || !isFinite(min)) return '';
  const totalSec = Math.round(min * 60);
  const h = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  if (h) return `${h}h${pad(mm)}${ss ? `:${pad(ss)}` : ''}`;
  return ss ? `${mm}:${pad(ss)}` : `${mm} min`;
}

/** Allure en min/km, ou null. */
export function paceOf(distanceKm, durationMin) {
  const d = Number(distanceKm);
  const t = Number(durationMin);
  return d > 0 && t > 0 ? t / d : null;
}

export function formatPace(pace) {
  if (pace == null || !isFinite(pace)) return '';
  let min = Math.floor(pace);
  let sec = Math.round((pace - min) * 60);
  if (sec === 60) { min++; sec = 0; }
  return `${min}'${pad(sec)}"/km`;
}

export function parseNumber(input) {
  if (input == null || String(input).trim() === '') return null;
  const n = Number(String(input).replace(',', '.').trim());
  return isFinite(n) && n >= 0 ? n : null;
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function slugify(label) {
  return (
    String(label)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'x'
  );
}
