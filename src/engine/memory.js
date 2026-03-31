// ═══════════════════════════════════════════════════
// ECHO MEMORY — Persistent IndexedDB Storage
// Everything stays on device. Nothing leaves.
// ═══════════════════════════════════════════════════

const DB_NAME = 'echo-db';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('store')) {
        db.createObjectStore('store');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function memGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('store', 'readonly');
    const req = tx.objectStore('store').get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function memSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('store', 'readwrite');
    const req = tx.objectStore('store').put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function memGetAll(prefix) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('store', 'readonly');
    const store = tx.objectStore('store');
    const results = [];
    const req = store.openCursor();
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        if (!prefix || cursor.key.startsWith(prefix)) {
          results.push({ key: cursor.key, value: cursor.value });
        }
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

// High-level helpers
export async function loadGraph() {
  const data = await memGet('graph');
  return data || { nodes: {}, edges: {}, profile: {} };
}

export async function saveGraph(graph) {
  await memSet('graph', graph.serialize());
}

export async function loadSessions() {
  const data = await memGet('sessions');
  return data || [];
}

export async function saveSession(session) {
  const sessions = await loadSessions();
  sessions.push(session);
  await memSet('sessions', sessions);
}

export async function loadMessages() {
  const data = await memGet('messages');
  return data || [];
}

export async function saveMessages(messages) {
  await memSet('messages', messages);
}

export async function loadMilestones() {
  const data = await memGet('milestones');
  return data || [];
}

export async function saveMilestone(milestone) {
  const milestones = await loadMilestones();
  milestones.push(milestone);
  await memSet('milestones', milestones);
}

export async function loadLastSeen() {
  return await memGet('lastSeen');
}

export async function saveLastSeen() {
  await memSet('lastSeen', Date.now());
}
