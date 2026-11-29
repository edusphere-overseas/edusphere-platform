-- Student services from the website (29 Nov 2026): every service on the home page has a request form
-- that creates the student's portal account, adds the request to their portal (Services) and puts an
-- enquiry in the staff dashboard. Two new services: counselling and shortlisting, and student visa guidance.

create or replace function private.service_steps(service text) returns text[]
language sql immutable set search_path = '' as $$
  select case service
    when 'counselling' then array['requested', 'session_booked', 'shortlist_sent', 'completed']
    when 'student_visa' then array['requested', 'documents_ready', 'submitted', 'decision']
    when 'airport_pickup' then array['requested', 'confirmed', 'details_sent', 'completed']
    when 'accommodation' then array['requested', 'options_sent', 'booked', 'completed']
    when 'post_study_work_visa' then array['requested', 'eligibility_checked', 'documents_ready', 'submitted', 'decision']
    when 'scholarship' then array['requested', 'shortlist_sent', 'applied', 'result']
    when 'uk_onshore' then array['requested', 'eligibility_checked', 'admission_applied', 'visa_submitted', 'decision']
  end
$$;

alter table public.service_requests drop constraint if exists service_requests_service_check;
alter table public.service_requests add constraint service_requests_service_check
  check (service in ('counselling', 'student_visa', 'airport_pickup', 'accommodation', 'post_study_work_visa', 'scholarship', 'uk_onshore'));

alter table public.leads drop constraint if exists leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('portal_signup', 'website_enquiry', 'booking', 'programme', 'course_finder', 'eligibility_check', 'service_request'));
