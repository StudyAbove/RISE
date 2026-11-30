-- ============================================
-- When a Class Runs: First and Last Day of Class
-- ============================================

-- class_meetings says which weekdays and times a class meets. These dates say
-- which weeks, so the weekly pattern can be turned into real class dates for
-- study session suggestions (e.g. a lecture on Monday, Nov 30 from 10:00 to
-- 10:50). Null when the syllabus doesn't say and the student didn't add it.
alter table public.syllabi
    add column if not exists first_class_date date,
    add column if not exists last_class_date date;

alter table public.syllabi
    drop constraint if exists syllabi_class_dates_in_order;
alter table public.syllabi
    add constraint syllabi_class_dates_in_order
    check (first_class_date is null or last_class_date is null or last_class_date >= first_class_date);

comment on column public.syllabi.first_class_date is
    'First day the class meets this term, from the syllabus, Canvas, or the student.';
comment on column public.syllabi.last_class_date is
    'Last day the class meets this term (not counting finals), from the syllabus, Canvas, or the student.';

-- Reads a YYYY-MM-DD date, or null for anything else (including impossible
-- dates like 2026-02-30), so an AI answer can never fail a whole save.
create or replace function public.read_iso_date(p_value text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
    if p_value is null or p_value !~ '^\d{4}-\d{2}-\d{2}$' then
        return null;
    end if;
    return p_value::date;
exception when others then
    return null;
end;
$$;

-- Saves first_class_date and last_class_date from p_info. Leaves them alone
-- when neither key is sent, so an older extension can't erase them. A last
-- day before the first day is dropped rather than failing the save.
create or replace function public.save_class_dates(
    p_syllabus_id uuid,
    p_info jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_first date;
    v_last date;
begin
    if not (p_info ? 'first_class_date' or p_info ? 'last_class_date') then
        return;
    end if;

    v_first := public.read_iso_date(p_info ->> 'first_class_date');
    v_last := public.read_iso_date(p_info ->> 'last_class_date');
    if v_first is not null and v_last is not null and v_last < v_first then
        v_last := null;
    end if;

    update public.syllabi
    set first_class_date = v_first,
        last_class_date = v_last
    where id = p_syllabus_id;
end;
$$;

-- Both syllabus save functions (and save_extracted_syllabus through
-- save_course_syllabus_review) already call replace_class_meetings with the
-- saved syllabus, so it saves the class dates too. The meeting-times part is
-- unchanged from 20261130130000_class_meetings.sql.
create or replace function public.replace_class_meetings(
    p_user_id uuid,
    p_syllabus_id uuid,
    p_info jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.save_class_dates(p_syllabus_id, p_info);

    if not (p_info ? 'class_meetings') then
        return;
    end if;

    delete from public.class_meetings where syllabus_id = p_syllabus_id;

    insert into public.class_meetings (
        user_id, syllabus_id, day_of_week, start_time, end_time, location
    )
    select
        p_user_id,
        p_syllabus_id,
        (item ->> 'day_of_week')::smallint,
        (item ->> 'start_time')::time,
        (item ->> 'end_time')::time,
        nullif(btrim(item ->> 'location'), '')
    from jsonb_array_elements(coalesce(p_info -> 'class_meetings', '[]'::jsonb)) item
    -- Incomplete or impossible rows are skipped; the extension and the Edge
    -- Function already ask the student to fix them.
    where nullif(item ->> 'day_of_week', '') is not null
      and nullif(item ->> 'start_time', '') is not null
      and nullif(item ->> 'end_time', '') is not null
      and (item ->> 'end_time')::time > (item ->> 'start_time')::time
    on conflict do nothing;
end;
$$;

revoke all on function public.read_iso_date(text) from public, anon, authenticated;
grant execute on function public.read_iso_date(text) to service_role;
revoke all on function public.save_class_dates(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_class_dates(uuid, jsonb) to service_role;
revoke all on function public.replace_class_meetings(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_class_meetings(uuid, uuid, jsonb) to service_role;

notify pgrst, 'reload schema';
