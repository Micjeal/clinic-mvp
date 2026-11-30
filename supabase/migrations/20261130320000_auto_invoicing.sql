-- Automatic invoice generation: when enabled, pending encounter charges are
-- converted into issued invoices and the patient is notified, without staff
-- needing to build invoices manually on the billing screen.

alter table public.organization_settings
  add column auto_invoicing_enabled boolean not null default true;
