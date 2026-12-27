import type { NexiReceiptEntity } from '@actual-app/core/types/models';

import {
  getPricePoints,
  getRegularItems,
  getStorePrices,
  groupItems,
} from './itemInsights';
import { getPurchasedItems } from './receiptData';
import {
  getExpiringPurchases,
  getSuggestedPurchases,
  getTrackedPurchases,
} from './warranties';

const TODAY = '2026-06-30';

function receipt(
  date: string,
  store: string,
  ...lines: Array<[name: string, amount: number, count?: number]>
): NexiReceiptEntity {
  return {
    id: `${store}-${date}`,
    store,
    address: null,
    date,
    time: null,
    currency: null,
    total: lines.reduce((sum, [, amount]) => sum + amount, 0),
    lines: lines.map(([name, amount, count = 1]) => ({ name, amount, count })),
    transaction: null,
  };
}

describe('groupItems', () => {
  it('adds up items by type and uses the types chosen by hand', () => {
    const items = getPurchasedItems([
      receipt(TODAY, 'Netto', ['SKYR', 2000], ['BANANER', 1000], ['X', 5000]),
    ]);
    const getTotals = (types: Record<string, string>) =>
      groupItems(items, types).map(({ type, total }) => [type, total]);

    expect(getTotals({})).toEqual([
      ['other', 5000],
      ['dairy-eggs', 2000],
      ['fruit-vegetables', 1000],
    ]);
    expect(getTotals({ x: 'fruit-vegetables' })).toEqual([
      ['fruit-vegetables', 6000],
      ['dairy-eggs', 2000],
    ]);
  });
});

describe('prices', () => {
  const [item] = getPurchasedItems([
    receipt('2026-03-01', 'Netto', ['SKYR', 2400]),
    receipt('2026-02-15', 'Netto', ['SKYR', -2000]),
    receipt('2026-02-01', 'Føtex', ['SKYR', 4400, 2]),
    receipt('2026-01-01', 'Netto', ['SKYR', 2000]),
  ]);
  const points = getPricePoints(item);

  it('lists the price of one, oldest first and without returns', () => {
    expect(points.map(({ price }) => price)).toEqual([2000, 2200, 2400]);
  });

  it('puts the store that was cheapest last time first', () => {
    expect(
      getStorePrices(points).map(({ store, last, lowest }) => [
        store,
        last.price,
        lowest,
      ]),
    ).toEqual([
      ['Føtex', 2200, 2200],
      ['Netto', 2400, 2000],
    ]);
  });
});

describe('getRegularItems', () => {
  function getRegular(...receipts: NexiReceiptEntity[]) {
    return getRegularItems(getPurchasedItems(receipts), {}, TODAY);
  }

  it('finds how often a product is bought, across its variants', () => {
    const [milk, ...others] = getRegular(
      receipt('2026-06-22', 'Netto', ['LETMÆLK 1L', 2600, 2]),
      receipt('2026-06-15', 'Føtex', ['ØKO LETMÆLK', 1500]),
      receipt('2026-06-08', 'Netto', ['LETMÆLK 1L', 2400, 2]),
      receipt('2026-06-01', 'Netto', ['LETMÆLK 1L', 2400, 2], ['LAKS', 9000]),
    );
    expect(others).toHaveLength(0);
    expect(milk).toMatchObject({
      item: { name: 'LETMÆLK 1L' },
      interval: 7,
      nextDate: '2026-06-29',
      isDue: true,
      usualCount: 2,
      lastPrice: 1300,
      cheapestStore: null,
    });
  });

  it('is not due when it was just bought', () => {
    const [butter] = getRegular(
      receipt('2026-06-28', 'Netto', ['SMØR', 2000]),
      receipt('2026-06-08', 'Netto', ['SMØR', 2000]),
      receipt('2026-05-19', 'Netto', ['SMØR', 2000]),
    );
    expect(butter).toMatchObject({ interval: 20, isDue: false });
  });

  it('leaves out bags, discounts and what is no longer bought', () => {
    const dates = ['2026-01-01', '2026-01-08', '2026-01-15'];
    expect(
      getRegular(
        ...dates.map(date => receipt(date, 'Netto', ['BLEER', 9900])),
        ...['2026-06-10', '2026-06-17', '2026-06-24'].map(date =>
          receipt(date, 'Føtex', ['BÆREPOSE', 400], ['Rabat', -500]),
        ),
      ),
    ).toEqual([]);
  });
});

describe('warranties', () => {
  const receipts = [
    receipt('2024-07-15', 'BAUHAUS', ['BOREMASKINE', 129900]),
    receipt('2025-01-10', 'BAUHAUS', ['SØM', 2000], ['SAV', 80000]),
    receipt('2024-01-10', 'BAUHAUS', ['STIGE', 80000]),
    receipt('2025-01-10', 'Netto', ['CHAMPAGNE', 80000]),
  ];
  const drill = {
    receiptId: 'BAUHAUS-2024-07-15',
    line: 0,
    years: 2,
    isReminderDismissed: false,
  };

  it('knows when a warranty expires and reminds once', () => {
    const tracked = getTrackedPurchases(receipts, [drill], TODAY);
    expect(tracked).toMatchObject([{ expiresOn: '2026-07-15', daysLeft: 15 }]);
    expect(getExpiringPurchases(tracked)).toHaveLength(1);

    for (const warranty of [
      { ...drill, isReminderDismissed: true },
      { ...drill, years: 1 },
      { ...drill, years: 5 },
    ]) {
      expect(
        getExpiringPurchases(getTrackedPurchases(receipts, [warranty], TODAY)),
      ).toHaveLength(0);
    }
  });

  it('skips a warranty of a receipt that is gone', () => {
    expect(getTrackedPurchases([], [drill], TODAY)).toEqual([]);
  });

  it('suggests larger purchases that could still be covered', () => {
    expect(
      getSuggestedPurchases(receipts, [drill], TODAY).map(
        ({ line }) => line.name,
      ),
    ).toEqual(['SAV']);
  });
});
