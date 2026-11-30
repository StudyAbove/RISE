-- ============================================
-- Turn Off Analytics: Mood Check-Ins
-- ============================================

-- While a student has Analytics turned off (profiles.analytics_disabled),
-- RISE doesn't keep their mood history. The app skips saving check-ins; this
-- trigger also drops new or changed ones on the server, so a device that
-- hasn't heard about the choice yet can't save one either. Check-ins saved
-- before Analytics was turned off are kept as they were.

create or replace function public.skip_mood_check_in_when_analytics_disabled()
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

revoke all on function public.skip_mood_check_in_when_analytics_disabled()
from public, anon, authenticated;

-- Covers both a first check-in and a second one the same day, which the app
-- saves as an upsert.
create trigger skip_mood_check_in_when_analytics_disabled
before insert or update on public.mood_check_ins
for each row
execute function public.skip_mood_check_in_when_analytics_disabled();
