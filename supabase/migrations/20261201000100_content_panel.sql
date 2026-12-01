-- Content panel (1 Dec 2026). The website's content moves from Sanity into the portal database and is
-- edited in /eduspherepanel by admins and content editors, signed in with their portal accounts:
--  * content_items: every piece of website content (settings, banners, destinations, news, FAQs,
--    success stories, reviews, onshore programmes, vacancies, …), one row each, its fields in "data"
--  * catalogue_universities / catalogue_courses: universities and courses added or changed by hand,
--    applied on top of the monthly course-finder data (so edits survive the monthly update)
--  * eligibility_rules: the typical entry requirements per country and level, when changed from the defaults
--  * job_applications: applications from the Careers page (admins only)
-- Files (photos, job descriptions, CVs) are kept in the private R2 bucket: website files under media/
-- (served by the website), CVs under careers/ (signed links for admins only).

-- Admins and content editors
create or replace function private.is_content_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('admin', 'editor'), false)
$$;
grant execute on function private.is_content_editor() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Website content
-- ---------------------------------------------------------------------

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type ~ '^[a-zA-Z]{2,40}$'),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 400000),
  position integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
comment on table public.content_items is 'Website content edited in the content panel: one row per item, fields in data.';
create index content_items_type_idx on public.content_items (type, position, created_at);
-- one Website settings row
create unique index content_items_settings_once on public.content_items (type) where type = 'siteSettings';
create trigger touch before update on public.content_items for each row execute function private.touch_updated_at();

alter table public.content_items enable row level security;
-- The website shows this content to everyone; hidden items are filtered by the website itself.
create policy "content is public" on public.content_items for select to anon, authenticated using (true);
create policy "editors add content" on public.content_items for insert to authenticated with check (private.is_content_editor());
create policy "editors change content" on public.content_items for update to authenticated using (private.is_content_editor()) with check (private.is_content_editor());
create policy "editors remove content" on public.content_items for delete to authenticated using (private.is_content_editor());

-- ---------------------------------------------------------------------
-- Course finder: universities and courses added or changed by hand
-- ---------------------------------------------------------------------

create table public.catalogue_universities (
  id text primary key check (id ~ '^[a-z]{2}-[A-Za-z0-9_-]{2,60}$'),
  country text not null check (country in ('uk', 'australia', 'usa', 'canada', 'new-zealand', 'europe')),
  -- true: added in the panel; false: a change to (or hiding of) one from the monthly data
  added boolean not null default false,
  hidden boolean not null default false,
  -- name, region, city, website, type, feeYear, currency, size, pgwp (only what was set)
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
comment on table public.catalogue_universities is 'Course finder universities added, changed or hidden in the content panel.';
create trigger touch before update on public.catalogue_universities for each row execute function private.touch_updated_at();

create table public.catalogue_courses (
  id uuid primary key default gen_random_uuid(),
  university_id text not null,
  -- a course from the monthly data: its title and level, folded ("datascience|master"); null when added here
  source_key text check (char_length(source_key) <= 300),
  hidden boolean not null default false,
  title text not null check (char_length(title) between 2 and 200),
  level text not null check (level in ('foundation', 'diploma', 'bachelor', 'pgcert', 'master', 'doctorate')),
  subject text not null default 'other' check (char_length(subject) <= 40),
  months integer not null default 0 check (months between 0 and 120),
  fee numeric not null default 0 check (fee >= 0 and fee < 10000000),
  url text not null default '' check (char_length(url) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
comment on table public.catalogue_courses is 'Course finder courses added, changed or hidden in the content panel.';
create index catalogue_courses_uni_idx on public.catalogue_courses (university_id);
create unique index catalogue_courses_source_once on public.catalogue_courses (university_id, source_key) where source_key is not null;
create trigger touch before update on public.catalogue_courses for each row execute function private.touch_updated_at();

alter table public.catalogue_universities enable row level security;
alter table public.catalogue_courses enable row level security;
create policy "catalogue edits are public" on public.catalogue_universities for select to anon, authenticated using (true);
create policy "editors manage universities" on public.catalogue_universities for all to authenticated using (private.is_content_editor()) with check (private.is_content_editor());
create policy "catalogue course edits are public" on public.catalogue_courses for select to anon, authenticated using (true);
create policy "editors manage courses" on public.catalogue_courses for all to authenticated using (private.is_content_editor()) with check (private.is_content_editor());

-- ---------------------------------------------------------------------
-- Eligibility: typical entry requirements per country and level (changes from the built-in defaults)
-- ---------------------------------------------------------------------

create table public.eligibility_rules (
  country text not null check (country in ('uk', 'australia', 'usa', 'canada', 'new-zealand', 'europe')),
  level text not null check (level in ('foundation', 'diploma', 'bachelor', 'pgcert', 'master', 'doctorate')),
  min numeric not null check (min between 0 and 100),
  competitive numeric not null check (competitive between 0 and 100),
  ielts numeric not null check (ielts between 0 and 9),
  band numeric not null check (band between 0 and 9),
  needs text[] not null default '{}',
  notes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  primary key (country, level)
);
comment on table public.eligibility_rules is 'Typical entry requirements used by the eligibility check, changed in the content panel.';
create trigger touch before update on public.eligibility_rules for each row execute function private.touch_updated_at();
alter table public.eligibility_rules enable row level security;
create policy "eligibility rules are public" on public.eligibility_rules for select to anon, authenticated using (true);
create policy "editors manage eligibility rules" on public.eligibility_rules for all to authenticated using (private.is_content_editor()) with check (private.is_content_editor());

-- ---------------------------------------------------------------------
-- Careers: applications (sent through the website's server, read by admins only)
-- ---------------------------------------------------------------------

create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  vacancy_id uuid references public.content_items (id) on delete set null,
  vacancy_title text not null check (char_length(vacancy_title) <= 200),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) <= 254),
  phone text not null check (char_length(phone) <= 30),
  location text check (char_length(location) <= 120),
  experience text check (char_length(experience) <= 60),
  linkedin text check (char_length(linkedin) <= 300),
  message text check (char_length(message) <= 4000),
  cv_key text not null check (cv_key like 'careers/%'),
  cv_name text not null check (char_length(cv_name) <= 120),
  cv_mime text not null,
  cv_size integer not null check (cv_size > 0),
  status text not null default 'new' check (status in ('new', 'shortlisted', 'interview', 'offered', 'hired', 'rejected')),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
comment on table public.job_applications is 'Job applications from the Careers page. Admins only.';
create index job_applications_idx on public.job_applications (status, created_at desc);
create index job_applications_vacancy_idx on public.job_applications (vacancy_id, created_at desc);
create trigger touch before update on public.job_applications for each row execute function private.touch_updated_at();
alter table public.job_applications enable row level security;
-- No insert policy: applications are saved by the website's server (service role) after its checks.
create policy "admins read applications" on public.job_applications for select to authenticated using (private.is_admin());
create policy "admins update applications" on public.job_applications for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "admins delete applications" on public.job_applications for delete to authenticated using (private.is_admin());
