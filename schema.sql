-- Amigo Global Enterprise
-- Run in the Supabase SQL Editor. Existing product rows are preserved.
begin;

create table if not exists public.products (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  price numeric not null,
  category text not null,
  sizes text default '',
  description text default '',
  image_url text default '',
  back_image_url text default '',
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  discount_percent numeric default 0,
  colors jsonb default '[]'::jsonb,
  color_images jsonb default '{}'::jsonb
);

-- Add columns used by the current product editor to an existing table.
alter table public.products
  add column if not exists sizes text default '',
  add column if not exists description text default '',
  add column if not exists image_url text default '',
  add column if not exists back_image_url text default '',
  add column if not exists is_active boolean default true,
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now(),
  add column if not exists discount_percent numeric default 0,
  add column if not exists colors jsonb default '[]'::jsonb,
  add column if not exists color_images jsonb default '{}'::jsonb;

create table if not exists public.product_categories (
  name text primary key
);

create table if not exists public.site_settings (
  id integer primary key,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

commit;

-- Review the resulting product columns in the Results tab.
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'products'
order by ordinal_position;
