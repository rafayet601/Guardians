function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test('only the first result of an open screening session can change a decision', async () => {
  const originalServe = Deno.serve;
  const originalEnvGet = Deno.env.get;
  const originalFetch = globalThis.fetch;
  const env: Record<string, string> = {
    SUPABASE_URL: 'https://screening-test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
    SCREENING_WEBHOOK_SECRET: 'test-secret',
  };
  const session = {
    id: 'test-screening',
    id_session_id: 'current',
    status: 'pending',
    id_status: 'pending',
    reasons: [] as string[],
    updated_at: '2026-10-01T00:00:00Z',
  };
  let row = session;
  let concurrentUpdate: typeof session | null = null;
  let writes = 0;
  let handler: Deno.ServeHandler | undefined;
  try {
    Deno.serve = ((fn: Deno.ServeHandler) => {
      handler = fn;
      return {};
    }) as typeof Deno.serve;
    Deno.env.get = (key: string) => env[key];
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      assert(url.pathname === '/rest/v1/adopter_screenings', 'Unexpected request');
      if (request.method === 'GET') return Response.json(row);
      assert(request.method === 'PATCH', 'Expected a conditional update');
      writes++;
      if (concurrentUpdate) {
        row = concurrentUpdate;
        concurrentUpdate = null;
      }
      for (const key of ['id', 'status', 'id_status', 'id_session_id', 'updated_at'] as const) {
        const filter = url.searchParams.get(key);
        assert(filter !== null, 'Missing concurrency guard for ' + key);
        if (filter !== 'eq.' + row[key]) return Response.json([]);
      }
      row = { ...row, ...(await request.json()) };
      return Response.json([{ id: row.id }]);
    };
    await import('../screening-webhook/index.ts');
    const deliver = async (id_status: string, id_session_id = 'current') => {
      if (!handler) throw new Error('Webhook not registered');
      const response = await handler(
        new Request('https://example.test/screening-webhook', {
          method: 'POST',
          headers: { 'x-screening-webhook-secret': env.SCREENING_WEBHOOK_SECRET },
          body: JSON.stringify({
            user_id: '00000000-0000-0000-0000-000000000001',
            id_session_id,
            id_status,
            reason: 'Review needed',
          }),
        }),
        {} as Deno.ServeHandlerInfo,
      );
      return response.status;
    };
    assert((await deliver('verified', 'old')) === 403 && writes === 0, 'Wrong session accepted');
    assert((await deliver('verified')) === 200 && row.status === 'approved', 'Approval failed');
    const approved = row;
    for (const status of ['approved', 'rejected', 'expired', 'needs_review']) {
      row = { ...approved, status };
      assert((await deliver('verified')) === 200, 'Duplicate was not acknowledged');
      assert((await deliver('failed')) === 200, 'Late delivery was not acknowledged');
    }
    assert(writes === 1, 'A final status or verified ID was overwritten');

    row = session;
    await deliver('failed');
    await deliver('failed');
    assert(row.reasons.length === 1 && writes === 2, 'Duplicate reasons were appended');
    row = session;
    concurrentUpdate = approved;
    assert((await deliver('failed')) === 200 && row === approved, 'Decision race was lost');
    row = session;
    concurrentUpdate = { ...session, updated_at: '2026-10-02T00:00:00Z' };
    assert((await deliver('verified')) === 409 && row.status === 'pending', 'Stale update won');
  } finally {
    Deno.serve = originalServe;
    Deno.env.get = originalEnvGet;
    globalThis.fetch = originalFetch;
  }
});
