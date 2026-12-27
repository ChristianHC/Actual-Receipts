import {
  addDays,
  differenceInCalendarDays,
} from '@actual-app/core/shared/months';

import { getItemType, getProductKey } from './itemTypes';
import type { ItemType } from './itemTypes';
import type { PurchasedItem } from './receiptData';

export type ItemGroup = {
  id: string;
  type: ItemType;
  currency: string | null;
  total: number;
  items: PurchasedItem[];
};

export type PricePoint = {
  date: string;
  /** For one, or for a kilo of what is sold by weight */
  price: number;
  store: string;
};

export type StorePrice = {
  store: string;
  last: PricePoint;
  lowest: number;
};

export type RegularItem = {
  /** The variant that was bought last */
  item: PurchasedItem;
  /** Usual number of days between two purchases */
  interval: number;
  lastDate: string;
  nextDate: string;
  isDue: boolean;
  usualCount: number;
  lastPrice: number;
  /** Only set when the item was bought in several stores */
  cheapestStore: string | null;
};

const REGULAR_MIN_DAYS = 3;
const REGULAR_MAX_INTERVAL = 120;
const REGULAR_PERIOD_DAYS = 365;
const DUE_WITHIN_DAYS = 3;

const NEVER_REGULAR: ItemType[] = [
  'discounts',
  'bags-deposits',
  'home-garden',
  'clothing-toys',
  'transport',
];

/** The most expensive types first. Each currency gets its own groups */
export function groupItems(
  items: PurchasedItem[],
  chosenTypes: Record<string, string>,
): ItemGroup[] {
  const groups = new Map<string, ItemGroup>();
  for (const item of items) {
    const type = getItemType(item, chosenTypes);
    const id = `type|${type}|${item.currency ?? ''}`;
    let group = groups.get(id);
    if (!group) {
      group = { id, type, currency: item.currency, total: 0, items: [] };
      groups.set(id, group);
    }
    group.total += item.total;
    group.items.push(item);
  }
  return [...groups.values()].sort(
    (a, b) => Number(!!a.currency) - Number(!!b.currency) || b.total - a.total,
  );
}

/** Oldest first, and without returned items */
export function getPricePoints(item: PurchasedItem): PricePoint[] {
  return item.purchases
    .filter(({ amount, count }) => amount > 0 && count > 0)
    .map(({ date, store, amount, count }) => ({
      date,
      store,
      price: Math.round(amount / count),
    }))
    .reverse();
}

/** The store that was cheapest the last time first */
export function getStorePrices(points: PricePoint[]): StorePrice[] {
  const stores = new Map<string, StorePrice>();
  for (const point of points) {
    const lowest = stores.get(point.store)?.lowest ?? Infinity;
    stores.set(point.store, {
      store: point.store,
      last: point,
      lowest: Math.min(lowest, point.price),
    });
  }
  return [...stores.values()].sort((a, b) => a.last.price - b.last.price);
}

function getMedian(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * What is bought again and again, with what is needed first on top. Variants of
 * a product count together. What was not bought for much longer than usual is
 * taken to be given up.
 */
export function getRegularItems(
  items: PurchasedItem[],
  chosenTypes: Record<string, string>,
  today: string,
): RegularItem[] {
  const start = addDays(today, -REGULAR_PERIOD_DAYS);

  const products = new Map<string, PurchasedItem[]>();
  for (const item of items) {
    const key = `${getProductKey(item.name)}|${item.currency ?? ''}`;
    products.set(key, [...(products.get(key) ?? []), item]);
  }

  return [...products.values()]
    .flatMap((variants): RegularItem[] => {
      const [item] = [...variants].sort((a, b) =>
        b.purchases[0].date.localeCompare(a.purchases[0].date),
      );
      const purchases = variants
        .flatMap(variant => variant.purchases)
        .filter(
          ({ date, amount, count }) => date >= start && amount > 0 && count > 0,
        );
      const dates = [...new Set(purchases.map(({ date }) => date))].sort();
      if (dates.length < REGULAR_MIN_DAYS) {
        return [];
      }

      const interval = Math.max(
        1,
        Math.round(
          getMedian(
            dates
              .slice(1)
              .map((date, i) => differenceInCalendarDays(date, dates[i])),
          ),
        ),
      );
      const lastDate = dates[dates.length - 1];
      if (
        interval > REGULAR_MAX_INTERVAL ||
        differenceInCalendarDays(today, lastDate) >
          Math.max(30, interval * 3) ||
        NEVER_REGULAR.includes(getItemType(item, chosenTypes))
      ) {
        return [];
      }

      const nextDate = addDays(lastDate, interval);
      const points = getPricePoints(item);
      if (points.length === 0) {
        return [];
      }
      const stores = getStorePrices(points);
      const countPerDay = dates.map(day =>
        purchases
          .filter(({ date }) => date === day)
          .reduce((sum, { count }) => sum + count, 0),
      );
      return [
        {
          item,
          interval,
          lastDate,
          nextDate,
          isDue: nextDate <= addDays(today, DUE_WITHIN_DAYS),
          usualCount: Math.max(1, Math.round(getMedian(countPerDay))),
          lastPrice: points[points.length - 1].price,
          cheapestStore: stores.length > 1 ? stores[0].store : null,
        },
      ];
    })
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
}
