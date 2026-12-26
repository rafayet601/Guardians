import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type OAuthProvider = 'google' | 'apple';

/** Public provider availability, never provider secrets or management credentials. */
export async function getOAuthProviders(): Promise<OAuthProvider[]> {
  if (!env.isConfigured) return [];
  const response = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: env.supabaseAnonKey },
  });
  if (!response.ok) throw new Error('Sign-in options are temporarily unavailable.');
  const settings = await response.json();
  return (['google', 'apple'] as const).filter(
    (provider) => settings.external?.[provider] === true,
  );
}

export async function getOAuthSignInUrl(provider: OAuthProvider, redirectTo: string) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error('Could not start sign-in. Please try again.');
  return data.url;
}

/**
 * Supabase's shared updateUser() resolves storage again during the write.
 * Pin this one password update to the already checked bearer so another
 * browser tab cannot change the account targeted by an in-flight reset.
 */
export async function updateRecoveredPassword(
  userId: string,
  accessToken: string,
  password: string,
) {
  const response = await fetch(`${env.supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Supabase-Api-Version': '2024-01-01',
    },
    redirect: 'error',
    body: JSON.stringify({ password }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.id !== userId) {
    // Keep user records and upstream messages out of UI errors.
    throw Object.assign(new Error('Password update unavailable'), {
      status: response.status,
      code: body?.error_code ?? body?.code,
    });
  }
}
