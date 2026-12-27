import { createServer } from 'node:http';
import type { Server } from 'node:http';

import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { getAccountDb } from '#account-db';

import { handlers as app } from './app-nexi';

const FILE_ID = 'nexi-test-file';
const OTHER_USERS_FILE_ID = 'nexi-other-file';
const PAGE_SIZE = 100;

// A stand-in for the Nexi API: pages of 100 selected by `offset`, access tokens
// that expire and refresh tokens that only work once.
const nexi = {
  receiptCount: 0,
  accessToken: '',
  refreshToken: '',
  refreshCount: 0,
  isBlocked: false,
  detailRequests: 0,
};

function issueTokens() {
  nexi.accessToken = `access-${nexi.refreshCount}`;
  nexi.refreshToken = `refresh-${nexi.refreshCount}`;
  return { accessToken: nexi.accessToken, refreshToken: nexi.refreshToken };
}

function respond(
  url: URL,
  authorization: string | undefined,
  body: Record<string, string>,
): [number, unknown] {
  switch (url.pathname) {
    case '/api/auth/login':
      return body.identifier === 'unknown'
        ? [400, {}]
        : [200, { needsTermsAcceptance: false, token: 'otp-token' }];
    case '/api/auth/verify-otp':
      return body.token === 'otp-token' && body.code === '123456'
        ? [200, issueTokens()]
        : [400, {}];
    case '/api/auth/refresh':
      if (body.refreshToken !== nexi.refreshToken) {
        return [401, {}];
      }
      nexi.refreshCount++;
      return [200, issueTokens()];
    default:
  }

  if (authorization !== `Bearer ${nexi.accessToken}`) {
    return [401, {}];
  }
  if (url.pathname === '/api/receipts') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const ids = Array.from({ length: nexi.receiptCount }, (_, i) => `r${i}`);
    return [
      200,
      {
        code: 0,
        total: nexi.receiptCount,
        receipts: ids
          .slice(offset, offset + PAGE_SIZE)
          .map(receiptId => ({ receiptId })),
      },
    ];
  }

  nexi.detailRequests++;
  return [
    200,
    {
      receiptId: url.pathname.split('/').pop(),
      storeName: 'Netto',
      storeAddress: 'Duevej 1',
      purchaseDate: '2026-04-19',
      purchaseTime: '12:30',
      totalPrice: '22.50',
      currency: null,
      receiptImage: { image: 'a-very-large-image' },
      lines: [
        { name: 'Rabat', price: '-2.00', count: 1, lineNumber: 2 },
        { name: 'SKYR', price: '24.50', unitPrice: '12.25', count: 2 },
      ],
    },
  ];
}

let nexiServer: Server;

function post(path: string, body = {}, token = 'valid-token-admin') {
  return request(app)
    .post(path)
    .set('X-Actual-Token', token)
    .set('X-Actual-File-Id', FILE_ID)
    .send(body);
}

async function waitForSync() {
  return vi.waitFor(async () => {
    const { body } = await post('/status');
    expect(body.data.sync.isSyncing).toBe(false);
    return body.data;
  }, 10_000);
}

async function logIn(identifier = '+4512345678') {
  await post('/login', { identifier });
  return post('/verify-otp', { code: '123456' });
}

describe('app-nexi', () => {
  beforeAll(async () => {
    nexiServer = createServer((req, res) => {
      let data = '';
      req.on('data', chunk => (data += chunk));
      req.on('end', () => {
        if (nexi.isBlocked) {
          res.writeHead(405, { 'x-amzn-waf-action': 'captcha' }).end();
          return;
        }
        const [status, json] = respond(
          new URL(req.url ?? '/', 'http://nexi'),
          req.headers.authorization,
          data ? JSON.parse(data) : {},
        );
        res
          .writeHead(status, { 'Content-Type': 'application/json' })
          .end(JSON.stringify(json));
      });
    });
    await new Promise<void>(resolve => {
      nexiServer.listen(0, '127.0.0.1', resolve);
    });
    const address = nexiServer.address();
    const port = address && typeof address === 'object' ? address.port : 0;
    vi.stubEnv('ACTUAL_NEXI_API_URL', `http://127.0.0.1:${port}`);
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    nexiServer.close();
  });

  beforeEach(() => {
    Object.assign(nexi, {
      receiptCount: 3,
      accessToken: '',
      refreshToken: '',
      refreshCount: 0,
      isBlocked: false,
      detailRequests: 0,
    });
    for (const [id, owner] of [
      [FILE_ID, 'genericAdmin'],
      [OTHER_USERS_FILE_ID, 'genericAdmin'],
    ]) {
      getAccountDb().mutate(
        'INSERT INTO files (id, owner, name, deleted) VALUES (?, ?, ?, 0)',
        [id, owner, id],
      );
    }
  });

  afterEach(async () => {
    await post('/disconnect');
    getAccountDb().mutate('DELETE FROM files WHERE id IN (?, ?)', [
      FILE_ID,
      OTHER_USERS_FILE_ID,
    ]);
  });

  it('keeps uploaded receipts when Nexi is disconnected', async () => {
    const content = Buffer.from('%PDF-1.4 test').toString('base64');
    const upload = {
      store: ' Zalando ',
      date: '2026-12-24',
      total: 49400,
      fileName: 'order.pdf',
      content,
    };
    const { body } = await post('/upload', upload);
    const receiptId = body.data.id;
    // Again, with a correction
    await post('/upload', { ...upload, total: 50000 });
    await logIn();
    await waitForSync();
    await post('/disconnect');

    const receipts = (await post('/receipts')).body.data;
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({
      id: receiptId,
      store: 'Zalando',
      total: 50000,
      attachment: { name: 'order.pdf', type: 'application/pdf' },
    });
    expect((await post('/attachment', { receiptId })).body.data).toEqual({
      content,
    });

    await post('/upload-delete', { receiptId });
    expect((await post('/receipts')).body.data).toEqual([]);
    expect((await post('/attachment', { receiptId })).body.reason).toBe(
      'receipt-not-found',
    );
  });

  it.each([
    [
      { content: Buffer.from('<script>').toString('base64') },
      'receipt-file-type',
    ],
    [{ date: '2026-02-30' }, 'receipt-invalid'],
    [{ total: 1.5 }, 'receipt-invalid'],
    [{ store: ' ' }, 'receipt-invalid'],
  ])('refuses the upload %j', async (changes, reason) => {
    const response = await post('/upload', {
      store: 'Zalando',
      date: '2026-12-24',
      total: 49400,
      fileName: 'order.pdf',
      content: Buffer.from('%PDF-1.4').toString('base64'),
      ...changes,
    });
    expect(response.status).toBe(400);
    expect(response.body.reason).toBe(reason);
  });

  it('requires a session', async () => {
    const res = await post('/receipts', {}, 'invalid');
    expect(res.status).toBe(401);
  });

  it('only gives access to users of the budget', async () => {
    const res = await post('/receipts', {}, 'valid-token-user');
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe('file-access-denied');
  });

  it(
    'logs in with a code and downloads every page of receipts',
    { timeout: 15_000 },
    async () => {
      nexi.receiptCount = 250;

      const login = await post('/login', { identifier: ' +4512345678 ' });
      expect(login.body.data).toEqual({ step: 'otp' });
      const verify = await post('/verify-otp', { code: '123456' });
      expect(verify.status).toBe(200);

      const status = await waitForSync();
      expect(status).toMatchObject({
        isConnected: true,
        identifier: '+4512345678',
        receiptCount: 250,
        sync: { done: 250, total: 250, skipped: 0, error: null },
      });
      expect(status.lastSyncedAt).toEqual(expect.any(Number));
    },
  );

  it('never sends the login tokens to the client', async () => {
    const responses = [await post('/login', { identifier: '+4512345678' })];
    responses.push(await post('/verify-otp', { code: '123456' }));
    await waitForSync();
    responses.push(await post('/status'));

    for (const { text } of responses) {
      expect(text).not.toMatch(/otp-token|access-|refresh-/);
    }
  });

  it('keeps the line totals and order but not the image', async () => {
    await logIn();
    await waitForSync();

    const { body } = await post('/receipts');
    expect(body.data).toHaveLength(3);
    expect(body.data[0]).toEqual({
      id: expect.any(String),
      store: 'Netto',
      address: 'Duevej 1',
      date: '2026-04-19',
      time: '12:30',
      currency: null,
      total: 2250,
      lines: [
        { name: 'SKYR', count: 2, amount: 2450 },
        { name: 'Rabat', count: 1, amount: -200 },
      ],
    });
  });

  it('only downloads new receipts on the next sync', async () => {
    await logIn();
    await waitForSync();
    nexi.receiptCount = 5;
    nexi.detailRequests = 0;

    await post('/sync');

    expect((await waitForSync()).receiptCount).toBe(5);
    expect(nexi.detailRequests).toBe(2);
  });

  it('renews an expired token once for all parallel downloads', async () => {
    await logIn();
    await waitForSync();
    nexi.receiptCount = 60;
    nexi.accessToken = 'expired-everything-else';

    await post('/sync');

    const status = await waitForSync();
    expect(status.sync.error).toBeNull();
    expect(status.receiptCount).toBe(60);
    expect(nexi.refreshCount).toBe(1);
  });

  it('asks for a new login but keeps receipts when the session is lost', async () => {
    await logIn();
    await waitForSync();
    nexi.accessToken = 'revoked';
    nexi.refreshToken = 'revoked';

    await post('/sync');

    expect(await waitForSync()).toMatchObject({
      isConnected: false,
      identifier: '+4512345678',
      receiptCount: 3,
      sync: { error: 'nexi-session-expired' },
    });
  });

  it('rejects a wrong code and allows another attempt', async () => {
    await post('/login', { identifier: '+4512345678' });
    const wrong = await post('/verify-otp', { code: '000000' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.reason).toBe('nexi-invalid-code');

    const right = await post('/verify-otp', { code: '123456' });
    expect(right.status).toBe(200);
    await waitForSync();
  });

  it('reports logins that fail, are missing or are blocked', async () => {
    const unknown = await post('/login', { identifier: 'unknown' });
    expect(unknown.body.reason).toBe('nexi-invalid-login');

    const missing = await post('/verify-otp', { code: '123456' });
    expect(missing.body.reason).toBe('nexi-login-expired');

    nexi.isBlocked = true;
    const blocked = await post('/login', { identifier: '+4512345678' });
    expect(blocked.body.reason).toBe('nexi-blocked');
  });

  it('does not mix receipts from two Nexi accounts', async () => {
    await logIn('+4511111111');
    await waitForSync();
    nexi.receiptCount = 1;

    await logIn('+4522222222');

    expect(await waitForSync()).toMatchObject({
      identifier: '+4522222222',
      receiptCount: 1,
    });
  });

  it('removes the login and the receipts on disconnect', async () => {
    await logIn();
    await waitForSync();

    await post('/disconnect');

    expect((await post('/status')).body.data).toMatchObject({
      isConnected: false,
      identifier: null,
      receiptCount: 0,
    });
  });

  it('stores item types and warranties until disconnecting', async () => {
    await logIn();
    await waitForSync();

    await post('/item-type', { item: 'skyr', type: 'dairy-eggs' });
    await post('/item-type', { item: 'rabat', type: 'other' });
    await post('/item-type', { item: 'rabat', type: null });
    const warranty = {
      receiptId: 'r1',
      line: 0,
      years: 2,
      isReminderDismissed: false,
    };
    await post('/warranty', { ...warranty, line: 1 });
    await post('/warranty', { ...warranty, line: 1, years: null });
    const { body } = await post('/warranty', warranty);
    expect(body.data).toEqual({
      itemTypes: { skyr: 'dairy-eggs' },
      warranties: [warranty],
    });

    await post('/disconnect');
    expect((await post('/annotations')).body.data).toEqual({
      itemTypes: {},
      warranties: [],
    });
  });

  it('refuses warranties for lines that do not exist', async () => {
    await logIn();
    await waitForSync();

    for (const invalid of [{ receiptId: 'x' }, { line: 9 }, { years: 0 }]) {
      const res = await post('/warranty', {
        receiptId: 'r1',
        line: 0,
        years: 2,
        ...invalid,
      });
      expect(res.statusCode).toBe(400);
    }
  });
});
