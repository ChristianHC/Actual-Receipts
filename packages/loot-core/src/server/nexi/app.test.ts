import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import type { NexiReceipt } from '#types/models';

import { addTransactions } from './app';

beforeEach(async () => {
  await global.emptyDatabase()();
  await loadMappings();
});

const receipt: NexiReceipt = {
  id: 'receipt',
  store: 'Netto',
  address: null,
  date: '2026-04-19',
  time: '12:30',
  currency: 'DKK',
  total: 17829,
  lines: [{ name: 'BANANER', count: 1, amount: 17829 }],
};

async function insertPurchase() {
  await db.insertAccount({ id: 'checking', name: 'Checking' });
  await db.insertCategoryGroup({ id: 'group', name: 'Usual' });
  await db.insertCategory({ id: 'food', name: 'Food', cat_group: 'group' });
  const payee = await db.insertPayee({ name: 'Netto Duevej' });
  return { account: 'checking', payee, date: '2026-04-20', amount: -17829 };
}

describe('addTransactions', () => {
  it('adds the account, payee and category of the matching transaction', async () => {
    const purchase = await insertPurchase();
    const id = await db.insertTransaction({ ...purchase, category: 'food' });

    const [result] = await addTransactions([receipt]);

    expect(result).toEqual({
      ...receipt,
      transaction: {
        id,
        date: '2026-04-20',
        accountId: 'checking',
        accountName: 'Checking',
        payeeName: 'Netto Duevej',
        categoryName: 'Food',
      },
    });
  });

  it('matches the total of a split transaction, not its parts', async () => {
    const purchase = await insertPurchase();
    const id = await db.insertTransaction({ ...purchase, is_parent: true });
    await db.insertTransaction({
      ...purchase,
      is_child: true,
      parent_id: id,
      category: 'food',
    });

    const [result] = await addTransactions([receipt]);

    expect(result.transaction?.id).toBe(id);
  });

  it('keeps receipts without a transaction', async () => {
    expect(await addTransactions([receipt])).toEqual([
      { ...receipt, transaction: null },
    ]);
  });
});
