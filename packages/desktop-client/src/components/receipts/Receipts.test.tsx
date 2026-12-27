import { MemoryRouter } from 'react-router';

import { initServer } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { Handlers } from '@actual-app/core/types/handlers';
import type {
  NexiAnnotations,
  NexiReceiptEntity,
  NexiStatus,
  NexiWarranty,
} from '@actual-app/core/types/models';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Modals } from '#components/Modals';
import {
  createTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { Receipts } from './Receipts';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

type NexiStatusResult = Awaited<ReturnType<Handlers['nexi-status']>>;
type NexiVerifyResult = Awaited<ReturnType<Handlers['nexi-verify-otp']>>;

const today = monthUtils.currentDay();

const receipts: NexiReceiptEntity[] = [
  {
    id: 'r1',
    store: 'Netto',
    address: null,
    date: today,
    time: '12:30',
    currency: null,
    total: 2250,
    lines: [
      { name: 'SKYR', count: 2, amount: 2450 },
      { name: 'Rabat', count: 1, amount: -200 },
    ],
    transaction: {
      id: 't1',
      date: today,
      accountId: 'checking',
      accountName: 'Checking',
      payeeName: 'Netto Duevej',
      categoryName: 'Food',
    },
  },
  {
    id: 'r2',
    store: 'Matas',
    address: null,
    date: today,
    time: null,
    currency: 'DKK',
    total: 9900,
    lines: [{ name: 'Shampoo', count: 1, amount: 9900 }],
    transaction: null,
  },
];

const notConnected: NexiStatus = {
  isConnected: false,
  identifier: null,
  lastSyncedAt: null,
  receiptCount: 0,
  sync: { isSyncing: false, done: 0, total: 0, skipped: 0, error: null },
};

const connected: NexiStatus = {
  ...notConnected,
  isConnected: true,
  identifier: '+4512345678',
  lastSyncedAt: Date.now(),
  receiptCount: receipts.length,
};

const annotations: NexiAnnotations = { itemTypes: {}, warranties: [] };

function renderReceipts(
  initialStatus: NexiStatus | { error: string },
  handlers: Parameters<typeof initServer>[0] = {},
) {
  initServer({
    'nexi-status': async () =>
      'error' in initialStatus ? initialStatus : { data: initialStatus },
    'nexi-receipts-get': async () => ({ data: receipts }),
    'nexi-annotations-get': async () => ({ data: annotations }),
    ...handlers,
  });

  render(
    <TestProviders
      store={createTestAppStore()}
      queryClient={createTestQueryClient()}
    >
      <MemoryRouter>
        <Receipts />
        <Modals />
      </MemoryRouter>
    </TestProviders>,
  );
}

describe('Receipts', () => {
  it('logs in with a code and then shows the receipts', async () => {
    let status = notConnected;
    const login = vi.fn(async (_args: { identifier: string }) => ({
      data: { step: 'otp' as const },
    }));
    renderReceipts(notConnected, {
      'nexi-status': async () => ({ data: status }),
      'nexi-login': login,
      'nexi-verify-otp': async ({ code }): Promise<NexiVerifyResult> => {
        if (code !== '123456') {
          return { error: 'nexi-invalid-code' };
        }
        status = connected;
        return { data: {} };
      },
    });

    await userEvent.type(
      await screen.findByLabelText('Phone number or email'),
      '+4512345678{Enter}',
    );
    expect(login).toHaveBeenCalledWith({ identifier: '+4512345678' });

    const code = await screen.findByLabelText('Code from Nexi');
    expect(code).toHaveValue('');
    await userEvent.type(code, '000000{Enter}');
    expect(
      await screen.findByText('The code is wrong or has expired.'),
    ).toBeInTheDocument();

    await userEvent.clear(code);
    await userEvent.type(code, '123456{Enter}');
    expect(await screen.findByText('Matas')).toBeInTheDocument();
  });

  it('shows the matched transaction and opens the lines of a receipt', async () => {
    renderReceipts(connected);

    expect(
      await screen.findByRole('link', { name: 'Netto Duevej · Checking' }),
    ).toHaveAttribute('href', '/accounts/checking');
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('No matching transaction')).toBeInTheDocument();
    expect(screen.queryByText('SKYR')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Expand Netto/ }));
    expect(screen.getByText('SKYR')).toBeInTheDocument();
    expect(screen.getByText('Rabat')).toBeInTheDocument();
    expect(screen.getByText('-2.00')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Netto'));
    expect(screen.queryByText('SKYR')).not.toBeInTheDocument();
  });

  it('uploads a file with the details from its name', async () => {
    const upload = vi.fn(async () => ({ data: { id: 'upload-1' } }));
    renderReceipts(connected, { 'nexi-receipt-upload': upload });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Upload receipts' }),
    );
    await userEvent.upload(await screen.findByLabelText('Receipt files'), [
      new File(['%PDF-'], '2026-12-24 Zalando 494,00.pdf'),
      new File(['%PDF-'], 'scan.pdf'),
    ]);
    const button = screen.getByRole('button', { name: 'Upload' });
    expect(button).toBeDisabled();

    await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1]);
    await userEvent.click(button);
    await waitFor(() =>
      expect(upload).toHaveBeenCalledExactlyOnceWith({
        store: 'Zalando',
        date: '2026-12-24',
        total: 49400,
        fileName: '2026-12-24 Zalando 494,00.pdf',
        content: btoa('%PDF-'),
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText('Receipt files')).not.toBeInTheDocument(),
    );
  });

  it('opens the file of an uploaded receipt', async () => {
    renderReceipts(connected, {
      'nexi-receipts-get': async () => ({
        data: [
          {
            ...receipts[1],
            id: 'upload-1',
            lines: [],
            attachment: { name: 'order.pdf', type: 'application/pdf' },
          },
        ],
      }),
      'nexi-attachment-get': async () => ({ data: { content: btoa('%PDF-') } }),
    });

    await userEvent.click(await screen.findByText('Matas'));
    const button = await screen.findByRole('button', { name: 'Open file' });
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('opens the receipts that contain the searched item', async () => {
    renderReceipts(connected);
    await screen.findByText('Netto');

    await userEvent.type(
      screen.getByPlaceholderText('Search stores and items…'),
      'skyr',
    );

    expect(screen.getByText('SKYR')).toBeInTheDocument();
    expect(screen.queryByText('Rabat')).not.toBeInTheDocument();
    expect(screen.queryByText('Matas')).not.toBeInTheDocument();
  });

  it('groups the receipts and opens the groups when searching', async () => {
    renderReceipts(connected);
    await screen.findByText('Netto');

    await userEvent.click(screen.getByRole('button', { name: /grouping/i }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Group by category' }),
    );

    const food = screen.getByRole('button', { name: 'Expand Food' });
    expect(screen.queryByText('Netto')).not.toBeInTheDocument();
    await userEvent.click(food);
    expect(screen.getByText('Netto')).toBeInTheDocument();
    expect(screen.queryByText('Matas')).not.toBeInTheDocument();

    await userEvent.type(
      screen.getByPlaceholderText('Search stores and items…'),
      'shampoo',
    );
    expect(screen.getByText('Matas')).toBeInTheDocument();
    expect(screen.getByText('Shampoo')).toBeInTheDocument();
    expect(screen.queryByText('Netto')).not.toBeInTheDocument();
  });

  it('lists the items that were bought', async () => {
    renderReceipts(connected);
    await screen.findByText('Netto');

    await userEvent.click(screen.getByRole('button', { name: 'Items' }));

    expect(screen.getByText('Shampoo')).toBeInTheDocument();
    // The price of one and the total of both
    expect(screen.getByText('12.25')).toBeInTheDocument();
    expect(screen.getByText('24.50')).toBeInTheDocument();
  });

  it('groups items by type and saves a type chosen by hand', async () => {
    const setItemType = vi.fn(
      async ({ item, type }: { item: string; type: string | null }) => ({
        data: { ...annotations, itemTypes: { [item]: type ?? '' } },
      }),
    );
    renderReceipts(connected, { 'nexi-item-type-set': setItemType });
    await screen.findByText('Netto');

    await userEvent.click(screen.getByRole('button', { name: 'Items' }));
    await userEvent.click(screen.getByRole('button', { name: /grouping/i }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Group by type' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Expand Dairy and eggs' }),
    );
    await userEvent.click(screen.getByText('SKYR'));

    await userEvent.click(
      await screen.findByRole('button', { name: 'Dairy and eggs (automatic)' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Baby' }));
    expect(setItemType).toHaveBeenCalledWith({ item: 'skyr', type: 'baby' });
    expect(await screen.findByRole('button', { name: 'Baby' })).toBeVisible();
  });

  it('keeps track of the warranty of a larger purchase', async () => {
    const [netto, matas] = receipts;
    const dryer = { name: 'HÅRTØRRER', count: 1, amount: 60000 };
    const setWarranty = vi.fn(
      async (
        warranty: Omit<NexiWarranty, 'years'> & { years: number | null },
      ) => ({
        data: {
          ...annotations,
          warranties: [{ ...warranty, years: warranty.years ?? 0 }],
        },
      }),
    );
    renderReceipts(connected, {
      'nexi-receipts-get': async () => ({
        data: [netto, { ...matas, lines: [...matas.lines, dryer] }],
      }),
      'nexi-warranty-set': setWarranty,
    });
    await screen.findByText('Netto');

    await userEvent.click(screen.getByRole('button', { name: 'Warranties' }));
    await userEvent.click(
      await screen.findByRole('button', { name: /Expand Larger purchases/ }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Add HÅRTØRRER to warranties' }),
    );

    expect(setWarranty).toHaveBeenCalledWith({
      receiptId: 'r2',
      line: 1,
      years: 2,
      isReminderDismissed: false,
    });
    expect(
      await screen.findByRole('button', { name: '2 years' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Larger purchases/)).not.toBeInTheDocument();
  });

  it('keeps receipts visible and asks to log in again when expired', async () => {
    renderReceipts({ ...connected, isConnected: false });

    expect(
      await screen.findByText(
        'Your Nexi login has expired. Please log in again.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Netto')).toBeInTheDocument();
    expect(screen.getByLabelText('Phone number or email')).toHaveValue(
      '+4512345678',
    );
    expect(
      screen.queryByRole('button', { name: 'Sync now' }),
    ).not.toBeInTheDocument();
  });

  it('explains why receipts are not available', async () => {
    renderReceipts({ error: 'no-cloud-file' });

    expect(
      await screen.findByText(/This budget is not on the server yet/),
    ).toBeInTheDocument();
  });

  it('can try again after the server was unreachable', async () => {
    let isReachable = false;
    renderReceipts(connected, {
      'nexi-status': async (): Promise<NexiStatusResult> =>
        isReachable ? { data: connected } : { error: 'network-failure' },
    });

    const retry = await screen.findByRole('button', { name: 'Try again' });
    isReachable = true;
    await userEvent.click(retry);

    expect(await screen.findByText('Netto')).toBeInTheDocument();
  });
});
