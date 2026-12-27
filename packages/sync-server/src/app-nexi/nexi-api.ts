// Client for the API behind the Nexi Smart Receipt (Storebox) app. It is not a
// documented API, so expect to revisit this when the app changes.

const REQUEST_TIMEOUT_MS = 30_000;

export type NexiErrorReason =
  | 'nexi-blocked'
  | 'nexi-invalid-code'
  | 'nexi-invalid-login'
  | 'nexi-session-expired'
  | 'nexi-terms-required'
  | 'nexi-unavailable'
  | 'nexi-unexpected-response';

export class NexiError extends Error {
  reason: NexiErrorReason;

  constructor(reason: NexiErrorReason) {
    super(reason);
    this.reason = reason;
  }
}

export type NexiTokens = {
  accessToken: string;
  refreshToken: string | null;
};

export type NexiLoginStep =
  | { step: 'otp'; otpToken: string }
  | { step: 'password' }
  | { step: 'done'; tokens: NexiTokens };

type JsonObject = Record<string, unknown>;

function getBaseUrl() {
  return (
    process.env.ACTUAL_NEXI_API_URL || 'https://mobile-api.storebox.com'
  ).replace(/\/+$/, '');
}

async function request(
  path: string,
  { body, accessToken }: { body?: JsonObject; accessToken?: string } = {},
): Promise<{ status: number; json: JsonObject }> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(getBaseUrl() + path, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        appVersion: 'android-v5.30.10',
        'User-Agent': 'Ktor client',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    text = await res.text();
  } catch {
    throw new NexiError('nexi-unavailable');
  }

  // The API sits behind a bot filter. We never try to get past a challenge.
  if (res.headers.has('x-amzn-waf-action') || res.status === 405) {
    throw new NexiError('nexi-blocked');
  }
  if (res.status >= 500 || res.status === 429) {
    throw new NexiError('nexi-unavailable');
  }

  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    if (res.ok) {
      throw new NexiError('nexi-unexpected-response');
    }
  }
  return {
    status: res.status,
    json: json && typeof json === 'object' ? { ...json } : {},
  };
}

/** Finds the first of the keys that is set, also when it is nested */
function getString(json: JsonObject, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = json[key];
    if (typeof value === 'string' && value) {
      return value;
    }
  }
  for (const value of Object.values(json)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = getString({ ...value }, ...keys);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}

function createUnexpectedLoginError(json: JsonObject): NexiError {
  // Only the names: the values may contain tokens
  console.log(`Unexpected Nexi login fields: ${Object.keys(json).join(', ')}`);
  return new NexiError('nexi-unexpected-response');
}

function parseTokens(json: JsonObject): NexiTokens | null {
  const accessToken = getString(json, 'accessToken');
  return accessToken
    ? { accessToken, refreshToken: getString(json, 'refreshToken') }
    : null;
}

function requireTokens(json: JsonObject): NexiTokens {
  const tokens = parseTokens(json);
  if (!tokens) {
    throw json.needsTermsAcceptance === true
      ? new NexiError('nexi-terms-required')
      : createUnexpectedLoginError(json);
  }
  return tokens;
}

export async function startLogin(identifier: string): Promise<NexiLoginStep> {
  const { status, json } = await request('/api/auth/login', {
    body: { identifier },
  });
  if (status >= 400) {
    throw new NexiError('nexi-invalid-login');
  }

  const tokens = parseTokens(json);
  if (tokens) {
    return { step: 'done', tokens };
  }
  const otpToken = getString(json, 'otpToken', 'token', 'loginToken');
  if (otpToken) {
    return { step: 'otp', otpToken };
  }
  const next =
    getString(json, 'type', 'status', 'nextStep', 'next', 'state', 'result') ??
    '';
  if (/password/i.test(next)) {
    return { step: 'password' };
  }
  throw json.needsTermsAcceptance === true || /terms/i.test(next)
    ? new NexiError('nexi-terms-required')
    : createUnexpectedLoginError(json);
}

export async function verifyOtp(
  otpToken: string,
  code: string,
): Promise<NexiTokens> {
  const { status, json } = await request('/api/auth/verify-otp', {
    body: { token: otpToken, code },
  });
  if (status >= 400) {
    throw new NexiError('nexi-invalid-code');
  }
  return requireTokens(json);
}

export async function loginWithPassword(
  identifier: string,
  password: string,
): Promise<NexiTokens> {
  const { status, json } = await request('/api/auth/password/login', {
    body: { identifier, password },
  });
  if (status >= 400) {
    throw new NexiError('nexi-invalid-login');
  }
  return requireTokens(json);
}

async function refreshTokens(refreshToken: string): Promise<NexiTokens> {
  const { status, json } = await request('/api/auth/refresh', {
    body: { refreshToken },
  });
  if (status >= 400) {
    throw new NexiError('nexi-session-expired');
  }
  const tokens = requireTokens(json);
  // The old refresh token stays valid when no new one is handed out.
  return { ...tokens, refreshToken: tokens.refreshToken ?? refreshToken };
}

/**
 * Returns a GET function for authenticated calls. Expired access tokens are
 * renewed once and shared: refresh tokens can be single-use, so parallel
 * requests must never each spend one.
 */
export function createSession(
  initialTokens: NexiTokens,
  onTokens: (tokens: NexiTokens) => void,
) {
  let tokens = initialTokens;
  let refreshing: Promise<void> | null = null;

  async function refresh() {
    if (!tokens.refreshToken) {
      throw new NexiError('nexi-session-expired');
    }
    tokens = await refreshTokens(tokens.refreshToken);
    onTokens(tokens);
  }

  return async function get(path: string): Promise<JsonObject> {
    const usedToken = tokens.accessToken;
    let response = await request(path, { accessToken: usedToken });

    if (response.status === 401) {
      if (tokens.accessToken === usedToken) {
        refreshing ??= refresh().finally(() => {
          refreshing = null;
        });
        await refreshing;
      }
      response = await request(path, { accessToken: tokens.accessToken });
      if (response.status === 401) {
        throw new NexiError('nexi-session-expired');
      }
    }

    if (response.status >= 400) {
      throw new NexiError(
        response.status === 403 ? 'nexi-blocked' : 'nexi-unexpected-response',
      );
    }
    return response.json;
  };
}
