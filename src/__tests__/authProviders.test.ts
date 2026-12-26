import { getOAuthProviders, getOAuthSignInUrl, updateRecoveredPassword } from '@/api/auth';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/env', () => ({
  env: {
    isConfigured: true,
    supabaseUrl: 'https://test.supabase.co',
    supabaseAnonKey: 'public-key',
  },
}));
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithOAuth: jest.fn() } } }));
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('only exposes providers explicitly enabled by the linked backend', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ external: { google: true, apple: false, github: true } }),
  });
  await expect(getOAuthProviders()).resolves.toEqual(['google']);
  expect(fetch).toHaveBeenCalledWith(
    'https://test.supabase.co/auth/v1/settings',
    expect.objectContaining({ headers: { apikey: 'public-key' } }),
  );
});

test('failed provider settings remain an error rather than pretending providers are disabled', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({ ok: false });
  await expect(getOAuthProviders()).rejects.toThrow('temporarily unavailable');
});

test('requests an explicit callback and controls browser navigation', async () => {
  jest.mocked(supabase.auth.signInWithOAuth).mockResolvedValue({
    data: { provider: 'google', url: 'https://example/authorize' },
    error: null,
  });
  await expect(getOAuthSignInUrl('google', 'guardians://oauth-callback')).resolves.toBe(
    'https://example/authorize',
  );
  expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: { redirectTo: 'guardians://oauth-callback', skipBrowserRedirect: true },
  });
});

test('password update pins the checked bearer and rejects unexpected account results', async () => {
  globalThis.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'alice' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'bob' }) });
  await updateRecoveredPassword('alice', 'synthetic-token', 'fixture-password');
  expect(fetch).toHaveBeenCalledWith(
    'https://test.supabase.co/auth/v1/user',
    expect.objectContaining({
      method: 'PUT',
      redirect: 'error',
      headers: expect.objectContaining({
        apikey: 'public-key',
        Authorization: 'Bearer synthetic-token',
      }),
      body: JSON.stringify({ password: 'fixture-password' }),
    }),
  );
  await expect(
    updateRecoveredPassword('alice', 'synthetic-token', 'fixture-password'),
  ).rejects.toThrow('unavailable');
});

test('password update errors expose only a code and status', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 422,
    json: async () => ({ error_code: 'same_password', message: 'sensitive service details' }),
  });
  await expect(
    updateRecoveredPassword('alice', 'synthetic-token', 'fixture-password'),
  ).rejects.toMatchObject({
    status: 422,
    code: 'same_password',
    message: 'Password update unavailable',
  });
});
