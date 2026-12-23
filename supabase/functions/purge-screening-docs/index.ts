// pg_net sends only a dedicated secret. The database selects and locks
// candidates. No request field can supply paths, dates or a retention period.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleScreeningPurge } from '../_shared/screeningPurge.ts';

Deno.serve((req) =>
  handleScreeningPurge(req, Deno.env.get('SCREENING_RETENTION_SECRET') ?? '', () =>
    createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    ),
  ),
);
