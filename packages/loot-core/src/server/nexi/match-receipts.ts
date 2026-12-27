import { addDays, differenceInCalendarDays } from '#shared/months';
import type { NexiReceipt } from '#types/models';

export type MatchCandidate = {
  id: string;
  date: string;
  amount: number;
  names: Array<string | null>;
};

/** Card payments show up on the day of purchase or a few days later */
const MAX_DAYS_BEFORE = 1;
const MAX_DAYS_AFTER = 4;
/** Around holidays it takes longer, which we only accept if the name agrees */
export const MAX_DAYS_AFTER_WITH_NAME = 10;

// Words found in many store names, which say nothing about the store
const IGNORED_WORDS = new Set([
  'aps',
  'as',
  'dk',
  'the',
  'og',
  'visa',
  'dankort',
]);

/**
 * Bank statements often mangle Danish letters ("F@TEX", "H@RSHOLM"), so both
 * spellings are reduced to the same plain letters.
 */
function getWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[ø@]/g, 'o')
    .replace(/[æ[]/g, 'a')
    .replace(/[å\]]/g, 'a')
    .split(/[^a-z0-9]+/)
    .filter(
      word =>
        word.length > 1 && !/^\d{3,}$/.test(word) && !IGNORED_WORDS.has(word),
    );
}

/** How much two names have in common, from 0 to 1 */
export function getNameSimilarity(a: string, b: string): number {
  const wordsA = new Set(getWords(a));
  const wordsB = new Set(getWords(b));
  if (wordsA.size === 0 || wordsB.size === 0) {
    return 0;
  }
  const shared = [...wordsA].filter(word => wordsB.has(word)).length;
  return shared / Math.min(wordsA.size, wordsB.size);
}

/**
 * Finds the bank transaction that paid for each receipt. The amount always has
 * to be exactly the same; the best name, and then the closest date, decides
 * between several. Every transaction is used for one receipt at most.
 *
 * Returns a map from receipt id to transaction id.
 */
export function matchReceipts(
  receipts: NexiReceipt[],
  transactions: MatchCandidate[],
): Map<string, string> {
  const transactionsByAmount = new Map<number, MatchCandidate[]>();
  for (const transaction of transactions) {
    const sameAmount = transactionsByAmount.get(transaction.amount);
    if (sameAmount) {
      sameAmount.push(transaction);
    } else {
      transactionsByAmount.set(transaction.amount, [transaction]);
    }
  }

  const pairs = receipts.flatMap(receipt => {
    const earliest = addDays(receipt.date, -MAX_DAYS_BEFORE);
    const latest = addDays(receipt.date, MAX_DAYS_AFTER);
    const latestWithName = addDays(receipt.date, MAX_DAYS_AFTER_WITH_NAME);

    return (transactionsByAmount.get(-receipt.total) ?? []).flatMap(
      ({ id, date, names }) => {
        const similarity = Math.max(
          0,
          ...names.map(name =>
            name ? getNameSimilarity(receipt.store, name) : 0,
          ),
        );
        if (
          date < earliest ||
          date > (similarity > 0 ? latestWithName : latest)
        ) {
          return [];
        }
        return [
          {
            receiptId: receipt.id,
            transactionId: id,
            similarity,
            days: Math.abs(differenceInCalendarDays(date, receipt.date)),
          },
        ];
      },
    );
  });

  pairs.sort((a, b) => b.similarity - a.similarity || a.days - b.days);

  const matches = new Map<string, string>();
  const usedTransactions = new Set<string>();
  for (const { receiptId, transactionId } of pairs) {
    if (!matches.has(receiptId) && !usedTransactions.has(transactionId)) {
      matches.set(receiptId, transactionId);
      usedTransactions.add(transactionId);
    }
  }
  return matches;
}
