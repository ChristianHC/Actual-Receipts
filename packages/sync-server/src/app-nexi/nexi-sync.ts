import { createSession, NexiError } from './nexi-api';
import type { NexiErrorReason } from './nexi-api';
import { parseReceipt } from './nexi-receipt';
import {
  getConnection,
  getReceiptIds,
  saveReceipt,
  setLastSyncedAt,
  updateTokens,
} from './nexi-store';

const CONCURRENT_DOWNLOADS = 4;

export type NexiSyncState = {
  isSyncing: boolean;
  /** Receipts downloaded so far, out of `total` new ones */
  done: number;
  total: number;
  /** Receipts Nexi listed but that couldn't be read */
  skipped: number;
  error: NexiErrorReason | null;
};

const IDLE: NexiSyncState = {
  isSyncing: false,
  done: 0,
  total: 0,
  skipped: 0,
  error: null,
};

type SyncJob = { state: NexiSyncState; isCancelled: boolean };

const jobs = new Map<string, SyncJob>();

export function getSyncState(fileId: string): NexiSyncState {
  return jobs.get(fileId)?.state ?? IDLE;
}

export function cancelSync(fileId: string) {
  const job = jobs.get(fileId);
  if (job) {
    job.isCancelled = true;
    jobs.delete(fileId);
  }
}

/**
 * Downloads new receipts in the background: the first run fetches years of
 * receipts one by one, far longer than a request should stay open. Every
 * receipt is stored as it arrives, so an interrupted sync simply continues.
 */
export function startSync(fileId: string): Promise<void> {
  if (jobs.get(fileId)?.state.isSyncing) {
    return Promise.resolve();
  }
  const job: SyncJob = {
    state: { ...IDLE, isSyncing: true },
    isCancelled: false,
  };
  jobs.set(fileId, job);

  return runSync(fileId, job)
    .catch(error => {
      const reason =
        error instanceof NexiError ? error.reason : 'nexi-unexpected-response';
      if (reason === 'nexi-session-expired' && !job.isCancelled) {
        updateTokens(fileId, null, null);
      }
      job.state.error = reason;
      console.log(`Nexi sync failed: ${reason}`);
    })
    .finally(() => {
      job.state.isSyncing = false;
    });
}

async function runSync(fileId: string, job: SyncJob) {
  const connection = getConnection(fileId);
  if (!connection?.accessToken) {
    throw new NexiError('nexi-session-expired');
  }

  const get = createSession(
    {
      accessToken: connection.accessToken,
      refreshToken: connection.refreshToken,
    },
    tokens => {
      if (!job.isCancelled) {
        updateTokens(fileId, tokens.accessToken, tokens.refreshToken);
      }
    },
  );

  const known = getReceiptIds(fileId);
  const missing = (await listReceiptIds(get, job)).filter(id => !known.has(id));
  job.state.total = missing.length;

  async function downloadNext(): Promise<void> {
    for (
      let id = missing.shift();
      id !== undefined && !job.isCancelled;
      id = missing.shift()
    ) {
      const receipt = parseReceipt(
        await get(`/api/receipts/${encodeURIComponent(id)}`),
      );
      if (job.isCancelled) {
        return;
      }
      if (receipt) {
        saveReceipt(fileId, receipt);
      } else {
        job.state.skipped++;
      }
      job.state.done++;
    }
  }

  // Let every download settle before reporting back, so none of them is still
  // writing (or renewing tokens) after the sync says it is finished.
  const results = await Promise.allSettled(
    Array.from({ length: CONCURRENT_DOWNLOADS }, () =>
      downloadNext().catch(error => {
        missing.length = 0;
        throw error;
      }),
    ),
  );
  const failure = results.find(result => result.status === 'rejected');
  if (failure) {
    throw failure.reason;
  }

  if (!job.isCancelled) {
    setLastSyncedAt(fileId, Date.now());
  }
}

async function listReceiptIds(
  get: ReturnType<typeof createSession>,
  job: SyncJob,
): Promise<string[]> {
  const ids = new Set<string>();
  let offset = 0;

  while (!job.isCancelled) {
    const page = await get(`/api/receipts?offset=${offset}`);
    if (!Array.isArray(page.receipts)) {
      throw new NexiError('nexi-unexpected-response');
    }

    const sizeBefore = ids.size;
    for (const { receiptId } of page.receipts) {
      if (typeof receiptId === 'string') {
        ids.add(receiptId);
      }
    }
    offset += page.receipts.length;

    // A page without anything new also ends it, should `offset` ever be ignored
    const hasMore = typeof page.total === 'number' && offset < page.total;
    if (!hasMore || ids.size === sizeBefore) {
      break;
    }
  }
  return [...ids];
}
