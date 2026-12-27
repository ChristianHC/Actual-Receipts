import * as asyncStorage from '#platform/server/asyncStorage';
import { createApp } from '#server/app';
import { aqlQuery } from '#server/aql';
import { PostError } from '#server/errors';
import { post } from '#server/post';
import { getPrefs } from '#server/prefs';
import { getServer } from '#server/server-config';
import { addDays } from '#shared/months';
import { q } from '#shared/query';
import type {
  NexiAnnotations,
  NexiReceipt,
  NexiReceiptEntity,
  NexiStatus,
  NexiWarranty,
  ReceiptUpload,
} from '#types/models';

import { matchReceipts, MAX_DAYS_AFTER_WITH_NAME } from './match-receipts';

type NexiResult<T> =
  | { data: T; error?: never }
  | { data?: never; error: string };

export type NexiHandlers = {
  'nexi-status': typeof getStatus;
  'nexi-login': typeof login;
  'nexi-verify-otp': typeof verifyOtp;
  'nexi-password-login': typeof passwordLogin;
  'nexi-sync': typeof syncReceipts;
  'nexi-disconnect': typeof disconnect;
  'nexi-receipts-get': typeof getReceipts;
  'nexi-annotations-get': typeof getAnnotations;
  'nexi-item-type-set': typeof setItemType;
  'nexi-warranty-set': typeof setWarranty;
  'nexi-receipt-upload': typeof uploadReceipt;
  'nexi-receipt-delete': typeof deleteReceipt;
  'nexi-attachment-get': typeof getAttachment;
};

export const app = createApp<NexiHandlers>();
app.method('nexi-status', getStatus);
app.method('nexi-login', login);
app.method('nexi-verify-otp', verifyOtp);
app.method('nexi-password-login', passwordLogin);
app.method('nexi-sync', syncReceipts);
app.method('nexi-disconnect', disconnect);
app.method('nexi-receipts-get', getReceipts);
app.method('nexi-annotations-get', getAnnotations);
app.method('nexi-item-type-set', setItemType);
app.method('nexi-warranty-set', setWarranty);
app.method('nexi-receipt-upload', uploadReceipt);
app.method('nexi-receipt-delete', deleteReceipt);
app.method('nexi-attachment-get', getAttachment);

async function postNexi<T>(path: string, body = {}): Promise<NexiResult<T>> {
  const userToken = await asyncStorage.getItem('user-token');
  const server = getServer();
  const fileId = getPrefs()?.cloudFileId;
  if (!server || !userToken) {
    return { error: 'no-server' };
  }
  if (!fileId) {
    return { error: 'no-cloud-file' };
  }

  try {
    const data: T = await post(
      server.NEXI_SERVER + path,
      body,
      { 'X-ACTUAL-TOKEN': userToken, 'X-Actual-File-Id': fileId },
      60000,
    );
    return { data };
  } catch (error) {
    return {
      error: error instanceof PostError ? error.reason : 'network-failure',
    };
  }
}

async function getStatus() {
  return postNexi<NexiStatus>('/status');
}

async function login({ identifier }: { identifier: string }) {
  return postNexi<{ step: 'otp' | 'password' | 'done' }>('/login', {
    identifier,
  });
}

async function verifyOtp({ code }: { code: string }) {
  return postNexi<object>('/verify-otp', { code });
}

async function passwordLogin({ password }: { password: string }) {
  return postNexi<object>('/password-login', { password });
}

async function syncReceipts() {
  return postNexi<NexiStatus>('/sync');
}

async function disconnect() {
  return postNexi<object>('/disconnect');
}

let downloaded: {
  fileId: string | undefined;
  version: string;
  receipts: NexiReceipt[];
} | null = null;

/**
 * The transactions are matched again whenever they change, which must not
 * download years of receipts each time. A new `version` does.
 */
async function getReceipts({
  version,
}: {
  version: string;
}): Promise<NexiResult<NexiReceiptEntity[]>> {
  const fileId = getPrefs()?.cloudFileId;
  if (downloaded?.version !== version || downloaded.fileId !== fileId) {
    const result = await postNexi<NexiReceipt[]>('/receipts');
    if (result.error !== undefined) {
      return { error: result.error };
    }
    downloaded = { fileId, version, receipts: result.data };
  }
  return { data: await addTransactions(downloaded.receipts) };
}

async function getAnnotations() {
  return postNexi<NexiAnnotations>('/annotations');
}

async function setItemType(args: { item: string; type: string | null }) {
  return postNexi<NexiAnnotations>('/item-type', args);
}

/** Without a number of years, the warranty is removed */
async function setWarranty(
  args: Omit<NexiWarranty, 'years'> & { years: number | null },
) {
  return postNexi<NexiAnnotations>('/warranty', args);
}

async function uploadReceipt(upload: ReceiptUpload) {
  const result = await postNexi<{ id: string }>('/upload', upload);
  // Replacing a receipt doesn't change the version
  downloaded = null;
  return result;
}

async function deleteReceipt({ receiptId }: { receiptId: string }) {
  const result = await postNexi<object>('/upload-delete', { receiptId });
  downloaded = null;
  return result;
}

async function getAttachment({ receiptId }: { receiptId: string }) {
  return postNexi<{ content: string }>('/attachment', { receiptId });
}

type TransactionRow = {
  id: string;
  date: string;
  amount: number;
  account: string;
  accountName: string;
  payeeName: string | null;
  imported_payee: string | null;
  notes: string | null;
  categoryName: string | null;
};

/**
 * The matching happens here and not on the server, since only the client can
 * read the transactions. It is redone every time instead of being stored, so
 * the budget itself is never changed.
 */
export async function addTransactions(
  receipts: NexiReceipt[],
): Promise<NexiReceiptEntity[]> {
  if (receipts.length === 0) {
    return [];
  }

  const dates = receipts.map(receipt => receipt.date).sort();
  const { data }: { data: TransactionRow[] } = await aqlQuery(
    q('transactions')
      .filter({
        $and: [
          { date: { $gte: addDays(dates[0], -1) } },
          {
            date: {
              $lte: addDays(dates[dates.length - 1], MAX_DAYS_AFTER_WITH_NAME),
            },
          },
        ],
      })
      .select([
        'id',
        'date',
        'amount',
        'account',
        'imported_payee',
        'notes',
        { accountName: 'account.name' },
        { payeeName: 'payee.name' },
        { categoryName: 'category.name' },
      ])
      // A split counts as one payment
      .options({ splits: 'none' }),
  );

  const matches = matchReceipts(
    receipts,
    data.map(row => ({
      id: row.id,
      date: row.date,
      amount: row.amount,
      names: [row.imported_payee, row.payeeName, row.notes],
    })),
  );
  const rows = new Map(data.map(row => [row.id, row]));

  return receipts.map(receipt => {
    const row = rows.get(matches.get(receipt.id) ?? '');
    return {
      ...receipt,
      transaction: row
        ? {
            id: row.id,
            date: row.date,
            accountId: row.account,
            accountName: row.accountName,
            payeeName: row.payeeName,
            categoryName: row.categoryName,
          }
        : null,
    };
  });
}
