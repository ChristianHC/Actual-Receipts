import * as monthUtils from '@actual-app/core/shared/months';
import { getNormalisedString } from '@actual-app/core/shared/normalisation';
import type {
  NexiReceiptEntity,
  NexiReceiptLine,
} from '@actual-app/core/types/models';

export type ReceiptPeriod =
  | 'this-month'
  | 'last-month'
  | 'last-3-months'
  | 'last-12-months'
  | 'all';

export type ReceiptGrouping = 'none' | 'store' | 'category' | 'month';

export type ReceiptGroup = {
  id: string;
  currency: string | null;
  total: number;
  /** Never empty, and in the order they were given */
  receipts: NexiReceiptEntity[];
};

export type ItemPurchase = {
  receiptId: string;
  store: string;
  date: string;
  count: number;
  amount: number;
};

export type PurchasedItem = {
  id: string;
  name: string;
  currency: string | null;
  stores: string[];
  count: number;
  total: number;
  /** Newest first */
  purchases: ItemPurchase[];
};

function getPeriodRange(period: ReceiptPeriod, today: string) {
  const month = monthUtils.monthFromDate(today);
  switch (period) {
    case 'this-month':
      return { start: month, end: month };
    case 'last-month': {
      const lastMonth = monthUtils.prevMonth(month);
      return { start: lastMonth, end: lastMonth };
    }
    case 'last-3-months':
      return { start: monthUtils.subMonths(month, 2), end: month };
    case 'last-12-months':
      return { start: monthUtils.subMonths(month, 11), end: month };
    default:
      return null;
  }
}

export function filterByPeriod(
  receipts: NexiReceiptEntity[],
  period: ReceiptPeriod,
  today: string,
) {
  const range = getPeriodRange(period, today);
  return range
    ? receipts.filter(({ date }) => {
        const month = date.slice(0, 7);
        return month >= range.start && month <= range.end;
      })
    : receipts;
}

export function matches(
  search: string,
  ...values: Array<string | null | undefined>
) {
  return values.some(
    value => value && getNormalisedString(value).includes(search),
  );
}

/** The lines that contain the search, or none without one */
export function getMatchingLines(
  receipt: NexiReceiptEntity,
  search: string,
): NexiReceiptLine[] {
  const term = getNormalisedString(search.trim());
  return term ? receipt.lines.filter(line => matches(term, line.name)) : [];
}

export function searchReceipts(receipts: NexiReceiptEntity[], search: string) {
  const term = getNormalisedString(search.trim());
  return term
    ? receipts.filter(
        receipt =>
          matches(
            term,
            receipt.store,
            receipt.transaction?.payeeName,
            receipt.transaction?.categoryName,
          ) || receipt.lines.some(line => matches(term, line.name)),
      )
    : receipts;
}

export function searchItems(items: PurchasedItem[], search: string) {
  const term = getNormalisedString(search.trim());
  return term
    ? items.filter(item => matches(term, item.name, ...item.stores))
    : items;
}

function getGroupKey(
  { store, date, transaction }: NexiReceiptEntity,
  grouping: Exclude<ReceiptGrouping, 'none'>,
) {
  switch (grouping) {
    case 'store':
      return store.trim().replace(/\s+/g, ' ').toLowerCase();
    case 'category':
      // Without a transaction is not the same as without a category
      return transaction ? `category:${transaction.categoryName ?? ''}` : '';
    default:
      return date.slice(0, 7);
  }
}

/**
 * Months are sorted with the newest first, other groups with the most expensive
 * first. Currencies can't be added up, so each gets its own groups.
 */
export function groupReceipts(
  receipts: NexiReceiptEntity[],
  grouping: Exclude<ReceiptGrouping, 'none'>,
): ReceiptGroup[] {
  const groups = new Map<string, ReceiptGroup & { key: string }>();

  for (const receipt of receipts) {
    const key = getGroupKey(receipt, grouping);
    const id = `${grouping}|${key}|${receipt.currency ?? ''}`;
    let group = groups.get(id);
    if (!group) {
      group = { id, key, currency: receipt.currency, total: 0, receipts: [] };
      groups.set(id, group);
    }
    group.total += receipt.total;
    group.receipts.push(receipt);
  }

  return [...groups.values()].sort(
    (a, b) =>
      (grouping === 'month' ? b.key.localeCompare(a.key) : 0) ||
      Number(!!a.currency) - Number(!!b.currency) ||
      b.total - a.total,
  );
}

/** Adds up every purchase of the same item, with the most expensive first */
export function getPurchasedItems(
  receipts: NexiReceiptEntity[],
): PurchasedItem[] {
  const items = new Map<string, PurchasedItem>();

  for (const receipt of receipts) {
    for (const line of receipt.lines) {
      const name = line.name.replace(/\s+/g, ' ');
      const id = `${name.toLowerCase()}|${receipt.currency ?? ''}`;
      let item = items.get(id);
      if (!item) {
        item = {
          id,
          name,
          currency: receipt.currency,
          stores: [],
          count: 0,
          total: 0,
          purchases: [],
        };
        items.set(id, item);
      }
      if (receipt.store && !item.stores.includes(receipt.store)) {
        item.stores.push(receipt.store);
      }
      item.count += line.count;
      item.total += line.amount;
      item.purchases.push({
        receiptId: receipt.id,
        store: receipt.store,
        date: receipt.date,
        count: line.count,
        amount: line.amount,
      });
    }
  }

  for (const item of items.values()) {
    item.purchases.sort((a, b) => b.date.localeCompare(a.date));
  }
  return [...items.values()].sort((a, b) => b.total - a.total);
}

/**
 * Many receipts don't say which currency they are in. Those are taken to be in
 * the usual one, so that only receipts from abroad stand out.
 */
export function normaliseCurrencies(
  receipts: NexiReceiptEntity[],
): NexiReceiptEntity[] {
  const counts = new Map<string, number>();
  for (const { currency } of receipts) {
    if (currency) {
      counts.set(currency, (counts.get(currency) ?? 0) + 1);
    }
  }
  const [usual] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  return receipts.map(receipt =>
    receipt.currency === usual ? { ...receipt, currency: null } : receipt,
  );
}
