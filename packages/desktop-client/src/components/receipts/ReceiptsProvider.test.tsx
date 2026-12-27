import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { NexiReceiptEntity } from '@actual-app/core/types/models';
import { act, render, screen, waitFor } from '@testing-library/react';

import {
  createTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { ReceiptsProvider, useTransactionReceipt } from './ReceiptsProvider';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('#hooks/useSyncServerStatus', () => ({
  useSyncServerStatus: () => 'online',
}));

const date = monthUtils.subDays(monthUtils.currentDay(), 355);
const receipt: NexiReceiptEntity = {
  id: 'r1',
  store: 'BAUHAUS',
  address: null,
  date,
  time: null,
  currency: null,
  total: 129900,
  lines: [{ name: 'BOREMASKINE', count: 1, amount: 129900 }],
  transaction: {
    id: 't1',
    date,
    accountId: 'checking',
    accountName: 'Checking',
    payeeName: null,
    categoryName: null,
  },
};
const warranty = {
  receiptId: 'r1',
  line: 0,
  years: 1,
  isReminderDismissed: false,
};

function Transaction({ id }: { id: string }) {
  return <p>{useTransactionReceipt(id)?.store ?? `No receipt for ${id}`}</p>;
}

describe('ReceiptsProvider', () => {
  it('links receipts to transactions and reminds of a warranty once', async () => {
    const setWarranty = vi.fn(async () => ({
      data: {
        itemTypes: {},
        warranties: [{ ...warranty, isReminderDismissed: true }],
      },
    }));
    initServer({
      'nexi-status': async () => ({
        data: {
          isConnected: true,
          identifier: 'me',
          lastSyncedAt: 1,
          receiptCount: 1,
          sync: {
            isSyncing: false,
            done: 0,
            total: 0,
            skipped: 0,
            error: null,
          },
        },
      }),
      'nexi-receipts-get': async () => ({ data: [receipt] }),
      'nexi-annotations-get': async () => ({
        data: { itemTypes: {}, warranties: [warranty] },
      }),
      'nexi-warranty-set': setWarranty,
    });
    const store = createTestAppStore();

    render(
      <TestProviders store={store} queryClient={createTestQueryClient()}>
        <MemoryRouter>
          <ReceiptsProvider>
            <Transaction id="t1" />
            <Transaction id="t2" />
          </ReceiptsProvider>
        </MemoryRouter>
      </TestProviders>,
    );

    expect(await screen.findByText('BAUHAUS')).toBeInTheDocument();
    expect(screen.getByText('No receipt for t2')).toBeInTheDocument();

    const getReminders = () => store.getState().notifications.notifications;
    await waitFor(() => expect(getReminders()).toHaveLength(1));
    expect(getReminders()[0].message).toContain('BOREMASKINE from BAUHAUS');

    act(() => getReminders()[0].onClose?.());
    await waitFor(() =>
      expect(setWarranty).toHaveBeenCalledWith({
        ...warranty,
        isReminderDismissed: true,
      }),
    );
  });
});
