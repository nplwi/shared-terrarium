import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  update,
  remove,
  onValue,
  get,
  onDisconnect,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import type {
  ContainerStyle,
  FieldLogEntry,
  FloatingNote,
  GlassTapEvent,
  LightingMode,
  PlacedItem,
  PresenceUser,
  RoomData,
  RoomTheme,
} from '../types/terrarium';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.databaseURL &&
    !String(firebaseConfig.apiKey).includes('your_') &&
    !String(firebaseConfig.databaseURL).includes('your_')
);

let app: FirebaseApp | null = null;
let db: Database | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  db = getDatabase(app);
}

const LOCAL_PREFIX = 'lumut_kaca_room_';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('lumut_kaca_sync') : null;

function readLocalRoom(roomId: string): RoomData | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}${roomId}`);
    return raw ? (JSON.parse(raw) as RoomData) : null;
  } catch {
    return null;
  }
}

function writeLocalRoom(roomId: string, data: RoomData) {
  try {
    localStorage.setItem(`${LOCAL_PREFIX}${roomId}`, JSON.stringify(data));
    channel?.postMessage({ roomId });
  } catch {
    // ignore storage quota errors
  }
}

export async function createRoom(
  roomId: string,
  theme: RoomTheme,
  containerStyle: ContainerStyle = 'rimless_box',
  pinHash?: string
): Promise<RoomData> {
  const initialData: RoomData = {
    id: roomId,
    theme,
    lighting: 'auto',
    createdAt: Date.now(),
    meta: { containerStyle, ...(pinHash ? { pinHash } : {}) },
    items: {},
    notes: {},
    presence: {},
    taps: {},
    logs: {},
  };

  if (db) {
    await set(ref(db, `rooms/${roomId}`), initialData);
  } else {
    writeLocalRoom(roomId, initialData);
  }
  return initialData;
}

export async function getRoomOnce(roomId: string): Promise<RoomData | null> {
  if (db) {
    const snap = await get(ref(db, `rooms/${roomId}`));
    return snap.exists() ? (snap.val() as RoomData) : null;
  }
  return readLocalRoom(roomId);
}

export function subscribeToRoom(
  roomId: string,
  callback: (room: RoomData | null) => void
): Unsubscribe {
  if (db) {
    return onValue(ref(db, `rooms/${roomId}`), (snapshot) => {
      callback(snapshot.exists() ? (snapshot.val() as RoomData) : null);
    });
  }

  callback(readLocalRoom(roomId));
  const onStorage = (e: StorageEvent) => {
    if (e.key === `${LOCAL_PREFIX}${roomId}`) {
      callback(readLocalRoom(roomId));
    }
  };
  const onBroadcast = (e: MessageEvent<{ roomId?: string }>) => {
    if (e.data?.roomId === roomId) {
      callback(readLocalRoom(roomId));
    }
  };
  window.addEventListener('storage', onStorage);
  channel?.addEventListener('message', onBroadcast);

  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.removeEventListener('message', onBroadcast);
  };
}

export async function updateRoomLighting(roomId: string, lighting: LightingMode): Promise<void> {
  if (db) {
    await update(ref(db, `rooms/${roomId}`), { lighting });
    return;
  }
  const room = readLocalRoom(roomId);
  if (room) {
    room.lighting = lighting;
    writeLocalRoom(roomId, room);
  }
}

export async function updateContainerStyle(
  roomId: string,
  containerStyle: ContainerStyle
): Promise<void> {
  if (db) {
    await update(ref(db, `rooms/${roomId}/meta`), { containerStyle });
    return;
  }
  const room = readLocalRoom(roomId);
  if (room) {
    room.meta = { ...(room.meta ?? {}), containerStyle };
    writeLocalRoom(roomId, room);
  }
}

export async function upsertItem(roomId: string, item: PlacedItem): Promise<void> {
  if (db) {
    await set(ref(db, `rooms/${roomId}/items/${item.id}`), item);
    return;
  }
  const room = readLocalRoom(roomId);
  if (room) {
    room.items = room.items ?? {};
    room.items[item.id] = item;
    writeLocalRoom(roomId, room);
  }
}

export async function deleteItem(roomId: string, itemId: string): Promise<void> {
  if (db) {
    await remove(ref(db, `rooms/${roomId}/items/${itemId}`));
    return;
  }
  const room = readLocalRoom(roomId);
  if (room && room.items) {
    delete room.items[itemId];
    writeLocalRoom(roomId, room);
  }
}

export async function addFloatingNote(roomId: string, note: FloatingNote): Promise<void> {
  if (db) {
    await set(ref(db, `rooms/${roomId}/notes/${note.id}`), note);
    return;
  }
  const room = readLocalRoom(roomId);
  if (room) {
    room.notes = room.notes ?? {};
    room.notes[note.id] = note;
    writeLocalRoom(roomId, room);
  }
}

export async function deleteFloatingNote(roomId: string, noteId: string): Promise<void> {
  if (db) {
    await remove(ref(db, `rooms/${roomId}/notes/${noteId}`));
    return;
  }
  const room = readLocalRoom(roomId);
  if (room && room.notes) {
    delete room.notes[noteId];
    writeLocalRoom(roomId, room);
  }
}

export function registerPresence(roomId: string, user: PresenceUser): () => void {
  if (db) {
    const userRef = ref(db, `rooms/${roomId}/presence/${user.id}`);
    set(userRef, { ...user, lastSeen: Date.now() });
    onDisconnect(userRef).remove();

    const interval = window.setInterval(() => {
      update(userRef, { name: user.name, lastSeen: Date.now() });
    }, 20000);

    return () => {
      window.clearInterval(interval);
      remove(userRef).catch(() => {});
    };
  }

  const updateLocalPresence = () => {
    const room = readLocalRoom(roomId);
    if (room) {
      room.presence = room.presence ?? {};
      room.presence[user.id] = { ...(room.presence[user.id] ?? {}), ...user, lastSeen: Date.now() };
      writeLocalRoom(roomId, room);
    }
  };
  updateLocalPresence();
  const interval = window.setInterval(updateLocalPresence, 15000);

  return () => {
    window.clearInterval(interval);
    const room = readLocalRoom(roomId);
    if (room && room.presence) {
      delete room.presence[user.id];
      writeLocalRoom(roomId, room);
    }
  };
}

export async function updatePresenceCursor(
  roomId: string,
  userId: string,
  cursorX: number,
  cursorY: number
): Promise<void> {
  const payload = {
    cursorX: Number(cursorX.toFixed(3)),
    cursorY: Number(cursorY.toFixed(3)),
    cursorUpdatedAt: Date.now(),
  };

  if (db) {
    await update(ref(db, `rooms/${roomId}/presence/${userId}`), payload);
    return;
  }

  const room = readLocalRoom(roomId);
  if (room && room.presence && room.presence[userId]) {
    room.presence[userId] = { ...room.presence[userId], ...payload };
    writeLocalRoom(roomId, room);
  }
}

export async function sendGlassTap(roomId: string, tap: GlassTapEvent): Promise<void> {
  if (db) {
    const tapRef = ref(db, `rooms/${roomId}/taps/${tap.id}`);
    await set(tapRef, tap);
    // Auto-expire tap event after 4 seconds
    window.setTimeout(() => {
      remove(tapRef).catch(() => {});
    }, 4000);
    return;
  }

  const room = readLocalRoom(roomId);
  if (room) {
    room.taps = room.taps ?? {};
    room.taps[tap.id] = tap;
    writeLocalRoom(roomId, room);
    window.setTimeout(() => {
      const latest = readLocalRoom(roomId);
      if (latest?.taps?.[tap.id]) {
        delete latest.taps[tap.id];
        writeLocalRoom(roomId, latest);
      }
    }, 4000);
  }
}

export async function appendFieldLog(roomId: string, text: string): Promise<void> {
  const now = Date.now();
  const datePrefix = new Date(now).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
  const entry: FieldLogEntry = {
    id: `lg_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    text: `${datePrefix} • ${text}`,
    createdAt: now,
  };

  if (db) {
    const logsRef = ref(db, `rooms/${roomId}/logs`);
    await set(ref(db, `rooms/${roomId}/logs/${entry.id}`), entry);
    // Keep max 20 latest entries
    const snap = await get(logsRef);
    if (snap.exists()) {
      const all = Object.values(snap.val() as Record<string, FieldLogEntry>).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      if (all.length > 20) {
        const toRemove = all.slice(20);
        for (const old of toRemove) {
          remove(ref(db, `rooms/${roomId}/logs/${old.id}`)).catch(() => {});
        }
      }
    }
    return;
  }

  const room = readLocalRoom(roomId);
  if (room) {
    const logs = Object.values(room.logs ?? {});
    logs.push(entry);
    logs.sort((a, b) => b.createdAt - a.createdAt);
    const trimmed = logs.slice(0, 20);
    room.logs = Object.fromEntries(trimmed.map((l) => [l.id, l]));
    writeLocalRoom(roomId, room);
  }
}
