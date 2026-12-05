// Tapir Tamieux — interface.

import * as E from './engine.js';
import * as DB from './db.js';
import * as Drive from './drive.js';
import { pick, pickSession } from './messages.js';
import { tapirImg } from './tapir.js';
import { celebrateTier, toast, vibrate, VIBES, popMedal, tapirScene, sceneKindFor, headerReact, rainbowMedalScene } from './celebrate.js';
import { barChart, lineChart } from './charts.js';
import { APP_VERSION, GOOGLE_CLIENT_ID } from './config.js';

// ---------- État ----------
const S = {
  data: null,
  view: 'today',
  day: E.todayKey(),
  statsRange: 26,
  histView: 'mois', // 'mois' | 'semaine' | 'jour'
  calMonth: E.todayKey().slice(0, 7),
  calSel: null, // jour sélectionné dans le calendrier du mois (récap en bas)
  journalLimit: 40,
  histWeek: null, // semaine affichée seule dans la vue Semaine (null = liste)
  histDay: null, // jour affiché seul dans la vue Jour (null = journal)
  settingsOpen: new Set(), // sections dépliées dans les Réglages (repliées à chaque arrivée)
  installPrompt: null,
  swWaiting: null,
  persisted: null,
  installDismissed: false,
};

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => E.todayKey();
const vib = () => S.data.settings.vibrations;

// ---------- Formats ----------
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function fmtDayLong(key) {
  const d = E.parseKey(key);
  const opts = { weekday: 'long', day: 'numeric', month: 'long' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  const s = d.toLocaleDateString('fr-FR', opts);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmtWeekRange(monday) {
  const a = E.parseKey(monday);
  const b = E.parseKey(E.addDays(monday, 6));
  const yr = b.getFullYear() !== new Date().getFullYear() ? ` ${b.getFullYear()}` : '';
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}${yr}`;
  return `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}${yr}`;
}

function fmtShortDate(key) {
  const d = E.parseKey(key);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

function fmtDateTime(iso) {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  if (isNaN(d)) return 'jamais';
  return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function relDay(key) {
  const t = today();
  if (key === t) return 'Aujourd’hui';
  if (key === E.addDays(t, -1)) return 'Hier';
  if (key === E.addDays(t, -2)) return 'Avant-hier';
  return '';
}

const MODE = {
  maison: { emoji: '🏠', label: 'Maison', color: '#5AB8FF' },
  mixte: { emoji: '🏠🎬', label: 'Mixte', color: '#D88CF5' },
  tournee: { emoji: '🎬', label: 'Tournée', color: '#8C6BE8' },
};

const modeLegend = () =>
  `<div class="legend">${E.MODES.map((m) => `<span><i style="background:${MODE[m].color}"></i>${MODE[m].emoji} ${MODE[m].label}</span>`).join('')}</div>`;

/** Emoji ou picto image (valeur « icon:fichier.png » → assets/icons/fichier.png ; sans extension → .svg). */
function pict(emoji, cls = 'pict') {
  const v = String(emoji || '');
  if (v.startsWith('icon:')) {
    const f = v.slice(5);
    return `<img class="${cls}" src="assets/icons/${esc(/\.[a-z]+$/i.test(f) ? f : f + '.svg')}" alt="">`;
  }
  return esc(v);
}
/** Version texte (pour les listes) : les pictos dessinés n'ont pas d'équivalent texte. */
const textEmoji = (emoji) => (String(emoji || '').startsWith('icon:') ? '' : emoji + ' ');

function routineEl(id) {
  return S.data.settings.routineElements.find((e) => e.id === id) || { id, label: 'Élément supprimé', emoji: '❔', group: 'autre', orphan: true };
}

// ---------- Vidéos (liens) des éléments de routine ----------

/** Note dans la journée quelle vidéo a servi pour un élément coché (ou l'efface s'il est décoché). */
function recordLink(day, elId, on) {
  const el = S.data.settings.routineElements.find((e) => e.id === elId);
  const links = { ...(day.routine.links || {}) };
  const cur = E.currentLink(el);
  if (on && cur) links[elId] = cur.id;
  else delete links[elId];
  if (Object.keys(links).length) day.routine.links = links;
  else delete day.routine.links;
}

const VIDEO_MILESTONES = [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 365, 500];

/** Message du tapir si un compteur de vidéo atteint un cap ce jour-là (5e, 10e, 20e fois…). */
function videoMilestone(key) {
  const day = getDay(key);
  if (!day) return null;
  for (const id of day.routine.elements) {
    const el = S.data.settings.routineElements.find((e) => e.id === id);
    const link = E.currentLink(el);
    if (!link || (day.routine.links || {})[id] !== link.id) continue;
    const st = E.linkStats(S.data, id);
    const lastRun = st.runs[st.runs.length - 1];
    if (lastRun && lastRun.to === key && VIDEO_MILESTONES.includes(st.current)) {
      return pick('compteurVideo', { n: st.current, el: el.label, video: link.title || 'la vidéo' });
    }
  }
  return null;
}

function fmtLinkHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

/** Fiche « Vidéos » : tous les éléments de la routine avec leur vidéo en cours et leur compteur. */
function videosAllSheet() {
  const els = S.data.settings.routineElements.filter((e) => !e.hidden);
  openSheet(`
    <div class="sheet-title"><span class="emo" aria-hidden="true">🎬</span><h2>Mes vidéos</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <p class="small muted" style="margin-top:0">Ajoute un lien (YouTube ou autre) à un élément : le bouton ▶ l’ouvre depuis la routine, et le tapir compte combien de fois d’affilée tu fais la même vidéo.</p>
    <div class="pick-list">
      ${els.map((e) => {
        const link = E.currentLink(e);
        const n = E.liveLinks(e).length;
        return `<button type="button" class="btn ghost video-row" data-act="video-open-el" data-id="${esc(e.id)}" data-from="all">
          <span class="emo" aria-hidden="true">${pict(e.emoji)}</span>
          <span class="vr-info"><span class="vr-name">${esc(e.label)}</span>
          <span class="vr-sub small">${link ? `▶ ${esc(link.title || fmtLinkHost(link.url))} · 🔁 ${E.linkStats(S.data, e.id).current}` : n ? `${n} vidéo${n > 1 ? 's' : ''} · aucune en cours` : 'Pas de vidéo'}</span></span>
          <span class="p" aria-hidden="true">›</span></button>`;
      }).join('')}
    </div>`);
}

/** Fiche des vidéos d'un élément : vidéo en cours, ajout d'un lien, historique avec compteurs. */
function videoSheet(elId, { from = null } = {}) {
  const el = S.data.settings.routineElements.find((e) => e.id === elId);
  if (!el) return;
  const st = E.linkStats(S.data, elId);
  const cur = E.currentLink(el);
  const links = E.liveLinks(el).slice().reverse(); // la plus récente en haut
  const row = (l) => {
    const p = st.per[l.id] || { total: 0, passages: 0, best: 0, last: null };
    const isCur = cur && cur.id === l.id;
    return `<div class="video-item ${isCur ? 'current' : ''}">
      <div class="vi-head">
        <a class="vi-play" href="${esc(l.url)}" target="_blank" rel="noopener" aria-label="Ouvrir ${esc(l.title || 'la vidéo')}">▶</a>
        <div class="vi-info"><div class="vi-title">${esc(l.title || 'Vidéo')}${isCur ? ' <span class="vi-badge">en cours</span>' : ''}</div>
          <div class="small muted vi-url">${esc(fmtLinkHost(l.url))}</div></div>
      </div>
      <div class="vi-stats small">${isCur ? `<b>🔁 ${st.current} d’affilée</b> · ` : ''}${p.total} fois en tout · ${p.passages} passage${p.passages > 1 ? 's' : ''}${p.best ? ` · record ${p.best} d’affilée` : ''}${p.last ? ` · dernière fois le ${esc(fmtShortDate(p.last))}` : ''}</div>
      <div class="vi-actions">
        ${isCur ? '' : `<button type="button" class="btn small" data-act="video-use" data-el="${esc(elId)}" data-link="${esc(l.id)}">Reprendre cette vidéo</button>`}
        <button type="button" class="btn ghost small" data-act="video-rename" data-el="${esc(elId)}" data-link="${esc(l.id)}">✏️ Renommer</button>
        <button type="button" class="btn ghost small" data-act="video-delete" data-el="${esc(elId)}" data-link="${esc(l.id)}" aria-label="Supprimer ${esc(l.title || 'la vidéo')}">🗑️</button>
      </div>
    </div>`;
  };
  openSheet(`
    ${from === 'all' ? '<button type="button" class="btn ghost small back-btn" data-act="videos-all">‹ Toutes les vidéos</button>' : ''}
    <div class="sheet-title"><span class="emo" aria-hidden="true">${pict(el.emoji)}</span><h2>${esc(el.label)} · vidéos</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <div class="video-now ${cur ? '' : 'none'}">
      ${cur ? `<div class="vn-count"><span class="vn-n">${st.current}</span><span class="small">fois d’affilée</span></div>
        <div class="vn-info"><div class="vi-title">${esc(cur.title || 'Vidéo')}</div><div class="small muted">${esc(fmtLinkHost(cur.url))}</div>
        <a class="btn primary small" href="${esc(cur.url)}" target="_blank" rel="noopener" style="margin-top:.4rem">▶ Ouvrir la vidéo</a></div>`
        : `<p class="small muted" style="margin:0">Pas de vidéo en cours pour ${esc(el.label)}.</p>`}
    </div>
    <p class="small muted">${esc(el.label)} : ${st.done} fois en tout depuis le début, toutes vidéos confondues.</p>
    <form data-form="video-add" autocomplete="off">
      <input type="hidden" name="el" value="${esc(elId)}"><input type="hidden" name="from" value="${esc(from || '')}">
      <label class="field"><span>${cur ? 'Changer de vidéo : nouveau lien' : 'Lien de la vidéo'}</span><input name="url" type="text" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://youtu.be/…" required></label>
      <label class="field"><span>Nom (facultatif)</span><input name="title" type="text" maxlength="60" placeholder="Vidéo ${E.liveLinks(el).length + 1}"></label>
      <p class="small" id="video-error" style="color:var(--danger);margin:-.4rem 0 .6rem"></p>
      <button type="submit" class="btn primary block">${cur ? '🔄 Utiliser cette nouvelle vidéo' : '➕ Ajouter la vidéo'}</button>
      ${cur ? '<p class="small muted" style="margin:.4rem 0 0">Le compteur repart de 0 avec la nouvelle vidéo. L’ancienne reste dans l’historique avec ses compteurs.</p>' : ''}
    </form>
    ${links.length ? `<h3 style="margin-top:1.2rem">Historique des vidéos</h3><div class="video-list">${links.map(row).join('')}</div>` : ''}
    ${cur ? `<button type="button" class="link-btn small" data-act="video-none" data-el="${esc(elId)}" style="margin-top:.6rem">Ne plus utiliser de vidéo pour ${esc(el.label)}</button>` : ''}`,
  (sh) => { sh.dataset.videoEl = elId; sh.dataset.videoFrom = from || ''; });
}

/** Rouvre la fiche vidéo en cours (après une modification). */
function refreshVideoSheet() {
  const sh = $('#sheet-root .sheet');
  if (sh && sh.dataset.videoEl) videoSheet(sh.dataset.videoEl, { from: sh.dataset.videoFrom || null });
}

/** Change la vidéo en cours d'un élément ; si l'élément est déjà coché aujourd'hui, la journée suit. */
function setCurrentLink(d, elId, linkId) {
  const el = d.settings.routineElements.find((e) => e.id === elId);
  if (!el) return;
  el.linkId = linkId;
  const day = d.days[today()];
  if (day && day.routine && (day.routine.elements || []).includes(elId)) recordLink(day, elId, true);
}

function trophyHtml(tier, small = false) {
  const sm = small ? ' sm' : '';
  if (tier === 'empty') return `<span class="trophy-empty${sm}" title="Semaine vide" aria-label="Semaine vide"></span>`;
  if (tier === 'none') return '';
  const lbl = { silver: 'Trophée d’argent', gold: 'Trophée d’or', rainbow: 'Trophée multicolore' }[tier];
  return `<span class="trophy t-${tier}${sm}" role="img" aria-label="${lbl}" title="${lbl}">🏆</span>`;
}

const MEDAL_NAME = { rainbow: 'multicolore', gold: 'd’or', silver: 'd’argent' };

function medalHtml(medal, cls = '') {
  if (!medal) return `<span class="medal-empty ${cls}" aria-label="Pas encore de médaille"></span>`;
  return `<span class="medal-big ${cls}" role="img" aria-label="Médaille ${MEDAL_NAME[medal]}">${medalEmo(medal)}</span>`;
}

/** Emoji d'une médaille (la multicolore a son reflet arc-en-ciel). */
function medalEmo(medal) {
  if (!medal) return '';
  return medal === 'rainbow' ? `<span class="medal-rainbow">${E.MEDAL_EMOJI.rainbow}</span>` : E.MEDAL_EMOJI[medal];
}

/** Texte sous la médaille du jour. */
function medalSub(medal) {
  if (medal === 'rainbow') return 'Médaille multicolore du jour 🌈';
  if (medal === 'gold') return 'Médaille d’or · encore une activité pour la multicolore';
  if (medal === 'silver') return 'Médaille d’argent · encore une activité pour la médaille d’or';
  return 'Une activité = une médaille';
}

const fmtNum = (n) => String(n).replace('.', ',');

function sessionDetails(s) {
  const parts = [];
  const a = act(s.activity);
  for (const ch of Object.entries(s.choices || {})) {
    const f = E.activityFields(a).find((x) => x.id === ch[0]);
    const det = (s.choiceDetails && s.choiceDetails[ch[0]]) || {};
    if (ch[1] && ch[1].length) parts.push(`${f ? f.label + ' : ' : ''}${ch[1].map((o) => (det[o] ? `${o} (${choiceDetailText(det[o])})` : o)).join(', ')}`);
  }
  if (s.distanceKm) parts.push(`${fmtNum(s.distanceKm)} km`);
  if (s.durationMin) parts.push(E.formatDuration(s.durationMin));
  const pace = E.paceOf(s.distanceKm, s.durationMin);
  if (pace && hasDistance(s.activity)) parts.push(E.formatPace(pace));
  if (s.weightKg) parts.push(`${fmtNum(s.weightKg)} kg`);
  if (s.sets && s.reps) parts.push(`${s.sets} × ${s.reps}`);
  else if (s.sets) parts.push(`${s.sets} séries`);
  else if (s.reps) parts.push(`${s.reps} répétitions`);
  for (const [id, v] of Object.entries(s.texts || {})) {
    const f = E.activityFields(a).find((x) => x.id === id);
    if (v) parts.push(`${f ? f.label + ' : ' : ''}${v}`);
  }
  for (const [id, v] of Object.entries(s.numbers || {})) {
    const f = E.activityFields(a).find((x) => x.id === id);
    if (v != null) parts.push(`${f ? f.label + ' ' : ''}${fmtNum(v)}${f && f.unit ? ' ' + f.unit : ''}`);
  }
  if (s.note) parts.push(`« ${s.note} »`);
  return parts.join(' · ');
}

/** « 4×12 · 20 kg » pour les infos d'une case cochée. */
function choiceDetailText(d) {
  const p = [];
  if (d.sets && d.reps) p.push(`${d.sets}×${d.reps}`);
  else if (d.sets) p.push(`${d.sets} séries`);
  else if (d.reps) p.push(`${d.reps} reps`);
  if (d.weightKg != null) p.push(`${fmtNum(d.weightKg)} kg`);
  if (d.durationMin) p.push(E.formatDuration(d.durationMin));
  if (d.distanceKm != null) p.push(`${fmtNum(d.distanceKm)} km`);
  if (d.text) p.push(d.text);
  return p.join(' · ');
}

function act(id) {
  return E.findActivity(S.data.settings, id) || { id, label: 'Activité supprimée', emoji: '❔' };
}
const routineOn = () => S.data.settings.routine.enabled !== false;
const routineName = () => S.data.settings.routine.name || 'Routine matinale';
const hasDistance = (id) => E.hasField(act(id), 'distance');
const liveActivities = () => S.data.settings.activities.filter((a) => !a.deleted);

function activityValueLabel(a) {
  if (typeof a.points === 'number') return `${a.points} pt${a.points > 1 ? 's' : ''}`;
  const eq = { course: '= course', jjt: '= jiu-jitsu', routine: '= élément de routine' }[a.equivalentTo] || '';
  return `${eq} (${E.activityPoints(S.data.settings, a.id)} pts)`;
}

// ---------- Enregistrement ----------

function getDay(key, create = false) {
  let d = S.data.days[key];
  if (!d && create) d = S.data.days[key] = { routine: { elements: [], durationMin: null, note: '' }, sessions: [] };
  if (d) {
    d.routine = d.routine || { elements: [], durationMin: null, note: '' };
    d.sessions = d.sessions || [];
  }
  return d;
}

function cleanDay(key) {
  const d = S.data.days[key];
  if (!d) return;
  const r = d.routine || {};
  if (!(r.elements && r.elements.length) && !r.note && !r.durationMin && !(d.sessions && d.sessions.length)) delete S.data.days[key];
}

/**
 * Applique une modification, recalcule tout, enregistre (IndexedDB puis Drive) et déclenche les animations.
 * opts.day : jour concerné (médaille) ; opts.week : lundi concerné (trophée).
 */
async function commit(mutate, { day = S.day, week = null, feedback = null, activity = null } = {}) {
  const monday = week || E.mondayOf(day || today());
  const medalBefore = E.dayMedal(S.data, day);
  mutate(S.data);
  if (day) cleanDay(day);
  S.data.updatedAt = new Date().toISOString();

  const sum = E.weekSummary(S.data, monday);
  const w = (S.data.weeks[monday] = S.data.weeks[monday] || {});
  if (!w.mode) w.mode = sum.mode;
  // routine en cours de saisie : le trophée sera fêté à la validation (« Valider ma routine »)
  const c = activity === '__routine' ? { toCelebrate: null, celebrated: w.celebrated || [] } : E.celebrationFor(w.celebrated, sum.tier);
  w.celebrated = c.celebrated;

  try {
    await DB.saveData(S.data, today());
  } catch (e) {
    toast(`⚠️ Enregistrement impossible : ${esc(e.message)}`);
  }
  Drive.markDirty();
  render();

  const medalAfter = E.dayMedal(S.data, day);
  const medalUp = E.MEDAL_RANK[medalAfter] > E.MEDAL_RANK[medalBefore];
  if (c.toCelebrate) {
    if (feedback === 'session') vibrate(VIBES.session, vib());
    await celebrateTier(c.toCelebrate, {
      vibrations: vib(),
      sub: `${MODE[sum.mode].emoji} ${sum.points} / ${sum.ideal} · ${sum.percent} %`,
      getTarget: () => (S.view === 'today' ? $('#week-trophy') : null),
    });
    if (medalUp) popMedal($('#day-medal'));
    return { trophy: c.toCelebrate, medalUp, medal: medalAfter };
  }
  if (activity === '__routine') {
    // routine en cours de saisie : pas de tapir avant « Valider ma routine »
    if (medalUp) popMedal($('#day-medal'));
  } else if (medalUp) {
    popMedal($('#day-medal'));
    if (feedback === 'session' || activity) medalScene(medalAfter, activity ? sceneKindFor(act(activity)) : 'medal');
  } else if (feedback === 'session') {
    const kind = sceneKindFor(act(activity));
    tapirScene({ kind, message: pickSession(kind) });
  }
  if (feedback === 'session') vibrate(VIBES.session, vib());
  return { trophy: null, medalUp, medal: medalAfter };
}

/** Le tapir annonce la médaille du jour (la multicolore a sa scène arc-en-ciel). */
function medalScene(medal, kind = 'medal') {
  if (medal === 'rainbow') { rainbowMedalScene(pick('medailleMulticolore'), { vibrations: vib() }); return; }
  tapirScene({ kind: kind === 'generic' ? 'medal' : kind, extra: E.MEDAL_EMOJI[medal], message: `${pick(medal === 'gold' ? 'medailleOr' : 'medailleArgent')} 😉` });
}

async function replaceAllData(newData, { updatedAt } = {}) {
  S.data = E.migrate(newData);
  if (updatedAt !== undefined) S.data.updatedAt = updatedAt;
  await DB.saveData(S.data, today());
  ensureCurrentWeek();
  render();
}

/** La semaine en cours reprend le mode de la précédente (enregistré sans toucher à updatedAt). */
function ensureCurrentWeek() {
  const m = E.mondayOf(today());
  if (!S.data.weeks[m] || !S.data.weeks[m].mode) {
    S.data.weeks[m] = { ...(S.data.weeks[m] || {}), mode: E.weekMode(S.data, m), celebrated: (S.data.weeks[m] && S.data.weeks[m].celebrated) || [] };
    DB.saveData(S.data, null).catch(() => {});
  }
}

// ---------- Rendu ----------

function render() {
  const view = $('#view');
  const html = { today: renderToday, history: renderHistory, stats: renderStats, settings: renderSettings }[S.view]();
  view.innerHTML = html;
  document.querySelectorAll('.tabbar button').forEach((b) => {
    if (b.dataset.view === S.view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  renderBanners();
  renderSyncPill();
}

function emptyState(kind, { big = false, pose = 'flex', cls = '' } = {}) {
  return `<div class="empty ${big ? 'big' : ''} ${cls}">${tapirImg(pose)}<p>${esc(pick(kind))}</p></div>`;
}

function renderToday() {
  const key = S.day;
  const t = today();
  const day = getDay(key) || { routine: { elements: [] }, sessions: [] };
  const medal = E.dayMedal(S.data, key);
  const els = S.data.settings.routineElements;
  const done = new Set(day.routine.elements || []);
  const nb = done.size;
  const rp = E.routinePoints(nb);
  const sessions = day.sessions || [];
  const isToday = key === t;
  const rel = relDay(key);

  const chip = (e) => {
    const link = E.currentLink(e);
    const btn = `<button type="button" class="chip" data-act="toggle-routine" data-id="${esc(e.id)}" aria-pressed="${done.has(e.id)}">
        <span class="emo" aria-hidden="true">${pict(e.emoji)}</span><span class="chip-label">${esc(e.label)}</span><span class="check" aria-hidden="true"></span></button>`;
    if (!link) return btn;
    const n = E.linkStats(S.data, e.id).current;
    return `<div class="chip-wrap ${done.has(e.id) ? 'on' : ''}">${btn}<a class="chip-play" href="${esc(link.url)}" target="_blank" rel="noopener" aria-label="Ouvrir la vidéo ${esc(link.title || '')} pour ${esc(e.label)} (${n} fois d’affilée)">
      <span class="cp-play" aria-hidden="true">▶</span><span class="cp-title">${esc(link.title || 'Vidéo')}</span><span class="cp-count" aria-hidden="true">🔁 ${n}</span></a></div>`;
  };
  const orphans = [...done].filter((id) => !els.some((e) => e.id === id)).map(routineEl);
  const chips = E.ROUTINE_GROUPS.map((g) => {
    const list = [...els.filter((e) => e.group === g.id && (!e.hidden || done.has(e.id))), ...(g.id === 'autre' ? orphans : [])];
    return list.length ? `<div class="routine-group"><div class="group-label">${g.label}</div><div class="chips">${list.map(chip).join('')}</div></div>` : '';
  }).join('');

  const builtins = ['course', 'jjt'].map((id) => act(id));
  const quick = builtins
    .map((a) => `<button type="button" class="btn primary" data-act="new-session" data-activity="${a.id}">
        <span class="emo" aria-hidden="true">${pict(a.emoji)}</span>${esc(a.label)}<span class="p">+${E.activityPoints(S.data.settings, a.id)} pts</span></button>`)
    .join('') +
    `<button type="button" class="btn quick-other" data-act="other-activity"><span><span class="qo-plus" aria-hidden="true">＋</span> Autre</span><span class="p">activité</span></button>`;

  const list = sessions.length
    ? `<ul class="sessions">${sessions
        .map((s) => {
          const a = act(s.activity);
          const det = sessionDetails(s);
          return `<li class="session">
            <button type="button" class="session-main" data-act="edit-session" data-id="${esc(s.id)}">
              <span class="emo" aria-hidden="true">${pict(a.emoji)}</span>
              <span class="info"><span class="name">${esc(a.label)}</span>${det ? `<span class="details" style="display:block">${esc(det)}</span>` : ''}</span>
              <span class="p">+${E.activityPoints(S.data.settings, s.activity)}</span><span class="edit-hint" aria-hidden="true">✏️</span>
            </button>
            <button type="button" class="btn ghost plus1" data-act="dup-session" data-id="${esc(s.id)}" aria-label="Ajouter une autre séance de ${esc(a.label)}">+1</button>
          </li>`;
        })
        .join('')}</ul>`
    : '';

  const nothing = nb === 0 && !sessions.length;

  return `
    ${S.returnTo ? `<button type="button" class="btn ghost small back-btn" data-act="back-to-history">‹ ${esc(returnLabel(S.returnTo))}</button>` : ''}
    <section class="card day-nav-card">
      <div class="day-nav">
        <button type="button" class="icon-btn" data-act="day-prev" aria-label="Jour précédent">‹</button>
        <div class="day-label">
          <div class="day-name">${esc(fmtDayLong(key))}</div>
          <div class="day-sub">${rel ? esc(rel) : ''}${!isToday ? ` <button type="button" class="link-btn" data-act="day-today">Revenir à aujourd’hui</button>` : ''}</div>
        </div>
        <button type="button" class="icon-btn" data-act="day-next" aria-label="Jour suivant" ${isToday ? 'disabled' : ''}>›</button>
      </div>
      <div class="day-medal-row">
        <span id="day-medal">${medalHtml(medal)}</span>
        <div><div class="title" style="font-size:1.3rem">${E.dayPoints(S.data, key)} pts</div>
        <div class="small muted">${medalSub(medal)}</div></div>
      </div>
      ${nothing ? emptyState('videAujourdhui') : ''}
    </section>

    ${!routineOn() ? '' : day.routine.validated && nb ? `<section class="card routine-done">
      <button type="button" class="routine-summary" data-act="routine-reopen" aria-label="Rouvrir ${esc(routineName())} pour la modifier">
        <span class="rs-check" aria-hidden="true">✓</span>
        <span class="rs-info"><span class="rs-title">${esc(routineName())}</span>
          <span class="rs-els">${[...done].map((id) => { const el = routineEl(id); return `<span class="rs-el">${pict(el.emoji)}</span>`; }).join('')}<span class="small muted">${esc(E.routineLabel(nb))}</span></span></span>
        <span class="rs-right"><span class="pts-badge">${rp} pt${rp > 1 ? 's' : ''}</span><span class="rs-edit small">Modifier ›</span></span>
      </button>
    </section>` : `<section class="card">
      <div class="card-head"><h2>${esc(routineName())}</h2><span class="pts-badge ${rp ? '' : 'zero'}">${rp} pt${rp > 1 ? 's' : ''}</span></div>
      ${chips}
      <div class="routine-foot">
        <span class="small muted">${nb ? esc(E.routineLabel(nb)) : '≈ 10 min par élément · 1 pt chacun'}${day.routine.durationMin ? ` · ${E.formatDuration(day.routine.durationMin)}` : ''}${day.routine.note ? ` · « ${esc(day.routine.note)} »` : ''}</span>
        <span class="routine-foot-btns">
          <button type="button" class="btn ghost small" data-act="videos-all">🎬 Vidéos</button>
          <button type="button" class="btn ghost small" data-act="routine-details">📝 Détails</button>
        </span>
      </div>
      ${nb ? `<button type="button" class="btn primary block" data-act="routine-validate" style="margin-top:.7rem">✅ Valider ma routine</button>` : ''}
    </section>`}

    <section class="card">
      <div class="card-head"><h2>Activités</h2>${sessions.length ? `<span class="pts-badge">${sessions.length} séance${sessions.length > 1 ? 's' : ''}</span>` : ''}</div>
      <div class="quick">${quick}</div>
      ${list}
    </section>

    ${weekCard(E.mondayOf(key), { selected: key })}

    <section class="card total">
      <div class="small muted">Total cumulé depuis le début</div>
      <div class="big">${E.totalPoints(S.data).toLocaleString('fr-FR')} pts</div>
    </section>`;
}

function progressBar(sum) {
  const t = sum.thresholds;
  const scale = Math.max(sum.ideal * 1.25, sum.points * 1.05);
  const pos = (v) => ((v / scale) * 100).toFixed(2);
  const fillW = Math.min(100, (sum.points / scale) * 100);
  const over = sum.points >= t.rainbow; // fond arc-en-ciel seulement avec le trophée multicolore
  const idealAt = over ? ((sum.ideal / sum.points) * 100).toFixed(2) + '%' : '100%';
  return `
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${sum.ideal}" aria-valuenow="${sum.points}" aria-label="Progression de la semaine">
      <span class="mark ${sum.points >= t.silver ? 'reached' : ''}" style="left:${pos(t.silver)}%" aria-hidden="true">🥈</span>
      <span class="mark ${sum.points >= t.gold ? 'reached' : ''}" style="left:${pos(t.gold)}%" aria-hidden="true">🏆</span>
      <span class="mark ${over ? 'reached' : ''}" style="left:${pos(t.rainbow)}%" aria-hidden="true">🌈</span>
      <div class="track"><div class="fill ${over ? 'over' : ''}" style="width:${fillW}%; --ideal-at:${idealAt}"></div></div>
    </div>
    <div class="progress-legend small muted">🥈 argent ${t.silver} pts · 🏆 or ${t.gold} · 🌈 dès ${t.rainbow}</div>`;
}

/** Mode de la semaine : verrouillé (puce + « Modifier ») ou à choisir (3 petits boutons séparés). */
function modeControl(monday, mode) {
  const w = S.data.weeks[monday];
  if (w && w.locked) {
    return `<div class="mode-row">
      <span class="mode-chip m-${mode}">${MODE[mode].emoji} ${MODE[mode].label} <span aria-label="verrouillé">🔒</span></span>
      <button type="button" class="link-btn small" data-act="change-mode" data-week="${monday}">Modifier</button>
    </div>`;
  }
  return `<div class="mode-row">
    <span class="small muted">Mode à valider :</span>
    <div class="mode-pick" role="group" aria-label="Mode de la semaine">
      ${E.MODES.map((md) => `<button type="button" class="m-${md}" data-act="set-mode" data-week="${monday}" data-mode="${md}" aria-pressed="${mode === md}">${MODE[md].emoji} ${MODE[md].label}</button>`).join('')}
    </div>
  </div>`;
}

const RECIPE_LABELS = {
  jjt: () => `🥋 Jiu-jitsu (${E.activityPoints(S.data.settings, 'jjt')} pts)`,
  course: () => `🏃 Courses (${E.activityPoints(S.data.settings, 'course')} pts)`,
  r3: () => '🧘 Routines à 3 pts',
  r2: () => '🧘 Routines à 2 pts',
  r1: () => '🧘 Routines à 1 pt',
};

/** « 3 JJT + 2 courses + 5 routines à 3 pts » ; pour un total saisi à la main : « 35 pts (personnalisé) ». */
function recipeText(r, custom = false, points = null) {
  if (custom || !r) return `${points} pts (total personnalisé)`;
  const parts = [];
  if (r.jjt) parts.push(`${r.jjt} JJT`);
  if (r.course) parts.push(`${r.course} course${r.course > 1 ? 's' : ''}`);
  for (const [k, n] of [['r3', 3], ['r2', 2], ['r1', 1]]) if (r[k]) parts.push(`${r[k]} routine${r[k] > 1 ? 's' : ''} à ${n} pt${n > 1 ? 's' : ''}`);
  return parts.join(' + ') || 'rien';
}

function tiersSheetHtml() {
  const { mode, t } = S.tierDraft;
  const monday = E.mondayOf(today());
  const block = (tier) => {
    const r = t.recipes[tier];
    const calc = E.recipePoints(S.data.settings, r);
    const rows = E.RECIPE_KEYS.map((k) => `<div class="rcp-row">
      <span class="rcp-lbl">${RECIPE_LABELS[k]()}</span>
      <button type="button" class="icon-btn rcp-btn" data-act="rcp-step" data-tier="${tier}" data-key="${k}" data-d="-1" aria-label="Moins" ${r[k] ? '' : 'disabled'}>−</button>
      <span class="rcp-n">${r[k] || 0}</span>
      <button type="button" class="icon-btn rcp-btn" data-act="rcp-step" data-tier="${tier}" data-key="${k}" data-d="1" aria-label="Plus">+</button>
    </div>`).join('');
    return `<div class="tier-block">
      <div class="tier-head"><span>${tier === 'gold' ? '🏆 Or' : '🥈 Argent'}</span><span class="tier-total">${t[tier]} pts</span></div>
      ${rows}
      <label class="field tier-direct"><span>Ou indique directement le total</span>
        <input type="number" inputmode="numeric" min="1" value="${t[tier]}" data-tier-total="${tier}"></label>
      ${t.custom[tier] ? `<p class="small muted" style="margin:-.4rem 0 0">Total personnalisé. La recette ci-dessus donnerait ${calc} pts : touche + ou − pour revenir au calcul.</p>` : ''}
    </div>`;
  };
  return `
    <div class="sheet-title"><h2>${MODE[mode].emoji} Seuils ${MODE[mode].label}</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    ${block('silver')}
    ${block('gold')}
    <p class="small">🌈 Multicolore dès ${t.gold + E.RAINBOW_BONUS} pts (or + ${E.RAINBOW_BONUS}).</p>
    <p class="small muted">S’applique à partir de cette semaine (${esc(fmtWeekRange(monday))}). Les semaines d’avant gardent leurs seuils et leurs trophées.</p>
    <p class="small" id="tier-error" style="color:var(--danger)"></p>
    <button type="button" class="btn primary block" data-act="tiers-validate">✅ Valider</button>
    <div class="btn-row" style="margin-top:.6rem">
      <button type="button" class="btn ghost" data-act="tiers-default">↺ Remettre par défaut</button>
      <button type="button" class="btn ghost" data-act="close-sheet">Annuler</button>
    </div>`;
}

function refreshTiersSheet() {
  const sh = $('#sheet-root .sheet');
  if (!sh) return;
  const y = sh.scrollTop;
  sh.innerHTML = '<div class="grab"></div>' + tiersSheetHtml();
  sh.scrollTop = y;
}

/** Vrai si les seuils ont réellement changé à partir de cette semaine. */
function hasTierChange(monday) {
  const h = (S.data.tierHistory || []).find((x) => x.from === monday && x.previous);
  return !!h && E.MODES.some((m) => h.previous[m] && h.tiers[m] && (h.previous[m].gold !== h.tiers[m].gold || h.previous[m].silver !== h.tiers[m].silver));
}

/** Ce qui a changé dans les seuils à partir d'une semaine (pour le calendrier). */
function tierChangeHtml(monday) {
  const h = (S.data.tierHistory || []).find((x) => x.from === monday && x.previous);
  if (!h) return '';
  const lines = E.MODES.map((m) => {
    const a = h.previous[m];
    const b = h.tiers[m];
    if (!a || !b || (a.gold === b.gold && a.silver === b.silver)) return '';
    const one = (t, k) => (t.custom && t.custom[k] ? 'total personnalisé' : recipeText(t.recipes && t.recipes[k]));
    const fmt = (t) => `🥈 ${t.silver} (${one(t, 'silver')}) · 🏆 ${t.gold} (${one(t, 'gold')})`;
    return `<li><b>${MODE[m].emoji} ${MODE[m].label}</b><br><span class="muted">avant :</span> ${esc(fmt(a))}<br><span class="muted">après :</span> ${esc(fmt(b))}</li>`;
  }).join('');
  if (!lines) return '';
  return `<section class="card tier-change"><h3>⚙️ Seuils modifiés${h.at ? ` le ${esc(fmtDateTime(h.at))}` : ''}</h3>
    <p class="small muted" style="margin-top:0">Nouveaux seuils à partir de cette semaine.</p><ul>${lines}</ul></section>`;
}

/** Fiche de choix du mode : en début de semaine (intro) ou pour corriger une semaine verrouillée. */
function modeSheet(monday, { intro = false } = {}) {
  const current = E.weekMode(S.data, monday);
  const prevW = S.data.weeks[E.addDays(monday, -7)];
  const prev = prevW && prevW.mode ? prevW.mode : null; // seulement si la semaine dernière a vraiment un mode
  const isCurrent = monday === E.mondayOf(today());
  openSheet(`
    <div class="sheet-title"><h2>${intro ? 'Nouvelle semaine !' : 'Changer le mode'}</h2>${intro ? '' : '<button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button>'}</div>
    <p style="margin-top:0">${intro ? 'Cette semaine, tu es :' : `Semaine ${isCurrent ? 'en cours' : 'du ' + esc(fmtWeekRange(monday))} : tu étais plutôt…`}</p>
    <div class="mode-choices">
      ${E.MODES.map((md) => `<button type="button" class="mode-choice m-${md}" data-act="pick-mode" data-week="${monday}" data-mode="${md}" aria-pressed="${!intro && current === md}">
        <span class="emo">${MODE[md].emoji}</span><span class="lbl">${MODE[md].label}</span>
        <span class="sub">or ${E.tiersAt(S.data, md, monday).gold} pts${intro && md === prev ? ' · comme la semaine dernière' : ''}</span></button>`).join('')}
    </div>
    <p class="small muted">${intro ? 'Ta réponse est validée et verrouillée. Tu pourras la modifier à tout moment avec « Modifier ».' : 'Les points et le trophée de cette semaine seront recalculés avec ce mode.'}</p>
    ${intro ? '<button type="button" class="link-btn small" data-act="mode-later">Plus tard</button>' : ''}`);
}

function weekCard(monday, { selected = null, inSheet = false } = {}) {
  const sum = E.weekSummary(S.data, monday);
  const m = MODE[sum.mode];
  const t = today();
  const isCurrent = monday === E.mondayOf(t);
  const days = sum.days
    .map((d, i) => {
      const future = d.key > t;
      const cls = ['wd', d.key === selected ? 'sel' : '', d.key === t ? 'today' : '', future ? 'future' : ''].join(' ');
      const medal = d.medal ? medalEmo(d.medal) : '<span class="dot"></span>';
      return `<button type="button" class="${cls}" data-act="goto-day" data-day="${d.key}" ${future ? 'disabled' : ''} aria-label="${esc(fmtDayLong(d.key))}">
        <span class="l">${DAY_LETTERS[i]}</span><span class="m">${medal}</span></button>`;
    })
    .join('');
  return `
    <section class="card week mode-${sum.mode}">
      <div class="card-head">
        <h2 class="week-title"><span class="mode-badge" aria-hidden="true">${m.emoji}</span>${isCurrent ? 'Cette semaine' : esc(fmtWeekRange(monday))}</h2>
      </div>
      ${modeControl(monday, sum.mode)}
      <div class="week-score">
        <span class="big">${sum.points}<small> / ${sum.ideal}</small></span>
        <span class="pct">${sum.percent} %</span>
        <span class="trophy-slot" id="${inSheet ? '' : 'week-trophy'}">${trophyHtml(sum.tier)}</span>
      </div>
      ${isCurrent ? `<div class="small muted">${esc(fmtWeekRange(monday))}</div>` : ''}
      ${progressBar(sum)}
      <div class="week-days">${days}</div>
      ${sum.points === 0 && !inSheet ? emptyState('videSemaine', { pose: 'dodo', cls: 'dodo' }) : ''}
    </section>`;
}

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Lignes de texte décrivant ce qui a été fait un jour donné. */
function dayItems(key) {
  const day = getDay(key);
  const items = [];
  if (!day) return items;
  if (day.routine.elements.length) {
    const n = day.routine.elements.length;
    const names = day.routine.elements.map((id) => { const el = routineEl(id); return `${textEmoji(el.emoji)}${el.label}`; });
    items.push(`${routineName()} (${E.routinePoints(n)} pt${n > 1 ? 's' : ''}) : ${names.join(', ')}`);
  }
  for (const s of day.sessions) {
    const a = act(s.activity);
    const det = sessionDetails(s);
    items.push(`${textEmoji(a.emoji)}${a.label} (+${E.activityPoints(S.data.settings, s.activity)})${det ? ' — ' + det : ''}`);
  }
  return items;
}

function renderHistory() {
  const t = today();
  const views = [['mois', 'Mois'], ['semaine', 'Semaine'], ['jour', 'Jour']];
  const switcher = `<div class="range" role="group" aria-label="Vue du calendrier">
    ${views.map(([v, l]) => `<button type="button" class="btn ghost small" data-act="hist-view" data-v="${v}" aria-pressed="${S.histView === v}">${l}</button>`).join('')}
  </div>`;
  if (!E.hasAnyData(S.data)) {
    return `${switcher}<section class="card">${emptyState('videHistorique', { big: true })}</section>`;
  }
  const counts = E.trophyCounts(S.data, t);
  const summary = `
    <section class="card">
      <div class="trophy-summary">
        <div>${trophyHtml('silver', true)}<div class="n">${counts.silver}</div><div class="lbl">argent</div></div>
        <div>${trophyHtml('gold', true)}<div class="n">${counts.gold}</div><div class="lbl">or</div></div>
        <div>${trophyHtml('rainbow', true)}<div class="n">${counts.rainbow}</div><div class="lbl">multicolore</div></div>
      </div>
    </section>`;
  const body = S.histView === 'jour' ? renderJournal() : S.histView === 'semaine' ? renderWeekList() : renderMonth();
  return switcher + body + summary;
}

function renderMonth() {
  const t = today();
  const ym = S.calMonth;
  const [y, m] = ym.split('-').map(Number);
  const first = `${ym}-01`;
  const last = E.dateKey(new Date(y, m, 0, 12));
  const isCurrentMonth = ym === t.slice(0, 7);
  if (S.calSel && (S.calSel < E.mondayOf(first) || S.calSel > E.addDays(E.mondayOf(last), 6))) S.calSel = null; // jour hors de la grille affichée
  let rows = '';
  let monthPts = 0;
  let rainbow = 0;
  let gold = 0;
  let silver = 0;
  for (let mon = E.mondayOf(first); mon <= last; mon = E.addDays(mon, 7)) {
    const sum = E.weekSummary(S.data, mon);
    const cells = sum.days.map((d) => {
      const inMonth = d.key.slice(0, 7) === ym;
      const future = d.key > t;
      if (inMonth) {
        monthPts += d.points;
        if (d.medal === 'rainbow') rainbow++;
        if (d.medal === 'gold') gold++;
        if (d.medal === 'silver') silver++;
      }
      const cls = ['cal-day', inMonth ? '' : 'out', d.key === t ? 'today' : '', future ? 'future' : '', d.medal ? 'has' : '', d.key === S.calSel ? 'sel' : ''].join(' ');
      return `<button type="button" class="${cls}" data-act="cal-pick" data-day="${d.key}" ${future ? 'disabled' : ''} aria-pressed="${d.key === S.calSel}" aria-label="${esc(fmtDayLong(d.key))}${d.medal ? ', médaille ' + MEDAL_NAME[d.medal] : ''}">
        <span class="n">${Number(d.key.slice(8))}</span><span class="m">${medalEmo(d.medal)}</span></button>`;
    }).join('');
    const started = mon <= t;
    rows += `<div class="cal-row">${cells}
      <button type="button" class="cal-week mode-${sum.mode}" data-act="week-detail" data-week="${mon}" ${started ? '' : 'disabled'} aria-label="Semaine du ${esc(fmtWeekRange(mon))} : ${sum.points} points">
        <span class="cal-mode">${MODE[sum.mode].emoji}${hasTierChange(mon) ? '⚙️' : ''}</span>${started ? (sum.tier === 'none' ? `<span class="cal-pct">${sum.percent}%</span>` : trophyHtml(sum.tier, true)) : ''}
      </button></div>`;
  }
  return `
    <section class="card cal">
      <div class="day-nav">
        <button type="button" class="icon-btn" data-act="month-prev" aria-label="Mois précédent">‹</button>
        <div class="day-label"><div class="day-name">${MONTHS_LONG[m - 1].charAt(0).toUpperCase() + MONTHS_LONG[m - 1].slice(1)} ${y}</div>
          ${isCurrentMonth ? '' : '<button type="button" class="link-btn" data-act="month-today">Ce mois-ci</button>'}</div>
        <button type="button" class="icon-btn" data-act="month-next" aria-label="Mois suivant" ${isCurrentMonth ? 'disabled' : ''}>›</button>
      </div>
      <div class="cal-head">${DAY_LETTERS.map((l) => `<span>${l}</span>`).join('')}<span>🏆</span></div>
      ${rows}
      <div class="cal-foot small muted">${monthPts} pts ce mois${rainbow ? ` · ${medalEmo('rainbow')} ${rainbow}` : ''} · 🥇 ${gold} · 🥈 ${silver}${(S.data.tierHistory || []).some((h) => hasTierChange(h.from) && h.from.slice(0, 7) <= ym && E.addDays(h.from, 6).slice(0, 7) >= ym) ? ' · ⚙️ seuils modifiés (touche la semaine)' : ''}</div>
      <div id="cal-recap" class="cal-recap" aria-live="polite">${calRecapHtml(S.calSel)}</div>
      ${modeLegend()}
    </section>`;
}

/** Petit récap d'un jour, affiché sous le calendrier du mois quand on touche un jour. */
function calRecapHtml(key) {
  if (!key) return '<p class="small muted cal-recap-hint">👆 Touche un jour pour voir ce que tu as fait.</p>';
  const medal = E.dayMedal(S.data, key);
  const n = E.dayActivityCount(S.data, key);
  const pts = E.dayPoints(S.data, key);
  const items = dayItems(key);
  const day = getDay(key);
  const why = medal
    ? `Médaille ${MEDAL_NAME[medal]} · ${n} activité${n > 1 ? 's' : ''}`
    : 'Repos 💤';
  return `
    <div class="cal-recap-head">
      <span class="cal-recap-medal" aria-hidden="true">${medal ? medalEmo(medal) : '😴'}</span>
      <div class="cal-recap-title"><b>${esc(fmtDayLong(key))}</b><span class="small muted">${why} · ${pts} pt${pts > 1 ? 's' : ''}</span></div>
    </div>
    ${items.length ? `<ul class="cal-recap-items">${items.map((i) => `<li>${esc(i)}</li>`).join('')}${day && day.routine.note ? `<li>📝 ${esc(day.routine.note)}</li>` : ''}</ul>` : '<p class="small muted" style="margin:.3rem 0">Rien de noté ce jour-là. Le tapir appelle ça une sieste stratégique.</p>'}
    <button type="button" class="btn ghost small block" data-act="goto-day" data-day="${key}">Voir le détail / modifier ›</button>`;
}

/** Contenu détaillé d'une semaine (jours, séances), partagé par la vue Semaine et la fiche. */
function weekDaysDetail(monday) {
  const sum = E.weekSummary(S.data, monday);
  return sum.days
    .filter((d) => d.key <= today())
    .map((d) => {
      const items = dayItems(d.key);
      return `<div class="day-detail">
        <div class="row"><span class="d">${esc(fmtDayLong(d.key))}</span><span class="muted">${d.points} pts</span><span style="font-size:1.4rem">${medalEmo(d.medal)}</span>
        <button type="button" class="btn ghost small" data-act="goto-day" data-day="${d.key}">Modifier</button></div>
        ${items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '<div class="small muted">Repos 💤</div>'}
      </div>`;
    })
    .join('');
}

function renderWeekFocus(monday) {
  const t = today();
  const first = E.allWeeks(S.data, t).slice(-1)[0];
  const current = E.mondayOf(t);
  return `
    <button type="button" class="btn ghost small back-btn" data-act="hist-week-list">‹ Toutes les semaines</button>
    <section class="card">
      <div class="day-nav">
        <button type="button" class="icon-btn" data-act="hist-week-prev" aria-label="Semaine précédente" ${monday <= first ? 'disabled' : ''}>‹</button>
        <div class="day-label"><div class="day-name">${esc(fmtWeekRange(monday))}</div>
          <div class="day-sub">${monday === current ? 'Semaine en cours' : '<button type="button" class="link-btn" data-act="hist-week-current">Aller à cette semaine</button>'}</div></div>
        <button type="button" class="icon-btn" data-act="hist-week-next" aria-label="Semaine suivante" ${monday >= current ? 'disabled' : ''}>›</button>
      </div>
    </section>
    ${weekCard(monday, { inSheet: true })}
    ${tierChangeHtml(monday)}
    <section class="card">${weekDaysDetail(monday)}</section>`;
}

function renderDayFocus(key) {
  const t = today();
  const first = E.firstDayKey(S.data) || t;
  const day = getDay(key);
  const medal = E.dayMedal(S.data, key);
  const items = dayItems(key);
  const mode = E.weekMode(S.data, E.mondayOf(key));
  return `
    <button type="button" class="btn ghost small back-btn" data-act="hist-day-list">‹ Tout le journal</button>
    <section class="card">
      <div class="day-nav">
        <button type="button" class="icon-btn" data-act="hist-day-prev" aria-label="Jour précédent" ${key <= first ? 'disabled' : ''}>‹</button>
        <div class="day-label"><div class="day-name">${esc(fmtDayLong(key))}</div>
          <div class="day-sub">${key === t ? 'Aujourd’hui' : '<button type="button" class="link-btn" data-act="hist-day-today">Aller à aujourd’hui</button>'}</div></div>
        <button type="button" class="icon-btn" data-act="hist-day-next" aria-label="Jour suivant" ${key >= t ? 'disabled' : ''}>›</button>
      </div>
      <div class="day-medal-row">
        ${medalHtml(medal)}
        <div><div class="title" style="font-size:1.3rem">${E.dayPoints(S.data, key)} pts</div>
        <div class="small muted">${MODE[mode].emoji} semaine ${MODE[mode].label} · ${esc(fmtWeekRange(E.mondayOf(key)))}</div></div>
      </div>
    </section>
    <section class="card journal-focus mode-${mode}">
      ${items.length || (day && day.routine.note)
        ? `<ul class="focus-items">${items.map((i) => `<li>${esc(i)}</li>`).join('')}${day && day.routine.note ? `<li>📝 ${esc(day.routine.note)}</li>` : ''}</ul>`
        : emptyState('videAujourdhui').replace(/<p>.*<\/p>/, '<p>Journée de repos. Le tapir approuve aussi les siestes.</p>')}
      <button type="button" class="btn primary block" data-act="goto-day" data-day="${key}" style="margin-top:.8rem">✏️ Modifier ce jour</button>
    </section>`;
}

function renderWeekList() {
  const t = today();
  if (S.histWeek) return renderWeekFocus(S.histWeek);
  return E.allWeeks(S.data, t).map((m) => {
    const s = E.weekSummary(S.data, m);
    const mode = MODE[s.mode];
    const medals = s.days.map((d) => (d.medal ? medalEmo(d.medal) : '·')).join('');
    return `<button type="button" class="week-row mode-${s.mode} ${s.tier === 'empty' ? 'empty-week' : ''}" data-act="hist-week" data-week="${m}">
      <span class="mode-badge" aria-label="${mode.label}">${mode.emoji}</span>
      <span class="info">
        <span class="dates" style="display:block">${esc(fmtWeekRange(m))}${m === E.mondayOf(t) ? ' · en cours' : ''}${hasTierChange(m) ? ' · ⚙️' : ''}</span>
        <span class="score" style="display:block"><b>${s.points}/${s.ideal}</b> · ${s.percent} % <span class="minimedals" aria-hidden="true">${medals}</span></span>
        <span class="mini-bar" style="display:block"><i style="width:${Math.min(100, s.percent)}%"></i></span>
      </span>
      ${trophyHtml(s.tier, true)}
    </button>`;
  }).join('') + modeLegend();
}

function renderJournal() {
  if (S.histDay) return renderDayFocus(S.histDay);
  const keys = Object.keys(S.data.days).filter((k) => E.dayActivityCount(S.data, k) > 0 || dayItems(k).length).sort().reverse();
  const shown = keys.slice(0, S.journalLimit);
  const cards = shown.map((k) => {
    const medal = E.dayMedal(S.data, k);
    const items = dayItems(k);
    const r = getDay(k).routine;
    return `<button type="button" class="journal-day mode-${E.weekMode(S.data, E.mondayOf(k))}" data-act="hist-day" data-day="${k}">
      <span class="jd-head"><span class="jd-date">${esc(fmtDayLong(k))}</span><span class="jd-pts">${E.dayPoints(S.data, k)} pts</span><span class="jd-medal">${medalEmo(medal)}</span></span>
      <span class="jd-items">${items.map((i) => `<span>${esc(i)}</span>`).join('')}${r.note ? `<span>📝 ${esc(r.note)}</span>` : ''}</span>
    </button>`;
  }).join('');
  return cards + (keys.length > shown.length ? `<button type="button" class="btn ghost block" data-act="journal-more">Voir plus</button>` : '');
}

function weekDetailSheet(monday) {
  const sum = E.weekSummary(S.data, monday);
  return `
    <div class="sheet-title"><h2>${MODE[sum.mode].emoji} ${esc(fmtWeekRange(monday))}</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    ${weekCard(monday, { inSheet: true })}
    ${tierChangeHtml(monday)}
    <div class="card">${weekDaysDetail(monday) || '<p class="muted">Rien à afficher.</p>'}</div>`;
}

function renderStats() {
  const t = today();
  const all = E.allWeeks(S.data, t).reverse();
  if (!E.hasAnyData(S.data)) return `<section class="card">${emptyState('videHistorique', { big: true })}</section>`;
  const weeks = S.statsRange ? all.slice(-S.statsRange) : all;
  const label = (m) => fmtShortDate(m);
  const color = (mode) => MODE[mode].color;

  const pts = weeks.map((m) => {
    const s = E.weekSummary(S.data, m);
    return { label: label(m), value: s.points, mark: s.ideal, color: color(s.mode), title: `${fmtWeekRange(m)} : ${s.points}/${s.ideal} (${s.percent} %)` };
  });
  const runs = weeks.map((m) => ({ m, r: E.weekRunStats(S.data, m) }));
  const dist = runs.map(({ m, r }) => ({ label: label(m), value: r.km, color: '#F7931E', title: `${fmtWeekRange(m)} : ${r.km} km` }));
  const pace = runs.map(({ m, r }) => ({ label: label(m), value: r.pace, title: `${fmtWeekRange(m)} : ${E.formatPace(r.pace) || '—'}` }));

  const totalKm = runs.reduce((s, x) => s + x.r.km, 0);
  const nbRuns = runs.reduce((s, x) => s + x.r.count, 0);
  const best = Math.max(0, ...pts.map((p) => p.value));
  const fmtPaceAxis = (v) => { const m = Math.floor(v); const s = Math.round((v - m) * 60); return `${m}'${String(s).padStart(2, '0')}`; };

  const ranges = [[13, '3 mois'], [26, '6 mois'], [52, '1 an'], [0, 'Tout']];
  return `
    <div class="range" role="group" aria-label="Période">
      ${ranges.map(([n, l]) => `<button type="button" class="btn ghost small" data-act="stats-range" data-n="${n}" aria-pressed="${S.statsRange === n}">${l}</button>`).join('')}
    </div>
    <section class="card">
      <div class="kpis">
        <div><div class="n">${best}</div><div class="lbl">meilleure semaine (pts)</div></div>
        <div><div class="n">${(Math.round(totalKm * 10) / 10).toLocaleString('fr-FR')}</div><div class="lbl">km de course</div></div>
        <div><div class="n">${nbRuns}</div><div class="lbl">courses</div></div>
      </div>
    </section>
    ${countersHtml(S.statsRange ? weeks[0] : null)}
    <section class="card">
      <h3>Points par semaine</h3>
      ${barChart(pts, { ariaLabel: 'Points par semaine' })}
      ${modeLegend().replace('</div>', '<span><i style="background:#F2B90F;height:3px;vertical-align:3px"></i>or</span></div>')}
    </section>
    <section class="card">
      <h3>Distance de course par semaine (km)</h3>
      ${barChart(dist, { ariaLabel: 'Distance de course par semaine', fmtY: (v) => (Math.round(v * 10) / 10).toString().replace('.', ',') })}
    </section>
    <section class="card">
      <h3>Allure moyenne de course (min/km)</h3>
      ${pace.some((p) => p.value != null)
        ? lineChart(pace, { ariaLabel: 'Allure moyenne par semaine', fmtY: fmtPaceAxis, color: '#F2B90F' }) + '<div class="small muted">Plus c’est bas, plus ça file ! Renseigne distance et durée pour voir l’allure.</div>'
        : emptyState('videSemaine', { pose: 'course' }).replace(/<p>.*<\/p>/, '<p>Ajoute distance et durée à tes courses pour voir ton allure.</p>')}
    </section>`;
}

/** Compteurs de la période : routines et éléments (avec leurs vidéos), séances par activité, détail par exercice. */
function countersHtml(from) {
  const c = E.periodCounts(S.data, from, today());
  const period = from ? `depuis le ${fmtShortDate(from)}` : 'depuis le début';
  const pl = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const rows = [];
  if (c.routines || routineOn()) {
    rows.push(`<div class="count-row"><span class="emo" aria-hidden="true">🧘</span><span class="cr-info"><span class="cr-name">${esc(routineName())}</span>
      <span class="cr-sub" style="display:block">${pl(Object.values(c.routineElements).reduce((a, b) => a + b, 0), 'élément', 'éléments')} au total</span></span><span class="cr-n">${c.routines}</span></div>`);
    const els = [...S.data.settings.routineElements, ...Object.keys(c.routineElements).filter((id) => !S.data.settings.routineElements.some((e) => e.id === id)).map(routineEl)];
    for (const e of els) {
      const n = c.routineElements[e.id] || 0;
      const links = E.liveLinks(e);
      if (!n && !links.length) continue;
      const cur = E.currentLink(e);
      const st = links.length ? E.linkStats(S.data, e.id) : null;
      rows.push(`<div class="count-row sub"><span class="emo" aria-hidden="true">${pict(e.emoji)}</span><span class="cr-info"><span class="cr-name">${esc(e.label)}</span>
        ${cur ? `<span class="cr-sub" style="display:block">▶ ${esc(cur.title || 'Vidéo')} · 🔁 ${st.current} d’affilée</span>` : ''}
        ${links.length && !e.orphan ? `<button type="button" class="cr-link small" data-act="video-open-el" data-id="${esc(e.id)}">🎬 ${pl(links.length, 'vidéo', 'vidéos')} ›</button>` : ''}</span><span class="cr-n">${n}</span></div>`);
    }
  }
  const acts = [...S.data.settings.activities.filter((a) => !a.deleted || c.activities[a.id]), ...Object.keys(c.activities).filter((id) => !E.findActivity(S.data.settings, id)).map(act)];
  for (const a of acts) {
    const x = c.activities[a.id];
    if (!x) continue;
    const extra = [x.km ? `${fmtNum(Math.round(x.km * 10) / 10)} km` : '', x.min ? E.formatDuration(x.min) : ''].filter(Boolean).join(' · ');
    rows.push(`<div class="count-row"><span class="emo" aria-hidden="true">${pict(a.emoji)}</span><span class="cr-info"><span class="cr-name">${esc(a.label)}</span>
      <span class="cr-sub" style="display:block">${pl(x.count, 'séance', 'séances')}${extra ? ' · ' + extra : ''}</span></span><span class="cr-n">${x.count}</span></div>`);
  }
  // détail par case cochée (ex. exercices de muscu) pour les catégories avec séries / reps / poids
  const tables = [];
  for (const a of acts) {
    if (!c.activities[a.id]) continue;
    for (const f of E.activityFields(a).filter((x) => x.type === 'choices')) {
      const cs = E.choiceStats(S.data, a.id, f.id, from, today());
      const opts = Object.entries(cs).sort((p, q) => q[1].sessions - p[1].sessions);
      if (!opts.length) continue;
      const m = choiceMetrics(f);
      const showSets = m.includes('sets') || opts.some(([, o]) => o.sets);
      const showReps = m.includes('reps') || opts.some(([, o]) => o.reps);
      const showW = m.includes('weight') || opts.some(([, o]) => o.maxWeight != null);
      tables.push(`<section class="card"><h3>${pict(a.emoji)} ${esc(a.label)} · ${esc(f.label)}</h3><div class="ex-wrap"><table class="ex-table">
        <thead><tr><th></th><th class="n">Fois</th>${showSets ? '<th class="n">Séries</th>' : ''}${showReps ? '<th class="n">Reps</th>' : ''}${showW ? '<th class="n">Max</th><th class="n">Dernier</th>' : ''}</tr></thead>
        <tbody>${opts.map(([o, x]) => `<tr><td>${esc(o)}</td><td class="n">${x.sessions}</td>${showSets ? `<td class="n">${x.sets || '–'}</td>` : ''}${showReps ? `<td class="n">${x.reps || '–'}</td>` : ''}${showW ? `<td class="n">${x.maxWeight != null ? fmtNum(x.maxWeight) + ' kg' : '–'}</td><td class="n">${x.lastWeight != null ? fmtNum(x.lastWeight) + ' kg' : '–'}</td>` : ''}</tr>`).join('')}</tbody>
      </table></div><p class="small muted" style="margin-bottom:0">Reps : total des répétitions (séries × reps), ${esc(period)}</p></section>`);
    }
  }
  if (!rows.length) return '';
  return `<section class="card"><h3>Compteurs <span class="small muted" style="font-family:system-ui;font-size:.8rem">${esc(period)}</span></h3>
    <div class="count-list">${rows.join('')}</div>
    <p class="small muted" style="margin-bottom:0">🔁 Compteur des vidéos : nombre de fois d’affilée avec la vidéo en cours (il repart de 0 quand tu changes de vidéo).</p></section>${tables.join('')}`;
}

function renderSettings() {
  const st = S.data.settings;
  const els = E.ROUTINE_GROUPS.map((g) => {
    const list = st.routineElements.filter((e) => e.group === g.id);
    if (!list.length) return '';
    return `<div class="group-label">${g.label}</div>` + list.map((e) => `<div class="item ${e.hidden ? 'hidden-item' : ''}">
      <span class="emoji-in" aria-hidden="true">${pict(e.emoji)}</span>
      <span class="item-name">${esc(e.label)}${e.hidden ? ' <span class="muted small">(masqué)</span>' : ''}</span>
      <button type="button" class="icon-btn" data-act="edit-routine-el" data-id="${esc(e.id)}" aria-label="Modifier ${esc(e.label)}">✏️</button>
    </div>`).join('');
  }).join('');

  const acts = liveActivities()
    .map((a) => `<div class="item ${a.hidden ? 'hidden-item' : ''}">
      <span class="emoji-in" aria-hidden="true">${pict(a.emoji)}</span>
      <span class="item-name">${esc(a.label)}${a.hidden ? ' <span class="muted small">(masqué)</span>' : ''}</span>
      <span class="val">${esc(activityValueLabel(a))}</span>
      <button type="button" class="icon-btn" data-act="edit-activity" data-id="${esc(a.id)}" aria-label="Modifier ${esc(a.label)}">✏️</button>
    </div>`)
    .join('');

  const tierInputs = E.MODES.map((m) => {
    const t = E.tiersFor(st, m);
    const tt = st.tiers[m];
    return `<button type="button" class="tier-open mode-${m}" data-act="tiers-open" data-mode="${m}">
      <span class="tier-mode">${MODE[m].emoji} ${MODE[m].label}</span>
      <span class="tier-vals">🥈 ${t.silver} · 🏆 ${t.gold} · 🌈 ${t.rainbow}</span>
      <span class="tier-recipe small muted">🥈 = ${esc(recipeText(tt.recipes && tt.recipes.silver, tt.custom && tt.custom.silver, t.silver))}</span>
      <span class="tier-recipe small muted">🏆 = ${esc(recipeText(tt.recipes && tt.recipes.gold, tt.custom && tt.custom.gold, t.gold))}</span>
      <span class="tier-chev" aria-hidden="true">›</span>
    </button>`;
  }).join('');

  return `
    ${S.installPrompt ? `<section class="card"><h2>Installer l’appli</h2><p class="muted small">Ajoute Tapir Tamieux à l’écran d’accueil pour l’ouvrir comme une vraie appli, même sans réseau.</p><button type="button" class="btn primary block" data-act="install">📲 Installer l’appli</button></section>` : ''}

    <section class="card">
      <h2>Sauvegarde Google Drive</h2>
      <div id="drive-section">${driveSection()}</div>
    </section>

    <section class="card fold-card">
      <div class="fold-head">
        <button type="button" class="fold-btn" data-act="fold-toggle" data-fold="routine" aria-expanded="${S.settingsOpen.has('routine')}">
          <h2>${esc(routineName())}</h2>${routineOn() ? '' : '<span class="fold-sub small muted">désactivée</span>'}
        </button>
        <label class="switch" title="Activer ou désactiver la routine">
          <input type="checkbox" data-change="routine-enabled" ${routineOn() ? 'checked' : ''} aria-label="Activer la routine">
          <span class="switch-track" aria-hidden="true"></span>
        </label>
      </div>
      ${S.settingsOpen.has('routine') ? `<div class="fold-body">
      <p class="small muted" style="margin-top:0">${routineOn() ? 'Activée : elle apparaît sur l’écran principal.' : 'Désactivée : elle n’apparaît plus sur l’écran principal. Les jours déjà saisis gardent leurs points.'}</p>
      <label class="field"><span>Nom</span><input type="text" value="${esc(routineName())}" data-change="routine-name" maxlength="40" aria-label="Nom de la routine"></label>
      <p class="small muted">1 point par élément (≈ 10 min chacun), sans plafond. Une routine pleine = 3 éléments.</p>
      <div class="list-edit">${els}</div>
      <button type="button" class="btn ghost block" data-act="new-routine-el" style="margin-top:.6rem">➕ Ajouter un élément</button>
      </div>` : ''}
    </section>

    <details class="card fold" data-fold="activites" ${S.settingsOpen.has('activites') ? 'open' : ''}>
      <summary><h2>Activités</h2><span class="fold-sub small muted">${liveActivities().filter((a) => !a.hidden).length} activités</span></summary>
      <div class="list-edit">${acts}</div>
      <button type="button" class="btn ghost block" data-act="new-activity" style="margin-top:.6rem">➕ Créer une activité</button>
    </details>

    <section class="card">
      <h2>Trophées de la semaine</h2>
      <p class="small muted">Touche un mode pour voir et modifier ce que représente chaque seuil. Le pourcentage est calculé par rapport à l’or (= 100 %).</p>
      ${tierInputs}
    </section>

    <section class="card">
      <h2>Confort</h2>
      <label class="toggle"><span>📳 Vibrations</span><input type="checkbox" data-change="vibrations" ${st.vibrations ? 'checked' : ''}></label>
      <div class="small muted">Stockage protégé par Chrome : ${S.persisted === true ? 'oui ✅' : S.persisted === false ? 'non (installe l’appli pour le protéger)' : 'inconnu'}</div>
    </section>

    <section class="card">
      <h2>Secours</h2>
      <p class="small muted">Un fichier JSON avec toutes tes données, à garder où tu veux.</p>
      <div class="btn-row">
        <button type="button" class="btn ghost" data-act="export">⬇️ Exporter</button>
        <button type="button" class="btn ghost" data-act="import">⬆️ Importer</button>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
      <button type="button" class="btn ghost block" data-act="snapshots" style="margin-top:.6rem">🗂️ Copies locales automatiques</button>
    </section>

    <section class="card about">
      <img src="assets/logo-tapir-tamieux.png" alt="Logo Tapir Tamieux">
      <p class="title" style="font-size:1.3rem;color:var(--gold-text);margin:.8rem 0 .2rem">Tapir Tamieux</p>
      <p class="small muted">Version ${APP_VERSION} · fonctionne hors ligne<br>Polices Lilita One, Anton et Bangers (licence OFL) · canvas-confetti (licence ISC)</p>
      <button type="button" class="btn ghost small" data-act="check-update">🔄 Chercher une mise à jour</button>
    </section>`;
}

function driveSection() {
  const ds = Drive.status;
  if (!ds.configured) {
    return `<p class="small muted">La sauvegarde Drive n’est pas encore configurée (identifiant Google à renseigner dans <code>js/config.js</code>). Tes données restent enregistrées sur le téléphone ; pense à l’export de secours en attendant.</p>`;
  }
  if (!ds.connected) {
    return `<p class="small muted">Connecte ton compte Google : l’appli enverra une sauvegarde dans un dossier « Tapir Tamieux » de ton Drive à chaque saisie. Elle ne voit que les fichiers qu’elle crée.</p>
      <button type="button" class="btn primary block" data-act="drive-connect" ${ds.busy ? 'disabled' : ''}>🔗 Connecter Google Drive</button>`;
  }
  const state = ds.busy ? '⏳ Envoi en cours…' : ds.needsReconnect ? '🔌 Connexion à renouveler' : ds.pending ? '⏳ Sauvegarde en attente' : '✅ À jour';
  return `
    <div class="status-line"><b>${state}</b></div>
    <p class="small muted">Dernière sauvegarde : ${esc(fmtDateTime(ds.lastBackupAt))}${ds.error ? `<br>⚠️ ${esc(ds.error)}` : ''}</p>
    ${ds.needsReconnect ? `<button type="button" class="btn primary block" data-act="drive-reconnect" style="margin-bottom:.6rem">🔌 Reconnecter Google</button>` : ''}
    <div class="btn-row">
      <button type="button" class="btn" data-act="drive-backup" ${ds.busy ? 'disabled' : ''}>☁️ Sauvegarder maintenant</button>
      <button type="button" class="btn ghost" data-act="drive-restore" ${ds.busy ? 'disabled' : ''}>📥 Restaurer depuis Drive</button>
    </div>
    <button type="button" class="link-btn small" data-act="drive-disconnect" style="margin-top:.6rem">Déconnecter Google</button>`;
}

function renderSyncPill() {
  const pill = $('#sync-pill');
  const ds = Drive.status;
  if (!ds.configured) { pill.hidden = true; return; }
  pill.hidden = false;
  pill.className = 'sync-pill';
  if (!ds.connected) { pill.textContent = '☁️ Connecter'; pill.classList.add('warn'); }
  else if (ds.conflict) { pill.textContent = '⚠️ À vérifier'; pill.classList.add('warn'); }
  else if (ds.needsReconnect) { pill.textContent = '🔌 Reconnecter'; pill.classList.add('warn'); }
  else if (ds.busy) pill.textContent = '⏳ Envoi…';
  else if (ds.pending) { pill.textContent = '⏳ En attente'; pill.classList.add('warn'); }
  else { pill.textContent = '☁️ Sauvegardé'; pill.classList.add('ok'); }
  pill.setAttribute('aria-label', `Sauvegarde Drive : ${pill.textContent}`);
}

function renderBanners() {
  const b = [];
  if (S.swWaiting) {
    b.push(`<div class="banner info"><p>✨ Nouvelle version disponible !</p><button type="button" class="btn small primary" data-act="sw-update">Mettre à jour</button></div>`);
  }
  const c = Drive.status.conflict;
  if (c) {
    const txt = c.reason === 'local-vide'
      ? `Ton Drive contient une sauvegarde (${c.remoteDays} jours) alors que ce téléphone est vide.`
      : c.reason === 'jamais-synchronise'
        ? `Une sauvegarde existe déjà sur Drive (${c.remoteDays} jours, ${fmtDateTime(c.remoteUpdatedAt)}). Elle n’a pas été écrasée.`
        : `La sauvegarde Drive (${fmtDateTime(c.remoteUpdatedAt)}) est plus récente que ce téléphone. Elle n’a pas été écrasée.`;
    b.push(`<div class="banner"><p>${esc(txt)}</p><button type="button" class="btn small primary" data-act="conflict-resolve">Choisir</button></div>`);
  } else if (Drive.status.configured && Drive.status.connected && Drive.status.needsReconnect && Drive.status.pending) {
    b.push(`<div class="banner"><p>⏳ Sauvegarde en attente : la connexion Google a expiré.</p><button type="button" class="btn small primary" data-act="drive-reconnect">Reconnecter</button></div>`);
  }
  if (S.installPrompt && !S.installDismissed && S.view === 'today') {
    b.push(`<div class="banner info"><p>📲 Installe l’appli sur ton écran d’accueil.</p><button type="button" class="btn small primary" data-act="install">Installer</button><button type="button" class="icon-btn" style="width:40px;height:40px" data-act="install-dismiss" aria-label="Plus tard">✕</button></div>`);
  }
  $('#banners').innerHTML = b.join('');
}

// ---------- Fiches (bottom sheets) ----------

let sheetOpen = false;
let expectingPop = false; // retour arrière déclenché par l'appli elle-même

function openSheet(html, onMount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-backdrop" data-act="backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  if (!sheetOpen && !expectingPop) history.pushState({ sheet: true }, '');
  sheetOpen = true;
  const first = root.querySelector('[autofocus]');
  if (first) setTimeout(() => first.focus(), 60);
  if (onMount) onMount(root.querySelector('.sheet'));
}

function closeSheet({ fromPop = false } = {}) {
  if (!sheetOpen) return;
  $('#sheet-root').innerHTML = '';
  sheetOpen = false;
  if (!fromPop && history.state && history.state.sheet) { expectingPop = true; history.back(); }
  const next = S.afterSheet;
  if (next) { S.afterSheet = null; setTimeout(next, 350); }
}

let pendingDayPush = false;

window.addEventListener('popstate', () => {
  if (expectingPop) {
    expectingPop = false;
    if (sheetOpen) history.pushState({ sheet: true }, ''); // une nouvelle fiche s'est ouverte entre-temps
    if (pendingDayPush) { pendingDayPush = false; history.pushState({ day: true }, ''); }
    return;
  }
  if (sheetOpen) { closeSheet({ fromPop: true }); return; } // bouton retour d'Android : ferme la fiche
  if (S.returnTo && S.view === 'today') backToHistory(); // retour Android : revient au calendrier
});

/** Revient à la vue de l'historique d'où l'on était parti (mois, semaine ou jour). */
function backToHistory() {
  const r = S.returnTo;
  S.returnTo = null;
  if (!r) return;
  S.histView = r.histView;
  S.calMonth = r.calMonth;
  S.histWeek = r.histWeek || null;
  S.histDay = r.histDay || null;
  S.view = 'history';
  render();
  window.scrollTo({ top: r.scrollY || 0 });
  if (r.week) openSheet(weekDetailSheet(r.week), (sh) => { sh.dataset.week = r.week; });
}

function returnLabel(r) {
  if (r.week) return `Retour à la semaine du ${fmtWeekRange(r.week)}`;
  if (r.histView === 'semaine') return r.histWeek ? `Retour à la semaine du ${fmtWeekRange(r.histWeek)}` : 'Retour aux semaines';
  if (r.histView === 'jour') return r.histDay ? `Retour au ${fmtDayLong(r.histDay).toLowerCase()}` : 'Retour au journal';
  const [y, m] = r.calMonth.split('-').map(Number);
  return `Retour au calendrier · ${MONTHS_LONG[m - 1]} ${y}`;
}

function confirmSheet({ title, text, ok = 'Confirmer', cancel = 'Annuler', danger = false }) {
  return new Promise((resolve) => {
    openSheet(`
      <div class="sheet-title"><h2>${esc(title)}</h2></div>
      <p>${text}</p>
      <div class="btn-row" style="margin-top:1rem">
        <button type="button" class="btn ghost" id="cf-no">${esc(cancel)}</button>
        <button type="button" class="btn ${danger ? 'danger' : 'primary'}" id="cf-yes">${esc(ok)}</button>
      </div>`, (sh) => {
      sh.querySelector('#cf-yes').onclick = () => { closeSheet(); resolve(true); };
      sh.querySelector('#cf-no').onclick = () => { closeSheet(); resolve(false); };
    });
    const obs = new MutationObserver(() => { if (!$('#cf-yes')) { obs.disconnect(); resolve(false); } });
    obs.observe($('#sheet-root'), { childList: true });
  });
}

/** Champs de la fiche de séance, selon les catégories de l'activité. */
function sessionFieldsHtml(a, s) {
  const out = [];
  const nums = [];
  for (const f of E.activityFields(a)) {
    if (f.type === 'choices') {
      const sel = new Set((s.choices && s.choices[f.id]) || []);
      const det = (s.choiceDetails && s.choiceDetails[f.id]) || {};
      // choix déjà cochés qui ne sont plus dans la liste de l'activité : on les garde
      const opts = [...(f.options || []), ...[...sel].filter((o) => !(f.options || []).includes(o))];
      if (choiceMetrics(f).length) {
        out.push(`<div class="field" data-choice-field="${esc(f.id)}"><span class="field-lbl">${esc(f.label)}</span>
          <p class="small muted field-help">Coche ce que tu as fait, puis note les infos à côté.</p>
          <div class="choice-rows">${opts.map((o) => choiceRowHtml(f, o, sel.has(o), det[o] || {})).join('')}</div>
          <div class="choice-add"><input type="text" placeholder="Ajouter un choix…" aria-label="Ajouter un choix à ${esc(f.label)}" data-choice-new>
            <button type="button" class="btn ghost small" data-act="choice-add" data-field="${esc(f.id)}">＋</button></div>
        </div>`);
      } else {
        out.push(`<div class="field" data-choice-field="${esc(f.id)}"><span class="field-lbl">${esc(f.label)}</span><div class="choice-chips">
          ${opts.map((o) => `<label class="choice-chip"><input type="checkbox" name="ch:${esc(f.id)}" value="${esc(o)}" ${sel.has(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}
        </div>
          <div class="choice-add"><input type="text" placeholder="Ajouter un choix…" aria-label="Ajouter un choix à ${esc(f.label)}" data-choice-new>
            <button type="button" class="btn ghost small" data-act="choice-add" data-field="${esc(f.id)}">＋</button></div></div>`);
      }
    } else if (f.type === 'distance') {
      nums.push(`<label class="field"><span>Distance (km)</span><input name="distance" type="text" inputmode="decimal" placeholder="ex. 7,2" value="${s.distanceKm != null ? fmtNum(s.distanceKm) : ''}"></label>`);
    } else if (f.type === 'duration') {
      nums.push(`<label class="field"><span>Durée</span><input name="duration" type="text" placeholder="ex. 38 ou 1h30" value="${s.durationMin ? esc(durationInput(s.durationMin)) : ''}"></label>`);
    } else if (f.type === 'weight') {
      nums.push(`<label class="field"><span>Poids (kg)</span><input name="weight" type="text" inputmode="decimal" placeholder="ex. 40" value="${s.weightKg != null ? fmtNum(s.weightKg) : ''}"></label>`);
    } else if (f.type === 'sets') {
      nums.push(`<label class="field"><span>Séries</span><input name="sets" type="number" inputmode="numeric" min="0" placeholder="ex. 4" value="${s.sets ?? ''}"></label>`);
    } else if (f.type === 'reps') {
      nums.push(`<label class="field"><span>Répétitions</span><input name="reps" type="number" inputmode="numeric" min="0" placeholder="ex. 12" value="${s.reps ?? ''}"></label>`);
    } else if (f.type === 'text') {
      const v = (s.texts && s.texts[f.id]) || '';
      out.push(`<label class="field"><span>${esc(f.label)}</span><textarea name="txt:${esc(f.id)}" rows="2">${esc(v)}</textarea></label>`);
    } else if (f.type === 'number') {
      const v = s.numbers && s.numbers[f.id];
      nums.push(`<label class="field"><span>${esc(f.label)}${f.unit ? ` (${esc(f.unit)})` : ''}</span><input name="num:${esc(f.id)}" type="text" inputmode="decimal" value="${v != null ? fmtNum(v) : ''}"></label>`);
    }
  }
  if (nums.length) out.push(`<div class="field-grid">${nums.join('')}</div>`);
  if (E.hasField(a, 'distance') && E.hasField(a, 'duration')) {
    out.push(`<div class="field"><span class="small muted">Allure :</span> <span class="computed" data-pace-out>${E.formatPace(E.paceOf(s.distanceKm, s.durationMin)) || '—'}</span></div>`);
  }
  return out.join('');
}

/** Infos notées à côté de chaque case cochée (séries, reps, poids…). */
const choiceMetrics = (f) => (Array.isArray(f.details) ? f.details.filter((m) => E.DETAIL_METRICS[m]) : []);

/** Une ligne « case à cocher + infos » dans la fiche de séance. */
function choiceRowHtml(f, opt, checked, d) {
  const inputs = choiceMetrics(f).map((m) => {
    const M = E.DETAIL_METRICS[m];
    const v = d[M.key];
    const val = v == null ? '' : m === 'duration' ? durationInput(v) : m === 'text' ? v : fmtNum(v);
    const type = m === 'text' ? 'text' : 'text';
    const mode = m === 'sets' || m === 'reps' ? 'numeric' : m === 'text' || m === 'duration' ? 'text' : 'decimal';
    return `<label class="${m === 'text' ? 'wide' : ''}"><span>${esc(M.label)}</span><input type="${type}" inputmode="${mode}" data-m="${m}" value="${esc(val)}" placeholder="${m === 'duration' ? 'ex. 10' : m === 'text' ? '' : '–'}"></label>`;
  }).join('');
  return `<div class="choice-row"><label class="choice-chip"><input type="checkbox" name="ch:${esc(f.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''}><span>${esc(opt)}</span></label>
    <div class="choice-det">${inputs}</div></div>`;
}

function sessionSheet({ activity, session = null, draft = null }) {
  const a = act(activity);
  const s = draft || session || {};
  const pts = E.activityPoints(S.data.settings, activity);
  const editing = !!(session || (draft && draft.id));
  const options = liveActivities()
    .filter((x) => !x.hidden || x.id === activity)
    .map((x) => `<option value="${esc(x.id)}" ${x.id === activity ? 'selected' : ''}>${esc(textEmoji(x.emoji) + x.label)} (+${E.activityPoints(S.data.settings, x.id)})</option>`)
    .join('');
  openSheet(`
    <div class="sheet-title"><span class="emo" aria-hidden="true">${pict(a.emoji)}</span><h2>${esc(a.label)} <span class="muted" style="font-size:1rem">+${pts} pts</span></h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <form data-form="session" data-pace autocomplete="off">
      <input type="hidden" name="id" value="${esc(s.id || '')}">
      <input type="hidden" name="fromDay" value="${esc(s.fromDay || S.day)}">
      ${editing ? `
      <div class="field-row">
        <label class="field"><span>Activité</span><select name="activity" data-switch-activity>${options}</select></label>
        <label class="field"><span>Jour</span><input name="day" type="date" value="${esc(s.day || S.day)}" max="${today()}" required></label>
      </div>` : `<input type="hidden" name="activity" value="${esc(activity)}">
      <p class="small muted" style="margin-top:0">${esc(fmtDayLong(S.day))} · tout est facultatif, les points ne changent pas.</p>`}
      ${sessionFieldsHtml(a, s)}
      <label class="field"><span>Note</span><textarea name="note" placeholder="Sensations, partenaire, technique travaillée…">${esc(s.note || '')}</textarea></label>
      <button type="submit" class="btn primary block">${editing ? '💾 Enregistrer les modifications' : '✅ Valider la séance'}</button>
      ${editing ? `<div class="btn-row" style="margin-top:.6rem">
        <button type="button" class="btn" data-act="dup-session" data-id="${esc(s.id)}">➕ 1 séance</button>
        <button type="button" class="btn danger" data-act="delete-session" data-id="${esc(s.id)}">🗑️ Supprimer</button>
      </div>` : ''}
    </form>`, (sh) => {
    const sel = sh.querySelector('select[data-switch-activity]');
    if (sel) sel.addEventListener('change', () => {
      // autre activité : on redessine la fiche avec ses catégories, en gardant ce qui est déjà saisi
      const f = sh.querySelector('form');
      const v = readSessionForm(f);
      const fd = new FormData(f);
      sessionSheet({ activity: sel.value, draft: { ...v, fromDay: fd.get('fromDay'), day: fd.get('day') } });
    });
  });
}

function durationInput(min) {
  if (Number.isInteger(min)) return String(min);
  const total = Math.round(min * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

function otherActivitySheet() {
  const list = liveActivities().filter((a) => !a.builtin && !a.hidden);
  openSheet(`
    <div class="sheet-title"><h2>Autre activité</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <div class="pick-list">
      ${list.map((a) => `<button type="button" class="btn ghost" data-act="new-session" data-activity="${esc(a.id)}"><span class="emo" aria-hidden="true">${pict(a.emoji)}</span>${esc(a.label)}<span class="p">+${E.activityPoints(S.data.settings, a.id)} pts</span></button>`).join('')}
      <button type="button" class="btn" data-act="new-activity" data-then="session">➕ Créer une nouvelle activité</button>
    </div>`);
}

function countUses(activityId) {
  return Object.values(S.data.days).reduce((n, d) => n + (d.sessions || []).filter((s) => s.activity === activityId).length, 0);
}

const CF_TYPES = {
  choices: { emoji: '☑️', label: 'Cases à cocher (+ infos à côté)', ph: 'ex. Exercices ou Zones travaillées', extra: 'Choix, séparés par des virgules (ex. Bras, Pecs, Dos)' },
  text: { emoji: '✍️', label: 'Texte libre', ph: 'ex. Exercices', extra: '' },
  number: { emoji: '🔢', label: 'Nombre', ph: 'ex. Dénivelé', extra: 'Unité (ex. m)' },
};

/** Une ligne de catégorie personnalisée dans la fiche d'activité. */
function customFieldRow(f) {
  const t = CF_TYPES[f.type];
  const extraVal = f.type === 'choices' ? (f.options || []).join(', ') : f.type === 'number' ? f.unit || '' : '';
  return `<div class="cf-row">
    <input type="hidden" name="cf-type" value="${f.type}"><input type="hidden" name="cf-id" value="${esc(f.id || '')}">
    <div class="cf-head"><span class="cf-type">${t.emoji} ${t.label}</span>
      <button type="button" class="icon-btn cf-del" data-act="cf-del" aria-label="Retirer cette catégorie">✕</button></div>
    <input type="text" name="cf-label" placeholder="${esc(t.ph)}" value="${esc(f.label || '')}" aria-label="Nom de la catégorie">
    ${t.extra ? `<input type="text" name="cf-extra" placeholder="${esc(t.extra)}" value="${esc(extraVal)}" aria-label="${esc(t.extra)}">` : '<input type="hidden" name="cf-extra" value="">'}
    ${f.type === 'choices' ? `<div class="cf-details"><span class="small muted">À noter à côté de chaque case cochée (facultatif) :</span>
      ${Object.entries(E.DETAIL_METRICS).map(([k, M]) => `<label class="choice-chip"><input type="checkbox" name="cf-det" value="${k}" ${(f.details || []).includes(k) ? 'checked' : ''}><span>${esc(M.label)}</span></label>`).join('')}
    </div>` : ''}
  </div>`;
}

function activitySheet(a = null, { then = null, prefill = null } = {}) {
  if (prefill) return activitySheetHtml(prefill, { then, isNew: true });
  return activitySheetHtml(a, { then, isNew: !a });
}

function activitySheetHtml(a, { then = null, isNew = false } = {}) {
  const builtin = a && a.builtin;
  const v = a ? (typeof a.points === 'number' ? 'custom' : a.equivalentTo || 'course') : 'course';
  const used = a ? countUses(a.id) : 0;
  const isIcon = a && String(a.emoji).startsWith('icon:');
  openSheet(`
    <div class="sheet-title"><h2>${isNew ? 'Nouvelle activité' : 'Modifier l’activité'}</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    ${isNew ? `<div class="templates"><span class="small muted">Partir d’un modèle :</span>
      ${E.ACTIVITY_TEMPLATES.map((t, i) => `<button type="button" class="btn ghost small" data-act="act-template" data-i="${i}" data-then="${then || ''}">${t.emoji} ${esc(t.label)}</button>`).join('')}</div>` : ''}
    <form data-form="activity" data-then="${then || ''}">
      <input type="hidden" name="id" value="${esc(a && !isNew ? a.id : '')}">
      <div class="field-row">
        <label class="field" style="flex:0 0 80px"><span>Emoji</span><input name="emoji" type="text" value="${isIcon ? '' : esc(a ? a.emoji : '')}" placeholder="${isIcon ? 'picto' : '🏊'}" style="text-align:center;font-size:1.4rem" ${isIcon ? '' : 'required'}></label>
        <label class="field"><span>Nom</span><input name="label" type="text" value="${esc(a ? a.label : '')}" placeholder="ex. Natation" required ${a ? '' : 'autofocus'}></label>
      </div>
      ${builtin ? `<input type="hidden" name="value" value="custom">
      <label class="field"><span>Points par séance</span><input name="points" type="number" inputmode="numeric" min="0" step="1" value="${a.points}"></label>
      <p class="small muted">⚠️ Changer ces points recalcule toutes les semaines passées. Pense à ajuster les seuils des trophées si besoin.</p>` : `
      <label class="field"><span>Valeur</span>
        <select name="value">
          <option value="course" ${v === 'course' ? 'selected' : ''}>= une course (${E.activityPoints(S.data.settings, 'course')} pts)</option>
          <option value="jjt" ${v === 'jjt' ? 'selected' : ''}>= un jiu-jitsu (${E.activityPoints(S.data.settings, 'jjt')} pts)</option>
          <option value="routine" ${v === 'routine' ? 'selected' : ''}>= un élément de routine (1 pt)</option>
          <option value="custom" ${v === 'custom' ? 'selected' : ''}>Nombre de points libre</option>
        </select>
      </label>
      <label class="field" id="custom-points" ${v === 'custom' ? '' : 'hidden'}><span>Points par séance</span><input name="points" type="number" inputmode="numeric" min="0" step="1" value="${a && typeof a.points === 'number' ? a.points : 4}"></label>`}
      <div class="field"><span class="field-lbl">Ce que tu veux noter à chaque séance</span>
        <p class="small muted field-help">📝 La note libre est toujours là. Ajoute si tu veux des données simples, ou des cases à cocher avec des infos à côté (ex. muscu : chaque exercice avec ses séries, reps et poids).</p>
        <span class="small muted">📊 Données de la séance :</span>
        <div class="choice-chips">
          ${Object.entries(E.SIMPLE_FIELDS).map(([k, f]) => `<label class="choice-chip"><input type="checkbox" name="sf" value="${k}" ${a && E.hasField(a, k) ? 'checked' : ''}><span>${f.emoji} ${f.label}</span></label>`).join('')}
        </div>
        <p class="small muted" style="margin:.4rem 0 0">Rien de tout ça ne change les points.</p>
      </div>
      <div class="field"><span class="field-lbl">Tes catégories</span>
        <div id="cf-list">${(a ? E.activityFields(a) : []).filter((f) => CF_TYPES[f.type]).map(customFieldRow).join('')}</div>
        <div class="cf-add">
          ${Object.entries(CF_TYPES).map(([k, t]) => `<button type="button" class="btn ghost small" data-act="cf-add" data-type="${k}">＋ ${t.emoji} ${t.label}</button>`).join('')}
        </div>
      </div>
      ${a && !builtin && !isNew ? `<label class="toggle"><span>🙈 Masquer de la liste</span><input type="checkbox" name="hidden" ${a.hidden ? 'checked' : ''}></label>` : ''}
      <button type="submit" class="btn primary block" style="margin-top:.6rem">💾 Enregistrer</button>
      ${a && !builtin && !isNew ? `<button type="button" class="btn danger block" style="margin-top:.6rem" data-act="delete-activity" data-id="${esc(a.id)}">🗑️ Supprimer l’activité</button>
      ${used ? `<p class="small muted">${used} séance${used > 1 ? 's' : ''} déjà saisie${used > 1 ? 's' : ''} : si tu la supprimes, elles gardent leurs points.</p>` : ''}` : ''}
    </form>`, (sh) => {
    const sel = sh.querySelector('select[name="value"]');
    if (sel) sel.addEventListener('change', () => { sh.querySelector('#custom-points').hidden = sel.value !== 'custom'; });
  });
}

function routineElSheet(el = null) {
  const isIcon = el && String(el.emoji).startsWith('icon:');
  const used = el ? Object.values(S.data.days).filter((d) => (d.routine?.elements || []).includes(el.id)).length : 0;
  openSheet(`
    <div class="sheet-title">${el ? `<span class="emo" aria-hidden="true">${pict(el.emoji)}</span>` : ''}<h2>${el ? 'Modifier l’élément' : 'Nouvel élément de routine'}</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <form data-form="routine-el">
      <input type="hidden" name="id" value="${esc(el ? el.id : '')}">
      <div class="field-row">
        <label class="field" style="flex:0 0 80px"><span>Emoji</span><input name="emoji" type="text" value="${isIcon ? '' : esc(el ? el.emoji : '')}" placeholder="${isIcon ? 'picto' : '🙂'}" style="text-align:center;font-size:1.4rem"></label>
        <label class="field"><span>Nom</span><input name="label" type="text" value="${esc(el ? el.label : '')}" placeholder="ex. Gainage" required ${el ? '' : 'autofocus'}></label>
      </div>
      ${isIcon ? '<p class="small muted" style="margin-top:-.4rem">Laisse l’emoji vide pour garder le picto dessiné.</p>' : ''}
      <label class="field"><span>Groupe</span>
        <select name="group">${E.ROUTINE_GROUPS.map((g) => `<option value="${g.id}" ${(el ? el.group : 'renfo') === g.id ? 'selected' : ''}>${g.label}</option>`).join('')}</select>
      </label>
      ${el ? `<button type="button" class="btn ghost block" data-act="video-open-el" data-id="${esc(el.id)}" style="margin-bottom:.6rem">🎬 Vidéos${E.liveLinks(el).length ? ` (${E.liveLinks(el).length})` : ''}${E.currentLink(el) ? ` · 🔁 ${E.linkStats(S.data, el.id).current}` : ''}</button>
      <label class="toggle"><span>🙈 Masquer de la routine</span><input type="checkbox" name="hidden" ${el.hidden ? 'checked' : ''}></label>` : ''}
      <button type="submit" class="btn primary block" style="margin-top:.6rem">💾 Enregistrer</button>
      ${el ? `<button type="button" class="btn danger block" style="margin-top:.6rem" data-act="delete-routine-el" data-id="${esc(el.id)}">🗑️ Supprimer l’élément</button>
      ${used ? `<p class="small muted">Coché ${used} jour${used > 1 ? 's' : ''} : si tu le supprimes, ces jours gardent leurs points.</p>` : ''}` : ''}
    </form>`);
}

function routineDetailsSheet() {
  const day = getDay(S.day) || { routine: {} };
  const r = day.routine || {};
  openSheet(`
    <div class="sheet-title"><span class="emo" aria-hidden="true">🧘</span><h2>${esc(routineName())}</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <form data-form="routine-details">
      <p class="small muted" style="margin-top:0">${esc(fmtDayLong(S.day))} · facultatif, sans effet sur les points.</p>
      <label class="field"><span>Durée totale</span><input name="duration" type="text" placeholder="ex. 25" value="${r.durationMin ? esc(durationInput(r.durationMin)) : ''}"></label>
      <label class="field"><span>Note</span><textarea name="note" placeholder="Comment ça s’est passé ?">${esc(r.note || '')}</textarea></label>
      <button type="submit" class="btn primary block">💾 Enregistrer</button>
    </form>`);
}

/** Fiche « Autre » de la routine : cocher « Autre » ou ajouter un nouvel élément à la routine. */
function routineOtherSheet() {
  const hidden = S.data.settings.routineElements.filter((e) => e.hidden);
  openSheet(`
    <div class="sheet-title"><span class="emo" aria-hidden="true">✨</span><h2>Autre</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <p class="small muted" style="margin-top:0">Tu as fait autre chose ce matin ? Ajoute-le à ta routine pour le retrouver les prochaines fois.</p>
    <form data-form="routine-other" autocomplete="off">
      <div class="field-row">
        <label class="field" style="flex:0 0 80px"><span>Emoji</span><input name="emoji" type="text" placeholder="🧱" style="text-align:center;font-size:1.4rem"></label>
        <label class="field"><span>Nom</span><input name="label" type="text" placeholder="ex. Gainage" required autofocus></label>
      </div>
      <label class="field"><span>Groupe</span>
        <select name="group">${E.ROUTINE_GROUPS.map((g) => `<option value="${g.id}" ${g.id === 'renfo' ? 'selected' : ''}>${g.label}</option>`).join('')}</select>
      </label>
      <button type="submit" class="btn primary block">➕ Ajouter à ma routine et cocher</button>
    </form>
    ${hidden.length ? `<p class="field-lbl" style="margin-top:1rem">Ou réafficher un élément masqué</p>
      <div class="choice-chips">${hidden.map((e) => `<button type="button" class="btn ghost small" data-act="routine-unhide-check" data-id="${esc(e.id)}">${pict(e.emoji)} ${esc(e.label)}</button>`).join('')}</div>` : ''}
    <button type="button" class="btn ghost block" data-act="routine-check-other" style="margin-top:1rem">✨ Juste cocher « Autre »</button>`);
}

async function snapshotsSheet() {
  const keys = await DB.listSnapshots();
  openSheet(`
    <div class="sheet-title"><h2>Copies locales</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <p class="small muted">Chaque jour, l’appli garde une copie de tes données sur le téléphone (30 derniers jours d’utilisation).</p>
    <div class="pick-list">
      ${keys.length ? keys.map((k) => `<button type="button" class="btn ghost" data-act="restore-snapshot" data-key="${k}">🗂️ ${esc(fmtDayLong(k))}</button>`).join('') : '<p class="muted">Aucune copie pour l’instant.</p>'}
    </div>`);
}

function recapSheet(monday) {
  const s = E.weekSummary(S.data, monday);
  const good = s.tier === 'silver' || s.tier === 'gold' || s.tier === 'rainbow';
  const tierTxt = { empty: 'Semaine au repos', none: 'Pas de trophée cette fois', silver: 'Trophée d’argent', gold: 'Trophée d’or', rainbow: 'Trophée multicolore' }[s.tier];
  openSheet(`
    <div class="recap">
      <img class="logo" src="assets/logo-tapir-tamieux.png" alt="Tapir Tamieux">
      <h2 style="margin-top:.8rem">Bilan de la semaine</h2>
      <p class="muted">${MODE[s.mode].emoji} ${MODE[s.mode].label} · ${esc(fmtWeekRange(monday))}</p>
      <div class="score">${s.points} / ${s.ideal} · ${s.percent} %</div>
      <div style="margin:.6rem 0">${trophyHtml(s.tier)}</div>
      <p><b>${tierTxt}</b><br>${s.medals.rainbow ? `${medalEmo('rainbow')} ${s.medals.rainbow} · ` : ''}🥇 ${s.medals.gold} · 🥈 ${s.medals.silver}</p>
      <p class="muted">${esc(pick(good ? 'bilanBon' : 'bilanDoux'))}</p>
      <button type="button" class="btn primary block" data-act="close-sheet">C’est parti pour la nouvelle semaine !</button>
    </div>`);
}

// ---------- Actions ----------

function lastActiveDayBefore(key) {
  const keys = Object.keys(S.data.days).filter((k) => k < key && E.dayActivityCount(S.data, k) > 0).sort();
  return keys.length ? keys[keys.length - 1] : null;
}

function daysBetween(a, b) {
  return Math.round((E.parseKey(b) - E.parseKey(a)) / 86400000);
}

function readSessionForm(f) {
  const fd = new FormData(f);
  const int = (k) => { const n = E.parseNumber(fd.get(k)); return n == null ? null : Math.round(n); };
  const choices = {};
  const numbers = {};
  const texts = {};
  for (const el of f.querySelectorAll('textarea[name^="txt:"]')) {
    const v = el.value.trim();
    if (v) texts[el.name.slice(4)] = v;
  }
  const choiceDetails = {};
  for (const el of f.querySelectorAll('input[name^="ch:"]')) {
    const id = el.name.slice(3);
    choices[id] = choices[id] || [];
    if (!el.checked) continue;
    choices[id].push(el.value);
    const row = el.closest('.choice-row');
    if (!row) continue;
    const det = {};
    for (const inp of row.querySelectorAll('[data-m]')) {
      const m = inp.dataset.m;
      const M = E.DETAIL_METRICS[m];
      if (!M) continue;
      let v = null;
      if (m === 'text') v = inp.value.trim() || null;
      else if (m === 'duration') v = E.parseDuration(inp.value);
      else if (m === 'sets' || m === 'reps') { const n = E.parseNumber(inp.value); v = n == null ? null : Math.round(n); }
      else v = E.parseNumber(inp.value);
      if (v != null) det[M.key] = v;
    }
    if (Object.keys(det).length) (choiceDetails[id] = choiceDetails[id] || {})[el.value] = det;
  }
  for (const el of f.querySelectorAll('input[name^="num:"]')) {
    const n = E.parseNumber(el.value);
    if (n != null) numbers[el.name.slice(4)] = n;
  }
  for (const k of Object.keys(choices)) if (!choices[k].length) delete choices[k];
  return {
    activity: fd.get('activity'),
    id: fd.get('id'),
    distanceKm: fd.has('distance') ? E.parseNumber(fd.get('distance')) : null,
    durationMin: fd.has('duration') ? E.parseDuration(fd.get('duration')) : null,
    weightKg: fd.has('weight') ? E.parseNumber(fd.get('weight')) : null,
    sets: fd.has('sets') ? int('sets') : null,
    reps: fd.has('reps') ? int('reps') : null,
    choices,
    choiceDetails,
    numbers,
    texts,
    note: String(fd.get('note') || '').trim(),
  };
}

/** Les choix ajoutés pendant la saisie (« Autre exercice… ») rejoignent la liste de l'activité. */
function addNewChoices(v) {
  const a = E.findActivity(S.data.settings, v.activity);
  if (!a) return;
  for (const f of a.fields || []) {
    if (f.type !== 'choices') continue;
    for (const o of (v.choices || {})[f.id] || []) if (!(f.options || []).includes(o)) (f.options = f.options || []).push(o);
  }
}

/** Données d'une séance à enregistrer (sans les champs vides). */
function sessionPayload(v) {
  const out = { activity: v.activity, distanceKm: v.distanceKm, durationMin: v.durationMin, note: v.note };
  if (v.weightKg != null) out.weightKg = v.weightKg;
  if (v.sets != null) out.sets = v.sets;
  if (v.reps != null) out.reps = v.reps;
  if (Object.keys(v.choices || {}).length) out.choices = v.choices;
  if (Object.keys(v.choiceDetails || {}).length) out.choiceDetails = v.choiceDetails;
  if (Object.keys(v.numbers || {}).length) out.numbers = v.numbers;
  if (Object.keys(v.texts || {}).length) out.texts = v.texts;
  return out;
}

const actions = {
  'toggle-routine': (b) => {
    const id = b.dataset.id;
    // « Autre » pas encore coché : on propose de préciser ou d'ajouter un élément à la routine
    if (id === 'autre' && b.getAttribute('aria-pressed') !== 'true') { routineOtherSheet(); return; }
    commit((d) => {
      const day = getDay(S.day, true);
      const set = new Set(day.routine.elements);
      if (set.has(id)) set.delete(id); else set.add(id);
      day.routine.elements = [...set];
      recordLink(day, id, set.has(id));
      if (!set.size) delete day.routine.validated;
    }, { activity: '__routine' });
    if (b.getAttribute('aria-pressed') === 'false') vibrate(20, vib());
  },
  'routine-details': () => routineDetailsSheet(),
  'videos-all': () => videosAllSheet(),
  'video-open-el': (b) => videoSheet(b.dataset.id, { from: b.dataset.from || null }),
  'video-use': (b) => {
    const { el, link } = b.dataset;
    commit((d) => setCurrentLink(d, el, link), { day: null }).then(() => { refreshVideoSheet(); toast(`▶ ${esc(pick('nouvelleVideo'))}`); });
  },
  'video-none': (b) => {
    const el = b.dataset.el;
    commit((d) => setCurrentLink(d, el, null), { day: null }).then(refreshVideoSheet);
  },
  'video-rename': (b) => {
    const { el, link } = b.dataset;
    const l = E.liveLinks(S.data.settings.routineElements.find((e) => e.id === el)).find((x) => x.id === link);
    if (!l) return;
    const v = window.prompt('Nom de la vidéo', l.title || '');
    if (v == null || !v.trim()) return;
    commit((d) => {
      const x = (d.settings.routineElements.find((e) => e.id === el)?.links || []).find((y) => y.id === link);
      if (x) x.title = v.trim().slice(0, 60);
    }, { day: null }).then(refreshVideoSheet);
  },
  'video-delete': (b) => {
    const { el, link } = b.dataset;
    let wasCurrent = false;
    commit((d) => {
      const e = d.settings.routineElements.find((x) => x.id === el);
      const l = (e?.links || []).find((y) => y.id === link);
      if (!l) return;
      l.deleted = true;
      if (e.linkId === link) { e.linkId = null; wasCurrent = true; }
    }, { day: null }).then(() => {
      refreshVideoSheet();
      toast('Vidéo supprimée', {
        label: 'Annuler',
        run: () => commit((d) => {
          const e = d.settings.routineElements.find((x) => x.id === el);
          const l = (e?.links || []).find((y) => y.id === link);
          if (l) delete l.deleted;
          if (wasCurrent) e.linkId = link;
        }, { day: null }).then(refreshVideoSheet),
      });
    });
  },
  'routine-check-other': () => {
    closeSheet();
    const key = S.day;
    commit(() => {
      const day = getDay(key, true);
      if (!day.routine.elements.includes('autre')) day.routine.elements.push('autre');
    }, { day: key, activity: '__routine' });
    vibrate(20, vib());
  },
  'routine-unhide-check': (b) => {
    const id = b.dataset.id;
    closeSheet();
    const key = S.day;
    commit((d) => {
      const el = d.settings.routineElements.find((e) => e.id === id);
      if (el) el.hidden = false;
      const day = getDay(key, true);
      if (!day.routine.elements.includes(id)) day.routine.elements.push(id);
      recordLink(day, id, true);
    }, { day: key, activity: '__routine' });
    vibrate(20, vib());
  },
  'routine-validate': () => {
    const key = S.day;
    commit(() => { getDay(key, true).routine.validated = true; }, { day: key }).then((r) => {
      vibrate(VIBES.session, vib());
      if (r && r.trophy) return; // la grande célébration du trophée a déjà eu lieu
      const medal = E.dayMedal(S.data, key);
      const milestone = videoMilestone(key);
      if (milestone) { tapirScene({ kind: 'video', message: milestone, duration: 6000 }); return; }
      if (medal === 'rainbow') { rainbowMedalScene(pick('medailleMulticolore'), { vibrations: vib() }); return; }
      tapirScene({
        kind: 'routine',
        extra: medal ? E.MEDAL_EMOJI[medal] : '',
        message: medal && Math.random() < 0.6 ? `${pick(medal === 'gold' ? 'medailleOr' : 'medailleArgent')} 😉` : pick('routineCochee'),
      });
    });
  },
  'routine-reopen': () => {
    const key = S.day;
    commit(() => { const d = getDay(key); if (d) delete d.routine.validated; }, { day: key });
  },
  'new-session': (b) => sessionSheet({ activity: b.dataset.activity }),
  'other-activity': () => otherActivitySheet(),
  'edit-session': (b) => {
    const s = (getDay(S.day)?.sessions || []).find((x) => x.id === b.dataset.id);
    if (s) sessionSheet({ activity: s.activity, session: s });
  },
  'dup-session': (b) => {
    const src = (getDay(S.day)?.sessions || []).find((x) => x.id === b.dataset.id);
    if (!src) return;
    closeSheet();
    const copy = { ...src, id: E.uid(), note: '', createdAt: new Date().toISOString() };
    commit(() => getDay(S.day, true).sessions.push(copy), { feedback: 'session', activity: copy.activity });
  },
  'delete-session': (b) => {
    const key = S.day;
    const day = getDay(key);
    if (!day) return;
    const idx = day.sessions.findIndex((x) => x.id === b.dataset.id);
    if (idx < 0) return;
    const removed = day.sessions[idx];
    closeSheet();
    commit(() => getDay(key).sessions.splice(idx, 1), { day: key }).then(() => {
      toast(`Séance supprimée`, {
        label: 'Annuler',
        run: () => commit(() => getDay(key, true).sessions.splice(idx, 0, removed), { day: key }),
      });
    });
  },
  'day-prev': () => { S.day = E.addDays(S.day, -1); render(); },
  'day-next': () => { if (S.day < today()) { S.day = E.addDays(S.day, 1); render(); } },
  'day-today': () => { S.day = today(); render(); },
  'goto-day': (b) => {
    if (b.dataset.day > today()) return;
    const fromHistory = S.view === 'history';
    if (fromHistory) {
      // on retient d'où on vient pour pouvoir y revenir (bouton « Retour » ou retour Android)
      S.returnTo = { histView: S.histView, calMonth: S.calMonth, histWeek: S.histWeek, histDay: S.histDay, scrollY: window.scrollY, week: sheetOpen ? b.closest('.sheet')?.dataset.week || null : null };
    }
    const hadSheet = sheetOpen;
    S.day = b.dataset.day;
    closeSheet();
    go('today');
    if (fromHistory) {
      if (hadSheet && expectingPop) pendingDayPush = true; // poussé après le retour de la fiche
      else history.pushState({ day: true }, '');
    }
  },
  'back-to-history': () => {
    if (history.state && history.state.day) history.back(); // le popstate fait le retour
    else backToHistory();
  },
  'set-mode': (b) => setWeekMode(b.dataset.week, b.dataset.mode),
  'pick-mode': (b) => {
    const m = b.dataset.week;
    const mode = b.dataset.mode;
    const reopenWeek = $('#sheet-root .sheet')?.dataset.week; // venait du détail d'une semaine ?
    closeSheet();
    setWeekMode(m, mode).then(() => {
      if (reopenWeek) openSheet(weekDetailSheet(reopenWeek), (sh) => { sh.dataset.week = reopenWeek; });
    });
  },
  'change-mode': (b) => {
    const m = b.dataset.week;
    const fromWeekSheet = $('#sheet-root .sheet')?.dataset.week;
    modeSheet(m);
    if (fromWeekSheet) $('#sheet-root .sheet').dataset.week = fromWeekSheet;
  },
  'tiers-open': (b) => {
    const m = b.dataset.mode;
    S.tierDraft = { mode: m, t: JSON.parse(JSON.stringify(S.data.settings.tiers[m])) };
    openSheet(tiersSheetHtml());
  },
  'rcp-step': (b) => {
    const { t } = S.tierDraft;
    const tier = b.dataset.tier;
    const r = t.recipes[tier];
    r[b.dataset.key] = Math.max(0, (r[b.dataset.key] || 0) + Number(b.dataset.d));
    t.custom[tier] = false;
    t[tier] = E.recipePoints(S.data.settings, r);
    refreshTiersSheet();
  },
  'tiers-default': () => {
    const m = S.tierDraft.mode;
    S.tierDraft.t = E.defaultTiersWithRecipes()[m];
    refreshTiersSheet();
  },
  'tiers-validate': () => {
    const { mode, t } = S.tierDraft;
    const err = $('#tier-error');
    if (!(t.silver > 0 && t.gold > 0)) { err.textContent = 'Les seuils doivent être supérieurs à 0.'; return; }
    if (t.silver > t.gold) { err.textContent = `L’argent (${t.silver}) ne peut pas dépasser l’or (${t.gold}).`; return; }
    const cur = S.data.settings.tiers[mode];
    closeSheet();
    if (JSON.stringify(cur) === JSON.stringify(t)) return;
    const newTiers = JSON.parse(JSON.stringify(S.data.settings.tiers));
    newTiers[mode] = t;
    const m = E.mondayOf(today());
    commit((d) => { d.tierHistory = E.withNewTiers(d, newTiers, m); d.settings.tiers = newTiers; }, { day: null, week: m });
    toast(`${MODE[mode].emoji} Nouveaux seuils validés à partir de cette semaine`);
  },
  'mode-later': () => { S.modeAskDismissed = E.mondayOf(today()); closeSheet(); },
  'week-detail': (b) => openSheet(weekDetailSheet(b.dataset.week), (sh) => { sh.dataset.week = b.dataset.week; }),
  'stats-range': (b) => { S.statsRange = Number(b.dataset.n); render(); },
  'fold-toggle': (b) => {
    const f = b.dataset.fold;
    if (S.settingsOpen.has(f)) S.settingsOpen.delete(f); else S.settingsOpen.add(f);
    render();
  },
  'hist-view': (b) => { S.histView = b.dataset.v; S.histWeek = null; S.histDay = null; render(); },
  'hist-week': (b) => { S.histWeek = b.dataset.week; render(); window.scrollTo({ top: 0 }); },
  'hist-week-list': () => { S.histWeek = null; render(); },
  'hist-week-prev': () => { S.histWeek = E.addDays(S.histWeek, -7); render(); },
  'hist-week-next': () => { if (S.histWeek < E.mondayOf(today())) { S.histWeek = E.addDays(S.histWeek, 7); render(); } },
  'hist-week-current': () => { S.histWeek = E.mondayOf(today()); render(); },
  'hist-day': (b) => { S.histDay = b.dataset.day; render(); window.scrollTo({ top: 0 }); },
  'hist-day-list': () => { S.histDay = null; render(); },
  'hist-day-prev': () => { S.histDay = E.addDays(S.histDay, -1); render(); },
  'hist-day-next': () => { if (S.histDay < today()) { S.histDay = E.addDays(S.histDay, 1); render(); } },
  'hist-day-today': () => { S.histDay = today(); render(); },
  'cal-pick': (b) => {
    const key = b.dataset.day;
    if (key > today()) return;
    S.calSel = S.calSel === key ? null : key; // re-toucher le même jour le désélectionne
    document.querySelectorAll('.cal-day.sel').forEach((el) => { el.classList.remove('sel'); el.setAttribute('aria-pressed', 'false'); });
    if (S.calSel) { b.classList.add('sel'); b.setAttribute('aria-pressed', 'true'); }
    const box = document.getElementById('cal-recap');
    if (box) {
      box.innerHTML = calRecapHtml(S.calSel);
      if (S.calSel) {
        const r = box.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 90) box.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    }
  },
  'month-prev': () => { S.calMonth = shiftMonth(S.calMonth, -1); render(); },
  'month-next': () => { if (S.calMonth < today().slice(0, 7)) { S.calMonth = shiftMonth(S.calMonth, 1); render(); } },
  'month-today': () => { S.calMonth = today().slice(0, 7); render(); },
  'journal-more': () => { S.journalLimit += 40; render(); },
  'close-sheet': () => closeSheet(),
  backdrop: (b, e) => { if (e.target === b) closeSheet(); },
  'new-routine-el': () => routineElSheet(null),
  'edit-routine-el': (b) => routineElSheet(S.data.settings.routineElements.find((e) => e.id === b.dataset.id)),
  'delete-routine-el': async (b) => {
    const id = b.dataset.id;
    const el = routineEl(id);
    const ok = await confirmSheet({ title: 'Supprimer l’élément ?', text: `« ${esc(el.label)} » disparaîtra de la routine. Les jours où tu l’as coché gardent leurs points.`, ok: 'Supprimer', danger: true });
    if (ok) commit((d) => { d.settings.routineElements = d.settings.routineElements.filter((x) => x.id !== id); }, { day: null });
  },
  'new-activity': (b) => activitySheet(null, { then: b.dataset.then }),
  'act-template': (b) => {
    const t = E.ACTIVITY_TEMPLATES[Number(b.dataset.i)];
    activitySheet(null, { then: b.dataset.then || null, prefill: JSON.parse(JSON.stringify(t)) });
  },
  'cf-add': (b) => {
    $('#cf-list').insertAdjacentHTML('beforeend', customFieldRow({ type: b.dataset.type }));
    const rows = $('#cf-list').querySelectorAll('.cf-row');
    rows[rows.length - 1].querySelector('input[name="cf-label"]').focus();
  },
  'cf-del': (b) => b.closest('.cf-row').remove(),
  'choice-add': (b) => {
    const box = b.closest('[data-choice-field]');
    const input = box && box.querySelector('[data-choice-new]');
    const name = input ? input.value.trim() : '';
    if (!name) { input && input.focus(); return; }
    const form = b.closest('form');
    const a = act(form.querySelector('[name="activity"]').value);
    const f = E.activityFields(a).find((x) => x.id === b.dataset.field);
    if (!f) return;
    const existing = [...box.querySelectorAll(`input[name="ch:${CSS.escape(f.id)}"]`)].find((x) => x.value.toLowerCase() === name.toLowerCase());
    if (existing) { existing.checked = true; input.value = ''; return; }
    const html = choiceMetrics(f).length
      ? choiceRowHtml(f, name, true, {})
      : `<label class="choice-chip"><input type="checkbox" name="ch:${esc(f.id)}" value="${esc(name)}" checked><span>${esc(name)}</span></label>`;
    (box.querySelector('.choice-rows') || box.querySelector('.choice-chips')).insertAdjacentHTML('beforeend', html);
    input.value = '';
    const det = box.querySelector('.choice-rows .choice-row:last-child [data-m]');
    if (det) det.focus();
  },
  'edit-activity': (b) => activitySheet(act(b.dataset.id)),
  'delete-activity': async (b) => {
    const id = b.dataset.id;
    const a = act(id);
    const used = countUses(id);
    const ok = await confirmSheet({
      title: 'Supprimer l’activité ?',
      text: used ? `« ${esc(a.label)} » disparaîtra des listes. Tes ${used} séance${used > 1 ? 's' : ''} déjà saisie${used > 1 ? 's' : ''} restent dans l’historique avec leurs points.` : `« ${esc(a.label)} » disparaîtra de la liste.`,
      ok: 'Supprimer', danger: true,
    });
    if (!ok) return;
    commit((d) => {
      if (used) { const x = d.settings.activities.find((y) => y.id === id); x.deleted = true; x.hidden = true; }
      else d.settings.activities = d.settings.activities.filter((x) => x.id !== id);
    }, { day: null });
  },
  install: async () => {
    const p = S.installPrompt;
    if (!p) return;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    if (r && r.outcome === 'accepted') S.installPrompt = null;
    render();
  },
  'install-dismiss': () => { S.installDismissed = true; DB.kvSet('installDismissed', Date.now()); render(); },
  export: () => exportJson(),
  import: () => $('#import-file').click(),
  snapshots: () => snapshotsSheet(),
  'restore-snapshot': async (b) => {
    const snap = await DB.getSnapshot(b.dataset.key);
    if (!snap) return;
    const days = Object.keys(snap.data.days || {}).length;
    const ok = await confirmSheet({ title: 'Restaurer cette copie ?', text: `Les données actuelles seront remplacées par la copie du ${esc(fmtDayLong(b.dataset.key))} (${days} jours saisis). Une copie d’aujourd’hui est gardée.`, ok: 'Restaurer', danger: true });
    if (!ok) return;
    await replaceAllData(snap.data, { updatedAt: new Date().toISOString() });
    await Drive.markLocalChosen();
    Drive.markDirty();
    toast('Copie restaurée ✅');
  },
  'check-update': async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) { toast('Mises à jour indisponibles ici'); return; }
    await reg.update().catch(() => {});
    setTimeout(() => toast(S.swWaiting ? 'Nouvelle version prête !' : 'Tu as la dernière version ✅'), 1200);
  },
  'sw-update': () => {
    if (!S.swWaiting) return;
    S.reloading = true;
    S.swWaiting.postMessage('skipWaiting');
  },
  'drive-connect': () => driveConnect(),
  'drive-reconnect': () => driveConnect(),
  'drive-backup': async () => {
    try {
      const r = await Drive.backupNow();
      if (r && r.conflict) conflictSheet();
      else toast('Sauvegarde envoyée ☁️');
    } catch (e) { toast(`⚠️ ${esc(e.message)}`); }
  },
  'drive-restore': () => restoreFromDrive(),
  'drive-disconnect': async () => {
    const ok = await confirmSheet({ title: 'Déconnecter Google ?', text: 'Les sauvegardes automatiques s’arrêtent. Tes données restent sur le téléphone et sur Drive.', ok: 'Déconnecter' });
    if (ok) await Drive.disconnect();
  },
  'conflict-resolve': () => conflictSheet(),
};

const changes = {
  'routine-enabled': (el) => {
    commit((d) => { d.settings.routine.enabled = el.checked; }, { day: null });
    toast(el.checked ? `${routineName()} activée ✅` : `${routineName()} désactivée`);
  },
  'routine-name': (el) => {
    const v = el.value.trim();
    S.settingsOpen.add('routine');
    if (!v) { render(); return; }
    commit((d) => { d.settings.routine.name = v; }, { day: null });
  },
  'tier-total': () => {}, // géré à la frappe (événement input) pour ne pas redessiner la fiche sous le doigt
  vibrations: (el) => {
    commit((d) => { d.settings.vibrations = el.checked; }, { day: null });
    if (el.checked) vibrate(60, true);
  },
};

const forms = {
  'video-add': (f) => {
    const fd = new FormData(f);
    const elId = fd.get('el');
    const url = E.normalizeUrl(fd.get('url'));
    if (!url) { $('#video-error').textContent = 'Ce lien ne ressemble pas à une adresse web.'; return; }
    const el = S.data.settings.routineElements.find((e) => e.id === elId);
    const title = String(fd.get('title') || '').trim().slice(0, 60) || `Vidéo ${E.liveLinks(el).length + 1}`;
    const had = !!E.currentLink(el);
    commit((d) => {
      const e = d.settings.routineElements.find((x) => x.id === elId);
      if (!e) return;
      e.links = e.links || [];
      // même adresse déjà dans l'historique : on la reprend plutôt que de la dupliquer
      let l = e.links.find((x) => x.url === url);
      if (l) { delete l.deleted; if (fd.get('title')) l.title = title; } else { l = { id: E.uid(), url, title, at: new Date().toISOString() }; e.links.push(l); }
      setCurrentLink(d, elId, l.id);
    }, { day: null }).then(() => {
      refreshVideoSheet();
      toast(had ? `🎬 ${esc(pick('nouvelleVideo'))}` : '🎬 Vidéo ajoutée : touche ▶ dans ta routine pour l’ouvrir');
    });
  },
  session: (f) => {
    const v = readSessionForm(f);
    const fd = new FormData(f);
    const fromDay = fd.get('fromDay') || S.day;
    closeSheet();
    if (v.id) {
      let toDay = fd.get('day') || fromDay;
      if (toDay > today()) toDay = today();
      commit(() => {
        const src = getDay(fromDay);
        const i = src ? src.sessions.findIndex((x) => x.id === v.id) : -1;
        if (i < 0) return;
        const old = src.sessions[i];
        addNewChoices(v);
        const sess = { id: old.id, createdAt: old.createdAt, ...sessionPayload(v) };
        src.sessions[i] = sess;
        if (toDay !== fromDay) {
          src.sessions.splice(i, 1);
          cleanDay(fromDay);
          getDay(toDay, true).sessions.push(sess);
        }
      }, { day: toDay });
      if (toDay !== fromDay) { S.day = toDay; toast(`Séance déplacée au ${fmtShortDate(toDay)}`); }
      else toast('Séance mise à jour ✅');
      return;
    }
    const key = fromDay;
    const last = lastActiveDayBefore(key);
    const comeback = last && daysBetween(last, key) >= 7;
    commit(() => {
      addNewChoices(v);
      getDay(key, true).sessions.push({ id: E.uid(), ...sessionPayload(v), createdAt: new Date().toISOString() });
    }, { day: key, feedback: comeback ? null : 'session', activity: v.activity }).then(() => {
      if (comeback) { vibrate(VIBES.session, vib()); tapirScene({ kind: 'hello', message: pick('retourApresPause') }); }
    });
  },
  'routine-details': (f) => {
    const fd = new FormData(f);
    const key = S.day;
    closeSheet();
    commit(() => {
      const day = getDay(key, true);
      day.routine.durationMin = E.parseDuration(fd.get('duration'));
      day.routine.note = String(fd.get('note') || '').trim();
    }, { day: key });
  },
  'routine-other': (f) => {
    const fd = new FormData(f);
    const label = String(fd.get('label') || '').trim();
    if (!label) return;
    const emoji = String(fd.get('emoji') || '').trim() || '⭐';
    const group = fd.get('group') || 'renfo';
    const key = S.day;
    closeSheet();
    let newId;
    commit((d) => {
      newId = E.slugify(label);
      while (d.settings.routineElements.some((e) => e.id === newId)) newId += '-2';
      d.settings.routineElements.push({ id: newId, label, emoji, group, hidden: false });
      const order = E.ROUTINE_GROUPS.map((g) => g.id);
      d.settings.routineElements = order.flatMap((g) => d.settings.routineElements.filter((e) => e.group === g));
      const day = getDay(key, true);
      day.routine.elements.push(newId);
    }, { day: key, activity: '__routine' }).then(() => toast(`${esc(label)} ajouté à ta routine ✅`));
    vibrate(20, vib());
  },
  'routine-el': (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    const label = String(fd.get('label') || '').trim();
    if (!label) return;
    const emoji = String(fd.get('emoji') || '').trim();
    const group = fd.get('group') || 'autre';
    closeSheet();
    commit((d) => {
      let el = id ? d.settings.routineElements.find((e) => e.id === id) : null;
      if (!el) {
        let nid = E.slugify(label);
        while (d.settings.routineElements.some((e) => e.id === nid)) nid += '-2';
        el = { id: nid, hidden: false };
        d.settings.routineElements.push(el);
      }
      el.label = label;
      if (emoji) el.emoji = emoji;
      else if (!el.emoji) el.emoji = '⭐';
      el.group = group;
      el.hidden = fd.get('hidden') === 'on';
      // garder l'ordre par groupe
      const order = E.ROUTINE_GROUPS.map((g) => g.id);
      d.settings.routineElements = order.flatMap((g) => d.settings.routineElements.filter((e) => e.group === g));
    }, { day: null });
  },
  activity: (f) => {
    const fd = new FormData(f);
    const id = fd.get('id');
    const label = String(fd.get('label') || '').trim();
    const emoji = String(fd.get('emoji') || '').trim();
    const value = fd.get('value');
    const then = f.dataset.then;
    if (!label) return;
    let newId = id;
    commit((d) => {
      let a = id ? d.settings.activities.find((x) => x.id === id) : null;
      if (!a) {
        newId = E.slugify(label);
        while (d.settings.activities.some((x) => x.id === newId)) newId += '-2';
        a = { id: newId };
        d.settings.activities.push(a);
      }
      a.label = label;
      if (emoji) a.emoji = emoji;
      else if (!a.emoji) a.emoji = '⭐';
      a.fields = readActivityFields(f, a);
      delete a.hasDistance;
      a.hidden = !a.builtin && fd.get('hidden') === 'on';
      delete a.points;
      delete a.equivalentTo;
      if (value === 'custom') a.points = Math.max(0, Math.round(Number(fd.get('points')) || 0));
      else a.equivalentTo = value;
    }, { day: null }).then(() => {
      if (then === 'session') sessionSheet({ activity: newId });
    });
    closeSheet();
  },
};

/** Choisit le mode d'une semaine : c'est validé et verrouillé (modifiable ensuite avec « Modifier »). */
function setWeekMode(m, mode) {
  const before = E.weekMode(S.data, m);
  const wasLocked = !!(S.data.weeks[m] && S.data.weeks[m].locked);
  return commit((d) => { d.weeks[m] = { ...(d.weeks[m] || {}), mode, locked: true, lockedAt: new Date().toISOString() }; }, { day: null, week: m }).then(() => {
    if (before !== mode || !wasLocked) toast(`${MODE[mode].emoji} ${pick({ tournee: 'semaineTournee', maison: 'semaineMaison', mixte: 'semaineMixte' }[mode])}`);
    if (sheetOpen && $('#sheet-root .sheet')?.dataset.week === m && $('#sheet-root .sheet .week')) {
      $('#sheet-root .sheet').innerHTML = '<div class="grab"></div>' + weekDetailSheet(m);
    }
  });
}

/** En début de semaine : demande le mode si la semaine en cours n'est pas encore validée. */
function askWeekModeIfNeeded() {
  const m = E.mondayOf(today());
  const w = S.data.weeks[m];
  if ((w && w.locked) || S.modeAskDismissed === m) return;
  if (sheetOpen || document.querySelector('.celebrate')) { S.afterSheet = askWeekModeIfNeeded; return; }
  modeSheet(m, { intro: true });
}

/** Catégories saisies dans la fiche d'activité : cases à cocher d'abord, puis les simples, puis texte et nombres. */
function readActivityFields(f, a) {
  const simple = new FormData(f).getAll('sf');
  const used = new Set();
  const custom = [...f.querySelectorAll('.cf-row')].map((row) => {
    const type = row.querySelector('[name="cf-type"]').value;
    const label = row.querySelector('[name="cf-label"]').value.trim();
    const extra = row.querySelector('[name="cf-extra"]').value.trim();
    if (!label) return null;
    let id = row.querySelector('[name="cf-id"]').value;
    if (!id) {
      id = `${type[0]}-${E.slugify(label)}`;
      while (used.has(id) || E.activityFields(a).some((x) => x.id === id && x.label !== label)) id += '-2';
    }
    used.add(id);
    const out = { type, id, label };
    if (type === 'choices') {
      out.options = extra.split(',').map((x) => x.trim()).filter(Boolean);
      out.details = [...row.querySelectorAll('[name="cf-det"]:checked')].map((x) => x.value);
    }
    if (type === 'number') out.unit = extra;
    return out;
  }).filter((x) => x && (x.type !== 'choices' || x.options.length));
  const order = Object.keys(E.SIMPLE_FIELDS).filter((k) => simple.includes(k)).map((type) => ({ type }));
  return [...custom.filter((x) => x.type === 'choices'), ...order, ...custom.filter((x) => x.type !== 'choices')];
}

// ---------- Drive : connexion, conflits, restauration ----------

async function driveConnect() {
  try {
    const info = await Drive.connect();
    if (info && info.days > 0) {
      if (!E.hasAnyData(S.data)) {
        const ok = await confirmSheet({
          title: 'Sauvegarde trouvée sur Drive',
          text: `Une sauvegarde de ${info.days} jours (${esc(fmtDateTime(info.updatedAt))}) existe. La restaurer sur ce téléphone ?`,
          ok: 'Restaurer', cancel: 'Plus tard',
        });
        if (ok) await restoreFromDrive({ skipConfirm: true });
        return;
      }
    }
    toast('Google Drive connecté ✅');
    Drive.flush().then(() => { if (Drive.status.conflict) conflictSheet(); });
  } catch (e) {
    toast(`⚠️ ${esc(e.message)}`);
  }
}

async function restoreFromDrive({ skipConfirm = false } = {}) {
  try {
    const remote = await Drive.downloadRemote();
    if (!remote) { toast('Aucune sauvegarde trouvée sur Drive'); return; }
    if (!skipConfirm && E.hasAnyData(S.data)) {
      const localDays = Object.keys(S.data.days).length;
      const ok = await confirmSheet({
        title: 'Remplacer les données du téléphone ?',
        text: `La sauvegarde Drive du <b>${esc(fmtDateTime(remote.updatedAt))}</b> (${remote.days} jours) va remplacer les données de ce téléphone (${localDays} jours, modifiées le ${esc(fmtDateTime(S.data.updatedAt))}). Une copie locale d’aujourd’hui reste disponible dans « Copies locales ».`,
        ok: 'Remplacer', danger: true,
      });
      if (!ok) return;
    }
    await replaceAllData(remote.data, { updatedAt: remote.updatedAt });
    await Drive.markRestored(remote.updatedAt);
    toast('Données restaurées depuis Drive ✅');
  } catch (e) {
    toast(`⚠️ ${esc(e.message)}`);
  }
}

async function conflictSheet() {
  const c = Drive.status.conflict;
  if (!c) return;
  openSheet(`
    <div class="sheet-title"><h2>Quelle version garder ?</h2><button type="button" class="icon-btn close" data-act="close-sheet" aria-label="Fermer">✕</button></div>
    <p><b>Sur Drive :</b> ${c.remoteDays} jours, sauvegarde du ${esc(fmtDateTime(c.remoteUpdatedAt))}.<br>
    <b>Sur ce téléphone :</b> ${Object.keys(S.data.days).length} jours, modifié le ${esc(fmtDateTime(S.data.updatedAt))}.</p>
    <p class="small muted">Rien n’a été écrasé pour l’instant. Les copies datées sur Drive et les copies locales restent disponibles.</p>
    <div class="pick-list">
      <button type="button" class="btn primary" id="cf-drive">📥 Reprendre la version Drive</button>
      <button type="button" class="btn" id="cf-local">📱 Garder ce téléphone et l’envoyer sur Drive</button>
    </div>`, (sh) => {
    sh.querySelector('#cf-drive').onclick = async () => { closeSheet(); await restoreFromDrive({ skipConfirm: true }); };
    sh.querySelector('#cf-local').onclick = async () => {
      closeSheet();
      try { await Drive.backupNow({ force: true }); toast('Ce téléphone a été envoyé sur Drive ☁️'); } catch (e) { toast(`⚠️ ${esc(e.message)}`); }
    };
  });
}

// ---------- Export / import ----------

function exportJson() {
  const blob = new Blob([JSON.stringify(S.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tapir-tamieux-export-${today()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Fichier exporté ⬇️');
}

async function importJson(file) {
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || typeof parsed !== 'object' || typeof parsed.days !== 'object') throw new Error('Ce fichier ne ressemble pas à une sauvegarde Tapir Tamieux');
    const days = Object.keys(parsed.days).length;
    const ok = await confirmSheet({
      title: 'Importer ce fichier ?',
      text: `Le fichier contient ${days} jours saisis. Il remplacera les données actuelles (${Object.keys(S.data.days).length} jours). Une copie locale d’aujourd’hui reste disponible.`,
      ok: 'Importer', danger: E.hasAnyData(S.data),
    });
    if (!ok) return;
    await replaceAllData(parsed, { updatedAt: new Date().toISOString() });
    await Drive.markLocalChosen();
    Drive.markDirty();
    toast('Import réussi ✅');
  } catch (e) {
    toast(`⚠️ ${esc(e.message)}`);
  }
}

// ---------- Navigation ----------

function go(view) {
  if (view === 'settings' && S.view !== 'settings') S.settingsOpen.clear(); // arrivée dans les Réglages : tout replié
  S.view = view;
  render();
  window.scrollTo({ top: 0 });
}

// ---------- Événements globaux ----------

document.addEventListener('click', (e) => {
  const tab = e.target.closest('.tabbar button');
  if (tab) {
    S.returnTo = null;
    if (tab.dataset.view === 'history' && S.view === 'history') { S.histWeek = null; S.histDay = null; } // re-toucher l'onglet = vue de base
    go(tab.dataset.view);
    return;
  }
  if (e.target.closest('#home-btn')) {
    headerReact($('.header-tapir'));
    if (S.view === 'today' && S.day === today() && !sheetOpen) {
      // déjà sur l'écran principal : le tapir dit coucou
      tapirScene({ kind: 'hello', message: pick('coucou'), duration: 4200 });
      return;
    }
    // logo / tapir : retour à l'écran principal, sur aujourd'hui
    S.returnTo = null;
    S.histWeek = null;
    S.histDay = null;
    S.day = today();
    closeSheet();
    go('today');
    return;
  }
  if (e.target.closest('#sync-pill')) {
    if (Drive.status.conflict) conflictSheet();
    else go('settings');
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const fn = actions[b.dataset.act];
  if (!fn) return;
  Drive.renewOnGesture();
  fn(b, e);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'import-file' && el.files && el.files[0]) { importJson(el.files[0]); el.value = ''; return; }
  const fn = el.dataset.tierTotal ? changes['tier-total'] : changes[el.dataset.change];
  if (fn) fn(el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-choice-new]')) {
    e.preventDefault();
    e.target.closest('[data-choice-field]').querySelector('[data-act="choice-add"]').click();
  }
});

document.addEventListener('submit', (e) => {
  const f = e.target;
  const fn = forms[f.dataset.form];
  if (!fn) return;
  e.preventDefault();
  Drive.renewOnGesture();
  fn(f);
});

// mémorise les sections dépliées pour qu'elles restent ouvertes pendant les modifications
document.addEventListener('toggle', (e) => {
  const f = e.target.dataset && e.target.dataset.fold;
  if (!f) return;
  if (e.target.open) S.settingsOpen.add(f);
  else S.settingsOpen.delete(f);
}, true);

document.addEventListener('input', (e) => {
  if (e.target.dataset && e.target.dataset.tierTotal && S.tierDraft) {
    // total saisi directement : on met à jour le brouillon sans redessiner la fiche
    const { t } = S.tierDraft;
    const tier = e.target.dataset.tierTotal;
    const v = Math.round(Number(e.target.value));
    if (v > 0) {
      t[tier] = v;
      t.custom[tier] = v !== E.recipePoints(S.data.settings, t.recipes[tier]);
      const head = e.target.closest('.tier-block')?.querySelector('.tier-total');
      if (head) head.textContent = `${v} pts`;
    }
    return;
  }
  const f = e.target.closest('form[data-pace]');
  if (!f) return;
  const out = f.querySelector('[data-pace-out]');
  if (!out) return;
  const v = readSessionForm(f);
  out.textContent = E.formatPace(E.paceOf(v.distanceKm, v.durationMin)) || '—';
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  S.installPrompt = e;
  if (S.data) render();
});
window.addEventListener('appinstalled', () => { S.installPrompt = null; toast('Appli installée 🎉'); if (S.data) render(); });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.data) return;
  checkNewDay();
  Drive.flush();
});

let lastToday = E.todayKey();
function checkNewDay() {
  const t = today();
  if (t === lastToday) return;
  if (S.day === lastToday) S.day = t;
  lastToday = t;
  ensureCurrentWeek();
  render();
  weekStart();
}

// ---------- Service worker ----------

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { type: 'module', scope: './' });
    const watch = (w) => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) { S.swWaiting = w; renderBanners(); }
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) { S.swWaiting = reg.waiting; renderBanners(); }
    reg.addEventListener('updatefound', () => watch(reg.installing));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (S.reloading) location.reload(); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  } catch (e) {
    console.warn('Service worker non enregistré', e);
  }
}

// ---------- Bilan du lundi ----------

async function mondayRecap() {
  const current = E.mondayOf(today());
  const seen = await DB.kvGet('lastRecapWeek');
  if (seen === current) return;
  await DB.kvSet('lastRecapWeek', current);
  const prev = E.addDays(current, -7);
  const first = E.firstDayKey(S.data);
  if (!seen || !first || first > E.addDays(prev, 6)) return; // premier lancement ou pas de semaine écoulée
  if (!sheetOpen && !document.querySelector('.celebrate')) recapSheet(prev);
}

async function weekStart() {
  await mondayRecap();
  askWeekModeIfNeeded();
}

// ---------- Démarrage ----------

async function start() {
  const t0 = Date.now();
  let raw = null;
  try {
    raw = await DB.loadData();
  } catch (e) {
    console.error(e);
    toast('⚠️ Stockage local indisponible');
  }
  S.data = E.migrate(raw || E.defaultData());
  if (!raw) await DB.saveData(S.data, null).catch(() => {});
  S.installDismissed = !!(await DB.kvGet('installDismissed').catch(() => null));
  ensureCurrentWeek();

  if (navigator.storage && navigator.storage.persist) {
    try {
      S.persisted = await navigator.storage.persisted();
      if (!S.persisted) S.persisted = await navigator.storage.persist();
    } catch { /* ignoré */ }
  }

  Drive.onStatus(() => {
    renderSyncPill();
    renderBanners();
    const ds = $('#drive-section');
    if (ds) ds.innerHTML = driveSection();
  });
  render();
  registerSW();
  Drive.initDrive().catch(() => {});

  const wait = Math.max(0, 750 - (Date.now() - t0));
  setTimeout(() => {
    $('#splash').classList.add('hide');
    setTimeout(() => $('#splash').remove(), 600);
    weekStart();
  }, wait);
}

start();

// Exposé pour le débogage dans la console.
window.__tapir = { S, E, render, configured: !!GOOGLE_CLIENT_ID };
