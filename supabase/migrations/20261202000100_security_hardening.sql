-- Security hardening (2 Dec 2026). Safe to run before or after the matching website release.

-- ---------------------------------------------------------------------
-- 1. The tables added on 1 Dec got Supabase's default privileges (everything, for everyone).
--    Row level security already stopped misuse; now each role only has what the website uses.
-- ---------------------------------------------------------------------
revoke all on public.content_items, public.catalogue_universities, public.catalogue_courses,
  public.eligibility_rules, public.job_applications from anon, authenticated;

-- Website content and the course finder's edits are read by everyone, changed only by
-- content editors and admins (the policies check who).
grant select on public.content_items, public.catalogue_universities, public.catalogue_courses,
  public.eligibility_rules to anon, authenticated;
grant insert, update, delete on public.content_items, public.catalogue_universities, public.catalogue_courses,
  public.eligibility_rules to authenticated;

-- Job applications: admins read, update and delete them (the policies check who); the website's
-- server adds them with its own key.
grant select, update, delete on public.job_applications to authenticated;

-- ---------------------------------------------------------------------
-- 2. Items switched off in the content panel (drafts, samples) stay private: visitors can only
--    read what the website shows. Editors still see everything.
-- ---------------------------------------------------------------------
drop policy if exists "content is public" on public.content_items;
create policy "visitors read content that is switched on" on public.content_items for select to anon
  using (coalesce(data ->> 'show', '') <> 'false');
create policy "signed-in read shown content, editors read all" on public.content_items for select to authenticated
  using (coalesce(data ->> 'show', '') <> 'false' or private.is_content_editor());

-- ---------------------------------------------------------------------
-- 3. Supabase's helper that switches on row level security for new tables runs by itself;
--    nobody needs to call it through the API.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Rate limits for sign-in and the public forms, counted per IP address (stored as a hash,
--    kept for a day). Only the website's server can use it.
-- ---------------------------------------------------------------------
create table private.rate_hits (
  bucket text not null,
  key text not null,
  at timestamptz not null default now()
);
create index rate_hits_lookup on private.rate_hits (bucket, key, at);
alter table private.rate_hits enable row level security;
revoke all on private.rate_hits from public, anon, authenticated;

create function public.rate_limit_hit(p_bucket text, p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  recent integer;
begin
  if p_bucket is null or p_key is null or length(p_bucket) > 40 or length(p_key) > 64
     or p_max is null or p_max < 1 or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    return true;
  end if;
  -- Entries are only needed for a day; old ones are cleared now and then
  if random() < 0.02 then
    delete from private.rate_hits where at < now() - interval '1 day';
  end if;
  -- One check at a time per counter, so simultaneous requests can't slip past the limit
  perform pg_advisory_xact_lock(hashtext(p_bucket || ':' || p_key));
  select count(*) into recent from private.rate_hits
    where bucket = p_bucket and key = p_key and at > now() - make_interval(secs => p_window_seconds);
  if recent >= p_max then
    return false;
  end if;
  insert into private.rate_hits (bucket, key) values (p_bucket, p_key);
  return true;
end $$;

revoke execute on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;
