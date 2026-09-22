-- Mafhum foundation schema
-- Run this in the Supabase SQL editor after creating a project.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.words (
  id text primary key,
  arabic text not null,
  transliteration text not null,
  meaning text not null,
  bengali_meaning text not null,
  options text[] not null default '{}',
  option_group text,
  source_word_number integer,
  source_page integer,
  occurrence_count integer,
  root text,
  part_of_speech text check (part_of_speech in ('noun', 'verb', 'particle')),
  review_status text not null default 'needs_review' check (review_status in ('needs_review', 'verified')),
  audio_url text,
  audio_verified boolean not null default false,
  context_arabic text,
  context_translation text,
  context_translation_bn text,
  context_translation_en text,
  context_reference text,
  context_verified boolean not null default false,
  gender text,
  source text,
  created_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id text primary key,
  number integer not null unique,
  title text not null,
  subtitle text not null,
  description text,
  review_status text not null default 'needs_review' check (review_status in ('needs_review', 'verified')),
  created_at timestamptz not null default now()
);

create table if not exists public.lesson_words (
  lesson_id text not null references public.lessons(id) on delete cascade,
  word_id text not null references public.words(id) on delete cascade,
  position integer not null,
  primary key (lesson_id, word_id)
);

create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp integer not null default 0,
  streak integer not null default 0,
  hearts integer not null default 5,
  completed_lessons text[] not null default '{}',
  daily_answers integer not null default 0,
  last_active_date date,
  learning_goal text,
  updated_at timestamptz not null default now()
);

create table if not exists public.word_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null references public.words(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  stage text not null default 'new' check (stage in ('new', 'learning', 'familiar', 'mastered')),
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  repetitions integer not null default 0,
  interval_days integer not null default 1,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

create table if not exists public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  passed boolean not null default false,
  total_words integer not null,
  correct_words integer not null,
  mistakes integer not null default 0,
  accuracy integer not null default 0,
  xp_earned integer not null default 0,
  completed_at timestamptz not null default now()
);

-- Keep an existing project upgrade-safe when this schema is re-run.
alter table public.words add column if not exists audio_url text;
alter table public.words add column if not exists audio_verified boolean not null default false;
alter table public.words add column if not exists option_group text;
alter table public.words add column if not exists source_word_number integer;
alter table public.words add column if not exists source_page integer;
alter table public.words add column if not exists occurrence_count integer;
alter table public.words add column if not exists root text;
alter table public.words add column if not exists part_of_speech text;
alter table public.words add column if not exists review_status text not null default 'needs_review';
alter table public.words add column if not exists context_arabic text;
alter table public.words add column if not exists context_translation text;
alter table public.words add column if not exists context_translation_bn text;
alter table public.words add column if not exists context_translation_en text;
alter table public.words add column if not exists context_reference text;
alter table public.words add column if not exists context_verified boolean not null default false;
alter table public.lessons add column if not exists description text;
alter table public.lessons add column if not exists review_status text not null default 'needs_review';
alter table public.user_progress add column if not exists learning_goal text;
alter table public.user_progress add column if not exists last_active_date date;

create index if not exists word_progress_review_idx on public.word_progress(user_id, next_review_at);
create index if not exists lesson_attempts_user_idx on public.lesson_attempts(user_id, completed_at desc);

alter table public.profiles enable row level security;
alter table public.words enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_words enable row level security;
alter table public.user_progress enable row level security;
alter table public.word_progress enable row level security;
alter table public.lesson_attempts enable row level security;

drop policy if exists "Public can read curriculum" on public.words;
drop policy if exists "Public can read lessons" on public.lessons;
drop policy if exists "Public can read lesson words" on public.lesson_words;
drop policy if exists "Users can read own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can read own progress" on public.user_progress;
drop policy if exists "Users can create own progress" on public.user_progress;
drop policy if exists "Users can update own progress" on public.user_progress;
drop policy if exists "Users can read own word progress" on public.word_progress;
drop policy if exists "Users can create own word progress" on public.word_progress;
drop policy if exists "Users can update own word progress" on public.word_progress;
drop policy if exists "Users can read own lesson attempts" on public.lesson_attempts;
drop policy if exists "Users can create own lesson attempts" on public.lesson_attempts;
drop policy if exists "Users can update own lesson attempts" on public.lesson_attempts;

create policy "Public can read curriculum" on public.words for select using (true);
create policy "Public can read lessons" on public.lessons for select using (true);
create policy "Public can read lesson words" on public.lesson_words for select using (true);
create policy "Users can read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users can read own progress" on public.user_progress for select using (auth.uid() = user_id);
create policy "Users can create own progress" on public.user_progress for insert with check (auth.uid() = user_id);
create policy "Users can update own progress" on public.user_progress for update using (auth.uid() = user_id);
create policy "Users can read own word progress" on public.word_progress for select using (auth.uid() = user_id);
create policy "Users can create own word progress" on public.word_progress for insert with check (auth.uid() = user_id);
create policy "Users can update own word progress" on public.word_progress for update using (auth.uid() = user_id);
create policy "Users can read own lesson attempts" on public.lesson_attempts for select using (auth.uid() = user_id);
create policy "Users can create own lesson attempts" on public.lesson_attempts for insert with check (auth.uid() = user_id);
create policy "Users can update own lesson attempts" on public.lesson_attempts for update using (auth.uid() = user_id);
