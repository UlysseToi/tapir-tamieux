// Sauvegarde Google Drive côté page : connexion (Google Identity Services), file d'attente, statut.

import { GOOGLE_CLIENT_ID, BACKUP_DEBOUNCE_MS } from './config.js';
import { kvGet, kvSet, kvDel } from './db.js';
import { backup, fetchRemote, remoteInfo, runPendingBackup, storedToken, AuthError } from './drive-core.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_URL = 'https://accounts.google.com/gsi/client';

let gisPromise = null;
let tokenClient = null;
let pendingTokenRequest = null;
let debounceTimer = null;
let running = false;
let lastSilentAttempt = 0;
const listeners = new Set();

/** Statut affiché : { configured, connected, pending, needsReconnect, lastBackupAt, error, busy, conflict } */
export const status = {
  configured: !!GOOGLE_CLIENT_ID,
  connected: false,
  pending: false,
  needsReconnect: false,
  lastBackupAt: null,
  error: null,
  busy: false,
  conflict: null,
};

export function onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) fn(status); }

export async function initDrive() {
  const st = (await kvGet('driveState')) || {};
  status.connected = !!(await kvGet('driveConnected'));
  status.pending = !!(await kvGet('backupPending'));
  status.lastBackupAt = st.lastBackupAt || null;
  status.needsReconnect = status.connected && !(await storedToken());
  emit();
  window.addEventListener('online', () => flush());
  if (status.pending) flush();
}

function loadGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error('Impossible de charger la connexion Google (réseau ?)')); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Demande un jeton. interactive=false → tentative silencieuse (pas d'écran de choix si déjà autorisé). */
async function requestToken(interactive) {
  if (!GOOGLE_CLIENT_ID) throw new Error('Identifiant Google non configuré');
  await loadGis();
  if (pendingTokenRequest) return pendingTokenRequest;
  pendingTokenRequest = new Promise((resolve, reject) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: async (resp) => {
        if (resp.error) { reject(new Error(resp.error_description || resp.error)); return; }
        const expiresAt = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
        await kvSet('googleToken', { token: resp.access_token, expiresAt });
        await kvSet('driveConnected', true);
        status.connected = true;
        status.needsReconnect = false;
        status.error = null;
        emit();
        resolve(resp.access_token);
      },
      error_callback: (err) => reject(new Error(err && err.type === 'popup_closed' ? 'Connexion annulée' : (err && err.message) || 'Connexion Google impossible')),
    });
    tokenClient.requestAccessToken({ prompt: interactive ? '' : 'none' });
  }).finally(() => { pendingTokenRequest = null; });
  return pendingTokenRequest;
}

async function getToken({ interactive = false } = {}) {
  const t = await storedToken();
  if (t) return t;
  return requestToken(interactive);
}

/** Bouton « Connecter / Reconnecter Google » (doit être appelé depuis un clic). */
export async function connect() {
  status.busy = true; emit();
  try {
    await requestToken(true);
    await kvSet('backupPending', true);
    status.pending = true;
    const info = await remoteInfo(await getToken());
    return info; // l'appli décide s'il faut proposer une restauration
  } finally {
    status.busy = false; emit();
  }
}

export async function disconnect() {
  const t = await kvGet('googleToken');
  if (t && t.token && window.google && google.accounts) google.accounts.oauth2.revoke(t.token, () => {});
  await kvDel('googleToken');
  await kvSet('driveConnected', false);
  status.connected = false;
  status.needsReconnect = false;
  emit();
}

/** À appeler après chaque saisie (les données sont déjà dans IndexedDB). */
export async function markDirty() {
  await kvSet('backupPending', true);
  status.pending = true;
  emit();
  registerBackgroundSync();
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => flush(), BACKUP_DEBOUNCE_MS);
}

/**
 * Pendant un clic de l'utilisateur, si le jeton a expiré, on tente de le renouveler sans écran
 * (les navigateurs n'autorisent la fenêtre Google que pendant un geste de l'utilisateur).
 */
export function renewOnGesture() {
  if (!status.configured || !status.connected || !navigator.onLine) return;
  if (Date.now() - lastSilentAttempt < 10 * 60_000) return;
  storedToken().then((t) => {
    if (t) return;
    lastSilentAttempt = Date.now();
    requestToken(false).then(() => flush()).catch(() => { status.needsReconnect = true; emit(); });
  });
}

async function registerBackgroundSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg && 'sync' in reg) await reg.sync.register('tapir-backup');
  } catch { /* Background Sync indisponible : relance à l'ouverture et au retour du réseau */ }
}

/** Envoie la sauvegarde en attente si possible. Ne lève jamais d'erreur (la saisie n'est jamais bloquée). */
export async function flush({ todayKey } = {}) {
  if (!status.configured || !status.connected || running) return;
  if (!navigator.onLine) { registerBackgroundSync(); return; }
  running = true;
  status.busy = true; emit();
  try {
    if (!(await storedToken())) throw new AuthError();
    const res = await runPendingBackup(todayKey || localToday());
    if (res.conflict) status.conflict = res.conflict;
    else status.conflict = null;
    status.error = null;
    status.needsReconnect = false;
  } catch (e) {
    if (e instanceof AuthError) status.needsReconnect = true;
    else status.error = e.message || String(e);
    registerBackgroundSync();
  } finally {
    running = false;
    status.busy = false;
    status.pending = !!(await kvGet('backupPending'));
    const st = (await kvGet('driveState')) || {};
    status.lastBackupAt = st.lastBackupAt || status.lastBackupAt;
    emit();
  }
}

/** Bouton « Sauvegarder maintenant » (clic). force=true pour écraser une sauvegarde distante après confirmation. */
export async function backupNow({ force = false } = {}) {
  status.busy = true; emit();
  try {
    const token = await getToken({ interactive: true });
    const res = await backup(token, { force, todayKey: localToday() });
    if (res.conflict) { status.conflict = res.conflict; return res; }
    status.conflict = null;
    status.error = null;
    status.needsReconnect = false;
    await kvSet('backupPending', false);
    return res;
  } catch (e) {
    if (e instanceof AuthError) status.needsReconnect = true;
    status.error = e.message || String(e);
    throw e;
  } finally {
    status.busy = false;
    status.pending = !!(await kvGet('backupPending'));
    status.lastBackupAt = ((await kvGet('driveState')) || {}).lastBackupAt || status.lastBackupAt;
    emit();
  }
}

/** Bouton « Restaurer depuis Drive » : retourne { data, updatedAt, days } ou null. */
export async function downloadRemote() {
  status.busy = true; emit();
  try {
    const token = await getToken({ interactive: true });
    return await fetchRemote(token);
  } finally {
    status.busy = false; emit();
  }
}

export async function clearConflict() { status.conflict = null; emit(); }

/** Après une restauration depuis Drive : cet appareil est maintenant synchronisé avec la sauvegarde. */
export async function markRestored(updatedAt) {
  const st = (await kvGet('driveState')) || {};
  st.lastUploadedUpdatedAt = updatedAt || new Date().toISOString();
  await kvSet('driveState', st);
  await kvSet('backupPending', false);
  status.pending = false;
  status.conflict = null;
  emit();
}

/** Après un import manuel ou une copie locale : autorise l'envoi (l'utilisateur a choisi ces données). */
export async function markLocalChosen() {
  const st = (await kvGet('driveState')) || {};
  st.lastUploadedUpdatedAt = st.lastUploadedUpdatedAt || 'choix-local';
  await kvSet('driveState', st);
}

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
