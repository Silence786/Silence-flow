import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { EffectPreset, MediaAsset, Project } from '../types/editor';

export interface StoredMediaRecord extends MediaAsset {
  blob: Blob;
  proxyBlob?: Blob;
}

export interface StoredFontRecord {
  id: string;
  family: string;
  fileName: string;
  buffer: ArrayBuffer;
  createdAt: number;
}

interface SilenceFlowDB extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { 'by-updated': number };
  };
  media: {
    key: string;
    value: StoredMediaRecord;
  };
  fonts: {
    key: string;
    value: StoredFontRecord;
  };
  userPresets: {
    key: string;
    value: EffectPreset;
  };
}

let dbPromise: Promise<IDBPDatabase<SilenceFlowDB>> | null = null;

function getDb(): Promise<IDBPDatabase<SilenceFlowDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SilenceFlowDB>('silenceflow-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('media')) {
          db.createObjectStore('media', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('fonts')) {
          db.createObjectStore('fonts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('userPresets')) {
          db.createObjectStore('userPresets', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function listProjects(): Promise<Project[]> {
  const db = await getDb();
  const all = await db.getAll('projects');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProjectById(id: string): Promise<Project | undefined> {
  const db = await getDb();
  return db.get('projects', id);
}

export async function saveProjectToDb(project: Project): Promise<void> {
  const db = await getDb();
  await db.put('projects', { ...project, updatedAt: Date.now() });
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
}

export async function saveMediaRecord(record: StoredMediaRecord): Promise<void> {
  const db = await getDb();
  await db.put('media', record);
}

export async function listMediaRecords(): Promise<StoredMediaRecord[]> {
  const db = await getDb();
  const list = await db.getAll('media');
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getMediaRecord(id: string): Promise<StoredMediaRecord | undefined> {
  const db = await getDb();
  return db.get('media', id);
}

export async function deleteMediaRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('media', id);
}

export async function saveFontRecord(record: StoredFontRecord): Promise<void> {
  const db = await getDb();
  await db.put('fonts', record);
}

export async function listFontRecords(): Promise<StoredFontRecord[]> {
  const db = await getDb();
  return db.getAll('fonts');
}

export async function deleteFontRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('fonts', id);
}

export async function saveUserPreset(preset: EffectPreset): Promise<void> {
  const db = await getDb();
  await db.put('userPresets', preset);
}

export async function listUserPresets(): Promise<EffectPreset[]> {
  const db = await getDb();
  return db.getAll('userPresets');
}

export async function clearMediaProxyCache(): Promise<number> {
  const db = await getDb();
  const items = await db.getAll('media');
  let cleared = 0;
  for (const item of items) {
    if (item.proxyBlob) {
      await db.put('media', { ...item, proxyBlob: undefined, proxyReady: false });
      cleared++;
    }
  }
  return cleared;
}
