// Lancer : node --test tests/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

function dataWith(days = {}, weeks = {}) {
  const d = E.defaultData();
  d.days = days;
  d.weeks = weeks;
  return d;
}
const run = () => ({ id: E.uid(), activity: 'course' });
const jjt = () => ({ id: E.uid(), activity: 'jjt' });
const routine = (...els) => ({ elements: els });

test('points de routine : 1 point par élément, sans plafond', () => {
  assert.equal(E.routinePoints(0), 0);
  assert.equal(E.routinePoints(1), 1);
  assert.equal(E.routinePoints(3), 3);
  assert.equal(E.routinePoints(5), 5);
  assert.equal(E.routineLabel(3), 'routine pleine');
  assert.equal(E.routineLabel(5), 'routine pleine + 2 bonus');
});

test('points des activités et équivalences', () => {
  const s = E.defaultSettings();
  assert.equal(E.activityPoints(s, 'course'), 5);
  assert.equal(E.activityPoints(s, 'jjt'), 6);
  assert.equal(E.activityPoints(s, 'natation'), 5);
  s.activities.push({ id: 'velo', equivalentTo: 'jjt' }, { id: 'etir', equivalentTo: 'routine' }, { id: 'escalade', points: 4 });
  assert.equal(E.activityPoints(s, 'velo'), 6);
  assert.equal(E.activityPoints(s, 'etir'), 1);
  assert.equal(E.activityPoints(s, 'escalade'), 4);
  assert.equal(E.activityPoints(s, 'inconnue'), 0);
  s.activities.push({ id: 'a', equivalentTo: 'b' }, { id: 'b', equivalentTo: 'a' });
  assert.equal(E.activityPoints(s, 'a'), 0); // pas de boucle infinie
});

test('2 cours de jiu-jitsu le même jour = 12 points et médaille d\'or', () => {
  const d = dataWith({ '2026-11-30': { sessions: [jjt(), jjt()] } });
  assert.equal(E.dayPoints(d, '2026-11-30'), 12);
  assert.equal(E.dayMedal(d, '2026-11-30'), 'gold');
});

test('médailles du jour : 0 / 1 / 2+', () => {
  const d = dataWith({
    '2026-11-30': {},
    '2026-12-01': { routine: routine('yoga', 'abdos', 'pompes', 'mobilite') },
    '2026-12-02': { routine: routine('yoga'), sessions: [run()] },
    '2026-12-03': { routine: routine() , sessions: [] },
  });
  assert.equal(E.dayMedal(d, '2026-11-30'), null);
  assert.equal(E.dayMedal(d, '2026-12-01'), 'silver'); // la routine compte pour 1 activité
  assert.equal(E.dayMedal(d, '2026-12-02'), 'gold');
  assert.equal(E.dayMedal(d, '2026-12-03'), null);
  assert.equal(E.dayMedal(d, '2026-12-09'), null);
});

test('lundi de la semaine et semaine à cheval sur deux mois', () => {
  assert.equal(E.mondayOf('2026-11-29'), '2026-11-23'); // dimanche
  assert.equal(E.mondayOf('2026-11-30'), '2026-11-30'); // lundi
  assert.equal(E.mondayOf('2026-12-03'), '2026-11-30');
  assert.deepEqual(E.weekDays('2026-11-30'), [
    '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
  ]);
  // à cheval sur deux années
  assert.equal(E.mondayOf('2027-01-01'), '2026-12-28');
  // changement d'heure (fin octobre)
  assert.equal(E.mondayOf('2026-10-25'), '2026-10-19');
  assert.equal(E.addDays('2026-10-24', 1), '2026-10-25');
  assert.equal(E.addDays('2026-10-25', 1), '2026-10-26');
  const d = dataWith({ '2026-11-30': { sessions: [run()] }, '2026-12-06': { sessions: [jjt()] }, '2026-12-07': { sessions: [jjt()] } });
  assert.equal(E.weekPoints(d, '2026-11-30'), 11);
});

const T = (m) => E.tiersFor(E.defaultSettings(), m);

test('trophées Maison : argent 27, or 43, multicolore 47 (or + 4)', () => {
  const t = T('maison');
  assert.deepEqual(t, { silver: 27, gold: 43, rainbow: 47 });
  assert.equal(E.tierFor(0, t), 'empty');
  assert.equal(E.tierFor(1, t), 'none');
  assert.equal(E.tierFor(26, t), 'none');
  assert.equal(E.tierFor(27, t), 'silver'); // exactement le seuil argent
  assert.equal(E.tierFor(42, t), 'silver');
  assert.equal(E.tierFor(43, t), 'gold'); // exactement 100 %
  assert.equal(E.tierFor(44, t), 'gold'); // or + 1 point : toujours l'or
  assert.equal(E.tierFor(46, t), 'gold'); // or + 3
  assert.equal(E.tierFor(47, t), 'rainbow'); // or + 4 : multicolore
  assert.equal(E.tierFor(60, t), 'rainbow');
});

test('trophées Tournée : argent 13, or 20, multicolore 24', () => {
  const t = T('tournee');
  assert.equal(E.tierFor(12, t), 'none');
  assert.equal(E.tierFor(13, t), 'silver');
  assert.equal(E.percentFor(13, 20), 65);
  assert.equal(E.tierFor(20, t), 'gold');
  assert.equal(E.percentFor(20, 20), 100);
  assert.equal(E.tierFor(21, t), 'gold');
  assert.equal(E.tierFor(23, t), 'gold');
  assert.equal(E.tierFor(24, t), 'rainbow');
});

test('trophées Mixte : argent 22, or 35, multicolore 39', () => {
  const t = T('mixte');
  assert.equal(E.tierFor(21, t), 'none');
  assert.equal(E.tierFor(22, t), 'silver');
  assert.equal(E.tierFor(35, t), 'gold');
  assert.equal(E.tierFor(36, t), 'gold');
  assert.equal(E.tierFor(38, t), 'gold');
  assert.equal(E.tierFor(39, t), 'rainbow');
});

test('pourcentage : jamais 100 % sans l\'or', () => {
  assert.equal(E.percentFor(0, 43), 0);
  assert.equal(E.percentFor(32, 43), 74);
  assert.equal(E.percentFor(42, 43), 97);
  assert.equal(E.percentFor(43, 43), 100);
  assert.equal(E.percentFor(44, 43), 102);
});

/** Construit une semaine : routines = liste de nombres d'éléments par jour, puis séances. */
function week(monday, routines, sessions) {
  const days = {};
  const w = E.weekDays(monday);
  const els = ['yoga', 'mobilite', 'souplesse', 'abdos', 'pompes', 'tractions'];
  routines.forEach((n, i) => { days[w[i]] = { routine: routine(...els.slice(0, n)), sessions: [] }; });
  sessions.forEach((a, i) => { const k = w[i % 7]; (days[k] = days[k] || { sessions: [] }).sessions = [...(days[k].sessions || []), { id: E.uid(), activity: a }]; });
  return days;
}

test('les semaines types tombent pile sur les seuils', () => {
  const M = '2026-11-30';
  const check = (mode, routines, sessions, expectedPts, expectedTier) => {
    const d = dataWith(week(M, routines, sessions), { [M]: { mode } });
    const s = E.weekSummary(d, M);
    assert.equal(s.points, expectedPts, `${mode} ${expectedTier}`);
    assert.equal(s.tier, expectedTier, `${mode} ${expectedPts}`);
  };
  check('maison', [3, 3, 3, 3, 3], ['jjt', 'jjt', 'jjt', 'course', 'course'], 43, 'gold');
  check('maison', [2, 2, 2, 2, 2], ['jjt', 'jjt', 'course'], 27, 'silver');
  check('maison', [2, 2, 2, 2, 1], ['jjt', 'jjt', 'course'], 26, 'none');
  check('tournee', [2, 2, 2, 2, 2], ['course', 'course'], 20, 'gold');
  check('tournee', [2, 2, 2, 2], ['course'], 13, 'silver');
  check('mixte', [3, 3, 3, 2, 2], ['jjt', 'jjt', 'course', 'course'], 35, 'gold');
  check('mixte', [3, 3, 3, 1, 1], ['jjt', 'course'], 22, 'silver');
  // une routine à 4 éléments donne un point bonus vers le multicolore
  check('tournee', [4, 2, 2, 2, 2], ['course', 'course'], 22, 'gold'); // or + 2 : encore l'or
  check('tournee', [4, 4, 2, 2, 2], ['course', 'course'], 24, 'rainbow'); // or + 4
});

test('semaine idéale Maison = 43 points exactement', () => {
  const days = {};
  const w = E.weekDays('2026-11-30');
  for (let i = 0; i < 5; i++) days[w[i]] = { routine: routine('yoga', 'pompes', 'abdos') };
  days[w[0]].sessions = [run(), jjt()];
  days[w[2]].sessions = [run(), jjt()];
  days[w[4]].sessions = [jjt()];
  const d = dataWith(days);
  const s = E.weekSummary(d, '2026-11-30');
  assert.equal(s.points, 43);
  assert.equal(s.tier, 'gold');
  assert.equal(s.percent, 100);
  // une 6e routine compte en bonus, mais or + 1 reste l'or
  d.days[w[5]] = { routine: routine('yoga') };
  assert.equal(E.weekSummary(d, '2026-11-30').tier, 'gold');
  d.days[w[5]] = { routine: routine('yoga', 'pompes', 'abdos', 'mobilite') };
  assert.equal(E.weekSummary(d, '2026-11-30').points, 47);
  assert.equal(E.weekSummary(d, '2026-11-30').tier, 'rainbow');
});

test('mode de semaine : hérité de la précédente, changement en cours de semaine', () => {
  const d = dataWith({ '2026-11-30': { sessions: [run(), run(), run()] } }, { '2026-11-16': { mode: 'tournee' } });
  assert.equal(E.weekMode(d, '2026-11-09'), 'maison'); // avant toute semaine : Maison
  assert.equal(E.weekMode(d, '2026-11-23'), 'tournee'); // reprend la précédente
  assert.equal(E.weekMode(d, '2026-11-30'), 'tournee');
  let s = E.weekSummary(d, '2026-11-30');
  assert.equal(s.points, 15);
  assert.equal(s.ideal, 20);
  assert.equal(s.tier, 'silver');
  d.weeks['2026-11-30'] = { mode: 'mixte' };
  s = E.weekSummary(d, '2026-11-30');
  assert.equal(s.ideal, 35);
  assert.equal(s.tier, 'none');
  assert.equal(s.percent, 42);
  d.weeks['2026-11-30'] = { mode: 'maison' };
  assert.equal(E.weekSummary(d, '2026-11-30').ideal, 43);
});

test('seuils modifiables dans les réglages', () => {
  const d = dataWith({ '2026-11-30': { sessions: [run(), run()] } });
  d.settings.tiers.maison = { gold: 10, silver: 8 };
  assert.equal(E.weekSummary(d, '2026-11-30').tier, 'gold');
  d.settings.tiers.maison = { gold: 10, silver: 50 }; // argent > or : ramené à l'or
  assert.equal(E.tiersFor(d.settings, 'maison').silver, 10);
});

test('paliers fêtés une seule fois par semaine', () => {
  let r = E.celebrationFor([], 'silver');
  assert.equal(r.toCelebrate, 'silver');
  assert.deepEqual(r.celebrated, ['silver']);
  r = E.celebrationFor(r.celebrated, 'none'); // correction : redescend
  assert.equal(r.toCelebrate, null);
  r = E.celebrationFor(r.celebrated, 'silver'); // remonte : pas de nouvelle fête
  assert.equal(r.toCelebrate, null);
  r = E.celebrationFor(r.celebrated, 'rainbow'); // saut direct : on fête le plus haut
  assert.equal(r.toCelebrate, 'rainbow');
  assert.deepEqual(r.celebrated, ['silver', 'gold', 'rainbow']);
  assert.equal(E.celebrationFor([], 'empty').toCelebrate, null);
});

test('durées, allure et nombres', () => {
  assert.equal(E.parseDuration('38'), 38);
  assert.equal(E.parseDuration('38:30'), 38.5);
  assert.equal(E.parseDuration('1:05:30'), 65.5);
  assert.equal(E.parseDuration('1h05'), 65);
  assert.equal(E.parseDuration('45 min'), 45);
  assert.equal(E.parseDuration(''), null);
  assert.equal(E.parseDuration('abc'), null);
  assert.equal(E.formatPace(E.paceOf(7.2, 38)), `5'17"/km`);
  assert.equal(E.formatPace(E.paceOf(10, 50)), `5'00"/km`);
  assert.equal(E.paceOf(0, 30), null);
  assert.equal(E.parseNumber('7,2'), 7.2);
  assert.equal(E.parseNumber(''), null);
  assert.equal(E.formatDuration(65.5), '1h05:30');
  assert.equal(E.formatDuration(38), '38 min');
});

test('statistiques de course par semaine', () => {
  const d = dataWith({
    '2026-11-30': { sessions: [{ activity: 'course', distanceKm: 5, durationMin: 25 }, { activity: 'course', distanceKm: 10, durationMin: 60 }] },
    '2026-12-02': { sessions: [{ activity: 'course' }] },
  });
  const r = E.weekRunStats(d, '2026-11-30');
  assert.equal(r.count, 3);
  assert.equal(r.km, 15);
  assert.ok(Math.abs(r.pace - 85 / 15) < 1e-9);
});

test('total cumulé, historique et compte des trophées', () => {
  const d = dataWith({ '2026-11-16': { sessions: Array.from({ length: 10 }, run) }, '2026-11-25': { sessions: [jjt()] } });
  assert.equal(E.totalPoints(d), 56);
  assert.deepEqual(E.allWeeks(d, '2026-11-29'), ['2026-11-23', '2026-11-16']);
  assert.deepEqual(E.trophyCounts(d, '2026-11-29'), { silver: 0, gold: 0, rainbow: 1 });
  assert.deepEqual(E.allWeeks(E.defaultData(), '2026-11-29'), ['2026-11-23']);
});

test('migration v1 → v2 : seuils, groupes et nouveaux éléments de routine', () => {
  const m = E.migrate({ version: 1, days: { '2026-11-30': { sessions: [run()] } }, settings: { idealPoints: { maison: 40, tournee: 25 },
    routineElements: [{ id: 'yoga', label: 'Yoga perso', emoji: '🧘' }, { id: 'gainage', label: 'Gainage', emoji: '🧱' }, { id: 'autre', label: 'Autre', emoji: '✨' }] } });
  assert.equal(m.version, E.DATA_VERSION);
  for (const md of E.MODES) assert.deepEqual([m.settings.tiers[md].gold, m.settings.tiers[md].silver], [E.DEFAULT_TIERS[md].gold, E.DEFAULT_TIERS[md].silver]);
  assert.deepEqual(m.settings.tiers.maison.recipes, E.DEFAULT_RECIPES.maison);
  assert.deepEqual(m.tierHistory, []);
  assert.equal(m.settings.idealPoints, undefined);
  const ids = m.settings.routineElements.map((e) => e.id);
  assert.deepEqual(ids, ['yoga', 'mobilite', 'souplesse', 'abdos', 'pompes', 'tractions', 'gainage', 'autre']);
  assert.equal(m.settings.routineElements[0].label, 'Yoga perso'); // renommage conservé
  assert.equal(m.settings.routineElements.find((e) => e.id === 'souplesse').emoji, 'icon:souplesse-grand-ecart.png');
  assert.equal(m.settings.routineElements.find((e) => e.id === 'abdos').emoji, 'icon:abdos-crunch.png');
  assert.equal(E.migrate({ version: 2, settings: { routineElements: [{ id: 'pompes', label: 'Pompes', emoji: '💪', group: 'renfo' }] }, days: {} }).settings.routineElements[0].emoji, 'icon:pompes-pushup.png');
  assert.equal(m.settings.routineElements.find((e) => e.id === 'gainage').group, 'autre');
  assert.equal(E.dayPoints(m, '2026-11-30'), 5);
  assert.deepEqual(E.migrate(null).days, {});
});

test('les recettes par défaut donnent exactement les seuils par défaut', () => {
  const st = E.defaultSettings();
  for (const md of E.MODES) {
    assert.equal(E.recipePoints(st, E.DEFAULT_RECIPES[md].gold), E.DEFAULT_TIERS[md].gold, `${md} or`);
    assert.equal(E.recipePoints(st, E.DEFAULT_RECIPES[md].silver), E.DEFAULT_TIERS[md].silver, `${md} argent`);
  }
  // une séance de jiu-jitsu en plus pour l'argent à la maison : 27 → 33
  assert.equal(E.recipePoints(st, { ...E.DEFAULT_RECIPES.maison.silver, jjt: 3 }), 33);
});

test('seuils datés : les semaines passées gardent leur trophée', () => {
  const d = dataWith({
    '2026-11-16': { sessions: [run(), run(), run(), run(), run(), run()] }, // 30 pts
    '2026-11-23': { sessions: [run(), run(), run(), run(), run(), run()] }, // 30 pts
  });
  assert.equal(E.weekSummary(d, '2026-11-16').tier, 'silver'); // argent Maison = 27
  const nt = JSON.parse(JSON.stringify(d.settings.tiers));
  nt.maison.silver = 35;
  d.tierHistory = E.withNewTiers(d, nt, '2026-11-23');
  d.settings.tiers = nt;
  assert.equal(E.weekSummary(d, '2026-11-16').tier, 'silver'); // conservé
  assert.equal(E.weekSummary(d, '2026-11-23').tier, 'none'); // nouveau seuil 35
  assert.equal(E.weekSummary(d, '2026-11-30').thresholds.silver, 35); // semaines futures
  assert.equal(d.tierHistory.length, 2);
  assert.equal(d.tierHistory[1].previous.maison.silver, 27);
  // revalider la même semaine remplace la modification au lieu d'en empiler une autre
  const nt2 = JSON.parse(JSON.stringify(nt)); nt2.maison.silver = 31;
  d.tierHistory = E.withNewTiers(d, nt2, '2026-11-23');
  assert.equal(d.tierHistory.length, 2);
  assert.equal(d.tierHistory[1].previous.maison.silver, 27);
});

test('migration : l\'ancien argent Maison par défaut (29) passe à 27, sauf s\'il a été modifié', () => {
  const old = { version: 2, days: {}, settings: { tiers: { maison: { gold: 43, silver: 29, recipes: { gold: E.DEFAULT_RECIPES.maison.gold, silver: { jjt: 2, course: 1, r3: 4, r2: 0, r1: 0 } }, custom: { gold: false, silver: false } } } } };
  const m = E.migrate(old);
  assert.equal(m.settings.tiers.maison.silver, 27);
  assert.deepEqual(m.settings.tiers.maison.recipes.silver, { jjt: 2, course: 1, r3: 0, r2: 5, r1: 0 });
  const mine = JSON.parse(JSON.stringify(old));
  mine.settings.tiers.maison.custom.silver = true;
  assert.equal(E.migrate(mine).settings.tiers.maison.silver, 29); // choix de l'utilisateur conservé
});

test('catégories des activités : migration et jiu-jitsu sans durée ni distance', () => {
  const m = E.migrate({ version: 2, days: {}, settings: { activities: [
    { id: 'course', label: 'Course', emoji: '🏃', points: 5, builtin: true, hasDistance: true },
    { id: 'jjt', label: 'Jiu-jitsu', emoji: '🥋', points: 6, builtin: true, hasDistance: false },
    { id: 'yoga-cours', label: 'Cours de yoga', emoji: '🧘', points: 2 },
  ] } });
  const f = (id) => m.settings.activities.find((a) => a.id === id).fields.map((x) => x.type);
  assert.deepEqual(f('course'), ['distance', 'duration']);
  assert.deepEqual(f('jjt'), []);
  assert.deepEqual(f('yoga-cours'), ['duration']);
  assert.equal(m.settings.activities[0].hasDistance, undefined);
  assert.deepEqual(E.defaultSettings().activities.find((a) => a.id === 'jjt').fields, []);
  const muscu = E.ACTIVITY_TEMPLATES.find((t) => t.label === 'Muscu');
  assert.ok(muscu.fields.find((x) => x.type === 'choices').options.includes('Pecs'));
  assert.equal(E.fieldKey({ type: 'choices', id: 'c-zones' }), 'c-zones');
  assert.equal(E.fieldKey({ type: 'weight' }), 'weight');
});

test('routine : active par défaut, renommable, et les points passés restent si elle est désactivée', () => {
  assert.deepEqual(E.defaultSettings().routine, { enabled: true, name: 'Routine matinale' });
  const m = E.migrate({ version: 2, days: { '2026-11-30': { routine: routine('yoga', 'abdos') } }, settings: {} });
  assert.equal(m.settings.routine.enabled, true);
  m.settings.routine = { enabled: false, name: 'Réveil musculaire' };
  const again = E.migrate(m);
  assert.deepEqual(again.settings.routine, { enabled: false, name: 'Réveil musculaire' });
  assert.equal(E.dayPoints(again, '2026-11-30'), 2); // rien n'est perdu
  assert.equal(E.migrate({ settings: { routine: { enabled: true, name: '  ' } }, days: {} }).settings.routine.name, 'Routine matinale');
});

test('médaille multicolore du jour dès 3 activités', () => {
  const d = dataWith({
    '2026-11-30': { routine: routine('yoga'), sessions: [run(), jjt()] },
    '2026-12-01': { sessions: [jjt(), jjt(), run()] },
    '2026-12-02': { routine: routine('yoga', 'abdos', 'pompes'), sessions: [run()] },
  });
  assert.equal(E.dayMedal(d, '2026-11-30'), 'rainbow');
  assert.equal(E.dayMedal(d, '2026-12-01'), 'rainbow');
  assert.equal(E.dayMedal(d, '2026-12-02'), 'gold'); // la routine compte pour 1, même avec 3 éléments
  assert.equal(E.medalFor(3), 'rainbow');
  assert.equal(E.medalFor(7), 'rainbow');
  assert.equal(E.weekSummary(d, '2026-11-30').medals.rainbow, 2);
});

test('compteurs de vidéo : changer de lien remet à 0, revenir à une ancienne vidéo aussi', () => {
  const d = dataWith();
  const abdos = d.settings.routineElements.find((e) => e.id === 'abdos');
  abdos.links = [{ id: 'v1', url: 'https://youtu.be/1' }, { id: 'v2', url: 'https://youtu.be/2' }];
  const day = (lid) => ({ routine: { elements: ['abdos'], links: { abdos: lid } } });
  // vidéo 1 pendant 3 jours (avec un jour de repos au milieu), puis vidéo 2 pendant 2 jours
  d.days = { '2026-11-01': day('v1'), '2026-11-02': day('v1'), '2026-11-04': day('v1'), '2026-11-05': day('v2'), '2026-11-06': day('v2') };
  abdos.linkId = 'v2';
  let st = E.linkStats(d, 'abdos');
  assert.equal(st.current, 2);
  assert.equal(st.done, 5);
  assert.deepEqual(st.per.v1, { total: 3, passages: 1, best: 3, last: '2026-11-04' });
  // on repasse à la vidéo 1 : compteur à 0 tant qu'on ne l'a pas refaite
  abdos.linkId = 'v1';
  assert.equal(E.linkStats(d, 'abdos').current, 0);
  d.days['2026-11-07'] = day('v1');
  st = E.linkStats(d, 'abdos');
  assert.equal(st.current, 1);
  assert.equal(st.per.v1.total, 4);
  assert.equal(st.per.v1.passages, 2);
  assert.equal(st.per.v1.best, 3);
  // jour sans lien (avant les vidéos) : ne compte pour aucune vidéo
  d.days['2026-10-30'] = { routine: { elements: ['abdos'] } };
  assert.equal(E.linkStats(d, 'abdos').per.v1.total, 4);
});

test('adresses des vidéos', () => {
  assert.equal(E.normalizeUrl('youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(E.normalizeUrl('https://www.youtube.com/watch?v=x'), 'https://www.youtube.com/watch?v=x');
  assert.equal(E.normalizeUrl('pas une adresse'), null);
  assert.equal(E.normalizeUrl(''), null);
});

test('compteurs de la période et stats par exercice', () => {
  const muscu = { id: E.uid(), activity: 'muscu', choices: { 'c-zones': ['Bras', 'Dos'] },
    choiceDetails: { 'c-zones': { Bras: { sets: 4, reps: 12, weightKg: 20 }, Dos: { reps: 30 } } } };
  const muscu2 = { id: E.uid(), activity: 'muscu', choices: { 'c-zones': ['Bras'] }, choiceDetails: { 'c-zones': { Bras: { sets: 3, reps: 10, weightKg: 22.5 } } } };
  const d = dataWith({
    '2026-11-30': { routine: routine('yoga', 'abdos'), sessions: [run(), muscu] },
    '2026-12-01': { routine: routine('yoga'), sessions: [{ ...run(), distanceKm: 7.2, durationMin: 40 }, muscu2] },
  });
  const c = E.periodCounts(d);
  assert.equal(c.routines, 2);
  assert.equal(c.routineElements.yoga, 2);
  assert.equal(c.routineElements.abdos, 1);
  assert.equal(c.activities.course.count, 2);
  assert.equal(c.activities.course.km, 7.2);
  assert.equal(E.periodCounts(d, '2026-12-01').activities.course.count, 1);
  const cs = E.choiceStats(d, 'muscu', 'c-zones');
  assert.deepEqual(cs.Bras, { sessions: 2, sets: 7, reps: 78, maxWeight: 22.5, lastWeight: 22.5, last: '2026-12-01' });
  assert.equal(cs.Dos.reps, 30);
});

test('migration v3 : infos par case pour les zones de la muscu, liens des éléments', () => {
  const old = E.defaultData();
  old.version = 2;
  old.settings.activities.push({ id: 'muscu', label: 'Muscu', emoji: '🏋️', equivalentTo: 'course', fields: [{ type: 'choices', id: 'c-zones', label: 'Zones', options: ['Bras'] }] });
  const m = E.migrate(old);
  assert.deepEqual(m.settings.activities.find((a) => a.id === 'muscu').fields[0].details, ['sets', 'reps', 'weight']);
  assert.ok(m.settings.routineElements.every((e) => Array.isArray(e.links)));
  // déjà en v3 : un choix sans infos reste sans infos
  const again = E.migrate({ ...m, settings: { ...m.settings, activities: m.settings.activities.map((a) => (a.id === 'muscu' ? { ...a, fields: [{ ...a.fields[0], details: [] }] } : a)) } });
  assert.deepEqual(again.settings.activities.find((a) => a.id === 'muscu').fields[0].details, []);
});
