import type { EmailOtpType } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

export type AuthLinkPurpose = 'oauth' | 'confirmation' | 'recovery';

const EMAIL_TYPES: readonly string[] = [
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
];
const AUTH_KEYS = ['code', 'token_hash', 'type', 'access_token', 'refresh_token'] as const;
const MAX_URL_LENGTH = 16_384;
const MAX_EXCHANGES = 32;
const EXCHANGE_TTL_MS = 5 * 60_000;
type Identity = { userId: string; recovery: boolean };
type Exchange = { promise: Promise<Identity | null>; pending: boolean; expiresAt: number };
const exchanges = new Map<string, Exchange>();

function isEmailType(value: string | undefined): value is EmailOtpType {
  return value !== undefined && EMAIL_TYPES.includes(value);
}

/** Reject ambiguous credentials instead of letting query/fragment order choose them. */
function parseAuthParams(url: string): Map<string, string> | null {
  if (!url || url.length > MAX_URL_LENGTH) return null;
  const fragmentAt = url.indexOf('#');
  const beforeFragment = fragmentAt < 0 ? url : url.slice(0, fragmentAt);
  const queryAt = beforeFragment.indexOf('?');
  const query = queryAt < 0 ? '' : beforeFragment.slice(queryAt + 1);
  const fragment = fragmentAt < 0 ? '' : url.slice(fragmentAt + 1);
  const out = new Map<string, string>();
  for (const segment of [query, fragment]) {
    const params = new URLSearchParams(segment);
    if (['error', 'error_code', 'error_description'].some((key) => params.has(key))) return null;
    for (const key of AUTH_KEYS) {
      const values = params.getAll(key);
      if (values.length > 1 || (values.length && out.has(key))) return null;
      if (values.length) out.set(key, values[0]);
    }
  }
  return out;
}

/** PKCE codes are single use; duplicate callback renders share the same exchange. */
function exchangeCode(code: string): Promise<Identity | null> {
  const now = Date.now();
  for (const [key, entry] of exchanges) {
    if (!entry.pending && entry.expiresAt <= now) exchanges.delete(key);
  }
  const existing = exchanges.get(code);
  if (existing) {
    if (existing.pending) return existing.promise;
    // A consumed code must not report a new sign-in after logout/account switch.
    return existing.promise.then(async (identity) => {
      const { data, error } = await supabase.auth.getSession();
      return !error && identity && data.session?.user.id === identity.userId ? identity : null;
    });
  }
  if (exchanges.size >= MAX_EXCHANGES) {
    const completed = [...exchanges].find(([, entry]) => !entry.pending);
    if (completed) exchanges.delete(completed[0]);
    else return Promise.resolve(null);
  }
  const entry: Exchange = {
    promise: Promise.resolve(null),
    pending: true,
    expiresAt: now + EXCHANGE_TTL_MS,
  };
  // Deferring the call also converts a synchronous SDK failure into a safe result.
  entry.promise = Promise.resolve()
    .then(() => supabase.auth.exchangeCodeForSession(code))
    .then(({ data, error }) => {
      const userId = data.session?.user.id;
      if (error || !userId) return null;
      // Supabase JS reads this marker from its stored PKCE verifier. A URL
      // parameter alone must never turn a sign-in code into a reset link.
      const recovery = 'redirectType' in data && data.redirectType === 'recovery';
      return { userId, recovery };
    })
    .catch(() => null)
    .then((ok) => {
      entry.pending = false;
      entry.expiresAt = Date.now() + EXCHANGE_TTL_MS;
      if (!ok) exchanges.delete(code);
      return ok;
    });
  exchanges.set(code, entry);
  return entry.promise;
}

/**
 * Establish a session without logging credentials or provider errors. Typed
 * email links must match the caller's purpose. For PKCE use the verifier's
 * recovery marker even when the code was previously exchanged on another route.
 * OAuth requires PKCE; existing email implicit/token-hash links stay supported.
 * Failed exchanges can be retried; successful codes are cached briefly.
 */
async function userFromUrl(url: string, expectedPurpose?: AuthLinkPurpose): Promise<string | null> {
  try {
    const p = parseAuthParams(url);
    if (!p) return null;
    const type = p.get('type');
    if (type !== undefined && !isEmailType(type)) return null;
    if (expectedPurpose === 'oauth' && type !== undefined) return null;
    if (expectedPurpose === 'recovery' && type !== undefined && type !== 'recovery') return null;
    if (expectedPurpose === 'confirmation' && type === 'recovery') return null;

    const code = p.get('code');
    const tokenHash = p.get('token_hash');
    const accessToken = p.get('access_token');
    const refreshToken = p.get('refresh_token');
    const shapes =
      Number(p.has('code')) +
      Number(p.has('token_hash')) +
      Number(p.has('access_token') || p.has('refresh_token'));
    if (shapes !== 1) return null;

    if (code) {
      const identity = await exchangeCode(code);
      if (!identity) return null;
      if (expectedPurpose && identity.recovery !== (expectedPurpose === 'recovery')) return null;
      return identity.userId;
    }
    if (expectedPurpose === 'oauth') return null;
    if (expectedPurpose && !isEmailType(type)) return null;
    if (accessToken && refreshToken) {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      return error ? null : (data.session?.user.id ?? null);
    }
    if (tokenHash && isEmailType(type)) {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      return error ? null : (data.session?.user.id ?? null);
    }
    return null;
  } catch {
    return null;
  }
}

export async function sessionFromUrl(
  url: string,
  expectedPurpose?: AuthLinkPurpose,
): Promise<boolean> {
  return !!(await userFromUrl(url, expectedPurpose));
}

/** Bind the reset form to the account returned by the exchange, never an ambient session. */
export function recoveryUserFromUrl(url: string): Promise<string | null> {
  return userFromUrl(url, 'recovery');
}
