import { createBrowserClient } from "./api.js";
/** Storage key used to persist this device's stable browser control identifier. */
export const BROWSER_DEVICE_STORAGE_KEY = "opensecond.browserDevice";
/**
 * Creates a memoized async resolver returning this device's persisted browser identifier,
 * generating and persisting a new UUID on first access when absent.
 */
export function createBrowserDeviceIdResolver(storage, generateUuid, key = BROWSER_DEVICE_STORAGE_KEY) {
    let known = null;
    return () => {
        if (known === null) {
            const pending = storage
                .getItem(key)
                .then(async (held) => {
                if (held)
                    return held;
                const id = generateUuid();
                await storage.setItem(key, id);
                return id;
            })
                .catch((error) => {
                if (known === pending) {
                    known = null;
                }
                throw error;
            });
            known = pending;
        }
        return known;
    };
}
const FALLBACK_ERROR_MESSAGE = "Failed to load Browser session";
/** Creates a per-device deduplicating, generation-guarded store for remote Browser sessions. */
export function createBrowserSessionStore(getHttp) {
    const snapshots = new Map();
    const idleSnapshots = new Map();
    const lastClients = new Map();
    const inFlight = new Map();
    const deviceGenerations = new Map();
    let storeGeneration = 0;
    const listeners = new Set();
    const emit = () => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    const getIdleSnapshot = (device) => {
        const cached = idleSnapshots.get(device);
        if (cached)
            return cached;
        const created = Object.freeze({
            device,
            session: null,
            loading: false,
            error: null,
        });
        idleSnapshots.set(device, created);
        return created;
    };
    const getSnapshot = (device) => snapshots.get(device) ?? getIdleSnapshot(device);
    const nextDeviceGen = (device) => {
        const next = (deviceGenerations.get(device) ?? 0) + 1;
        deviceGenerations.set(device, next);
        return next;
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
    const shouldFetch = (device, http) => {
        const current = getSnapshot(device);
        return lastClients.get(device) !== http || (!current.session && !current.loading && !current.error);
    };
    const reset = () => {
        storeGeneration += 1;
        snapshots.clear();
        idleSnapshots.clear();
        lastClients.clear();
        inFlight.clear();
        deviceGenerations.clear();
        emit();
    };
    const setSession = (device, session) => {
        nextDeviceGen(device);
        inFlight.delete(device);
        const current = snapshots.get(device);
        if (session === null) {
            if (!current || (current.session === null && !current.loading && current.error === null)) {
                return;
            }
            snapshots.set(device, getIdleSnapshot(device));
            emit();
            return;
        }
        if (current && Object.is(current.session, session) && !current.loading && current.error === null) {
            return;
        }
        snapshots.set(device, {
            device,
            session,
            loading: false,
            error: null,
        });
        emit();
    };
    const refresh = (device, httpOverride, signal) => {
        const http = httpOverride ?? getHttp?.();
        if (!http) {
            return Promise.resolve(getSnapshot(device).session);
        }
        if (lastClients.get(device) !== http) {
            nextDeviceGen(device);
            lastClients.set(device, http);
            inFlight.delete(device);
        }
        const active = inFlight.get(device);
        if (active) {
            return active;
        }
        const requestStoreGen = storeGeneration;
        const requestDeviceGen = nextDeviceGen(device);
        const previous = getSnapshot(device);
        snapshots.set(device, { ...previous, loading: true, error: null });
        emit();
        let request;
        try {
            request = createBrowserClient(http).session(device, signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
        }
        const pending = request
            .then((session) => {
            if (requestStoreGen !== storeGeneration || deviceGenerations.get(device) !== requestDeviceGen) {
                return null;
            }
            inFlight.delete(device);
            snapshots.set(device, { device, session, loading: false, error: null });
            emit();
            return session;
        })
            .catch((err) => {
            if (requestStoreGen !== storeGeneration || deviceGenerations.get(device) !== requestDeviceGen) {
                return null;
            }
            inFlight.delete(device);
            const current = getSnapshot(device);
            snapshots.set(device, {
                ...current,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_ERROR_MESSAGE,
            });
            emit();
            return null;
        });
        inFlight.set(device, pending);
        return pending;
    };
    const getLoadedDevices = () => {
        const devices = [];
        for (const [device, snap] of snapshots) {
            if (snap.session !== null) {
                devices.push(device);
            }
        }
        return devices;
    };
    const refreshAllLoaded = async (httpOverride, signal) => {
        const devices = getLoadedDevices();
        await Promise.all(devices.map((device) => refresh(device, httpOverride, signal)));
    };
    return {
        subscribe,
        getSnapshot,
        shouldFetch,
        refresh,
        refreshAllLoaded,
        getLoadedDevices,
        setSession,
        reset,
    };
}
