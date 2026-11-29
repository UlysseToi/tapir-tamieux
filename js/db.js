// Stockage local IndexedDB — source de vérité sur l'appareil.
// Utilisé par la page ET par le service worker (Background Sync).

const DB_NAME = 'tapir-tamieux';
const DB_VERSION = 1;
const SNAPSHOT_KEEP = 30; // copies locales quotidiennes conservées

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); // 'data' + métadonnées
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots'); // clé = AAAA-MM-JJ
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        let result;
        Promise.resolve(fn(s)).then((r) => (result = r));
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Transaction annulée'));
      })
  );
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export function kvGet(key) {
  return tx('kv', 'readonly', (s) => reqP(s.get(key)));
}

export function kvSet(key, value) {
  return tx('kv', 'readwrite', (s) => { s.put(value, key); });
}

export function kvDel(key) {
  return tx('kv', 'readwrite', (s) => { s.delete(key); });
}

export function loadData() {
  return kvGet('data');
}

/** Enregistre les données ET une copie locale du jour (filet de sécurité supplémentaire). */
export async function saveData(data, todayKey) {
  const json = JSON.parse(JSON.stringify(data));
  await openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(['kv', 'snapshots'], 'readwrite');
        t.objectStore('kv').put(json, 'data');
        if (todayKey) t.objectStore('snapshots').put({ savedAt: new Date().toISOString(), data: json }, todayKey);
        t.oncomplete = resolve;
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Écriture annulée'));
      })
  );
  pruneSnapshots().catch(() => {});
}

export async function listSnapshots() {
  const keys = await tx('snapshots', 'readonly', (s) => reqP(s.getAllKeys()));
  return keys.sort().reverse();
}

export function getSnapshot(key) {
  return tx('snapshots', 'readonly', (s) => reqP(s.get(key)));
}

async function pruneSnapshots() {
  const keys = await listSnapshots();
  const old = keys.slice(SNAPSHOT_KEEP);
  if (old.length) await tx('snapshots', 'readwrite', (s) => old.forEach((k) => s.delete(k)));
}
