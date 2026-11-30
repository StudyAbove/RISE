-- ============================================
-- Daily Mood Check-Ins (#63)
-- ============================================
-- The "How are you feeling today?" card on Home. Once a day, the student
-- rates how stressed, tired, anxious, focused, and motivated they feel, from
-- 1 to 5. Checking in again the same day changes that day's answers.
--
-- Ratings the student didn't set are left empty, so RISE never records a
-- mood they didn't choose. Mood trends on Analytics (#52) read this table.

create table public.mood_check_ins (
    id uuid primary key default gen_random_uuid(),

    -- Filled in with the signed-in student, so the app doesn't send it.
    user_id uuid not null
        default auth.uid()
        references auth.users(id)
        on delete cascade,

    -- The student's own calendar day, sent by the app, so "today" matches
    -- their time zone.
    check_in_date date not null,

    stressed smallint check (stressed between 1 and 5),
    tired smallint check (tired between 1 and 5),
    anxious smallint check (anxious between 1 and 5),
    focused smallint check (focused between 1 and 5),
    motivated smallint check (motivated between 1 and 5),

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    -- One check-in per day.
    unique (user_id, check_in_date),

    -- At least one rating, so an empty check-in can't be saved.
    check (num_nonnulls(stressed, tired, anxious, focused, motivated) > 0)
);

-- ============================================
-- Row Level Security
-- ============================================

-- Students read, record, and change their own check-ins.
alter table public.mood_check_ins enable row level security;

create policy "Users can view their own mood check-ins"
on public.mood_check_ins
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Users can record their own mood check-ins"
on public.mood_check_ins
for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Users can change their own mood check-ins"
on public.mood_check_ins
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- This project doesn't grant new tables automatically.
revoke all on table public.mood_check_ins
from public, anon, authenticated;

grant select, insert, update on table public.mood_check_ins
to authenticated;

grant all on table public.mood_check_ins
to service_role;
