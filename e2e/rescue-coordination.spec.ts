import { expect, test } from '@playwright/test';
import { ME, OTHER, SIGHTING_ID, USER, hoursAgo, sighting, signIn } from './helpers/mockBackend';

const reporter = { ...USER, id: OTHER, email: 'reporter@example.test' };
const detail = `/sighting/${SIGHTING_ID}`;
const api = 'https://release-test.supabase.co';

test('a Guardian can retry a failed update and the reporter sees the rescue through to safety', async ({
  browser,
  page,
  baseURL,
}) => {
  const reporterPage = await browser.newPage({ baseURL });
  const guardian = { id: ME, username: 'Casey', avatar_url: null, level: 1 };
  let status = 'spotted';
  const updates: Record<string, unknown>[] = [];
  const read = (viewer: string) => {
    const claimed = status !== 'spotted';
    return sighting({
      status,
      is_precise: viewer === OTHER || claimed,
      claimed_by: claimed ? ME : null,
      claimed_at: claimed ? hoursAgo(0) : null,
      claimer: claimed ? guardian : null,
      updated_at: hoursAgo(0),
    });
  };
  const tables = { sighting_updates: () => updates };
  const { calls } = await signIn(page, {
    sighting: () => read(ME),
    tables,
    rpc: {
      claim_sighting: () => {
        status = 'claimed';
        return { json: read(ME) };
      },
      update_sighting_status: (body) => {
        status = String(body.p_new_status);
        return { json: read(ME) };
      },
    },
  });
  await signIn(reporterPage, { user: reporter, sighting: () => read(OTHER), tables });
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.accept();
  });
  const attempts: Record<string, unknown>[] = [];
  await page.route(`${api}/rest/v1/sighting_updates?**`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON();
    attempts.push(body);
    if (attempts.length === 1) return route.abort('failed');
    const update = { ...body, id: 'update-1', created_at: hoursAgo(0), author: guardian };
    updates.push(update);
    return route.fulfill({ status: 201, json: update });
  });
  try {
    // Distinct browser contexts keep the two localStorage sessions independent.
    await Promise.all([page.goto(detail), reporterPage.goto(detail)]);
    await expect(reporterPage.getByText('Your report is live', { exact: true })).toBeVisible();
    await expect(page.getByText(/Approximate area/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Get directions/ })).toHaveCount(0);
    await page.getByRole('button', { name: /Claim this rescue/ }).click();
    await expect(page.getByText('You are the assigned guardian')).toBeVisible();
    await expect(page.getByRole('button', { name: /Get directions/ })).toBeVisible();
    await page.getByRole('button', { name: /Mark as Rescue in progress/ }).click();

    const note = 'I have the cat in a carrier and am heading to the vet.';
    const input = page.getByPlaceholder('Add an update or comment…');
    const send = page.getByRole('button', { name: 'Send comment' });
    await input.fill(note);
    await send.click();
    await expect.poll(() => dialogs.some((d) => d.includes('Could not post'))).toBe(true);
    await expect(input).toHaveValue(note);
    expect(updates).toHaveLength(0);
    // Expo's development error toast covers the bottom of the viewport
    // during a simulated outage. Retry using the button's keyboard action.
    await expect(send).toBeEnabled();
    await send.press('Enter');
    await expect(input).toHaveValue('');
    await expect(page.getByText(note, { exact: true })).toHaveCount(1);
    const comment = { sighting_id: SIGHTING_ID, author_id: ME, type: 'comment', body: note };
    expect(attempts).toEqual([comment, comment]);

    await reporterPage.reload();
    await expect(reporterPage.getByText('Casey is assigned')).toBeVisible();
    await expect(reporterPage.getByText(note, { exact: true })).toBeVisible();
    await expect(reporterPage.getByText('You are the assigned guardian')).toHaveCount(0);

    await page.getByRole('button', { name: /Mark as Safe/ }).click();
    const safe = 'Rescue journey: Safe, step 3 of 5';
    await expect(page.getByLabel(safe)).toBeVisible();
    await reporterPage.reload();
    await expect(reporterPage.getByLabel(safe)).toBeVisible();
    expect(calls.filter(({ fn }) => fn === 'claim_sighting')).toEqual([
      { fn: 'claim_sighting', body: { p_sighting: SIGHTING_ID } },
    ]);
    expect(
      calls.filter(({ fn }) => fn === 'update_sighting_status').map(({ body }) => body),
    ).toEqual([
      { p_sighting: SIGHTING_ID, p_new_status: 'in_rescue' },
      { p_sighting: SIGHTING_ID, p_new_status: 'safe' },
    ]);
  } finally {
    await reporterPage.close();
  }
});

test('switching accounts in the same tab clears the previous Guardian’s personal activity', async ({
  page,
}) => {
  const firstReport = sighting({ reporter_id: ME, title: 'Cat at the library' });
  const nextReport = sighting({ reporter_id: OTHER, title: 'Kitten at the market' });
  let actor = USER;
  await signIn(page, {
    tables: {
      profiles: () => ({
        ...actor,
        username: actor.id === ME ? 'Casey' : 'Jo',
        points: 0,
        level: 1,
        is_guardian: true,
        reports_count: 1,
        rescues_count: 0,
        adoptions_count: 0,
      }),
      sightings: () => [actor.id === ME ? firstReport : nextReport],
    },
  });
  await page.route(`${api}/auth/v1/user`, (route) => route.fulfill({ json: actor }));
  await page.route(`${api}/auth/v1/token?**`, (route) => {
    expect(route.request().postDataJSON().email).toBe(reporter.email);
    actor = reporter;
    return route.fulfill({
      json: {
        access_token: 'second-test-token',
        refresh_token: 'second-test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user: reporter,
      },
    });
  });
  await page.goto('/');
  await expect(page.getByText('Welcome, Casey')).toBeVisible();
  await expect(page.getByText(firstReport.title, { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: /Profile/ }).click();
  await page.getByLabel('Settings', { exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  expect(await page.evaluate(() => localStorage.getItem('sb-release-test-auth-token'))).toBeNull();
  // Stay in the same JS runtime so an account cache leak cannot hide behind a page reload.
  await page.getByRole('button', { name: 'I already have an account' }).click();
  await page.getByLabel('Email', { exact: true }).fill(reporter.email);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Welcome, Jo')).toBeVisible();
  await expect(page.getByText(nextReport.title, { exact: true })).toBeVisible();
  await expect(page.getByText('Welcome, Casey')).toHaveCount(0);
  await expect(page.getByText(firstReport.title, { exact: true })).toHaveCount(0);
});
