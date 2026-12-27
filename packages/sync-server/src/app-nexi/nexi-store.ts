import { join, resolve } from 'node:path';

import { openDatabase } from '#db';
import type { WrappedDatabase } from '#db';
import { config } from '#load-config';

import type { NexiReceipt } from './nexi-receipt';

export type NexiConnection = {
  identifier: string;
  accessToken: string | null;
  refreshToken: string | null;
  lastSyncedAt: number | null;
};

export type NexiWarranty = {
  receiptId: string;
  /** Position in the lines of the receipt */
  line: number;
  years: number;
  isReminderDismissed: boolean;
};

/** Uploaded receipts are told apart from those of Nexi by their id */
export const UPLOAD_ID_PREFIX = 'upload-';

let db: WrappedDatabase | null = null;

// Kept in its own database rather than in account.sqlite: the server refuses to
// start when its migration state lists a migration it doesn't know, so adding
// one there would make it impossible to go back to an official release.
function getDb() {
  if (!db) {
    db = openDatabase(join(resolve(config.get('serverFiles')), 'nexi.sqlite'));
    db.exec(`
      CREATE TABLE IF NOT EXISTS connections (
        file_id TEXT PRIMARY KEY NOT NULL,
        identifier TEXT NOT NULL,
        access_token TEXT,
        refresh_token TEXT,
        last_synced_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS receipts (
        file_id TEXT NOT NULL,
        receipt_id TEXT NOT NULL,
        purchased_at TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (file_id, receipt_id)
      );
      CREATE TABLE IF NOT EXISTS item_types (
        file_id TEXT NOT NULL,
        item TEXT NOT NULL,
        type TEXT NOT NULL,
        PRIMARY KEY (file_id, item)
      );
      CREATE TABLE IF NOT EXISTS warranties (
        file_id TEXT NOT NULL,
        receipt_id TEXT NOT NULL,
        line INTEGER NOT NULL,
        years INTEGER NOT NULL,
        reminder_dismissed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (file_id, receipt_id, line)
      );
      CREATE TABLE IF NOT EXISTS attachments (
        file_id TEXT NOT NULL,
        receipt_id TEXT NOT NULL,
        content TEXT NOT NULL,
        PRIMARY KEY (file_id, receipt_id)
      );
    `);
  }
  return db;
}

export function getConnection(fileId: string): NexiConnection | null {
  return getDb().first<NexiConnection>(
    `SELECT identifier, access_token AS accessToken,
            refresh_token AS refreshToken, last_synced_at AS lastSyncedAt
     FROM connections WHERE file_id = ?`,
    [fileId],
  );
}

export function saveConnection(
  fileId: string,
  {
    identifier,
    accessToken,
    refreshToken,
  }: { identifier: string; accessToken: string; refreshToken: string | null },
) {
  const store = getDb();
  store.transaction(() => {
    const previous = getConnection(fileId);
    if (previous && previous.identifier !== identifier) {
      // Receipts from another Nexi account must not be mixed in.
      removeConnection(fileId);
    }
    store.mutate(
      `INSERT INTO connections (file_id, identifier, access_token, refresh_token)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (file_id) DO UPDATE SET
         access_token = excluded.access_token,
         refresh_token = excluded.refresh_token`,
      [fileId, identifier, accessToken, refreshToken],
    );
  });
}

export function updateTokens(
  fileId: string,
  accessToken: string | null,
  refreshToken: string | null,
) {
  getDb().mutate(
    'UPDATE connections SET access_token = ?, refresh_token = ? WHERE file_id = ?',
    [accessToken, refreshToken, fileId],
  );
}

export function setLastSyncedAt(fileId: string, timestamp: number) {
  getDb().mutate(
    'UPDATE connections SET last_synced_at = ? WHERE file_id = ?',
    [timestamp, fileId],
  );
}

/** Uploaded receipts don't come from Nexi, so those are kept */
export function removeConnection(fileId: string) {
  getDb().mutate('DELETE FROM connections WHERE file_id = ?', [fileId]);
  getDb().mutate(
    'DELETE FROM receipts WHERE file_id = ? AND receipt_id NOT LIKE ?',
    [fileId, `${UPLOAD_ID_PREFIX}%`],
  );
  getDb().mutate('DELETE FROM item_types WHERE file_id = ?', [fileId]);
  getDb().mutate('DELETE FROM warranties WHERE file_id = ?', [fileId]);
}

export function getReceiptIds(fileId: string): Set<string> {
  return new Set(
    getDb()
      .all<{ id: string }>(
        'SELECT receipt_id AS id FROM receipts WHERE file_id = ?',
        [fileId],
      )
      .map(row => row.id),
  );
}

export function countReceipts(fileId: string): number {
  return (
    getDb().first<{ count: number }>(
      'SELECT COUNT(*) AS count FROM receipts WHERE file_id = ?',
      [fileId],
    )?.count ?? 0
  );
}

export function getReceipts(fileId: string): NexiReceipt[] {
  return getDb()
    .all<{ data: string }>(
      'SELECT data FROM receipts WHERE file_id = ? ORDER BY purchased_at DESC',
      [fileId],
    )
    .map(row => JSON.parse(row.data));
}

export function hasReceiptLine(
  fileId: string,
  receiptId: string,
  line: number,
): boolean {
  const row = getDb().first<{ data: string }>(
    'SELECT data FROM receipts WHERE file_id = ? AND receipt_id = ?',
    [fileId, receiptId],
  );
  const receipt: NexiReceipt | null = row ? JSON.parse(row.data) : null;
  return receipt?.lines[line] !== undefined;
}

/** What the user added to the receipts, as opposed to what came from Nexi */
export function getAnnotations(fileId: string): {
  itemTypes: Record<string, string>;
  warranties: NexiWarranty[];
} {
  const itemTypes = getDb().all<{ item: string; type: string }>(
    'SELECT item, type FROM item_types WHERE file_id = ?',
    [fileId],
  );
  const warranties = getDb().all<
    Omit<NexiWarranty, 'isReminderDismissed'> & { dismissed: number }
  >(
    `SELECT receipt_id AS receiptId, line, years, reminder_dismissed AS dismissed
     FROM warranties WHERE file_id = ?`,
    [fileId],
  );
  return {
    itemTypes: Object.fromEntries(
      itemTypes.map(({ item, type }) => [item, type]),
    ),
    warranties: warranties.map(({ dismissed, ...warranty }) => ({
      ...warranty,
      isReminderDismissed: dismissed === 1,
    })),
  };
}

/** Without a type, the item gets the automatic one again */
export function saveItemType(
  fileId: string,
  item: string,
  type: string | null,
) {
  if (type === null) {
    getDb().mutate('DELETE FROM item_types WHERE file_id = ? AND item = ?', [
      fileId,
      item,
    ]);
    return;
  }
  getDb().mutate(
    'INSERT OR REPLACE INTO item_types (file_id, item, type) VALUES (?, ?, ?)',
    [fileId, item, type],
  );
}

export function saveWarranty(
  fileId: string,
  { receiptId, line, years, isReminderDismissed }: NexiWarranty,
) {
  getDb().mutate(
    `INSERT OR REPLACE INTO warranties
       (file_id, receipt_id, line, years, reminder_dismissed)
     VALUES (?, ?, ?, ?, ?)`,
    [fileId, receiptId, line, years, isReminderDismissed ? 1 : 0],
  );
}

export function removeWarranty(
  fileId: string,
  receiptId: string,
  line: number,
) {
  getDb().mutate(
    'DELETE FROM warranties WHERE file_id = ? AND receipt_id = ? AND line = ?',
    [fileId, receiptId, line],
  );
}

export function saveReceipt(fileId: string, receipt: NexiReceipt) {
  getDb().mutate(
    `INSERT OR REPLACE INTO receipts (file_id, receipt_id, purchased_at, data)
     VALUES (?, ?, ?, ?)`,
    [
      fileId,
      receipt.id,
      `${receipt.date} ${receipt.time ?? ''}`,
      JSON.stringify(receipt),
    ],
  );
}

export function saveUpload(
  fileId: string,
  receipt: NexiReceipt,
  /** Base64 */
  content: string,
) {
  getDb().transaction(() => {
    saveReceipt(fileId, receipt);
    getDb().mutate(
      `INSERT OR REPLACE INTO attachments (file_id, receipt_id, content)
       VALUES (?, ?, ?)`,
      [fileId, receipt.id, content],
    );
  });
}

export function getAttachment(
  fileId: string,
  receiptId: string,
): string | null {
  return (
    getDb().first<{ content: string }>(
      'SELECT content FROM attachments WHERE file_id = ? AND receipt_id = ?',
      [fileId, receiptId],
    )?.content ?? null
  );
}

export function removeUpload(fileId: string, receiptId: string) {
  getDb().transaction(() => {
    for (const table of ['receipts', 'attachments']) {
      getDb().mutate(
        `DELETE FROM ${table} WHERE file_id = ? AND receipt_id = ?`,
        [fileId, receiptId],
      );
    }
  });
}
