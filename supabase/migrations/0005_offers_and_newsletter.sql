-- 0005: offers and newsletter signups move from Make to Supabase.
-- Public site reads published offers through the `offers` Edge Function.
-- Staff (manager or admin) write offers through the same function.
-- Newsletter signups are written by the `newsletter-subscribe` Edge Function (service role).

-- ── Offers ───────────────────────────────────────────────
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  category text not null check (char_length(category) between 2 and 40),
  description text not null check (char_length(description) between 2 and 400),
  price_text text not null default '' check (char_length(price_text) <= 40),
  start_date date,
  end_date date,
  image_path text,
  cta_type text not null default 'check-availability' check (char_length(cta_type) between 2 and 40),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offers_dates_ordered check (start_date is null or end_date is null or end_date >= start_date)
);

create index offers_status_idx on public.offers (status, start_date);

alter table public.offers enable row level security;

-- Anyone can read published offers that are inside their date window.
create policy offers_public_read on public.offers
  for select to anon, authenticated
  using (
    status = 'published'
    and (start_date is null or start_date <= current_date)
    and (end_date is null or end_date >= current_date)
  );

-- Staff can read every offer, including drafts. Writes go through the Edge Function only.
create policy offers_staff_read on public.offers
  for select to authenticated
  using (public.is_staff('front_desk'));

revoke all on public.offers from anon, authenticated;
grant select on public.offers to anon, authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger offers_touch before update on public.offers
  for each row execute function public.touch_updated_at();

-- ── Offer images (public read, written by the Edge Function) ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('offer-images', 'offer-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ── Newsletter signups ───────────────────────────────────
create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 6 and 254 and email like '%_@_%.__%'),
  name text not null default '' check (char_length(name) <= 80),
  source text not null default 'website' check (char_length(source) <= 40),
  page text not null default '' check (char_length(page) <= 80),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

alter table public.newsletter_subscribers enable row level security;
-- No policies: only the service role (Edge Function) reads or writes this table.
revoke all on public.newsletter_subscribers from anon, authenticated;

-- Staff reads of signups through the staff Edge Function are not exposed in the browser.
