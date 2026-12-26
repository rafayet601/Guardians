import { expect, test } from '@playwright/test';
import { sighting, SIGHTING_ID, USER } from './helpers/mockBackend';

test('a shared report opens after sign-in without fetching private records first', async ({
  page,
}) => {
  const reads: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://release-test.supabase.co/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/rest/')) reads.push(path);
    if (path.endsWith('/auth/v1/token')) {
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
    if (path.endsWith('/get_sighting_detail')) {
      expect(request.postDataJSON().p_sighting).toEqual(SIGHTING_ID);
      return route.fulfill({ json: sighting() });
    }
    const json = path.endsWith('/user')
      ? USER
      : path.endsWith('/profiles')
        ? { ...USER, username: 'Reader', points: 0, level: 1, is_guardian: true }
        : path.endsWith('/is_moderator')
          ? false
          : [];
    return route.fulfill({ json });
  });

  await page.goto(`/sighting/${SIGHTING_ID}?next=https://example.invalid/#private`);
  await page.getByRole('button', { name: 'I already have an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill(USER.email);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  expect(reads).toEqual([]);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/sighting/${SIGHTING_ID}$`));
  await expect(page.getByText('Orange tabby by the park', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Orange tabby by the park', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.getByText('How will you help today?')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a signed-out visitor can get help without making any private API calls', async ({ page }) => {
  const calls: string[] = [];
  await page.route('https://release-test.supabase.co/**', async (route) => {
    calls.push(new URL(route.request().url()).pathname);
    await route.fulfill({ json: [] });
  });
  await page.goto('/adopt/screening');
  await page.getByRole('link', { name: 'Support', exact: true }).click();
  await expect(page.getByText('Guardians support', { exact: true })).toBeVisible();
  expect(calls).toEqual([]);
});
