-- Add colour fields to an existing products table.
begin;
alter table public.products
  add column if not exists colors jsonb default '[]'::jsonb,
  add column if not exists color_images jsonb default '{}'::jsonb;
commit;
