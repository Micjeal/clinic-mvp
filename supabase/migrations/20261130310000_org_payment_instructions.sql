-- Organization payment instructions shown to patients on the portal.
-- Supports manual/mobile-money settlement: staff record the payment after
-- the patient sends money; these fields tell the patient where to send it.

alter table public.organization_settings
  add column mobile_money_provider text
    check (mobile_money_provider is null or char_length(mobile_money_provider) between 2 and 60),
  add column mobile_money_number text
    check (mobile_money_number is null or char_length(mobile_money_number) between 5 and 30),
  add column mobile_money_account_name text
    check (mobile_money_account_name is null or char_length(mobile_money_account_name) between 2 and 120),
  add column payment_instructions text
    check (payment_instructions is null or char_length(payment_instructions) between 0 and 500);
