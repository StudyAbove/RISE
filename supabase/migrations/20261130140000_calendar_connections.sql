-- ============================================
-- Calendar Connections
-- ============================================
-- Which calendars (Apple, Google) each student has connected, read and
-- written by src/features/calendar/services/calendarConnectionService.ts.
--
-- The hosted project already has this table: it was made outside
-- migrations, so a fresh or local database didn't, and connecting Apple
-- Calendar failed there. Everything below runs only when the table is
-- missing, so applying this to the hosted project changes nothing.

do $$
begin
    if to_regclass('public.calendar_connections') is not null then
        return;
    end if;

    create table public.calendar_connections (
        id uuid primary key default gen_random_uuid(),

        user_id uuid not null
            default auth.uid()
            references auth.users(id)
            on delete cascade,

        provider text not null check (provider in ('apple', 'google')),

        -- The Google account's email; Apple has none.
        provider_email text,

        connected boolean not null default true,

        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),

        -- One row per calendar, so connecting again updates it (the app
        -- upserts on user_id,provider).
        unique (user_id, provider)
    );

    -- ============================================
    -- Row Level Security
    -- ============================================

    -- Students see, add, change, and remove only their own connections.
    alter table public.calendar_connections enable row level security;

    create policy "Users can view their own calendar connections"
    on public.calendar_connections
    for select
    to authenticated
    using (user_id = (select auth.uid()));

    create policy "Users can add their own calendar connections"
    on public.calendar_connections
    for insert
    to authenticated
    with check (user_id = (select auth.uid()));

    create policy "Users can change their own calendar connections"
    on public.calendar_connections
    for update
    to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

    create policy "Users can remove their own calendar connections"
    on public.calendar_connections
    for delete
    to authenticated
    using (user_id = (select auth.uid()));
end
$$;
