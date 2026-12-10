-- Web push subscriptions for the patient PWA (lock-screen notifications)

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists push_subscriptions_patient_idx on public.push_subscriptions(patient_id);

alter table public.push_subscriptions enable row level security;

-- Patients may read their own subscriptions; writes go through the API routes.
create policy push_subscriptions_read on public.push_subscriptions for select to authenticated
  using (exists (
    select 1 from public.patients p
    where p.id = push_subscriptions.patient_id
      and p.auth_user_id = auth.uid()
  ));
