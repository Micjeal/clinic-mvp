-- Mortuary: track transfers to another facility separately from release to family
alter table public.mortuary_register
  add column if not exists transferred_to text,
  add column if not exists transferred_at timestamptz;
