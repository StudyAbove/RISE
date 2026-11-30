-- ============================================
-- Recorded Breaks (#29)
-- ============================================
-- When a break ends (Stretch, Hydrate or Walk from Take a Break, or "Take a
-- breath" from the help menu), the app records which kind it was and how
-- long it lasted, for the Break tracker on Analytics. Breaks under 30
-- seconds aren't recorded.

create table public.break_sessions (
    id uuid primary key default gen_random_uuid(),

    -- Filled in with the signed-in student, so the app doesn't send it.
    user_id uuid not null
        default auth.uid()
        references auth.users(id)
        on delete cascade,

    break_type text not null
        check (break_type in ('breathing', 'walk', 'stretch', 'hydrate')),

    started_at timestamptz not null,
    ended_at timestamptz not null,

    -- At least 30 seconds, and no more than a day.
    duration_seconds integer not null
        check (duration_seconds between 30 and 86400),

    created_at timestamptz not null default now(),

    check (ended_at >= started_at)
);

create index break_sessions_user_started_idx
on public.break_sessions(user_id, started_at);

-- ============================================
-- Row Level Security
-- ============================================

-- Students read and record their own breaks. Breaks are a record of what
-- happened, so they aren't changed or deleted.
alter table public.break_sessions enable row level security;

create policy "Users can view their own breaks"
on public.break_sessions
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Users can record their own breaks"
on public.break_sessions
for insert
to authenticated
with check (user_id = (select auth.uid()));

revoke all on table public.break_sessions
from public, anon, authenticated;

grant select, insert on table public.break_sessions
to authenticated;

grant all on table public.break_sessions
to service_role;
