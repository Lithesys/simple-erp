export const QUERY_CACHE_SCHEMA_VERSION = 1;

export type QueryCacheDomain =
  | "customers"
  | "catalog"
  | "catalog_costs"
  | "orders"
  | "purchases";

export type IndexedQueryEnvelope<T = unknown> = {
  key: string;
  schemaVersion: number;
  backendId: string;
  userId: string;
  permissionRevision: string;
  domainVersions: Record<QueryCacheDomain, string>;
  dirtyGenerations: Partial<Record<QueryCacheDomain, string>>;
  data: T;
  sizeBytes: number;
  savedAt: number;
  accessedAt: number;
};

type DirtyRecord = { key: string; generation: string };

const DATABASE_NAME = "lan-duy-linh-shared-query-cache";
const DATABASE_VERSION = 1;
const ENTRIES_STORE = "entries";
const DIRTY_STORE = "dirty";
const MAX_ENTRIES = 300;
const MAX_SIZE_BYTES = 24 * 1024 * 1024;

let databasePromise: Promise<IDBDatabase | null> | null = null;

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase | null>((resolve, reject) => {
    let settled = false;
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ENTRIES_STORE))
        database.createObjectStore(ENTRIES_STORE, { keyPath: "key" });
      if (!database.objectStoreNames.contains(DIRTY_STORE))
        database.createObjectStore(DIRTY_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      settled = true;
      databasePromise = null;
      reject(request.error ?? new Error("IndexedDB could not be opened."));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      databasePromise = null;
      resolve(null);
    };
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });
  return databasePromise;
}

function dirtyKey(backendId: string, domain: QueryCacheDomain) {
  return `${backendId}\u0000${domain}`;
}

function unavailable<T>() {
  return Promise.resolve<T | null>(null);
}

export async function readIndexedQuery<T>(key: string) {
  try {
    const database = await openDatabase();
    if (!database) return null;
    return await new Promise<IndexedQueryEnvelope<T> | null>((resolve, reject) => {
      const transaction = database.transaction(ENTRIES_STORE, "readonly");
      const request = transaction.objectStore(ENTRIES_STORE).get(key);
      request.onsuccess = () =>
        resolve((request.result as IndexedQueryEnvelope<T> | undefined) ?? null);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    return unavailable<IndexedQueryEnvelope<T>>();
  }
}

export async function readQueryDirtyGenerations(
  backendId: string,
  domains: QueryCacheDomain[],
) {
  try {
    const database = await openDatabase();
    if (!database) return null;
    return await new Promise<Partial<Record<QueryCacheDomain, string>>>(
      (resolve, reject) => {
        const transaction = database.transaction(DIRTY_STORE, "readonly");
        const store = transaction.objectStore(DIRTY_STORE);
        const result: Partial<Record<QueryCacheDomain, string>> = {};
        let pending = domains.length;
        if (!pending) return resolve(result);
        for (const domain of domains) {
          const request = store.get(dirtyKey(backendId, domain));
          request.onsuccess = () => {
            const record = request.result as DirtyRecord | undefined;
            result[domain] = record?.generation ?? "0";
            pending -= 1;
            if (pending === 0) resolve(result);
          };
          request.onerror = () => reject(request.error);
        }
        transaction.onabort = () => reject(transaction.error);
      },
    );
  } catch {
    return null;
  }
}

export async function writeIndexedQuery<T>(
  envelope: IndexedQueryEnvelope<T>,
) {
  try {
    const database = await openDatabase();
    if (!database) return false;
    const stored = await writeIndexedQueryOnce(database, envelope);
    if (!stored) return false;
    await pruneQueryCache(database);
    return true;
  } catch (error) {
    if (!isQuotaError(error)) return false;
    const database = await openDatabase().catch(() => null);
    if (database) {
      try {
        await pruneQueryCache(database, true);
        return await writeIndexedQueryOnce(database, envelope);
      } catch {
        // Storage remains an optional optimization if quota or private mode blocks writes.
      }
    }
    return false;
  }
}

function writeIndexedQueryOnce<T>(
  database: IDBDatabase,
  envelope: IndexedQueryEnvelope<T>,
) {
  return new Promise<boolean>((resolve, reject) => {
    const transaction = database.transaction(
      [ENTRIES_STORE, DIRTY_STORE],
      "readwrite",
    );
    const entries = transaction.objectStore(ENTRIES_STORE);
    const dirty = transaction.objectStore(DIRTY_STORE);
    const domains = Object.keys(envelope.domainVersions) as QueryCacheDomain[];
    let pending = domains.length;
    let invalidated = false;
    const save = () => {
      if (invalidated) return;
      entries.put(envelope);
    };

    if (pending === 0) save();
    for (const domain of domains) {
      const request = dirty.get(dirtyKey(envelope.backendId, domain));
      request.onsuccess = () => {
        const current =
          (request.result as DirtyRecord | undefined)?.generation ?? "0";
        if (current !== envelope.dirtyGenerations[domain]) invalidated = true;
        pending -= 1;
        if (pending === 0) save();
      };
      request.onerror = () => reject(request.error);
    }
    transaction.oncomplete = () => resolve(!invalidated);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function pruneQueryCache(database: IDBDatabase, aggressive = false) {
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(ENTRIES_STORE, "readwrite");
    const store = transaction.objectStore(ENTRIES_STORE);
    const request = store.getAll();
    request.onsuccess = () => {
      const entries = (request.result as IndexedQueryEnvelope[]).sort(
        (left, right) => left.accessedAt - right.accessedAt,
      );
      let totalBytes = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
      let count = entries.length;
      const targetCount = aggressive ? Math.min(MAX_ENTRIES, Math.floor(count * 0.75)) : MAX_ENTRIES;
      const targetBytes = aggressive ? Math.min(MAX_SIZE_BYTES, Math.floor(totalBytes * 0.75)) : MAX_SIZE_BYTES;
      for (const entry of entries) {
        if (count <= targetCount && totalBytes <= targetBytes) break;
        store.delete(entry.key);
        count -= 1;
        totalBytes -= entry.sizeBytes;
      }
    };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function touchIndexedQuery(key: string, accessedAt: number) {
  try {
    const database = await openDatabase();
    if (!database) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(ENTRIES_STORE, "readwrite");
      const store = transaction.objectStore(ENTRIES_STORE);
      const request = store.get(key);
      request.onsuccess = () => {
        const envelope = request.result as IndexedQueryEnvelope | undefined;
        if (envelope) store.put({ ...envelope, accessedAt });
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    // The cache read already succeeded; an LRU timestamp is best effort.
  }
}

export async function markIndexedQueryDomainsDirty(
  backendId: string,
  domains: QueryCacheDomain[],
) {
  try {
    const database = await openDatabase();
    if (!database) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(DIRTY_STORE, "readwrite");
      const store = transaction.objectStore(DIRTY_STORE);
      for (const domain of new Set(domains)) {
        store.put({
          key: dirtyKey(backendId, domain),
          generation: createGeneration(),
        } satisfies DirtyRecord);
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    // A failed durable marker must not break reads. The revision comparison remains active.
  }
}

export async function clearIndexedQueryCache(options?: {
  backendId?: string;
  userId?: string;
}) {
  try {
    const database = await openDatabase();
    if (!database) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(
        [ENTRIES_STORE, DIRTY_STORE],
        "readwrite",
      );
      const entries = transaction.objectStore(ENTRIES_STORE);
      const dirty = transaction.objectStore(DIRTY_STORE);
      if (!options?.backendId && !options?.userId) {
        entries.clear();
        dirty.clear();
      } else {
        const request = entries.openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          const entry = cursor.value as IndexedQueryEnvelope;
          if (
            (!options.backendId || entry.backendId === options.backendId) &&
            (!options.userId || entry.userId === options.userId)
          )
            cursor.delete();
          cursor.continue();
        };
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    // Clearing browser storage must never prevent logout or database switching.
  }
}

export function stableQuerySerialization(value: unknown): string {
  return JSON.stringify(normalizeQueryValue(value));
}

function normalizeQueryValue(value: unknown): unknown {
  if (value === undefined) return ["undefined"];
  if (value === null) return ["null"];
  if (typeof value === "string") return ["string", value];
  if (typeof value === "boolean") return ["boolean", value];
  if (typeof value === "number")
    return [
      "number",
      Object.is(value, -0) ? "-0" : String(value),
    ];
  if (typeof value === "bigint") return ["bigint", String(value)];
  if (value instanceof Date) return ["date", value.toISOString()];
  if (Array.isArray(value)) return ["array", value.map(normalizeQueryValue)];
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    return [
      "object",
      Object.keys(object)
        .sort()
        .map((key) => [key, normalizeQueryValue(object[key])]),
    ];
  }
  return [typeof value];
}

function createGeneration() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto)
    return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isQuotaError(error: unknown) {
  const name =
    error && typeof error === "object" && "name" in error
      ? String(error.name)
      : "";
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED";
}
