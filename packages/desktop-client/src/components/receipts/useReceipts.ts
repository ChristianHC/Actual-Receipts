import { useMemo } from 'react';

import type {
  NexiReceiptEntity,
  NexiWarranty,
} from '@actual-app/core/types/models';
import { useQuery } from '@tanstack/react-query';

import { nexiQueries } from '#nexi';

import { normaliseCurrencies } from './receiptData';

const NO_RECEIPTS: NexiReceiptEntity[] = [];
const NO_ITEM_TYPES: Record<string, string> = {};
const NO_WARRANTIES: NexiWarranty[] = [];

/** Every receipt with its transaction, and what the user added to them */
export function useReceipts({ enabled = true }: { enabled?: boolean } = {}) {
  const { data: status } = useQuery({ ...nexiQueries.status(), enabled });
  const receiptsQuery = useQuery(nexiQueries.receipts(status));
  const annotationsQuery = useQuery(nexiQueries.annotations(status));

  // The query holds on to the previous receipts, also after disconnecting
  const data = status?.receiptCount ? receiptsQuery.data : undefined;
  const receipts = useMemo(
    () => (data ? normaliseCurrencies(data) : NO_RECEIPTS),
    [data],
  );

  return {
    receipts,
    itemTypes: annotationsQuery.data?.itemTypes ?? NO_ITEM_TYPES,
    warranties: annotationsQuery.data?.warranties ?? NO_WARRANTIES,
    isLoading: receiptsQuery.isLoading,
    error: receiptsQuery.error ?? annotationsQuery.error,
  };
}
