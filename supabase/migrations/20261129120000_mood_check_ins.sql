-- ============================================
-- Mood Check-ins (#29)
-- ============================================
-- How the student is feeling: Low, Neutral or High. Analytics shows these as
-- Mood trends, averaged for each day, week or month. The check-in on Home
-- comes in its own story and saves here.

create table public.mood_check_ins (
    id uuid primary key default gen_random_uuid(),

    -- Filled in with the signed-in student, so the app doesn't send it.
    user_id uuid not null
        default auth.uid()
        references auth.users(id)
        on delete cascade,

    mood text not null
        check (mood in ('low', 'neutral', 'high')),

    checked_in_at timestamptz not null default now(),

    created_at timestamptz not null default now()
);

create index mood_check_ins_user_checked_in_idx
on public.mood_check_ins(user_id, checked_in_at);

-- ============================================
-- Row Level Security
-- ============================================

-- Students read and record their own check-ins. They're a record of how the
-- student felt at the time, so they aren't changed afterward.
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

revoke all on table public.mood_check_ins
from public, anon, authenticated;

grant select, insert on table public.mood_check_ins
to authenticated;

grant all on table public.mood_check_ins
to service_role;
