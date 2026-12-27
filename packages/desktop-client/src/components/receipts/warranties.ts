import {
  addDays,
  differenceInCalendarDays,
  format,
  parseDate,
} from '@actual-app/core/shared/months';
import { getNormalisedString } from '@actual-app/core/shared/normalisation';
import type {
  NexiReceiptEntity,
  NexiReceiptLine,
  NexiWarranty,
} from '@actual-app/core/types/models';
import { addYears } from 'date-fns';

import { guessItemType } from './itemTypes';
import type { ItemType } from './itemTypes';
import { matches } from './receiptData';

/** How long you can complain about a fault under Danish law */
export const DEFAULT_WARRANTY_YEARS = 2;
export const WARRANTY_YEARS = [1, 2, 3, 5, 10];

/** From here on it is worth offering to keep track of a purchase */
export const MIN_TRACKED_AMOUNT = 100_00;
const MIN_SUGGESTED_AMOUNT = 500_00;
const REMIND_WITHIN_DAYS = 30;

const SUGGESTED_TYPES: ItemType[] = [
  'home-garden',
  'clothing-toys',
  'household',
  'personal-care',
  'baby',
  'other',
];

export type TrackedPurchase = {
  id: string;
  receipt: NexiReceiptEntity;
  line: NexiReceiptLine;
  lineIndex: number;
  /** Not set for a suggestion */
  warranty: NexiWarranty | null;
  expiresOn: string;
  daysLeft: number;
};

export function getWarrantyId(receiptId: string, line: number) {
  return `${receiptId}:${line}`;
}

function toTrackedPurchase(
  receipt: NexiReceiptEntity,
  lineIndex: number,
  warranty: NexiWarranty | null,
  today: string,
): TrackedPurchase {
  const expiresOn = format(
    addYears(
      parseDate(receipt.date),
      warranty?.years ?? DEFAULT_WARRANTY_YEARS,
    ),
    'yyyy-MM-dd',
  );
  return {
    id: getWarrantyId(receipt.id, lineIndex),
    receipt,
    line: receipt.lines[lineIndex],
    lineIndex,
    warranty,
    expiresOn,
    daysLeft: differenceInCalendarDays(expiresOn, today),
  };
}

/** The ones that expire first on top, followed by those that already have */
export function getTrackedPurchases(
  receipts: NexiReceiptEntity[],
  warranties: NexiWarranty[],
  today: string,
): TrackedPurchase[] {
  const receiptsById = new Map(receipts.map(receipt => [receipt.id, receipt]));
  return warranties
    .flatMap(warranty => {
      const receipt = receiptsById.get(warranty.receiptId);
      return receipt?.lines[warranty.line]
        ? [toTrackedPurchase(receipt, warranty.line, warranty, today)]
        : [];
    })
    .sort(
      (a, b) =>
        Number(a.daysLeft < 0) - Number(b.daysLeft < 0) ||
        a.expiresOn.localeCompare(b.expiresOn),
    );
}

export function searchPurchases(purchases: TrackedPurchase[], search: string) {
  const term = getNormalisedString(search.trim());
  return term
    ? purchases.filter(({ line, receipt }) =>
        matches(term, line.name, receipt.store),
      )
    : purchases;
}

export function getExpiringPurchases(purchases: TrackedPurchase[]) {
  return purchases.filter(
    ({ warranty, daysLeft }) =>
      warranty &&
      !warranty.isReminderDismissed &&
      daysLeft >= 0 &&
      daysLeft <= REMIND_WITHIN_DAYS,
  );
}

/** Larger purchases that could still be covered, with the newest first */
export function getSuggestedPurchases(
  receipts: NexiReceiptEntity[],
  warranties: NexiWarranty[],
  today: string,
): TrackedPurchase[] {
  const tracked = new Set(
    warranties.map(({ receiptId, line }) => getWarrantyId(receiptId, line)),
  );
  const start = addDays(today, -DEFAULT_WARRANTY_YEARS * 366);
  return receipts
    .filter(({ date }) => date >= start)
    .flatMap(receipt =>
      receipt.lines.flatMap(({ name, amount }, index) =>
        amount >= MIN_SUGGESTED_AMOUNT &&
        !tracked.has(getWarrantyId(receipt.id, index)) &&
        SUGGESTED_TYPES.includes(guessItemType(name, [receipt.store]))
          ? [toTrackedPurchase(receipt, index, null, today)]
          : [],
      ),
    )
    .filter(({ daysLeft }) => daysLeft >= 0)
    .sort((a, b) => b.receipt.date.localeCompare(a.receipt.date));
}
