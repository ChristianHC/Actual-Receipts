import type { NexiReceipt } from '#types/models';

import { getNameSimilarity, matchReceipts } from './match-receipts';
import type { MatchCandidate } from './match-receipts';

function receipt(fields: Partial<NexiReceipt>): NexiReceipt {
  return {
    id: 'receipt',
    store: 'Netto',
    address: null,
    date: '2026-04-19',
    time: null,
    currency: null,
    total: 17829,
    lines: [],
    ...fields,
  };
}

function transaction(fields: Partial<MatchCandidate>): MatchCandidate {
  return {
    id: 'transaction',
    date: '2026-04-20',
    amount: -17829,
    names: ['Netto Duevej )))) 16291'],
    ...fields,
  };
}

describe('getNameSimilarity', () => {
  it('sees through mangled Danish letters and store numbers', () => {
    expect(getNameSimilarity('Føtex', 'F@TEX KOKKEDAL )))) 07421')).toBe(1);
    expect(getNameSimilarity('jem & fix', 'Jem & Fix )))) 86162')).toBe(1);
  });

  it('finds nothing in common between different stores', () => {
    expect(getNameSimilarity('Netto', 'Rema 1000')).toBe(0);
    expect(getNameSimilarity('Netto ApS', 'Matas ApS')).toBe(0);
  });
});

describe('matchReceipts', () => {
  it('matches the exact amount a few days after the purchase', () => {
    const matches = matchReceipts([receipt({})], [transaction({})]);
    expect(matches.get('receipt')).toBe('transaction');
  });

  it('needs the amount to be exactly the same, with the right sign', () => {
    const matches = matchReceipts(
      [receipt({})],
      [
        transaction({ id: 'off-by-one', amount: -17830 }),
        transaction({ id: 'income', amount: 17829 }),
      ],
    );
    expect(matches.size).toBe(0);
  });

  it('matches a refund to money coming in', () => {
    const matches = matchReceipts(
      [receipt({ total: -5000 })],
      [transaction({ amount: 5000 })],
    );
    expect(matches.get('receipt')).toBe('transaction');
  });

  it('accepts an unknown name when posted quickly but not when late', () => {
    const quick = transaction({ names: ['Groceries'], date: '2026-04-21' });
    const late = transaction({ names: ['Groceries'], date: '2026-04-27' });
    expect(matchReceipts([receipt({})], [quick]).size).toBe(1);
    expect(matchReceipts([receipt({})], [late]).size).toBe(0);
  });

  it('allows a late posting when the name agrees, but not without limit', () => {
    const late = transaction({ date: '2026-04-27' });
    const tooLate = transaction({ date: '2026-05-10' });
    expect(matchReceipts([receipt({})], [late]).size).toBe(1);
    expect(matchReceipts([receipt({})], [tooLate]).size).toBe(0);
  });

  it('prefers the matching store over the closest date', () => {
    const matches = matchReceipts(
      [receipt({})],
      [
        transaction({ id: 'rema', names: ['Rema 1000'], date: '2026-04-19' }),
        transaction({ id: 'netto', date: '2026-04-22' }),
      ],
    );
    expect(matches.get('receipt')).toBe('netto');
  });

  it('gives two identical purchases a transaction each', () => {
    const matches = matchReceipts(
      [receipt({ id: 'r1' }), receipt({ id: 'r2', date: '2026-04-21' })],
      [
        transaction({ id: 't1', date: '2026-04-19' }),
        transaction({ id: 't2', date: '2026-04-21' }),
      ],
    );
    expect(Object.fromEntries(matches)).toEqual({ r1: 't1', r2: 't2' });
  });

  it('never uses one transaction for two receipts', () => {
    const matches = matchReceipts(
      [receipt({ id: 'r1' }), receipt({ id: 'r2' })],
      [transaction({})],
    );
    expect(matches.size).toBe(1);
  });
});
