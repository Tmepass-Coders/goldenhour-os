-- 005_add_hindi_language.sql
-- Allows 'hi' (Hindi) alongside 'en' and 'kn' in incident_reports.language.

alter table public.incident_reports
  drop constraint if exists incident_reports_language_check;

alter table public.incident_reports
  add constraint incident_reports_language_check check (language in ('en', 'kn', 'hi'));
