-- Run in a disposable local project. pg_net will never send before rollback.
begin;
select plan(36);
delete from private.screening_retention_config;
delete from private.screening_retirements;
delete from private.job_runs where job = 'purge_screening_docs';

select ok(not has_function_privilege('authenticated','public.claim_screening_doc_purge()','execute')
  and not has_function_privilege('anon','public.finish_screening_doc_purge(uuid)','execute')
  and not has_table_privilege('authenticated','private.screening_retention_config','select'),
  'clients cannot claim work, acknowledge it or read the secret');
select ok(has_function_privilege('service_role','public.claim_screening_doc_purge()','execute')
  and has_function_privilege('service_role','public.finish_screening_doc_purge(uuid)','execute'),
  'the worker can claim and finish batches');
select is((select count(*)::int from cron.job
  where active and jobname = 'guardians-purge-screening-docs'),1,'the cleanup is scheduled');

create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('45000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid;
$$;
insert into auth.users(id,email) select pg_temp.uid(n), 'retention' || n || '@example.test'
 from generate_series(1,5) n;
insert into public.adopter_screenings (
  user_id, full_name,dob,phone,address_line,city,postal,housing,
  status,id_status,verified_at,expires_at,id_doc_paths
)
select pg_temp.uid(n), 'Test','1990-01-01','555','1 Street','Town','00000','own',
  (case n when 1 then 'approved' when 2 then 'rejected' when 3 then 'pending'
          when 4 then 'needs_review' else 'rejected' end)::public.screening_status,
  'verified',now(),now()+interval '1 year',
  case when n=1 then array[pg_temp.uid(n)||'/front.jpg',pg_temp.uid(n)||'/back.jpg']
       else array[pg_temp.uid(n)||'/front.jpg'] end
from generate_series(1,5) n;
insert into storage.objects(bucket_id,name,owner_id)
 select 'screening-docs', unnest(id_doc_paths), user_id::text
 from public.adopter_screenings where user_id::text like '45000000-%';
update private.screening_retirements set retired_at = now()-interval '30 days';
update private.screening_retirements set retired_at = now()-interval '29 days' where user_id = pg_temp.uid(2);
update public.adopter_screenings set status = 'needs_review' where user_id = pg_temp.uid(5);
select is((select count(*)::int from private.screening_retirements),3,
  'pending, flagged and reopened reviews have no timer');
update public.profiles set is_moderator=true where id=pg_temp.uid(4);
select set_config('request.jwt.claim.sub', pg_temp.uid(4)::text, true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id='screening-docs'
  and name=pg_temp.uid(3)||'/front.jpg'),1,'a reviewer may access pending evidence');
select is((select count(*)::int from storage.objects where bucket_id='screening-docs'
  and name=pg_temp.uid(1)||'/front.jpg'),0,'a reviewer cannot access decided evidence');
reset role;
select is((select count(*)::int from public.claim_screening_doc_purge()),0,'disabled by default');
select is(private.run_job('purge_screening_docs'), '{"enabled":false}'::jsonb,
  'disabled jobs do not make requests');
select throws_matching($$insert into private.screening_retention_config
  (retention_days, edge_url, webhook_secret) values
  (1,'https://test.supabase.co/functions/v1/purge-screening-docs',repeat('x',32))$$,
  'check constraint','only the approved period is accepted');
insert into private.screening_retention_config(retention_days,edge_url,webhook_secret)
 values (30,'https://test.supabase.co/functions/v1/purge-screening-docs',repeat('x',32));
select throws_matching($$update private.screening_retention_config set retention_days=0$$,
  'check constraint','a decision cannot trigger immediate deletion');
select throws_matching($$update private.screening_retention_config set retention_days=7$$,
  'check constraint','seven-day cleanup cannot be enabled');
select throws_matching($$update private.screening_retention_config set retention_days=31$$,
  'check constraint','retention cannot be extended beyond 30 days');
select ok((private.run_job('purge_screening_docs')->>'request_id') is not null,
  'due timers dispatch through the shared job runner');
select is((select convert_from(body,'UTF8')::jsonb from net.http_request_queue
  where url = 'https://test.supabase.co/functions/v1/purge-screening-docs'), '{}'::jsonb,
  'pg_net never carries user data or paths');

create temp table batch as select * from public.claim_screening_doc_purge();
select is((select count(*)::int from batch),2,'exactly the two due photos are claimed at 30 days');
select is((select count(*)::int from public.claim_screening_doc_purge()),0,'a duplicate worker gets no work');
select ok(public.is_adopter_cleared(pg_temp.uid(1)) and
  (select cardinality(id_doc_paths)=0 from public.adopter_screenings where user_id=pg_temp.uid(1)),
  'detaching retired ID photos preserves live clearance');
select is((select count(*)::int from public.adopter_screenings
  where user_id::text like '45000000-%' and cardinality(id_doc_paths)=1),4,
  'documents still in their window and under review are untouched');
select throws_matching($$update public.adopter_screenings set id_doc_paths=array[pg_temp.uid(1)||'/front.jpg']
  where user_id=pg_temp.uid(1)$$,'retired','a racing submission cannot reattach a leased ID');
select ok(not public.finish_screening_doc_purge((select batch_id from batch limit 1)),
  'a successful HTTP call alone cannot acknowledge an existing file');

-- Test double for the Storage service, never used in the migration.
select set_config('storage.allow_delete_query','true',true);
delete from storage.objects where bucket_id='screening-docs' and name=pg_temp.uid(1)||'/front.jpg';
select ok(not public.finish_screening_doc_purge((select batch_id from batch limit 1)),
  'partial deletion stays visible as a failure');
update private.screening_retirements set leased_at=now()-interval '11 minutes' where lease_id is not null;
create temp table retry as select * from public.claim_screening_doc_purge();
select results_eq($$select path from retry$$,$$select pg_temp.uid(1)||'/back.jpg'$$,
  'a retry after the lease expires gets only the missing cleanup');
delete from storage.objects where bucket_id='screening-docs' and name=pg_temp.uid(1)||'/back.jpg';
select ok(public.finish_screening_doc_purge((select batch_id from retry limit 1)),
  'removing the last photo completes the retry');
select ok(not exists(select 1 from private.screening_retirements
  where user_id=pg_temp.uid(1) and path is not null),'raw names are removed after success');
select throws_matching($$update public.adopter_screenings set id_doc_paths=array[pg_temp.uid(1)||'/front.jpg']
  where user_id=pg_temp.uid(1)$$,'retired','retired object names cannot be reused after success');
update private.screening_retirements set retired_at=now()-interval '30 days'+interval '1 second'
 where user_id=pg_temp.uid(2);
select is((select count(*)::int from public.claim_screening_doc_purge()),0,
  'a rejected ID remains protected one second before the 30-day threshold');
update private.screening_retirements set retired_at=now()-interval '30 days'
 where user_id=pg_temp.uid(2);
select results_eq($$select user_id from public.claim_screening_doc_purge()$$,
  $$select pg_temp.uid(2)$$,'rejections become eligible at exactly 30 days');
update public.adopter_screenings set id_doc_paths=array[pg_temp.uid(3)||'/new.jpg']
  where user_id=pg_temp.uid(3);
select is((select count(*)::int from public.claim_screening_doc_purge()),0,
  'replaced files also get their retention period');
update private.screening_retirements set retired_at=now()-interval '30 days'
 where user_id=pg_temp.uid(3);
select results_eq($$select path from public.claim_screening_doc_purge()$$,
  $$select pg_temp.uid(3)||'/front.jpg'$$,'superseded evidence is collected after 30 days');
select is((select id_doc_paths from public.adopter_screenings where user_id=pg_temp.uid(3)),
  array[pg_temp.uid(3)||'/new.jpg'],'the new pending file remains attached');

-- A second decision can leave status unchanged. Simulate the first
-- decision's time because now() is fixed within this test transaction.
update public.adopter_screenings set status='approved', verified_at=now()-interval '30 days'
  where user_id=pg_temp.uid(5);
update private.screening_retirements set retired_at=now()-interval '30 days'
  where user_id=pg_temp.uid(5);
update public.adopter_screenings set status='approved', updated_at=now()
  where user_id=pg_temp.uid(5);
select is((select retired_at from private.screening_retirements where user_id=pg_temp.uid(5)),
  now()-interval '30 days','a passive update does not extend retention');
update public.adopter_screenings set verified_at=now(),expires_at=now()+interval '12 months'
  where user_id=pg_temp.uid(5);
select is((select retired_at from private.screening_retirements where user_id=pg_temp.uid(5)),
  now(),'renewing an approval restarts the 30-day window');
select is((select count(*)::int from public.claim_screening_doc_purge()),0,
  'an earlier decision cannot cause early removal of a renewed ID');
select set_config('request.jwt.claim.sub',pg_temp.uid(5)::text,true);
select is((public.get_my_screening()).status::text,'approved','a renewed approval is still valid on read');
update public.adopter_screenings set expires_at=now()-interval '1 second' where user_id=pg_temp.uid(5);
update private.screening_retirements set retired_at=now()-interval '29 days' where user_id=pg_temp.uid(5);
select ok((public.get_my_screening()).status='expired' and
  (select retired_at=now()-interval '29 days' from private.screening_retirements where user_id=pg_temp.uid(5)),
  'expiry preserves the date of the original decision');
update public.adopter_screenings set status='rejected',reasons=array['reason'] where user_id=pg_temp.uid(5);
update private.screening_retirements set retired_at=now()-interval '30 days' where user_id=pg_temp.uid(5);
update public.adopter_screenings set reasons=array_append(reasons,'new decision') where user_id=pg_temp.uid(5);
select is((select retired_at from private.screening_retirements where user_id=pg_temp.uid(5)),
  now(),'a fresh rejection restarts the window even if the status is unchanged');
select * from finish();
rollback;
