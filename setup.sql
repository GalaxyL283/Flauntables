-- Flauntables Supabase setup
-- Run this once in Supabase SQL Editor. Public customers can READ the catalogue without signing in.
-- Only UUIDs registered in admin_users can create/update/delete catalogue content.

create extension if not exists pgcrypto;

create table if not exists public.flauntables_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null default 'More to adore',
  description text not null default '',
  price numeric(10,2),
  currency text not null default 'INR',
  stock_status text not null default 'check' check (stock_status in ('check','available','sold_out')),
  image_url text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.flauntables_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_flauntables_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.flauntables_admin_users where user_id = auth.uid());
$$;

revoke all on function public.is_flauntables_admin() from public;
grant execute on function public.is_flauntables_admin() to anon, authenticated;

alter table public.flauntables_products enable row level security;
alter table public.flauntables_admin_users enable row level security;

drop policy if exists "Public can read active products" on public.flauntables_products;
create policy "Public can read active products" on public.flauntables_products
  for select to anon, authenticated using (is_active = true or public.is_flauntables_admin());

drop policy if exists "Admins can insert products" on public.flauntables_products;
create policy "Admins can insert products" on public.flauntables_products
  for insert to authenticated with check (public.is_flauntables_admin());

drop policy if exists "Admins can update products" on public.flauntables_products;
create policy "Admins can update products" on public.flauntables_products
  for update to authenticated using (public.is_flauntables_admin()) with check (public.is_flauntables_admin());

drop policy if exists "Admins can delete products" on public.flauntables_products;
create policy "Admins can delete products" on public.flauntables_products
  for delete to authenticated using (public.is_flauntables_admin());

drop policy if exists "Admins can view admin roster" on public.flauntables_admin_users;
create policy "Admins can view admin roster" on public.flauntables_admin_users
  for select to authenticated using (public.is_flauntables_admin());

drop policy if exists "Admins can grant admin access" on public.flauntables_admin_users;
create policy "Admins can grant admin access" on public.flauntables_admin_users
  for insert to authenticated with check (public.is_flauntables_admin());

grant select on public.flauntables_products to anon, authenticated;
grant insert, update, delete on public.flauntables_products to authenticated;
grant select, insert on public.flauntables_admin_users to authenticated;

-- Product photos are stored in a public-read bucket; only admins may upload or delete files.
insert into storage.buckets (id, name, public)
values ('flauntables-product-images', 'flauntables-product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Anyone can view Flauntables product photos" on storage.objects;
create policy "Anyone can view Flauntables product photos" on storage.objects
  for select to public using (bucket_id = 'flauntables-product-images');

drop policy if exists "Flauntables admins can upload product photos" on storage.objects;
create policy "Flauntables admins can upload product photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'flauntables-product-images' and public.is_flauntables_admin());

drop policy if exists "Flauntables admins can update product photos" on storage.objects;
create policy "Flauntables admins can update product photos" on storage.objects
  for update to authenticated using (bucket_id = 'flauntables-product-images' and public.is_flauntables_admin()) with check (bucket_id = 'flauntables-product-images' and public.is_flauntables_admin());

drop policy if exists "Flauntables admins can delete product photos" on storage.objects;
create policy "Flauntables admins can delete product photos" on storage.objects
  for delete to authenticated using (bucket_id = 'flauntables-product-images' and public.is_flauntables_admin());

-- FIRST ADMIN BOOTSTRAP:
-- 1) Create the owner's account in Supabase Dashboard > Authentication > Users.
-- 2) Copy that user's UUID, replace the placeholder below, and run this INSERT separately.
-- insert into public.flauntables_admin_users (user_id) values ('PASTE-OWNER-AUTH-USER-UUID-HERE');

-- Optional first catalogue seed. Run the Admin > Import catalogue photos button after uploading the site.
-- The initial 59 catalogue entries are supplied in data/products.json and imported without overwriting later edits.
