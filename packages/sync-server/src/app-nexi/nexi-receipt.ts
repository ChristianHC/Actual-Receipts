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

type RawReceipt = {
  receiptId?: string;
  storeName?: string | null;
  storeAddress?: string | null;
  purchaseDate?: string | null;
  purchaseTime?: string | null;
  totalPrice?: string | number | null;
  currency?: string | null;
  lines?: Array<{
    name?: string | null;
    price?: string | number | null;
    count?: number | null;
    lineNumber?: number | null;
  }> | null;
};

function toCents(value: string | number | null | undefined): number | null {
  if (value == null || value === '') {
    return null;
  }
  const cents = Math.round(Number(value) * 100);
  return Number.isFinite(cents) ? cents : null;
}

/**
 * Picks what we keep from a Nexi receipt. Returns null when it lacks the
 * fields needed to show it. The scanned image is deliberately dropped.
 */
export function parseReceipt(raw: RawReceipt): NexiReceipt | null {
  const total = toCents(raw.totalPrice);
  const date = raw.purchaseDate?.slice(0, 10);
  if (!raw.receiptId || total == null || !date) {
    return null;
  }

  const lines = [...(raw.lines ?? [])]
    .sort((a, b) => (a.lineNumber ?? 0) - (b.lineNumber ?? 0))
    .flatMap(line => {
      const amount = toCents(line.price);
      const name = line.name?.trim();
      return amount == null || !name
        ? []
        : [{ name, count: line.count ?? 1, amount }];
    });

  return {
    id: raw.receiptId,
    store: raw.storeName?.trim() ?? '',
    address: raw.storeAddress?.trim() || null,
    date,
    time: raw.purchaseTime || null,
    currency: raw.currency || null,
    total,
    lines,
  };
}
