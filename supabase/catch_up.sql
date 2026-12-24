-- ─────────────────────────────────────────────────────────────────────────
-- Teen4Teen — Supabase CATCH-UP script
--
-- Brings an existing Supabase database up to date with everything the code
-- now saves. Safe to run more than once: every line is "if not exists", so it
-- only ADDS missing tables/columns and never deletes or changes existing data.
--
-- HOW TO USE: Supabase dashboard → SQL Editor → New query → paste this whole
-- file → Run.
-- ─────────────────────────────────────────────────────────────────────────

create extension if not exists "pgcrypto";

-- ── Consent audit trail (volunteer form, meeting requests, community posts) ──
create table if not exists consent_records (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null,
  subject_id text,
  email text,
  consent_text text not null,
  terms_version text,
  ip_address text,
  user_agent text,
  created_at timestamptz default now()
);
create index if not exists consent_records_subject_idx on consent_records (subject_type, subject_id);
create index if not exists consent_records_email_idx on consent_records (email);
alter table consent_records enable row level security;

-- ── Volunteers: login + interview scheduling fields ──
alter table volunteers add column if not exists password_hash text;
alter table volunteers add column if not exists session_token text;
alter table volunteers add column if not exists interview_date text;
alter table volunteers add column if not exists interview_time text;
alter table volunteers add column if not exists interview_format text;
alter table volunteers add column if not exists interview_link_or_location text;
alter table volunteers add column if not exists interview_notes text;

-- ── Community posts: topic/country, replies stored on the post, edit/delete ──
alter table community_posts add column if not exists country text;
alter table community_posts add column if not exists topic text;
alter table community_posts add column if not exists replies jsonb default '[]';
alter table community_posts add column if not exists owner_key_hash text;
alter table community_posts add column if not exists edited_at timestamptz;
alter table community_posts add column if not exists edit_history jsonb default '[]';

-- ── Meeting requests ──
alter table meeting_requests add column if not exists meeting_format text default 'chat';
alter table meeting_requests add column if not exists matched_volunteer_id uuid references volunteers(id);

-- ── Seeker ↔ volunteer chats (created when an admin confirms a match) ──
create table if not exists chats (
  id uuid primary key default gen_random_uuid(),
  meeting_request_id uuid references meeting_requests(id) on delete cascade,
  volunteer_id uuid references volunteers(id),
  seeker_name text,
  seeker_email text,
  meeting_format text default 'chat',
  seeker_token text unique not null,
  status text default 'Active',
  closed_at timestamptz,
  created_at timestamptz default now()
);
alter table chats add column if not exists meeting_format text default 'chat';
alter table chats add column if not exists status text default 'Active';
alter table chats add column if not exists closed_at timestamptz;
create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references chats(id) on delete cascade,
  sender_type text not null,
  sender_name text,
  content text not null,
  proposed_call_time text,
  created_at timestamptz default now()
);
alter table chat_messages add column if not exists proposed_call_time text;
alter table chats enable row level security;
alter table chat_messages enable row level security;

-- ── Workshops (flyer image) and podcast videos (creator name) ──
alter table workshops add column if not exists flyer_url text;
alter table videos add column if not exists creator text;

-- ── Workshop RSVPs ──
create table if not exists workshop_rsvps (
  id uuid primary key default gen_random_uuid(),
  workshop_id text,
  name text,
  email text,
  created_at timestamptz default now()
);
alter table workshop_rsvps enable row level security;

-- ── Volunteer ↔ admin private chat ──
create table if not exists volunteer_admin_chats (
  id uuid primary key default gen_random_uuid(),
  volunteer_id text,
  volunteer_name text,
  volunteer_email text,
  created_at timestamptz default now()
);
create table if not exists volunteer_admin_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id text,
  sender_type text,
  sender_name text,
  content text not null,
  created_at timestamptz default now()
);
alter table volunteer_admin_chats enable row level security;
alter table volunteer_admin_messages enable row level security;

-- ── Site settings (single row with id 'main') ──
create table if not exists site_settings (
  id text primary key,
  logo_url text,
  instagram_url text,
  tiktok_url text,
  discord_url text,
  youtube_url text,
  terms_url text,
  privacy_url text,
  created_at timestamptz default now()
);
alter table site_settings enable row level security;

-- Tell Supabase's API layer to pick up the new columns immediately.
notify pgrst, 'reload schema';
