import { createHash } from 'node:crypto';

import type { NexiReceipt } from './nexi-receipt';
import { UPLOAD_ID_PREFIX } from './nexi-store';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_NAME_LENGTH = 200;

export type ParsedUpload =
  | { receipt: NexiReceipt; content: string }
  | { error: string };

/**
 * Decided by the content and not by what the browser says, as the file is
 * later opened inside Actual. That rules out types that can contain scripts,
 * like HTML and SVG.
 */
function getFileType(file: Buffer): string | null {
  if (file.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return 'image/jpeg';
  }
  if (file.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    return 'image/png';
  }
  if (
    file.subarray(0, 4).toString('latin1') === 'RIFF' &&
    file.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isText(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    value.length <= MAX_NAME_LENGTH
  );
}

export function parseUpload(body: Record<string, unknown>): ParsedUpload {
  const { store, date, total, fileName, content } = body;
  if (
    !isText(store) ||
    !isText(fileName) ||
    !isDate(date) ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    typeof content !== 'string'
  ) {
    return { error: 'receipt-invalid' };
  }

  const file = Buffer.from(content, 'base64');
  if (file.length > MAX_FILE_BYTES) {
    return { error: 'receipt-too-large' };
  }
  const type = getFileType(file);
  if (!type) {
    return { error: 'receipt-file-type' };
  }

  // The same file always gets the same id, so uploading it again replaces it
  const hash = createHash('sha256').update(file).digest('hex').slice(0, 32);
  return {
    receipt: {
      id: `${UPLOAD_ID_PREFIX}${hash}`,
      store: store.trim(),
      address: null,
      date,
      time: null,
      currency: null,
      total,
      lines: [],
      attachment: { name: fileName.trim(), type },
    },
    content: file.toString('base64'),
  };
}
