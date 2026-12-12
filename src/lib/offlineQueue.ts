import type { OfflineIncidentPayload, QueuedIncidentItem } from '../types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const QUEUE_KEY = 'goldenhour_offline_queue_v1';
const SYNCED_KEY = 'goldenhour_offline_synced_ids_v1';

export class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function getDefaultStorage(): StorageLike {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return new MemoryStorage();
}

export class OfflineIncidentQueue {
  private storage: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? getDefaultStorage();
  }

  private readQueue(): QueuedIncidentItem[] {
    const raw = this.storage.getItem(QUEUE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeQueue(items: QueuedIncidentItem[]): void {
    this.storage.setItem(QUEUE_KEY, JSON.stringify(items));
  }

  private readSyncedIds(): Set<string> {
    const raw = this.storage.getItem(SYNCED_KEY);
    if (!raw) return new Set();
    try {
      const parsed = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  private writeSyncedIds(ids: Set<string>): void {
    this.storage.setItem(SYNCED_KEY, JSON.stringify([...ids]));
  }

  getPending(): QueuedIncidentItem[] {
    return this.readQueue();
  }

  isSynced(clientOfflineId: string): boolean {
    return this.readSyncedIds().has(clientOfflineId);
  }

  /**
   * Idempotently enqueues an offline incident using `clientOfflineId`.
   * Rejects duplicates if already pending or already synced.
   */
  enqueue(payload: OfflineIncidentPayload): {
    enqueued: boolean;
    reason?: 'DUPLICATE_PENDING' | 'ALREADY_SYNCED';
  } {
    const synced = this.readSyncedIds();
    if (synced.has(payload.clientOfflineId)) {
      return { enqueued: false, reason: 'ALREADY_SYNCED' };
    }

    const queue = this.readQueue();
    if (queue.some((item) => item.payload.clientOfflineId === payload.clientOfflineId)) {
      return { enqueued: false, reason: 'DUPLICATE_PENDING' };
    }

    queue.push({ payload, attempts: 0, lastError: null });
    this.writeQueue(queue);
    return { enqueued: true };
  }

  /**
   * Flushes queued incidents via the supplied async sender.
   * Successful items are recorded in `syncedIds` and removed; failed items stay queued.
   */
  async flush(
    sender: (payload: OfflineIncidentPayload) => Promise<void>
  ): Promise<{ syncedCount: number; failedCount: number; remainingCount: number }> {
    const queue = this.readQueue();
    const synced = this.readSyncedIds();
    const remaining: QueuedIncidentItem[] = [];
    let syncedCount = 0;
    let failedCount = 0;

    for (const item of queue) {
      if (synced.has(item.payload.clientOfflineId)) {
        continue;
      }

      try {
        await sender(item.payload);
        synced.add(item.payload.clientOfflineId);
        syncedCount += 1;
      } catch (err) {
        failedCount += 1;
        remaining.push({
          payload: item.payload,
          attempts: item.attempts + 1,
          lastError: err instanceof Error ? err.message : String(err),
        });
      }
    }

    this.writeSyncedIds(synced);
    this.writeQueue(remaining);

    return {
      syncedCount,
      failedCount,
      remainingCount: remaining.length,
    };
  }

  clearAll(): void {
    this.storage.removeItem(QUEUE_KEY);
    this.storage.removeItem(SYNCED_KEY);
  }
}
