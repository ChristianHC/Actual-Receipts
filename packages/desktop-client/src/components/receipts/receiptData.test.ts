import type { NexiReceiptEntity } from '@actual-app/core/types/models';

import {
  filterByPeriod,
  getPurchasedItems,
  groupReceipts,
  normaliseCurrencies,
  searchItems,
  searchReceipts,
} from './receiptData';

function receipt(fields: Partial<NexiReceiptEntity>): NexiReceiptEntity {
  return {
    id: 'receipt',
    store: 'Netto',
    address: null,
    date: '2026-04-19',
    time: null,
    currency: null,
    total: 0,
    lines: [],
    transaction: null,
    ...fields,
  };
}

describe('getPurchasedItems', () => {
  it('adds up the same item across receipts and stores', () => {
    const items = getPurchasedItems([
      receipt({
        id: 'r1',
        lines: [
          { name: 'SKYR', count: 2, amount: 2450 },
          { name: 'BANANER', count: 0.5, amount: 900 },
        ],
      }),
      receipt({
        id: 'r2',
        store: 'Føtex',
        date: '2026-05-02',
        lines: [{ name: 'Skyr', count: 1, amount: 1300 }],
      }),
    ]);

    expect(items.map(({ name, count, total }) => [name, count, total])).toEqual(
      [
        ['SKYR', 3, 3750],
        ['BANANER', 0.5, 900],
      ],
    );
    expect(items[0].stores).toEqual(['Netto', 'Føtex']);
    expect(items[0].purchases.map(purchase => purchase.date)).toEqual([
      '2026-05-02',
      '2026-04-19',
    ]);
  });

  it('never adds up different currencies', () => {
    const lines = [{ name: 'Kaffe', count: 1, amount: 500 }];
    const items = getPurchasedItems([
      receipt({ id: 'r1', lines }),
      receipt({ id: 'r2', currency: 'EUR', lines }),
    ]);
    expect(items).toHaveLength(2);
  });
});

describe('groupReceipts', () => {
  const transaction = {
    id: 't1',
    date: '2026-04-19',
    accountId: 'checking',
    accountName: 'Checking',
    payeeName: null,
    categoryName: 'Food',
  };
  const receipts = [
    receipt({ id: 'r1', total: 100, date: '2026-05-02', transaction }),
    receipt({ id: 'r2', total: 900, store: 'Matas' }),
    receipt({ id: 'r3', total: 200, store: 'NETTO ' }),
    receipt({
      id: 'r4',
      total: 5000,
      currency: 'EUR',
      transaction: { ...transaction, categoryName: null },
    }),
  ];

  it.each([
    ['store', [['r2'], ['r1', 'r3'], ['r4']], [900, 300, 5000]],
    ['category', [['r2', 'r3'], ['r1'], ['r4']], [1100, 100, 5000]],
    ['month', [['r1'], ['r2', 'r3'], ['r4']], [100, 1100, 5000]],
  ] as const)('groups by %s and keeps currencies apart', (by, ids, totals) => {
    const groups = groupReceipts(receipts, by);
    expect(groups.map(group => group.receipts.map(({ id }) => id))).toEqual(
      ids,
    );
    expect(groups.map(({ total }) => total)).toEqual(totals);
  });

  it('tells no category apart from no transaction', () => {
    const uncategorised = { ...transaction, categoryName: null };
    expect(
      groupReceipts(
        [receipt({ transaction: uncategorised }), receipt({})],
        'category',
      ),
    ).toHaveLength(2);
  });
});

describe('normaliseCurrencies', () => {
  it('only keeps a currency that is not the usual one', () => {
    const receipts = normaliseCurrencies(
      ['DKK', null, 'DKK', 'EUR'].map(currency => receipt({ currency })),
    );
    expect(receipts.map(({ currency }) => currency)).toEqual([
      null,
      null,
      null,
      'EUR',
    ]);
  });
});

describe('filterByPeriod', () => {
  const receipts = ['2026-01-05', '2025-12-31', '2025-11-01', '2025-01-31'].map(
    date => receipt({ id: date, date }),
  );

  it.each([
    ['this-month', 1],
    ['last-month', 1],
    ['last-3-months', 3],
    ['last-12-months', 3],
    ['all', 4],
  ] as const)('filters %s across a new year', (period, count) => {
    expect(filterByPeriod(receipts, period, '2026-01-15')).toHaveLength(count);
  });
});

describe('searching', () => {
  const receipts = [
    receipt({
      id: 'r1',
      store: 'Føtex',
      lines: [{ name: 'RØDBEDER', count: 1, amount: 1000 }],
    }),
    receipt({ id: 'r2' }),
  ];

  it('finds receipts by store or item, ignoring case and accents', () => {
    expect(searchReceipts(receipts, 'fotex').map(({ id }) => id)).toEqual([
      'r1',
    ]);
    expect(searchReceipts(receipts, 'rødbede').map(({ id }) => id)).toEqual([
      'r1',
    ]);
    expect(searchReceipts(receipts, ' ')).toHaveLength(2);
  });

  it('finds items by name or store', () => {
    const items = getPurchasedItems(receipts);
    expect(searchItems(items, 'føtex')).toHaveLength(1);
    expect(searchItems(items, 'netto')).toHaveLength(0);
  });
});
