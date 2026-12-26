import { expect, test, type Page } from '@playwright/test';

import { USER } from './helpers/mockBackend';

// Use the real Supabase JS client and its browser PKCE storage, with only
// synthetic service responses. Never submit test credentials to a live project.
async function mockAuth(page: Page) {
  const calls = { updates: 0, exchanges: 0, redirect: '', challenge: false };
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });
  await page.route('https://*.supabase.co/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== 'release-test.supabase.co') return route.abort();
    const path = url.pathname;
    if (path === '/auth/v1/recover' || path === '/auth/v1/signup') {
      calls.redirect = url.searchParams.get('redirect_to') ?? '';
      calls.challenge = Boolean(request.postDataJSON().code_challenge);
      return route.fulfill({ json: path.endsWith('signup') ? USER : {} });
    }
    if (path === '/auth/v1/token') {
      calls.exchanges++;
      expect(url.searchParams.get('grant_type')).toBe('pkce');
      expect(Boolean(request.postDataJSON().code_verifier)).toBe(true);
      return route.fulfill({
        json: {
          token_type: 'bearer',
          access_token: 'fixture-access-token',
          refresh_token: 'fixture-refresh-token',
          expires_in: 3600,
          user: USER,
        },
      });
    }
    if (path === '/auth/v1/user' && request.method() === 'PUT') {
      calls.updates++;
      expect(request.headers().authorization === 'Bearer fixture-access-token').toBe(true);
      expect(request.postDataJSON().password === 'fixture-updated-password').toBe(true);
    }
    const json =
      path === '/auth/v1/user'
        ? USER
        : path.endsWith('/profiles')
          ? { ...USER, username: 'Reader', points: 0, level: 1, is_guardian: true }
          : path.endsWith('/is_moderator')
            ? false
            : [];
    return route.fulfill({ json });
  });
  return { calls, dialogs };
}

test('a direct reset request and same-browser email link update the verified account', async ({
  page,
  baseURL,
}) => {
  const { calls, dialogs } = await mockAuth(page);
  await page.goto('/forgot-password');
  await page.getByLabel('Email', { exact: true }).fill(USER.email);
  await page.getByLabel('Email', { exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(calls.redirect).toBe(`${baseURL}/reset`);
  expect(calls.challenge).toBe(true);
  expect(dialogs[0]).toContain('Check your email');

  await page.goto('/reset?code=fixture-recovery');
  await page.getByLabel('New password', { exact: true }).fill('fixture-updated-password');
  await expect(page).toHaveURL(/\/reset$/);
  await page.getByLabel('Confirm password', { exact: true }).fill('fixture-updated-password');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect.poll(() => dialogs.at(-1)).toContain('Password updated');
  expect(calls.exchanges).toBe(1);
  expect(calls.updates).toBe(1);
});

test('a sign-up code does not authorize a password reset', async ({ page, baseURL }) => {
  const { calls } = await mockAuth(page);
  await page.goto('/sign-up');
  await page.getByLabel('Username', { exact: true }).fill('fixture_user');
  await page.getByLabel('Email', { exact: true }).fill(USER.email);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(calls.redirect).toBe(`${baseURL}/confirm`);
  expect(calls.challenge).toBe(true);
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(USER.email);
  await page.goto('/reset?code=fixture-registration');
  await expect(page.getByText('Reset link could not be verified')).toBeVisible();
  await expect(page).toHaveURL(/\/reset$/);
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  expect(calls.exchanges).toBe(1);
  expect(calls.updates).toBe(0);
});
