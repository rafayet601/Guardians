import { handleScreeningPurge } from './screeningPurge.ts';

const batch = '11111111-0000-0000-0000-000000000001';
const owner = '11111111-0000-0000-0000-000000000002';
const item = { batch_id: batch, user_id: owner, path: owner + '/front.jpg' };
const secret = 'test-secret';

function assert(value: unknown): asserts value {
  if (!value) throw new Error('Unexpected cleanup result');
}

function run(
  rows: unknown[],
  options: { header?: string; failed?: boolean; partial?: boolean } = {},
) {
  const requests: string[] = [];
  const removed: string[] = [];
  const req = new Request('https://example.test/', {
    method: 'POST',
    headers: { 'x-screening-retention-secret': options.header ?? secret },
    body: JSON.stringify({ paths: ['untrusted/path.jpg'], retention_days: 0 }),
  });
  const response = handleScreeningPurge(req, secret, () => ({
    rpc(name, params) {
      requests.push(name);
      if (name === 'claim_screening_doc_purge') {
        assert(params === undefined);
        return Promise.resolve({ data: rows, error: null });
      }
      assert(name === 'finish_screening_doc_purge' && params?.p_batch_id === batch);
      return Promise.resolve({ data: !options.partial, error: null });
    },
    storage: {
      from(bucket) {
        assert(bucket === 'screening-docs');
        return {
          remove(paths) {
            removed.push(...paths);
            return Promise.resolve({ error: options.failed ? item.path : null });
          },
        };
      },
    },
  }));
  return { requests, removed, response };
}

Deno.test('purge accepts only a dedicated server secret and trusts no request fields', async () => {
  const denied = run([item], { header: 'wrong' });
  assert((await denied.response).status === 401 && !denied.requests.length);
  const empty = run([]);
  assert((await empty.response).ok && !empty.removed.length);
  const ok = run([item]);
  assert((await ok.response).ok && ok.requests.length === 2);
  assert(ok.removed.length === 1 && ok.removed[0] === item.path);
});

Deno.test('invalid or mixed claims fail before any file is touched', async () => {
  for (
    const invalid of [
      { ...item, user_id: batch },
      { ...item, batch_id: owner },
      { ...item, path: owner + '/%2e%2e/front.jpg' },
      { ...item, path: owner + '/../front.jpg' },
      { ...item, path: owner + '//front.jpg' },
    ]
  ) {
    const check = run([item, invalid]);
    assert((await check.response).status === 500 && !check.removed.length);
  }
});

Deno.test('failures and partial cleanup return errors without leaking paths', async () => {
  const failure = run([item], { failed: true });
  const response = await failure.response;
  assert(response.status === 500 && failure.requests.length === 1);
  assert(!(await response.text()).includes(owner));
  const partial = run([item], { partial: true });
  assert((await partial.response).status === 500 && partial.requests.length === 2);
});
