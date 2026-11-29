-- Exams now come from many vendors (CompTIA, PMI, ISTQB, ...), not only aws / gcp / azure.
-- `provider` stays a lowercase slug; the display name lives in the app.
alter table public.exams drop constraint if exists exams_provider_check;
alter table public.exams add constraint exams_provider_check check (provider ~ '^[a-z0-9-]{2,32}$');
