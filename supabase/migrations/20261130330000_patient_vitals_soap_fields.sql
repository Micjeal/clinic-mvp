-- Additional patient demographic, vitals, and clinical note fields.

alter table public.patients
  add column if not exists marital_status text,
  add column if not exists religion text,
  add column if not exists occupation text,
  add column if not exists preferred_language text,
  add column if not exists emergency_contact_relationship text,
  add column if not exists secondary_contact_name text,
  add column if not exists secondary_contact_phone text,
  add column if not exists secondary_contact_relationship text;

alter table public.vitals
  add column if not exists pain_score smallint check (pain_score is null or (pain_score >= 0 and pain_score <= 10)),
  add column if not exists blood_glucose_mmol numeric(5,2) check (blood_glucose_mmol is null or blood_glucose_mmol >= 0),
  add column if not exists muac_cm numeric(5,2) check (muac_cm is null or muac_cm > 0);

alter table public.clinical_notes
  alter column content drop not null,
  add column if not exists subjective text,
  add column if not exists objective text,
  add column if not exists assessment text,
  add column if not exists plan text;
