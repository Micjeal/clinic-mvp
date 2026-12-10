-- MTN MoMo collection intents: tracks requestToPay calls until the patient approves with PIN

create table if not exists public.mobile_money_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null default 'UGX',
  phone text not null,
  reference_id uuid not null unique,
  external_id text,
  financial_transaction_id text,
  status text not null default 'pending' check (status in ('pending','successful','failed','expired')),
  failure_reason text,
  payment_id uuid references public.payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mobile_money_payments_patient_idx on public.mobile_money_payments(patient_id, status);
create index if not exists mobile_money_payments_invoice_idx on public.mobile_money_payments(invoice_id);

alter table public.mobile_money_payments enable row level security;

create policy mobile_money_payments_read on public.mobile_money_payments for select to authenticated
  using (exists (
    select 1 from public.patients p
    where p.id = mobile_money_payments.patient_id
      and p.auth_user_id = auth.uid()
  ));
