-- 0045: remove ID photos via Storage, never by deleting storage.objects rows.
-- No configuration row ships. The existing job runner stays inert until an
-- operator verifies the matching Edge Function and enables cleanup (README).
create table private.screening_retention_config (
  singleton boolean primary key default true check (singleton),
  retention_days integer not null default 30 check (retention_days = 30),
  edge_url text not null check (edge_url ~ '^https://[a-z0-9-]+[.]supabase[.]co/functions/v1/purge-screening-docs$'),
  webhook_secret text not null check (length(btrim(webhook_secret)) >= 32)
);

-- A path enters this queue at decision or replacement. Reopening a review
-- cancels its timer. Once leased it can never be attached again, even when a
-- delayed worker retries. Drop the raw path on success and keep a digest
-- until account deletion to prevent reuse. No identity details or image data.
create table private.screening_retirements (
  user_id uuid not null references auth.users(id) on delete cascade,
  path_hash bytea primary key,
  path text,
  retired_at timestamptz not null default now(),
  lease_id uuid,
  leased_at timestamptz,
  check (path is null or (
    path_hash = sha256(convert_to(path, 'UTF8'))
    and split_part(path, '/', 1) = user_id::text
    and length(path) <= 1024 and strpos(path, '/') > 0
    and path !~ '(^|/)(\.{1,2})?(/|$)' and strpos(path, chr(92)) = 0
    and path !~ '[ %?#[:cntrl:]]'
  ))
);
create index screening_retirements_due on private.screening_retirements(retired_at)
  where path is not null;
create index screening_retirements_owner on private.screening_retirements(user_id);
alter table private.screening_retention_config enable row level security;
alter table private.screening_retirements enable row level security;
revoke all on private.screening_retention_config, private.screening_retirements
  from public, anon, authenticated, service_role;

-- Capture previous decisions conservatively. For legacy rejections there is
-- no decision timestamp, so use the last update. Never infer one from age for
-- a pending application.
insert into private.screening_retirements (user_id, path_hash, path, retired_at)
select distinct s.user_id, sha256(convert_to(p, 'UTF8')), p,
  case when s.status = 'rejected' then s.updated_at
       else coalesce(s.verified_at, s.updated_at) end
from public.adopter_screenings s cross join lateral unnest(s.id_doc_paths) p
where s.status in ('approved', 'rejected', 'expired');

-- Serialize lazy expiry with resubmission, review and the cleanup worker.
-- A read of a stale approval must never expire a newer decision.
create or replace function public.get_my_screening()
returns public.adopter_screenings
language plpgsql security definer set search_path = '' as $$
declare
  result_row public.adopter_screenings;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select * into result_row from public.adopter_screenings
    where user_id = auth.uid() for update;
  if not found then return null; end if;
  if result_row.status = 'approved' and result_row.expires_at <= now() then
    update public.adopter_screenings set status = 'expired', updated_at = now()
      where id = result_row.id returning * into result_row;
  end if;
  return result_row;
end;
$$;
revoke execute on function public.get_my_screening() from public, anon;
grant execute on function public.get_my_screening() to authenticated;

create function private.track_screening_retirements()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p text;
  k bytea;
begin
  if tg_op = 'UPDATE' then
    foreach p in array old.id_doc_paths loop
      if not (p = any(new.id_doc_paths)) then
        insert into private.screening_retirements (user_id, path_hash, path)
          values (old.user_id, sha256(convert_to(p, 'UTF8')), p)
          on conflict do nothing; -- preserve an earlier decision's deadline
      end if;
    end loop;
  end if;
  foreach p in array new.id_doc_paths loop
    k := sha256(convert_to(p, 'UTF8'));
    if exists (select 1 from private.screening_retirements
               where path_hash = k and leased_at is not null) then
      raise exception 'This ID photo has been retired. Upload a new photo.';
    end if;
    if new.status in ('approved', 'rejected', 'expired') then
      insert into private.screening_retirements (user_id, path_hash, path)
        values (new.user_id, k, p)
        -- A new review can reach the same decision. Approval stamps a
        -- verification time, rejection appends a reason, and an automatic
        -- rejection on resubmission records fresh consent. Expiry, passive
        -- writes and removal of another photo never extend a deadline.
        on conflict (path_hash) do update set retired_at = now()
          where new.status <> 'expired' and (
            old.status is distinct from new.status
            or (new.status = 'approved' and old.verified_at is distinct from new.verified_at)
            or (new.status = 'rejected' and (
              old.reasons is distinct from new.reasons or old.consent_at is distinct from new.consent_at
            ))
          );
    else
      delete from private.screening_retirements where path_hash = k;
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.track_screening_retirements() from public, anon, authenticated;
create trigger track_screening_retirements after insert or update of id_doc_paths, status, verified_at, reasons, consent_at
on public.adopter_screenings for each row execute function private.track_screening_retirements();

-- Keep 0035's full evidence reset. Exempt only a final, unchanged screening
-- losing exactly the paths this transaction has leased for deletion.
create or replace function public.reset_screening_on_evidence_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status in ('approved', 'rejected', 'expired')
     and new.id_doc_paths is distinct from old.id_doc_paths
     and (to_jsonb(new) - 'id_doc_paths') = (to_jsonb(old) - 'id_doc_paths')
     and new.id_doc_paths = array(
       select p from unnest(old.id_doc_paths) with ordinality as d(p, n)
       where not exists (
         select 1 from private.screening_retirements q
          where q.path = p and q.user_id = old.user_id and q.lease_id is not null
            and q.path_hash = sha256(convert_to(p, 'UTF8'))
       ) order by n
     ) then
    return new;
  end if;
  if row(old.full_name, old.dob, old.phone, old.address_line, old.city, old.postal, old.housing, old.landlord_permission, old.household_adults, old.household_children, old.other_pets, old.pets_details, old.vet_name, old.vet_phone, old.experience, old.hours_alone, old.home_visit_consent, old.cruelty_attestation, old.consent, old.consent_version, old.id_doc_paths)
     is distinct from row(new.full_name, new.dob, new.phone, new.address_line, new.city, new.postal, new.housing, new.landlord_permission, new.household_adults, new.household_children, new.other_pets, new.pets_details, new.vet_name, new.vet_phone, new.experience, new.hours_alone, new.home_visit_consent, new.cruelty_attestation, new.consent, new.consent_version, new.id_doc_paths) then
    if new.status not in ('rejected', 'needs_review') then
      new.status := 'pending';
    end if;
    new.id_status := 'pending';
    new.verified_at := null;
    new.expires_at := null;
    new.id_session_id := null;
  end if;
  return new;
end;
$$;
revoke all on function public.reset_screening_on_evidence_change() from public, anon, authenticated;

-- Restrict moderator reads to photos in a live review. An applicant cannot
-- replace a queued object or reuse a path after Storage has removed it.
create function private.screening_photo_in_review(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.adopter_screenings s
     where s.user_id::text = split_part(p_name, '/', 1)
       and s.status in ('pending', 'needs_review') and p_name = any(s.id_doc_paths)
  );
$$;
create function private.screening_photo_available(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from private.screening_retirements
    where path_hash = sha256(convert_to(p_name, 'UTF8'))
  );
$$;
revoke execute on function private.screening_photo_in_review(text),
  private.screening_photo_available(text) from public, anon;
grant execute on function private.screening_photo_in_review(text),
  private.screening_photo_available(text) to authenticated;

alter policy "owners read screening docs" on storage.objects
  using (bucket_id = 'screening-docs' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_moderator()) and private.screening_photo_in_review(name))
  ));
create policy "screening doc names cannot be recycled" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'screening-docs' or private.screening_photo_available(name));
create policy "screening docs cannot be renamed over retired evidence" on storage.objects
  as restrictive for update to authenticated
  using (bucket_id <> 'screening-docs' or private.screening_photo_available(name))
  with check (bucket_id <> 'screening-docs' or private.screening_photo_available(name));

-- Only the Edge Function may claim or finish work. It never supplies paths.
-- Lock the screening and timer together. If a resubmission wins the race we
-- skip it. Otherwise the trigger rejects reattachment of the leased name.
create function public.claim_screening_doc_purge()
returns table(batch_id uuid, user_id uuid, path text)
language plpgsql security definer set search_path = '' as $$
declare
  v_batch uuid := gen_random_uuid();
  v_days integer;
  r record;
begin
  select retention_days into v_days from private.screening_retention_config for share;
  if not found then return; end if;
  for r in
    select q.path_hash, q.user_id, q.path
    from private.screening_retirements q
    join public.adopter_screenings s on s.user_id = q.user_id
    where q.path is not null
      and q.retired_at <= now() - make_interval(days => v_days)
      and (q.leased_at is null or q.leased_at < now() - interval '10 minutes')
      and (s.status in ('approved','rejected','expired') or not (q.path = any(s.id_doc_paths)))
    order by q.leased_at nulls first, q.retired_at, q.path_hash
    limit 64 for update of s, q skip locked
  loop
    update private.screening_retirements
      set leased_at = now(), lease_id = v_batch where path_hash = r.path_hash;
    update public.adopter_screenings s set id_doc_paths = array_remove(s.id_doc_paths, r.path)
      where s.user_id = r.user_id and r.path = any(s.id_doc_paths)
        and s.status in ('approved', 'rejected', 'expired');
    batch_id := v_batch;
    user_id := r.user_id;
    path := r.path;
    return next;
  end loop;
end;
$$;

-- After Storage.remove(), verify each object is absent. On partial success
-- only the remaining files stay queued. Repeated requests are safe.
create function public.finish_screening_doc_purge(p_batch_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update private.screening_retirements q set path = null, lease_id = null
    where q.lease_id = p_batch_id and not exists (
      select 1 from storage.objects o
       where o.bucket_id = 'screening-docs' and o.name = q.path
    );
  return not exists (
    select 1 from private.screening_retirements q where q.lease_id = p_batch_id
  );
end;
$$;
revoke execute on function public.claim_screening_doc_purge(),
  public.finish_screening_doc_purge(uuid) from public, anon, authenticated;
grant execute on function public.claim_screening_doc_purge(),
  public.finish_screening_doc_purge(uuid) to service_role;

-- pg_net is asynchronous. Check the previous request's status on the next
-- run. Never log request headers, response bodies, or storage object names.
create function private.dispatch_screening_doc_purge()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg private.screening_retention_config;
  previous_id bigint;
  req_id bigint;
begin
  select * into cfg from private.screening_retention_config;
  if not found then return '{"enabled":false}'::jsonb; end if;
  select (j.result->>'request_id')::bigint into previous_id from private.job_runs j
   where j.job = 'purge_screening_docs' and j.finished_at is not null
   order by j.id desc limit 1;
  if previous_id is not null and not exists (
    select 1 from net._http_response r where r.id = previous_id and r.status_code = 200
  ) then
    raise exception 'Screening photo cleanup failed or timed out. Check the Edge Function.';
  end if;
  if exists (
    select 1 from private.screening_retirements q where q.path is not null
      and q.retired_at <= now() - make_interval(days => cfg.retention_days)
  ) then
    select net.http_post(
      url => cfg.edge_url, body => '{}'::jsonb, timeout_milliseconds => 30000,
      headers => jsonb_build_object('Content-Type','application/json',
                                   'x-screening-retention-secret',cfg.webhook_secret)
    ) into req_id;
  end if;
  return jsonb_build_object('enabled', true, 'request_id', req_id);
end;
$$;
revoke execute on function private.dispatch_screening_doc_purge() from public, anon, authenticated;

-- 0043's runner plus one new dispatch.
create or replace function private.run_job(p_job text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id        bigint;
  v_result    jsonb;
  v_was_ok    boolean;
  v_moderator uuid;
begin
  select j.ok into v_was_ok
  from private.job_runs j
  where j.job = p_job and j.finished_at is not null
  order by j.started_at desc, j.id desc
  limit 1;

  insert into private.job_runs (job) values (p_job) returning id into v_id;
  begin
    case p_job
      when 'purge_screening_docs' then
        v_result := private.dispatch_screening_doc_purge();
      when 'claim_leases' then
        v_result := private.warn_expiring_claims() || private.expire_stale_claims();
      when 'urgent_escalation' then
        v_result := private.escalate_unclaimed_urgent();
      when 'prune_job_runs' then
        delete from private.job_runs where started_at < now() - interval '14 days';
        v_result := '{}'::jsonb;
      when 'prune_notifications' then
        v_result := private.prune_notifications();
      else
        raise exception 'Unknown job %', p_job;
    end case;
    update private.job_runs
    set finished_at = clock_timestamp(), ok = true, result = v_result
    where id = v_id;
  exception when others then
    update private.job_runs
    set finished_at = clock_timestamp(), ok = false, error = sqlerrm
    where id = v_id;
    if v_was_ok is distinct from false then
      for v_moderator in select p.id from public.profiles p where p.is_moderator loop
        perform private.post_push(jsonb_build_object(
          'event', 'ops_job_failed', 'recipient_user_id', v_moderator));
      end loop;
    end if;
  end;
  return v_result;
end;
$$;
revoke execute on function private.run_job(text) from public, anon, authenticated;

select cron.schedule('guardians-purge-screening-docs', '*/15 * * * *',
  $cron$select private.run_job('purge_screening_docs')$cron$);
