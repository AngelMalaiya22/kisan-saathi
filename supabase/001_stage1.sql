-- Kisan Saathi, Stage 1: farmers, devices, OTP codes, documents
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.farmers (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  farmer_code text unique,
  name text not null,
  age int not null check (age between 14 and 100),
  phone text not null unique,
  state text not null default 'Uttar Pradesh',
  district text not null default 'Jhansi',
  acres numeric(8,2) not null check (acres > 0),
  lat double precision not null default 25.4484,
  lng double precision not null default 78.5685,
  location_source text not null default 'default' check (location_source in ('default','gps','manual')),
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  language text not null default 'en' check (language in ('en','hi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trusted_devices (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  device_id text not null,
  label text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (farmer_id, device_id)
);

create table if not exists public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  purpose text not null check (purpose in ('register','login','reset')),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists otp_codes_phone_idx on public.otp_codes (phone, purpose, created_at desc);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  kind text not null check (kind in ('soil_health_card','crop_insurance')),
  storage_path text not null,
  file_name text,
  mime text,
  size_bytes int,
  created_at timestamptz not null default now()
);
create index if not exists documents_farmer_idx on public.documents (farmer_id, kind, created_at desc);

-- Security: only our API (using the service_role key) may touch these tables.
-- Row-level security ON with no policies = the public/anon key can read nothing.
alter table public.farmers enable row level security;
alter table public.trusted_devices enable row level security;
alter table public.otp_codes enable row level security;
alter table public.documents enable row level security;

-- Private storage bucket for soil health cards and insurance papers
insert into storage.buckets (id, name, public)
values ('farmer-docs', 'farmer-docs', false)
on conflict (id) do nothing;
