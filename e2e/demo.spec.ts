import { test, expect } from '@playwright/test';

test('a visitor can finish a practice rescue without signing in or saving anything', async ({
  page,
}) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('.supabase.co/'))
      writes.push(request.url());
  });
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Try a sample rescue' }).click();
  await expect(page.getByText('This is a practice case. Nothing is saved or sent.')).toBeVisible();
  for (const name of [
    'Claim this sample rescue',
    'Post a sample update',
    'Confirm the sample handover',
  ]) {
    await page.getByRole('button', { name }).click();
  }
  await expect(page.getByText('Mango is home')).toBeVisible();
  await page.getByRole('button', { name: 'Finish the tour' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  expect(writes).toEqual([]);
});
