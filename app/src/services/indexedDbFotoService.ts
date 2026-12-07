export const IDB_FOTO_PREFIX = 'idb://fotos/';

const DB_NAME = 'sereno_offline_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'fotos';

interface FotoRecord {
  id: string;
  dataUrl: string;
  bytes: number;
  creadoEn: string;
}

const memoryStore = new Map<string, FotoRecord>();

function tieneIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function abrirBase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir IndexedDB'));
  });
}

function extraerId(ref: string): string {
  return ref.slice(IDB_FOTO_PREFIX.length);
}

/**
 * Almacena un dataUrl de foto en IndexedDB (con respaldo en memoria si IDB no está disponible)
 * y retorna una referencia liviana (`idb://fotos/<id>`) para guardar en localStorage sin agotarlo.
 */
export async function guardarFotoEnIndexedDb(
  dataUrl: string,
  prefijo = 'foto',
): Promise<string> {
  if (dataUrl.startsWith(IDB_FOTO_PREFIX)) return dataUrl;

  const id = `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: FotoRecord = {
    id,
    dataUrl,
    bytes: Math.round((dataUrl.length * 3) / 4),
    creadoEn: new Date().toISOString(),
  };

  memoryStore.set(id, record);

  if (tieneIndexedDb()) {
    try {
      const db = await abrirBase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Mantiene respaldo en memoryStore si el entorno restringe IDB
    }
  }

  return `${IDB_FOTO_PREFIX}${id}`;
}

/**
 * Resuelve una referencia `idb://fotos/<id>` devolviendo el `dataUrl` real.
 * Si recibe una URL normal (`data:...` o `https:...`), la retorna sin cambios.
 */
export async function obtenerFotoDeIndexedDb(
  refOrUrl: string | undefined,
): Promise<string | undefined> {
  if (!refOrUrl) return undefined;
  if (!refOrUrl.startsWith(IDB_FOTO_PREFIX)) return refOrUrl;

  const id = extraerId(refOrUrl);
  const enMemoria = memoryStore.get(id);
  if (enMemoria) return enMemoria.dataUrl;

  if (tieneIndexedDb()) {
    try {
      const db = await abrirBase();
      const record = await new Promise<FotoRecord | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve(req.result as FotoRecord | undefined);
        req.onerror = () => reject(req.error);
      });
      if (record) {
        memoryStore.set(id, record);
        return record.dataUrl;
      }
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export async function contarFotosEnIndexedDb(): Promise<{
  cantidad: number;
  bytesTotales: number;
}> {
  if (tieneIndexedDb()) {
    try {
      const db = await abrirBase();
      const all = await new Promise<FotoRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as FotoRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      return {
        cantidad: all.length,
        bytesTotales: all.reduce((acc, item) => acc + (item.bytes || 0), 0),
      };
    } catch {
      // fallback a memoryStore
    }
  }

  const vals = Array.from(memoryStore.values());
  return {
    cantidad: vals.length,
    bytesTotales: vals.reduce((acc, item) => acc + item.bytes, 0),
  };
}

export function limpiarFotosIndexedDbParaTests(): void {
  memoryStore.clear();
}
