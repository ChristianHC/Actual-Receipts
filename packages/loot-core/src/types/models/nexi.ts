export type NexiReceiptLine = {
  name: string;
  count: number;
  /** Total for the line in cents, i.e. already multiplied by `count` */
  amount: number;
};

export type NexiReceipt = {
  id: string;
  store: string;
  address: string | null;
  date: string;
  time: string | null;
  currency: string | null;
  total: number;
  lines: NexiReceiptLine[];
  /** Only for receipts uploaded by the user */
  attachment?: { name: string; type: string };
};

export type ReceiptUpload = {
  store: string;
  date: string;
  /** In cents, negative for a refund */
  total: number;
  fileName: string;
  /** Base64 */
  content: string;
};

export type NexiMatchedTransaction = {
  id: string;
  date: string;
  accountId: string;
  accountName: string;
  payeeName: string | null;
  categoryName: string | null;
};

export type NexiReceiptEntity = NexiReceipt & {
  transaction: NexiMatchedTransaction | null;
};

export type NexiWarranty = {
  receiptId: string;
  /** Position in the lines of the receipt */
  line: number;
  years: number;
  isReminderDismissed: boolean;
};

/** What the user added to the receipts. Kept on the server, not in the budget */
export type NexiAnnotations = {
  /** Types chosen by hand, by the lower case name of the item */
  itemTypes: Record<string, string>;
  warranties: NexiWarranty[];
};

export type NexiStatus = {
  isConnected: boolean;
  identifier: string | null;
  lastSyncedAt: number | null;
  receiptCount: number;
  sync: {
    isSyncing: boolean;
    done: number;
    total: number;
    skipped: number;
    error: string | null;
  };
};
