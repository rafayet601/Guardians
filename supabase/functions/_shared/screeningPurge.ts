import { screeningDocPaths } from './screening.ts';
import { hasWebhookSecret } from './webhook.ts';

interface PurgeClient {
  rpc(
    name: string,
    params?: Record<string, string>,
  ): PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from(bucket: string): {
      remove(paths: string[]): PromiseLike<{ error: unknown }>;
    };
  };
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function handleScreeningPurge(
  req: Request,
  secret: string,
  connect: () => PurgeClient,
): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (!hasWebhookSecret(req, 'x-screening-retention-secret', secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const admin = connect();
    const { data, error } = await admin.rpc('claim_screening_doc_purge');
    if (error || !Array.isArray(data) || data.length > 64) throw new Error();
    if (!data.length) return Response.json({ removed: 0 });

    const batch = data[0]?.batch_id;
    const paths: string[] = [];
    for (const row of data) {
      if (
        typeof batch !== 'string' ||
        !uuid.test(batch) ||
        row?.batch_id !== batch ||
        typeof row.user_id !== 'string' ||
        !uuid.test(row.user_id) ||
        !screeningDocPaths([row.path], row.user_id)
      )
        throw new Error();
      paths.push(row.path);
    }

    const result = await admin.storage.from('screening-docs').remove(paths);
    if (result.error) throw new Error();
    const finish = await admin.rpc('finish_screening_doc_purge', { p_batch_id: batch });
    if (finish.error || finish.data !== true) throw new Error();
    return Response.json({ removed: paths.length });
  } catch {
    // DB retries leases after ten minutes. Never emit IDs or paths.
    return Response.json({ error: 'Screening document cleanup failed' }, { status: 500 });
  }
}
