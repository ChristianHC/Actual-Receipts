import express from 'express';
import type { NextFunction, Request, Response } from 'express';

import { canAccessActiveFile } from '#services/user-service';
import {
  errorMiddleware,
  requestLoggerMiddleware,
  validateSessionMiddleware,
} from '#util/middlewares';

import {
  loginWithPassword,
  NexiError,
  startLogin,
  verifyOtp,
} from './nexi-api';
import type { NexiTokens } from './nexi-api';
import {
  countReceipts,
  getAnnotations,
  getAttachment,
  getConnection,
  getReceipts,
  hasReceiptLine,
  removeConnection,
  removeUpload,
  removeWarranty,
  saveConnection,
  saveItemType,
  saveUpload,
  saveWarranty,
  UPLOAD_ID_PREFIX,
} from './nexi-store';
import { cancelSync, getSyncState, startSync } from './nexi-sync';
import { parseUpload } from './upload';

const MAX_NAME_LENGTH = 500;
const MAX_WARRANTY_YEARS = 50;
const PENDING_LOGIN_LIFETIME_MS = 15 * 60 * 1000;

type PendingLogin = {
  identifier: string;
  otpToken: string | null;
  expiresAt: number;
};

// Only needed between requesting and entering a code, so never written to disk
const pendingLogins = new Map<string, PendingLogin>();

const app = express();
export { app as handlers };
app.use(express.json());
app.use(requestLoggerMiddleware);
app.use(validateSessionMiddleware);
app.use(validateBudgetAccess);

// Receipts are personal, so they belong to one budget and are only available
// to the users who can open that budget.
function validateBudgetAccess(req: Request, res: Response, next: NextFunction) {
  const fileId = req.get('X-Actual-File-Id');
  if (!fileId || !canAccessActiveFile(fileId, res.locals.user_id)) {
    res.status(403).send({ status: 'error', reason: 'file-access-denied' });
    return;
  }
  res.locals.fileId = fileId;
  next();
}

function getStatus(fileId: string) {
  const connection = getConnection(fileId);
  return {
    isConnected: !!connection?.accessToken,
    identifier: connection?.identifier ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    receiptCount: countReceipts(fileId),
    sync: getSyncState(fileId),
  };
}

function completeLogin(fileId: string, identifier: string, tokens: NexiTokens) {
  // A sync still running with the previous login must not overwrite this one
  cancelSync(fileId);
  saveConnection(fileId, { identifier, ...tokens });
  pendingLogins.delete(fileId);
  void startSync(fileId);
}

function getPendingLogin(fileId: string): PendingLogin | null {
  const pending = pendingLogins.get(fileId);
  if (pending && pending.expiresAt < Date.now()) {
    pendingLogins.delete(fileId);
    return null;
  }
  return pending ?? null;
}

function sendInvalidRequest(res: Response, reason: string) {
  res.status(400).send({ status: 'error', reason });
}

app.post('/status', (_req, res) => {
  res.send({ status: 'ok', data: getStatus(res.locals.fileId) });
});

app.post('/login', async (req, res) => {
  const { fileId } = res.locals;
  const { identifier: rawIdentifier } = req.body || {};
  const identifier =
    typeof rawIdentifier === 'string' ? rawIdentifier.trim() : '';
  if (!identifier) {
    sendInvalidRequest(res, 'nexi-invalid-login');
    return;
  }

  const result = await startLogin(identifier);
  if (result.step === 'done') {
    completeLogin(fileId, identifier, result.tokens);
  } else {
    pendingLogins.set(fileId, {
      identifier,
      otpToken: result.step === 'otp' ? result.otpToken : null,
      expiresAt: Date.now() + PENDING_LOGIN_LIFETIME_MS,
    });
  }
  res.send({ status: 'ok', data: { step: result.step } });
});

app.post('/verify-otp', async (req, res) => {
  const { fileId } = res.locals;
  const { code } = req.body || {};
  const pending = getPendingLogin(fileId);
  if (!pending?.otpToken) {
    sendInvalidRequest(res, 'nexi-login-expired');
    return;
  }
  if (typeof code !== 'string' || !code.trim()) {
    sendInvalidRequest(res, 'nexi-invalid-code');
    return;
  }

  const tokens = await verifyOtp(pending.otpToken, code.trim());
  completeLogin(fileId, pending.identifier, tokens);
  res.send({ status: 'ok', data: {} });
});

app.post('/password-login', async (req, res) => {
  const { fileId } = res.locals;
  const { password } = req.body || {};
  const pending = getPendingLogin(fileId);
  if (!pending) {
    sendInvalidRequest(res, 'nexi-login-expired');
    return;
  }
  if (typeof password !== 'string' || !password) {
    sendInvalidRequest(res, 'nexi-invalid-login');
    return;
  }

  const tokens = await loginWithPassword(pending.identifier, password);
  completeLogin(fileId, pending.identifier, tokens);
  res.send({ status: 'ok', data: {} });
});

app.post('/sync', (_req, res) => {
  const { fileId } = res.locals;
  if (!getConnection(fileId)?.accessToken) {
    sendInvalidRequest(res, 'nexi-session-expired');
    return;
  }
  void startSync(fileId);
  res.send({ status: 'ok', data: getStatus(fileId) });
});

app.post('/receipts', (_req, res) => {
  res.send({ status: 'ok', data: getReceipts(res.locals.fileId) });
});

app.post('/annotations', (_req, res) => {
  res.send({ status: 'ok', data: getAnnotations(res.locals.fileId) });
});

function isName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_NAME_LENGTH
  );
}

app.post('/item-type', (req, res) => {
  const { fileId } = res.locals;
  const { item, type } = req.body || {};
  if (!isName(item) || (type !== null && !isName(type))) {
    sendInvalidRequest(res, 'nexi-invalid-annotation');
    return;
  }
  saveItemType(fileId, item, type);
  res.send({ status: 'ok', data: getAnnotations(fileId) });
});

app.post('/warranty', (req, res) => {
  const { fileId } = res.locals;
  const { receiptId, line, years, isReminderDismissed } = req.body || {};
  if (
    !isName(receiptId) ||
    !Number.isInteger(line) ||
    !hasReceiptLine(fileId, receiptId, line) ||
    (years !== null &&
      (!Number.isInteger(years) || years < 1 || years > MAX_WARRANTY_YEARS))
  ) {
    sendInvalidRequest(res, 'nexi-invalid-annotation');
    return;
  }
  if (years === null) {
    removeWarranty(fileId, receiptId, line);
  } else {
    saveWarranty(fileId, {
      receiptId,
      line,
      years,
      isReminderDismissed: isReminderDismissed === true,
    });
  }
  res.send({ status: 'ok', data: getAnnotations(fileId) });
});

app.post('/upload', (req, res) => {
  const { fileId } = res.locals;
  const upload = parseUpload(req.body || {});
  if ('error' in upload) {
    sendInvalidRequest(res, upload.error);
    return;
  }
  saveUpload(fileId, upload.receipt, upload.content);
  res.send({ status: 'ok', data: { id: upload.receipt.id } });
});

app.post('/attachment', (req, res) => {
  const { receiptId } = req.body || {};
  const content = isName(receiptId)
    ? getAttachment(res.locals.fileId, receiptId)
    : null;
  if (content === null) {
    sendInvalidRequest(res, 'receipt-not-found');
    return;
  }
  res.send({ status: 'ok', data: { content } });
});

app.post('/upload-delete', (req, res) => {
  const { receiptId } = req.body || {};
  // A receipt from Nexi would only come back with the next sync
  if (!isName(receiptId) || !receiptId.startsWith(UPLOAD_ID_PREFIX)) {
    sendInvalidRequest(res, 'receipt-not-found');
    return;
  }
  removeUpload(res.locals.fileId, receiptId);
  res.send({ status: 'ok', data: {} });
});

app.post('/disconnect', (_req, res) => {
  const { fileId } = res.locals;
  cancelSync(fileId);
  pendingLogins.delete(fileId);
  removeConnection(fileId);
  res.send({ status: 'ok', data: {} });
});

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof NexiError) {
    console.log(`Nexi request failed: ${err.reason}`);
    res.status(400).send({ status: 'error', reason: err.reason });
    return;
  }
  void errorMiddleware(err, req, res, next);
});
