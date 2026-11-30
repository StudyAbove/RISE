-- ============================================
-- Turn Off Analytics: Breaks
-- ============================================

-- While a student has Analytics turned off (profiles.analytics_disabled),
-- RISE doesn't keep their break history (#87). The app skips saving breaks;
-- this trigger also drops new ones on the server, like study sessions and
-- mood check-ins, so a device that hasn't heard about the choice yet, or a
-- break queued offline before it was turned off, can't save one either.

create or replace function public.skip_break_session_when_analytics_disabled()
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

revoke all on function public.skip_break_session_when_analytics_disabled()
from public, anon, authenticated;

create trigger skip_break_session_when_analytics_disabled
before insert on public.break_sessions
for each row
execute function public.skip_break_session_when_analytics_disabled();
