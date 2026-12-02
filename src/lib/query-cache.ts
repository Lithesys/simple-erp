import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import {
  clearIndexedQueryCache,
  markIndexedQueryDomainsDirty,
  QUERY_CACHE_SCHEMA_VERSION,
  readIndexedQuery,
  readQueryDirtyGenerations,
  stableQuerySerialization,
  touchIndexedQuery,
  writeIndexedQuery,
  type IndexedQueryEnvelope,
  type QueryCacheDomain,
} from "@/lib/indexeddb-query-cache";

export const QUERY_STALE_TIME = 30_000;
const METADATA_POLL_INTERVAL_MS = 60_000;
const STORAGE_SYNC_CHANNEL = "lan-duy-linh-query-cache-v1";
const STORAGE_SYNC_EVENT = "query-cache-domain-changed";

type RevisionSnapshot = {
  access: string;
  customers?: string;
  catalog?: string;
  catalog_costs?: string;
  orders?: string;
  purchases?: string;
};

type RevisionState = {
  backendId: string;
  userId: string;
  snapshot: RevisionSnapshot;
  checkedAt: number;
  queryClient?: QueryClient;
  inFlight?: Promise<RevisionSnapshot | null>;
};

type CacheOptions = {
  domains?: QueryCacheDomain[];
  permissionScope?: unknown;
};

const revisionStates = new Map<string, RevisionState>();
const latestDomainRevision = new Map<QueryCacheDomain, string>();
const domainListeners = new Map<QueryCacheDomain, Set<() => void>>();
const providerStops = new WeakMap<QueryClient, () => void>();
const activeQueryClients = new Set<QueryClient>();
const queryClientBackendIds = new WeakMap<QueryClient, string>();
const invalidationBridgeClients = new WeakSet<QueryClient>();
const originalInvalidations = new WeakMap<
  QueryClient,
  QueryClient["invalidateQueries"]
>();
const queryClientEpochs = new WeakMap<QueryClient, number>();
const pendingDomainInvalidations = new Map<string, Promise<void>>();
let nextEpoch = 1;
let nextEventId = 1;
let broadcastChannel: BroadcastChannel | null = null;

const QUERY_ROOT_DOMAINS: Record<string, QueryCacheDomain[]> = {
  customers: ["customers"],
  "customer-suggestions": ["customers"],
  "pos-customer-directory": ["customers"],
  products: ["catalog"],
  "pos-products": ["catalog"],
  "purchase-products": ["catalog"],
  "active-price-lists": ["catalog"],
  "price-lists": ["catalog"],
  "product-detail-modal": ["catalog"],
  "product-prices": ["catalog"],
  "products-summary": ["catalog"],
  "combo-component-options": ["catalog"],
  "product-bundle-items": ["catalog"],
  "product-inventory-history": ["catalog"],
  "product-inventory-history-summary": ["catalog"],
  "product-sales-summary-v2": ["catalog", "orders"],
  "product-export": ["catalog", "orders"],
  orders: ["orders"],
  "orders-summary": ["orders"],
  "orders-summary-filtered": ["orders"],
  "order-detail": ["orders"],
  "order-items": ["orders"],
  "order-product-filter-options": ["catalog"],
  "purchase-orders": ["purchases"],
  "purchase-order-items": ["purchases"],
  "purchase-order-edit-items": ["purchases", "catalog"],
};

const DOMAIN_QUERY_PREFIXES: Record<QueryCacheDomain, QueryKey[]> = {
  customers: [["customers"], ["customer-suggestions"], ["pos-customer-directory"]],
  catalog: [
    ["products"],
    ["pos-products"],
    ["purchase-products"],
    ["active-price-lists"],
    ["price-lists"],
    ["product-detail-modal"],
    ["product-prices"],
    ["products-summary"],
    ["combo-component-options"],
    ["product-bundle-items"],
    ["product-inventory-history"],
    ["product-inventory-history-summary"],
    ["product-sales-summary-v2"],
    ["product-export"],
    ["order-product-filter-options"],
    ["purchase-order-edit-items"],
  ],
  catalog_costs: [
    ["products"],
    ["product-detail-modal"],
    ["products-summary"],
    ["product-export"],
  ],
  orders: [
    ["orders"],
    ["orders-summary"],
    ["orders-summary-filtered"],
    ["order-detail"],
    ["order-items"],
    ["product-sales-summary-v2"],
    ["product-export"],
  ],
  purchases: [
    ["purchase-orders"],
    ["purchase-order-items"],
    ["purchase-order-edit-items"],
  ],
};

function scopeKey(backendId: string, userId: string) {
  return `${backendId}\u0000${userId}`;
}

function inferDomains(key: QueryKey, options?: CacheOptions) {
  if (options?.domains?.length) return [...new Set(options.domains)];
  const root = typeof key[0] === "string" ? key[0] : "";
  const inferred = QUERY_ROOT_DOMAINS[root];
  if (!inferred) return null;
  return [...inferred];
}

async function backendIdentity() {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const url = (
    configuredUrl ||
    (process.env.NEXT_PUBLIC_DESKTOP_BUILD === "true"
      ? "http://127.0.0.1:43121"
      : "http://127.0.0.1:54321")
  ).replace(/\/$/, "");
  if (typeof window !== "undefined" && window.erpDesktop) {
    try {
      const state = await window.erpDesktop.getState();
      return `desktop:${url}:${state.databaseCacheIdentity || state.mode}`;
    } catch {
      return `desktop:${url}:unknown`;
    }
  }
  return `supabase:${url}`;
}

async function readRemoteRevisions(supabase: SupabaseClient) {
  try {
    const { data, error } = await supabase.rpc("get_query_domain_revisions");
    if (error || !data || typeof data !== "object") return null;
    const raw = data as Record<string, unknown>;
    const access = raw.access;
    if (access === undefined || access === null) return null;
    const snapshot: RevisionSnapshot = { access: String(access) };
    for (const domain of [
      "customers",
      "catalog",
      "catalog_costs",
      "orders",
      "purchases",
    ] as const) {
      if (raw[domain] !== undefined && raw[domain] !== null)
        snapshot[domain] = String(raw[domain]);
    }
    return snapshot;
  } catch {
    return null;
  }
}

function stateFromSnapshot(
  backendId: string,
  userId: string,
  snapshot: RevisionSnapshot,
  queryClient?: QueryClient,
) {
  const key = scopeKey(backendId, userId);
  const previous = revisionStates.get(key);
  const state: RevisionState = {
    backendId,
    userId,
    snapshot,
    checkedAt: Date.now(),
    queryClient: queryClient ?? previous?.queryClient,
  };
  revisionStates.set(key, state);
  return { state, previous };
}

function notifyDomain(domain: QueryCacheDomain, revision: string) {
  latestDomainRevision.set(domain, revision);
  for (const listener of domainListeners.get(domain) ?? []) listener();
  if (typeof window !== "undefined")
    window.dispatchEvent(
      new CustomEvent(STORAGE_SYNC_EVENT, { detail: { domain, revision } }),
    );
}

async function markDomainDirtyOnce(
  backendId: string,
  domain: QueryCacheDomain,
  revision: string,
  shouldBroadcast: boolean,
) {
  const key = `${backendId}\u0000${domain}`;
  const existing = pendingDomainInvalidations.get(key);
  if (existing) return existing;
  const pending = (async () => {
    await markIndexedQueryDomainsDirty(backendId, [domain]);
    notifyDomain(domain, revision);
    if (shouldBroadcast)
      postBroadcast({
        type: "domains-dirty",
        backendId,
        domains: [domain],
        revision,
      });
  })();
  pendingDomainInvalidations.set(key, pending);
  try {
    await pending;
  } finally {
    if (pendingDomainInvalidations.get(key) === pending)
      pendingDomainInvalidations.delete(key);
  }
}

function bumpQueryClientEpoch(queryClient: QueryClient) {
  const epoch = nextEpoch++;
  queryClientEpochs.set(queryClient, epoch);
  return epoch;
}

function currentQueryClientEpoch(queryClient: QueryClient) {
  return queryClientEpochs.get(queryClient) ?? 0;
}

function assertQueryClientEpoch(queryClient: QueryClient, epoch: number) {
  if (currentQueryClientEpoch(queryClient) !== epoch)
    throw new Error("Phiên đăng nhập hoặc cơ sở dữ liệu đã thay đổi. Hãy tải lại trang.");
}

function subscribeDomain(domain: QueryCacheDomain, listener: () => void) {
  let listeners = domainListeners.get(domain);
  if (!listeners) {
    listeners = new Set();
    domainListeners.set(domain, listeners);
  }
  listeners.add(listener);
  return () => listeners?.delete(listener);
}

function getDomainRevision(domain: QueryCacheDomain) {
  return latestDomainRevision.get(domain) ?? "";
}

export function useQueryDomainRevision(domain: QueryCacheDomain) {
  return useSyncExternalStore(
    (listener) => subscribeDomain(domain, listener),
    () => getDomainRevision(domain),
    () => "",
  );
}

function ensureBroadcastChannel() {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(STORAGE_SYNC_CHANNEL);
      broadcastChannel.onmessage = (event: MessageEvent) => {
        const message = event.data as {
          type?: string;
          backendId?: string;
          domains?: QueryCacheDomain[];
          revision?: string;
        };
        if (message.type === "database-switch") {
          void clearIndexedQueryCache();
          for (const queryClient of activeQueryClients) queryClient.clear();
          window.location.replace("/login");
          return;
        }
        if (message.type !== "domains-dirty" || !message.backendId) return;
        void invalidateDomainsForBackend(message.backendId, message.domains ?? []);
      };
    } catch {
      broadcastChannel = null;
    }
  }
}

function postBroadcast(message: Record<string, unknown>) {
  ensureBroadcastChannel();
  try {
    broadcastChannel?.postMessage(message);
  } catch {
    // Cross-tab signaling is optional; persistent revisions still protect cache reads.
  }
}

async function invalidateDomains(
  queryClient: QueryClient | undefined,
  backendId: string,
  domains: QueryCacheDomain[],
  revision?: string | Partial<Record<QueryCacheDomain, string>>,
  shouldBroadcast = true,
) {
  if (!domains.length) return;
  for (const domain of new Set(domains)) {
    const domainRevision =
      typeof revision === "object" ? revision[domain] : revision;
    await markDomainDirtyOnce(
      backendId,
      domain,
      `${domain}:${domainRevision ?? Date.now()}:${nextEventId++}`,
      shouldBroadcast,
    );
  }
  if (queryClient) {
    const originalInvalidate = originalInvalidations.get(queryClient);
    for (const domain of new Set(domains)) {
      for (const queryKey of DOMAIN_QUERY_PREFIXES[domain]) {
        if (originalInvalidate) await originalInvalidate({ queryKey });
        else await queryClient.invalidateQueries({ queryKey });
      }
    }
  }
}

async function invalidateDomainsForBackend(
  backendId: string,
  domains: QueryCacheDomain[],
) {
  const state = [...revisionStates.values()].find(
    (candidate) => candidate.backendId === backendId,
  );
  await invalidateDomains(state?.queryClient, backendId, domains, undefined, false);
}

function snapshotChangedDomains(
  previous: RevisionSnapshot | undefined,
  next: RevisionSnapshot,
) {
  if (!previous) return [];
  return (Object.keys(next) as (keyof RevisionSnapshot)[]).filter(
    (domain): domain is QueryCacheDomain =>
      domain !== "access" &&
      previous[domain] !== undefined &&
      previous[domain] !== next[domain],
  );
}

async function acceptRemoteSnapshot(
  backendId: string,
  userId: string,
  snapshot: RevisionSnapshot,
  queryClient?: QueryClient,
  expectedEpoch?: number,
) {
  if (
    queryClient &&
    expectedEpoch !== undefined &&
    currentQueryClientEpoch(queryClient) !== expectedEpoch
  )
    return;
  const { state, previous } = stateFromSnapshot(
    backendId,
    userId,
    snapshot,
    queryClient,
  );
  if (
    previous?.snapshot.access &&
    previous.snapshot.access !== snapshot.access
  ) {
    state.queryClient?.clear();
    await clearIndexedQueryCache({ backendId, userId });
    if (typeof window !== "undefined") window.location.reload();
    return;
  }
  const changed = snapshotChangedDomains(previous?.snapshot, snapshot);
  if (changed.length)
    await invalidateDomains(
      state.queryClient,
      backendId,
      changed,
      Object.fromEntries(changed.map((domain) => [domain, snapshot[domain]])),
    );
}

async function fetchCurrentSnapshot(
  supabase: SupabaseClient,
  backendId: string,
  userId: string,
  queryClient?: QueryClient,
  force = false,
  expectedEpoch?: number,
) {
  const key = scopeKey(backendId, userId);
  const current = revisionStates.get(key);
  if (
    !force &&
    current &&
    current.snapshot.access &&
    Date.now() - current.checkedAt < METADATA_POLL_INTERVAL_MS
  )
    return current.snapshot;
  if (current?.inFlight) return current.inFlight;

  const request = readRemoteRevisions(supabase)
    .then(async (snapshot) => {
      if (
        queryClient &&
        expectedEpoch !== undefined &&
        currentQueryClientEpoch(queryClient) !== expectedEpoch
      )
        return null;
      if (snapshot) {
        await acceptRemoteSnapshot(
          backendId,
          userId,
          snapshot,
          queryClient,
          expectedEpoch,
        );
        if (
          queryClient &&
          expectedEpoch !== undefined &&
          currentQueryClientEpoch(queryClient) !== expectedEpoch
        )
          return null;
        return revisionStates.get(key)?.snapshot ?? snapshot;
      }
      return null;
    })
    .finally(() => {
      const state = revisionStates.get(key);
      if (state?.inFlight === request) state.inFlight = undefined;
    });
  if (current) current.inFlight = request;
  else
    revisionStates.set(key, {
      backendId,
      userId,
      snapshot: { access: "" },
      checkedAt: 0,
      inFlight: request,
      queryClient,
    });
  return request;
}

function installPersistentInvalidationBridge(queryClient: QueryClient) {
  if (invalidationBridgeClients.has(queryClient)) return;
  invalidationBridgeClients.add(queryClient);
  const originalInvalidate = queryClient.invalidateQueries.bind(queryClient);
  originalInvalidations.set(queryClient, originalInvalidate);
  queryClient.invalidateQueries = (async (filters, options) => {
    const queryKey = (filters as { queryKey?: QueryKey } | undefined)?.queryKey;
    const backendId = queryClientBackendIds.get(queryClient);
    const domains = queryKey ? inferDomains(queryKey) : null;
    if (domains?.length && backendId) {
      for (const domain of domains)
        await markDomainDirtyOnce(
          backendId,
          domain,
          `${domain}:local:${Date.now()}:${nextEventId++}`,
          true,
        );
    }
    return originalInvalidate(filters, options);
  }) as typeof queryClient.invalidateQueries;
}

function versionsForDomains(
  snapshot: RevisionSnapshot,
  domains: QueryCacheDomain[],
) {
  const result: Partial<Record<QueryCacheDomain, string>> = {};
  for (const domain of domains) {
    const version = snapshot[domain];
    if (version === undefined) return null;
    result[domain] = version;
  }
  return result as Record<QueryCacheDomain, string>;
}

function versionsMatch(
  expected: Record<QueryCacheDomain, string>,
  actual: RevisionSnapshot,
) {
  return Object.entries(expected).every(
    ([domain, version]) => actual[domain as QueryCacheDomain] === version,
  );
}

function makeEnvelopeKey(identity: {
  schemaVersion: number;
  backendId: string;
  userId: string;
  permissionRevision: string;
  permissionScope: unknown;
  queryKey: QueryKey;
  domains: QueryCacheDomain[];
}) {
  return stableQuerySerialization(identity);
}

async function persistEnvelope<T>(
  envelopeKey: string,
  data: T,
  backendId: string,
  userId: string,
  permissionRevision: string,
  domains: QueryCacheDomain[],
  domainVersions: Record<QueryCacheDomain, string>,
  dirtyGenerations: Partial<Record<QueryCacheDomain, string>>,
) {
  try {
    const serializedData = JSON.stringify(data);
    if (serializedData === undefined) return;
    const envelope: IndexedQueryEnvelope<T> = {
      key: envelopeKey,
      schemaVersion: QUERY_CACHE_SCHEMA_VERSION,
      backendId,
      userId,
      permissionRevision,
      domainVersions,
      dirtyGenerations,
      data,
      sizeBytes: new Blob([serializedData]).size,
      savedAt: Date.now(),
      accessedAt: Date.now(),
    };
    await writeIndexedQuery(envelope);
  } catch {
    // Supabase results may not be serializable or browser storage may be unavailable.
  }
}

function isValidEnvelope<T>(
  envelope: IndexedQueryEnvelope<T> | null,
  expected: {
    key: string;
    backendId: string;
    userId: string;
    permissionRevision: string;
    domains: QueryCacheDomain[];
  },
): envelope is IndexedQueryEnvelope<T> {
  return Boolean(
    envelope &&
      envelope.key === expected.key &&
      envelope.schemaVersion === QUERY_CACHE_SCHEMA_VERSION &&
      envelope.backendId === expected.backendId &&
      envelope.userId === expected.userId &&
      envelope.permissionRevision === expected.permissionRevision &&
      Number.isFinite(envelope.savedAt) &&
      Number.isFinite(envelope.accessedAt) &&
      Number.isFinite(envelope.sizeBytes) &&
      envelope.sizeBytes >= 0 &&
      Object.prototype.hasOwnProperty.call(envelope, "data") &&
      envelope.domainVersions !== null &&
      typeof envelope.domainVersions === "object" &&
      expected.domains.every(
        (domain) => typeof envelope.domainVersions[domain] === "string",
      ) &&
      envelope.dirtyGenerations !== null &&
      typeof envelope.dirtyGenerations === "object",
  );
}

async function sessionStillMatches(supabase: SupabaseClient, userId: string) {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id === userId;
  } catch {
    return false;
  }
}

/**
 * Read an explicitly whitelisted domain query from IndexedDB after one shared
 * metadata check. QueryClient remains the in-memory cache and concurrent-fetch deduper.
 */
export async function fetchCachedQuery<T>(
  queryClient: QueryClient,
  supabase: SupabaseClient,
  key: QueryKey,
  queryFn: () => Promise<T>,
  options?: CacheOptions,
) {
  const baseQueryKey: QueryKey = [...key];
  const domains = inferDomains(key, options);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user.id;
  if (!domains || !userId) {
    return queryClient.fetchQuery({
      queryKey: [...baseQueryKey, userId ?? "anonymous"],
      queryFn,
      staleTime: QUERY_STALE_TIME,
    });
  }

  if (!queryClientEpochs.has(queryClient)) bumpQueryClientEpoch(queryClient);
  const requestEpoch = currentQueryClientEpoch(queryClient);
  const backendId = await backendIdentity();
  const snapshot = await fetchCurrentSnapshot(
    supabase,
    backendId,
    userId,
    queryClient,
    false,
    requestEpoch,
  );
  assertQueryClientEpoch(queryClient, requestEpoch);
  if (!(await sessionStillMatches(supabase, userId)))
    throw new Error("Phiên đăng nhập đã thay đổi. Hãy tải lại trang.");
  const domainVersions = snapshot ? versionsForDomains(snapshot, domains) : null;
  const permissionRevision = snapshot?.access ?? "unknown";
  const envelopeKey = makeEnvelopeKey({
    schemaVersion: QUERY_CACHE_SCHEMA_VERSION,
    backendId,
    userId,
    permissionRevision,
    permissionScope: options?.permissionScope ?? null,
    queryKey: key,
    domains,
  });
  const dirtyGenerations = domainVersions
    ? await readQueryDirtyGenerations(backendId, domains)
    : null;

  if (domainVersions && dirtyGenerations) {
    const envelope = await readIndexedQuery<T>(envelopeKey);
    if (
      isValidEnvelope(envelope, {
        key: envelopeKey,
        backendId,
        userId,
        permissionRevision,
        domains,
      }) &&
      versionsMatch(envelope.domainVersions, snapshot!) &&
      domains.every(
        (domain) =>
          envelope.dirtyGenerations[domain] === dirtyGenerations[domain],
      )
    ) {
      assertQueryClientEpoch(queryClient, requestEpoch);
      queryClient.setQueryData(
        [
          ...baseQueryKey,
          backendId,
          userId,
          permissionRevision,
          options?.permissionScope ?? null,
          domains,
          domainVersions,
          dirtyGenerations,
        ],
        envelope.data,
      );
      void touchIndexedQuery(envelopeKey, Date.now());
      return envelope.data;
    }
  }

  const initialPermissionRevision = snapshot?.access;
  const scopedQueryKey: QueryKey = [
    ...key,
    backendId,
    userId,
    permissionRevision,
    options?.permissionScope ?? null,
    domains,
    domainVersions ?? "metadata-unavailable",
    dirtyGenerations ?? "dirty-state-unavailable",
  ];
  const queryResult = await queryClient.fetchQuery({
    queryKey: scopedQueryKey,
    staleTime: domainVersions && dirtyGenerations ? Infinity : 0,
    queryFn: async () => {
      let captured = await fetchCurrentSnapshot(
        supabase,
        backendId,
        userId,
        queryClient,
        true,
        requestEpoch,
      );
      assertQueryClientEpoch(queryClient, requestEpoch);
      if (!captured) return queryFn();
      let capturedVersions = versionsForDomains(captured, domains);
      if (!capturedVersions) return queryFn();
      const capturedDirty = await readQueryDirtyGenerations(backendId, domains);
      let data = await queryFn();

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const after = await readRemoteRevisions(supabase);
        if (!after) return data;
        assertQueryClientEpoch(queryClient, requestEpoch);
        await acceptRemoteSnapshot(backendId, userId, after, queryClient, requestEpoch);
        if (after.access !== captured.access) throw new Error("Phiên quyền đã thay đổi. Hãy tải lại trang.");
        const afterVersions = versionsForDomains(after, domains);
        if (afterVersions && versionsMatch(capturedVersions, after)) {
          const currentState = revisionStates.get(scopeKey(backendId, userId));
          if (
            currentState?.snapshot.access === initialPermissionRevision &&
            currentQueryClientEpoch(queryClient) === requestEpoch &&
            (await sessionStillMatches(supabase, userId))
          ) {
            await persistEnvelope(
              envelopeKey,
              data,
              backendId,
              userId,
              after.access,
              domains,
              afterVersions,
              capturedDirty ?? {},
            );
          }
          assertQueryClientEpoch(queryClient, requestEpoch);
          return data;
        }
        if (attempt === 0 && afterVersions) {
          captured = after;
          capturedVersions = afterVersions;
          data = await queryFn();
        } else {
          await markIndexedQueryDomainsDirty(backendId, domains);
        }
      }
      assertQueryClientEpoch(queryClient, requestEpoch);
      return data;
    },
  });
  return queryResult;
}

/** Marks the relevant persistent domain dirty before invalidating React Query. */
export async function invalidateQuery(queryClient: QueryClient, key: QueryKey) {
  await queryClient.invalidateQueries({ queryKey: key });
}

export async function clearAllIndexedQueryCache() {
  await clearIndexedQueryCache();
}

export function announceDesktopDatabaseSwitch() {
  postBroadcast({ type: "database-switch" });
}

/** Starts the shared revision observer and cross-tab invalidation bridge. */
export function startQueryRevisionSync(
  queryClient: QueryClient,
  supabase: SupabaseClient,
) {
  providerStops.get(queryClient)?.();
  ensureBroadcastChannel();
  if (!queryClientEpochs.has(queryClient)) bumpQueryClientEpoch(queryClient);
  installPersistentInvalidationBridge(queryClient);
  activeQueryClients.add(queryClient);
  const cleanupTasks: (() => void)[] = [];
  let currentScope = "";
  let currentBackendId = "";
  let currentUserId = "";
  let realtimeChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let active = true;
  let refreshTimeout: ReturnType<typeof setTimeout> | null = null;

  const stopRealtime = () => {
    if (realtimeChannel) void supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  };
  const startRealtime = () => {
    if (
      realtimeChannel ||
      !currentUserId ||
      process.env.NEXT_PUBLIC_DESKTOP_BUILD === "true"
    )
      return;
    try {
      realtimeChannel = supabase
        .channel(`query-cache-revisions-${currentUserId}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "query_domain_revisions",
          },
          (payload) => {
            const row = payload.new as { domain?: string; revision?: string | number };
            if (row.domain) scheduleRefresh(true);
          },
        )
        .subscribe();
    } catch {
      realtimeChannel = null;
    }
  };
  const refresh = async (force = false) => {
    if (!active) return;
    const {
      data: { session },
    } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    const userId = session?.user.id ?? "";
    const backendId = await backendIdentity();
    const nextScope = userId ? scopeKey(backendId, userId) : "";
    if (currentScope && nextScope !== currentScope) {
      bumpQueryClientEpoch(queryClient);
      const previousUserId = currentUserId;
      const previousBackendId = currentBackendId;
      queryClient.clear();
      if (previousUserId)
        await clearIndexedQueryCache({ backendId: previousBackendId, userId: previousUserId });
    }
    currentScope = nextScope;
    currentBackendId = backendId;
    queryClientBackendIds.set(queryClient, backendId);
    currentUserId = userId;
    if (!userId) {
      stopRealtime();
      return;
    }
    await fetchCurrentSnapshot(supabase, backendId, userId, queryClient, force);
    startRealtime();
  };
  const scheduleRefresh = (force = false) => {
    if (refreshTimeout) clearTimeout(refreshTimeout);
    refreshTimeout = setTimeout(() => {
      refreshTimeout = null;
      void refresh(force);
    }, 400);
  };
  const authListener = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || !session) {
      bumpQueryClientEpoch(queryClient);
      const previousUserId = currentUserId;
      const previousBackendId = currentBackendId;
      currentUserId = "";
      currentScope = "";
      stopRealtime();
      queryClient.clear();
      if (previousUserId)
        void clearIndexedQueryCache({ backendId: previousBackendId, userId: previousUserId });
      return;
    }
    scheduleRefresh(event === "USER_UPDATED" || event === "SIGNED_IN");
  });
  cleanupTasks.push(() => authListener.data.subscription.unsubscribe());
  cleanupTasks.push(() => {
    if (timer) clearInterval(timer);
    if (refreshTimeout) clearTimeout(refreshTimeout);
    stopRealtime();
  });
  const browserRefresh = () => scheduleRefresh(true);
  if (typeof window !== "undefined") {
    window.addEventListener("focus", browserRefresh);
    window.addEventListener("online", browserRefresh);
    document.addEventListener("visibilitychange", browserRefresh);
    cleanupTasks.push(() => {
      window.removeEventListener("focus", browserRefresh);
      window.removeEventListener("online", browserRefresh);
      document.removeEventListener("visibilitychange", browserRefresh);
    });
  }
  timer = setInterval(() => {
    if (typeof document === "undefined" || document.visibilityState !== "hidden")
      scheduleRefresh(false);
  }, METADATA_POLL_INTERVAL_MS);
  void refresh(true);

  const stop = () => {
    active = false;
    for (const cleanup of cleanupTasks) cleanup();
    activeQueryClients.delete(queryClient);
    queryClientBackendIds.delete(queryClient);
    providerStops.delete(queryClient);
  };
  providerStops.set(queryClient, stop);
  activeQueryClients.add(queryClient);
  return stop;
}
