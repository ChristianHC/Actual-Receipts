import { send } from '@actual-app/core/platform/client/connection';
import type {
  NexiAnnotations,
  NexiReceiptEntity,
  NexiStatus,
} from '@actual-app/core/types/models';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

const SYNC_POLL_INTERVAL_MS = 1500;
const RECEIPTS_PER_REFRESH = 100;
const ANNOTATIONS_STALE_MS = 60_000;

/** Carries the reason given by the server, see `getNexiErrorMessage` */
export class NexiRequestError extends Error {}

export function unwrapNexiResult<T>(
  result: { data: T; error?: never } | { data?: never; error: string },
): T {
  if (result.error !== undefined) {
    throw new NexiRequestError(result.error);
  }
  return result.data;
}

export const nexiQueries = {
  all: () => ['nexi'],
  status: () =>
    queryOptions<NexiStatus>({
      queryKey: [...nexiQueries.all(), 'status'],
      queryFn: async () => unwrapNexiResult(await send('nexi-status')),
      retry: false,
      refetchInterval: query =>
        query.state.data?.sync.isSyncing ? SYNC_POLL_INTERVAL_MS : false,
    }),
  /**
   * The status is part of the key, so the list refreshes when a sync finishes
   * and every now and then during the long first one.
   */
  receipts: (status: NexiStatus | undefined) => {
    const version = [
      status?.identifier,
      status?.sync.isSyncing
        ? Math.floor(status.receiptCount / RECEIPTS_PER_REFRESH)
        : `${status?.receiptCount}-${status?.lastSyncedAt}`,
    ].join('|');
    return queryOptions<NexiReceiptEntity[]>({
      queryKey: [...nexiQueries.all(), 'receipts', version],
      queryFn: async () =>
        unwrapNexiResult(await send('nexi-receipts-get', { version })),
      enabled: !!status && status.receiptCount > 0,
      // ReceiptsProvider invalidates it when transactions change
      staleTime: Infinity,
      placeholderData: keepPreviousData,
      retry: false,
    });
  },
  /** The content of an uploaded file, as base64 */
  attachment: (receiptId: string) =>
    queryOptions<string>({
      queryKey: [...nexiQueries.all(), 'attachment', receiptId],
      queryFn: async () =>
        unwrapNexiResult(await send('nexi-attachment-get', { receiptId }))
          .content,
      staleTime: Infinity,
      retry: false,
    }),
  annotations: (status: NexiStatus | undefined) =>
    queryOptions<NexiAnnotations>({
      queryKey: [...nexiQueries.all(), 'annotations', status?.identifier],
      queryFn: async () => unwrapNexiResult(await send('nexi-annotations-get')),
      enabled: !!status && status.receiptCount > 0,
      staleTime: ANNOTATIONS_STALE_MS,
      retry: false,
    }),
};
