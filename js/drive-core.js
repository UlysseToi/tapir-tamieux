// Appels à l'API Google Drive (sans dépendance à la page : utilisable aussi par le service worker).
// Scope drive.file : l'appli ne voit que les fichiers qu'elle a créés.

import { kvGet, kvSet, loadData } from './db.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const ROOT_FOLDER = 'Tapir Tamieux';
export const DAILY_FOLDER = 'Copies datées';
export const MAIN_FILE = 'tapir-tamieux-backup.json';
export const dailyFileName = (key) => `tapir-tamieux-${key}.json`;

export class AuthError extends Error {
  constructor() { super('Jeton Google expiré ou absent'); this.name = 'AuthError'; }
}

async function gfetch(token, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) {
    const txt = await r.text();
    if (r.status === 401 || /insufficient|auth/i.test(txt)) throw new AuthError();
    throw new Error(`Drive ${r.status} : ${txt.slice(0, 200)}`);
  }
  if (!r.ok) throw new Error(`Drive ${r.status} : ${(await r.text()).slice(0, 200)}`);
  return r;
}

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function findOne(token, name, parentId, mime) {
  let q = `name='${esc(name)}' and trashed=false`;
  if (parentId) q += ` and '${parentId}' in parents`;
  if (mime) q += ` and mimeType='${mime}'`;
  const url = `${API}/files?spaces=drive&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,appProperties)&q=${encodeURIComponent(q)}`;
  const r = await gfetch(token, url);
  const j = await r.json();
  return j.files && j.files[0] ? j.files[0] : null;
}

async function exists(token, id) {
  if (!id) return false;
  try {
    const r = await fetch(`${API}/files/${id}?fields=id,trashed`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) throw new AuthError();
    if (!r.ok) return false;
    const j = await r.json();
    return !j.trashed;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    return false;
  }
}

async function ensureFolder(token, name, parentId) {
  const found = await findOne(token, name, parentId, FOLDER_MIME);
  if (found) return found.id;
  const r = await gfetch(token, `${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined }),
  });
  return (await r.json()).id;
}

function multipart(meta, content) {
  const boundary = 'tapir' + Math.random().toString(36).slice(2);
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
  return { body, type: `multipart/related; boundary=${boundary}` };
}

async function createFile(token, name, parentId, content, appProperties) {
  const m = multipart({ name, parents: [parentId], mimeType: 'application/json', appProperties }, content);
  const r = await gfetch(token, `${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': m.type }, body: m.body,
  });
  return (await r.json()).id;
}

async function updateFile(token, id, content, appProperties) {
  const m = multipart({ appProperties }, content);
  await gfetch(token, `${UPLOAD}/files/${id}?uploadType=multipart&fields=id`, {
    method: 'PATCH', headers: { 'Content-Type': m.type }, body: m.body,
  });
}

async function fileMeta(token, id) {
  const r = await gfetch(token, `${API}/files/${id}?fields=id,modifiedTime,appProperties`);
  return r.json();
}

async function getState() {
  return (await kvGet('driveState')) || {};
}

/** Retrouve (ou crée) les dossiers et l'identifiant du fichier principal. */
async function resolveIds(token, state) {
  if (!(await exists(token, state.folderId))) {
    state.folderId = await ensureFolder(token, ROOT_FOLDER, null);
    state.dailyFolderId = null;
    state.mainId = null;
    state.daily = {};
  }
  if (!(await exists(token, state.dailyFolderId))) {
    state.dailyFolderId = await ensureFolder(token, DAILY_FOLDER, state.folderId);
    state.daily = {};
  }
  if (!state.mainId || !(await exists(token, state.mainId))) {
    const f = await findOne(token, MAIN_FILE, state.folderId);
    state.mainId = f ? f.id : null;
  }
  state.daily = state.daily || {};
  return state;
}

const countDays = (data) => Object.keys(data.days || {}).length;

/** Lit le dernier fichier principal sur Drive. Retourne { data, updatedAt, days } ou null. */
export async function fetchRemote(token) {
  const state = await resolveIds(token, await getState());
  await kvSet('driveState', state);
  if (!state.mainId) return null;
  const r = await gfetch(token, `${API}/files/${state.mainId}?alt=media`);
  const data = await r.json();
  return { data, updatedAt: data.updatedAt || null, days: countDays(data) };
}

/** Lit seulement les métadonnées du fichier principal (date de la sauvegarde distante). */
export async function remoteInfo(token) {
  const state = await resolveIds(token, await getState());
  await kvSet('driveState', state);
  if (!state.mainId) return null;
  const m = await fileMeta(token, state.mainId);
  const p = m.appProperties || {};
  return { updatedAt: p.updatedAt || null, days: Number(p.days || 0), modifiedTime: m.modifiedTime };
}

/**
 * Envoie la sauvegarde complète.
 * - remplace tapir-tamieux-backup.json
 * - crée (puis met à jour dans la journée) tapir-tamieux-AAAA-MM-JJ.json dans « Copies datées »
 * Refuse d'écraser une sauvegarde distante plus récente (ou une sauvegarde pleine par des données vides) sauf force=true.
 * Retourne { ok: true } ou { conflict: { reason, remoteUpdatedAt, remoteDays } }.
 */
export async function backup(token, { force = false, todayKey } = {}) {
  const data = await loadData();
  if (!data) return { ok: true, nothing: true };
  const state = await resolveIds(token, await getState());

  const props = { updatedAt: data.updatedAt || '', days: String(countDays(data)), app: 'tapir-tamieux' };
  const content = JSON.stringify(data);

  if (state.mainId && !force) {
    const m = await fileMeta(token, state.mainId);
    const rp = m.appProperties || {};
    const remoteUpdatedAt = rp.updatedAt || null;
    const remoteDays = Number(rp.days || 0);
    if (remoteDays > 0 && countDays(data) === 0) {
      await kvSet('driveState', state);
      return { conflict: { reason: 'local-vide', remoteUpdatedAt, remoteDays } };
    }
    // Cet appareil n'a jamais envoyé ni restauré cette sauvegarde : on ne l'écrase pas sans demander.
    if (remoteDays > 0 && !state.lastUploadedUpdatedAt) {
      await kvSet('driveState', state);
      return { conflict: { reason: 'jamais-synchronise', remoteUpdatedAt, remoteDays } };
    }
    if (remoteUpdatedAt && data.updatedAt && remoteUpdatedAt > data.updatedAt && remoteUpdatedAt !== state.lastUploadedUpdatedAt) {
      await kvSet('driveState', state);
      return { conflict: { reason: 'distant-plus-recent', remoteUpdatedAt, remoteDays } };
    }
  }

  if (state.mainId) await updateFile(token, state.mainId, content, props);
  else state.mainId = await createFile(token, MAIN_FILE, state.folderId, content, props);

  const day = todayKey || new Date().toISOString().slice(0, 10);
  const dailyId = state.daily[day];
  if (dailyId && (await exists(token, dailyId))) {
    await updateFile(token, dailyId, content, props);
  } else {
    const f = await findOne(token, dailyFileName(day), state.dailyFolderId);
    if (f) { await updateFile(token, f.id, content, props); state.daily = { [day]: f.id }; }
    else state.daily = { [day]: await createFile(token, dailyFileName(day), state.dailyFolderId, content, props) };
  }

  state.lastUploadedUpdatedAt = data.updatedAt;
  state.lastBackupAt = new Date().toISOString();
  await kvSet('driveState', state);
  return { ok: true, uploadedUpdatedAt: data.updatedAt };
}

/** Jeton mémorisé (pour le service worker). Retourne le jeton s'il est encore valide au moins 1 minute. */
export async function storedToken() {
  const t = await kvGet('googleToken');
  if (t && t.token && t.expiresAt > Date.now() + 60_000) return t.token;
  return null;
}

/** Sauvegarde en attente : utilisée par la page et le service worker. */
export async function runPendingBackup(todayKey) {
  const pending = await kvGet('backupPending');
  if (!pending) return { ok: true, nothing: true };
  const token = await storedToken();
  if (!token) throw new AuthError();
  const res = await backup(token, { todayKey });
  if (res.ok) {
    const data = await loadData();
    // Si des saisies ont eu lieu pendant l'envoi, on laisse la sauvegarde en attente.
    if (!data || data.updatedAt === res.uploadedUpdatedAt || res.nothing) await kvSet('backupPending', false);
  }
  return res;
}
