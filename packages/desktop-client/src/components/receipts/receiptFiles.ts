import {
  amountToInteger,
  looselyParseAmount,
} from '@actual-app/core/shared/util';

export const RECEIPT_FILE_TYPES = '.pdf,.jpg,.jpeg,.png,.webp';

export type ReceiptDetails = {
  store: string;
  date: string;
  /** As typed, since it may not be complete yet */
  total: string;
};

/**
 * Fills in what the name of a file says, so that many prepared files can be
 * uploaded without typing: "2026-12-24 Zalando 494,00.pdf". The amount needs
 * its decimals, as other numbers are often order numbers.
 */
export function getDetailsFromFileName(fileName: string): ReceiptDetails {
  let rest = fileName.replace(/\.[a-z]+$/i, '').replace(/_/g, ' ');
  let date = '';
  let total = '';

  const dateMatch = rest.match(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/);
  if (dateMatch) {
    date = dateMatch[0];
    rest = rest.replace(date, ' ');
  }
  const totalMatch = rest.match(/(?:^|\s)(-?\d[\d.,]*[.,]\d{2})\s*$/);
  if (totalMatch) {
    total = totalMatch[1];
    rest = rest.slice(0, totalMatch.index);
  }
  return { store: rest.replace(/\s+/g, ' ').trim(), date, total };
}

/** In cents, or null when it is not an amount */
export function parseTotal(total: string): number | null {
  const amount = /\d/.test(total) ? looselyParseAmount(total) : null;
  return amount === null ? null : amountToInteger(amount);
}

export function isComplete({ store, date, total }: ReceiptDetails) {
  return store.trim() !== '' && date !== '' && parseTotal(total) !== null;
}

export async function readAsBase64(file: File): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return url.slice(url.indexOf(',') + 1);
}

export function createFileUrl(content: string, type: string): string {
  const bytes = Uint8Array.from(atob(content), char => char.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type }));
}
