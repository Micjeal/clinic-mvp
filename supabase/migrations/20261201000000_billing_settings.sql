-- Billing & payments settings: invoice numbering/terms, tax default,
-- receipt footer, bank-transfer details and configurable payment methods.

alter table public.organization_settings
  add column if not exists invoice_prefix text not null default 'INV-'
    check (invoice_prefix ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,11}$'),
  add column if not exists invoice_due_days integer not null default 14
    check (invoice_due_days between 0 and 365),
  add column if not exists default_tax_rate_percent numeric(6,2) not null default 0
    check (default_tax_rate_percent >= 0 and default_tax_rate_percent <= 100),
  add column if not exists receipt_footer text
    check (receipt_footer is null or char_length(receipt_footer) between 0 and 300),
  add column if not exists bank_name text
    check (bank_name is null or char_length(bank_name) between 2 and 80),
  add column if not exists bank_account_name text
    check (bank_account_name is null or char_length(bank_account_name) between 2 and 120),
  add column if not exists bank_account_number text
    check (bank_account_number is null or char_length(bank_account_number) between 4 and 40),
  add column if not exists disabled_payment_methods text[] not null default '{}';
