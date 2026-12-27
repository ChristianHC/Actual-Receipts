import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
} from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { listen } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { NexiReceiptEntity } from '@actual-app/core/types/models';
import type { ServerEvents } from '@actual-app/core/types/server-events';
import { useQueryClient } from '@tanstack/react-query';

import { useNavigate } from '#hooks/useNavigate';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import { nexiQueries, useNexiWarrantyMutation } from '#nexi';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { useReceipts } from './useReceipts';
import { getExpiringPurchases, getTrackedPurchases } from './warranties';

const REMATCH_DELAY_MS = 2000;
const REMATCH_TABLES = [
  'transactions',
  'accounts',
  'payees',
  'payee_mapping',
  'categories',
  'category_mapping',
];

const TransactionReceiptsContext = createContext<
  ReadonlyMap<string, NexiReceiptEntity>
>(new Map());

/** The receipt that belongs to a transaction, if there is one */
export function useTransactionReceipt(
  transactionId: string | undefined,
): NexiReceiptEntity | undefined {
  const receipts = useContext(TransactionReceiptsContext);
  return transactionId ? receipts.get(transactionId) : undefined;
}

/** Makes receipts available to transactions and reminds of warranties */
export function ReceiptsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const isUsingServer = useSyncServerStatus() !== 'no-server';
  const { receipts, warranties } = useReceipts({ enabled: isUsingServer });
  const { mutate: saveWarranty } = useNexiWarrantyMutation();
  useRematchReceipts();

  const receiptsByTransaction = new Map(
    receipts.flatMap(receipt =>
      receipt.transaction ? [[receipt.transaction.id, receipt] as const] : [],
    ),
  );

  const remind = useEffectEvent(() => {
    const expiring = getExpiringPurchases(
      getTrackedPurchases(receipts, warranties, monthUtils.currentDay()),
    );
    if (expiring.length === 0) {
      return;
    }
    dispatch(
      addNotification({
        notification: {
          id: 'nexi-warranty-reminder',
          type: 'message',
          sticky: true,
          title: t('A warranty expires soon'),
          message: [
            t('Check that everything still works:'),
            ...expiring.map(({ line, receipt, daysLeft }) =>
              t('{{item}} from {{store}}, days left: {{daysLeft}}', {
                item: line.name,
                store: receipt.store,
                daysLeft,
              }),
            ),
          ].join('\n\n'),
          button: {
            title: t('Show warranties'),
            action: () => void navigate('/receipts?view=warranties'),
          },
          onClose: () => {
            for (const { warranty } of expiring) {
              if (warranty) {
                saveWarranty({ ...warranty, isReminderDismissed: true });
              }
            }
          },
        },
      }),
    );
  });
  useEffect(() => remind(), [receipts, warranties]);

  return (
    <TransactionReceiptsContext.Provider value={receiptsByTransaction}>
      {children}
    </TransactionReceiptsContext.Provider>
  );
}

/** Finds the transactions of the receipts again when transactions change */
function useRematchReceipts() {
  const queryClient = useQueryClient();
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  const onSyncEvent = useEffectEvent((event: ServerEvents['sync-event']) => {
    if (
      (event.type === 'applied' || event.type === 'success') &&
      event.tables.some(table => REMATCH_TABLES.includes(table))
    ) {
      clearTimeout(timeout.current);
      timeout.current = setTimeout(() => {
        void queryClient.invalidateQueries({
          queryKey: [...nexiQueries.all(), 'receipts'],
        });
      }, REMATCH_DELAY_MS);
    }
  });

  useEffect(() => {
    const unlisten = listen('sync-event', onSyncEvent);
    return () => {
      unlisten();
      clearTimeout(timeout.current);
    };
  }, []);
}
