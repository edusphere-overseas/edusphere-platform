-- Staff two-step sign-in (2 Dec 2026). Run AFTER the website release that adds the two-step
-- screens, or staff can't reach their records until it is deployed.
--
-- Every access rule asks private.my_role() who the signed-in person is. Admins, counsellors and
-- content editors only get their staff role once their session has passed the second step
-- (an authenticator-app code: "aal2" in the session). Until then they have no staff access at all,
-- so a stolen password alone can't open any student's records, even by calling the database
-- directly. Students and parents are unchanged.
create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p.role in ('admin', 'counsellor', 'editor')
         and coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then null
    else p.role
  end
  from public.profiles p
  where p.id = (select auth.uid())
$$;
