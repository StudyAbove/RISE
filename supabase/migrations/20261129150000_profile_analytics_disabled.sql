-- ============================================
-- Turn Off Analytics
-- ============================================

-- A student can turn off Analytics in Settings, which stops RISE from saving
-- their history. The app skips saving while it's off; the trigger below also
-- drops new study sessions on the server, so a device that hasn't heard about
-- the choice yet can't save one either.
alter table public.profiles
add column if not exists analytics_disabled boolean not null default false;

-- authenticated and service_role already have table-wide select and update
-- on profiles, which covers this column.

create or replace function public.skip_study_session_when_analytics_disabled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1
        from public.profiles as profile
        where profile.id = new.user_id
          and profile.analytics_disabled
    ) then
        return null;
    end if;

    return new;
end;
$$;

revoke all on function public.skip_study_session_when_analytics_disabled()
from public, anon, authenticated;

create trigger skip_study_session_when_analytics_disabled
before insert on public.study_sessions
for each row
execute function public.skip_study_session_when_analytics_disabled();
