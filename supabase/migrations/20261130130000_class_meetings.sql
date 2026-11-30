-- ============================================
-- Class Meeting Times
-- ============================================
-- When each class meets, from its syllabus: one row per meeting, so a class
-- that meets Monday, Wednesday and Friday has three rows, and a lab on a
-- different day (or in a different room) is its own row. Follows the
-- office_hours design: day_of_week is 0 = Sunday through 6 = Saturday.
--
-- location is only for a meeting held somewhere other than the syllabus's
-- class_location (e.g. "Lab: Science Hall 210"); null means the usual room.

create table public.class_meetings (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    syllabus_id uuid not null references public.syllabi(id) on delete cascade,
    day_of_week smallint not null check (day_of_week between 0 and 6),
    start_time time not null,
    end_time time not null,
    location text check (location is null or char_length(location) <= 500),
    created_at timestamptz not null default now(),
    check (end_time > start_time),
    unique (syllabus_id, day_of_week, start_time, end_time)
);

create index class_meetings_syllabus_id_idx on public.class_meetings(syllabus_id);
create index class_meetings_user_id_idx on public.class_meetings(user_id);

alter table public.class_meetings enable row level security;

create policy "Users can read their own class meetings"
on public.class_meetings for select to authenticated
using (user_id = (select auth.uid()));

-- The app reads meeting times. The backend saves reviewed syllabus details.
revoke all on table public.class_meetings from public, anon, authenticated;
grant select on table public.class_meetings to authenticated;
grant all on table public.class_meetings to service_role;

-- ============================================
-- Save Class Meetings With the Rest of the Syllabus
-- ============================================

-- Replaces a syllabus's meeting times with p_info's class_meetings. Leaves
-- them alone when the key is missing, so an older extension that doesn't
-- send meeting times can't wipe them out.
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

revoke all on function public.replace_class_meetings(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_class_meetings(uuid, uuid, jsonb) to service_role;

-- The two save functions below are unchanged from
-- 20261109230000_appointment_only_office_hours.sql apart from the
-- replace_class_meetings call. save_extracted_syllabus calls
-- save_course_syllabus_review, so it saves meeting times too.

create or replace function public.save_course_syllabus_review(
    p_user_id uuid,
    p_course_id uuid,
    p_review jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_syllabus_id uuid;
    v_grading_method text;
begin
    if not exists (
        select 1 from public.courses c
        where c.id = p_course_id and c.user_id = p_user_id
    ) then
        raise exception 'No class matched this RISE course ID.';
    end if;

    v_grading_method := coalesce(nullif(p_review ->> 'grading_method', ''), 'points');
    if v_grading_method not in ('points', 'weighted_categories', 'other') then
        raise exception 'Unsupported grading method.';
    end if;

    insert into public.syllabi (
        course_id, late_work, professor_name, professor_email, class_location, grading_method, updated_at
    ) values (
        p_course_id,
        nullif(p_review ->> 'late_work', ''),
        nullif(p_review ->> 'professor_name', ''),
        nullif(p_review ->> 'professor_email', ''),
        nullif(p_review ->> 'class_location', ''),
        v_grading_method,
        now()
    )
    on conflict (course_id) do update set
        late_work = excluded.late_work,
        professor_name = excluded.professor_name,
        professor_email = excluded.professor_email,
        class_location = coalesce(excluded.class_location, syllabi.class_location),
        grading_method = excluded.grading_method,
        updated_at = now()
    returning id into v_syllabus_id;

    delete from public.office_hours where syllabus_id = v_syllabus_id;
    insert into public.office_hours (
        user_id, syllabus_id, day_of_week, start_time, end_time, office_location, required_booking, booking_link
    )
    select
        p_user_id,
        v_syllabus_id,
        nullif(item ->> 'day_of_week', '')::smallint,
        nullif(item ->> 'start_time', '')::time,
        nullif(item ->> 'end_time', '')::time,
        nullif(item ->> 'office_location', ''),
        coalesce((item ->> 'required_booking')::boolean, false),
        nullif(item ->> 'booking_link', '')
    from jsonb_array_elements(coalesce(p_review -> 'office_hours', '[]'::jsonb)) item
    where nullif(item ->> 'day_of_week', '') is not null
       or nullif(item ->> 'start_time', '') is not null
       or nullif(item ->> 'end_time', '') is not null
       or nullif(item ->> 'office_location', '') is not null
       or nullif(item ->> 'booking_link', '') is not null
       or coalesce((item ->> 'required_booking')::boolean, false)
    on conflict do nothing;

    perform public.replace_class_meetings(p_user_id, v_syllabus_id, p_review);

    delete from public.grading_topics where syllabus_id = v_syllabus_id;
    if v_grading_method = 'weighted_categories' then
        insert into public.grading_topics (syllabus_id, title, percentage, total_count)
        select
            v_syllabus_id,
            item ->> 'title',
            nullif(item ->> 'percentage', '')::numeric,
            nullif(item ->> 'total_count', '')::integer
        from jsonb_array_elements(coalesce(p_review -> 'topics', '[]'::jsonb)) item
        where nullif(item ->> 'title', '') is not null;
    end if;

    update public.courses
    set syllabus_info_confirmed_at = now()
    where id = p_course_id and user_id = p_user_id;
end;
$$;

-- Keep the extension's current RPC name and preserve its existing field-update semantics.
create or replace function public.save_manual_syllabus_by_course_id(
    p_user_id uuid,
    p_course_id uuid,
    p_info jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_syllabus_id uuid;
    v_grading_method text;
begin
    if not exists (
        select 1 from public.courses c
        where c.id = p_course_id and c.user_id = p_user_id
    ) then
        raise exception 'No class matched this RISE course ID.';
    end if;

    v_grading_method := coalesce(nullif(p_info ->> 'grading_method', ''), 'points');
    if v_grading_method not in ('points', 'weighted_categories', 'other') then
        raise exception 'Unsupported grading method.';
    end if;

    insert into public.syllabi (
        course_id, late_work, professor_name, professor_email, class_location, grading_method, updated_at
    ) values (
        p_course_id,
        nullif(p_info ->> 'late_work', ''),
        nullif(p_info ->> 'professor_name', ''),
        nullif(p_info ->> 'professor_email', ''),
        nullif(p_info ->> 'class_location', ''),
        v_grading_method,
        now()
    )
    on conflict (course_id) do update set
        late_work = excluded.late_work,
        professor_name = excluded.professor_name,
        professor_email = excluded.professor_email,
        class_location = excluded.class_location,
        grading_method = excluded.grading_method,
        updated_at = now()
    returning id into v_syllabus_id;

    delete from public.office_hours where syllabus_id = v_syllabus_id;
    insert into public.office_hours (
        user_id, syllabus_id, day_of_week, start_time, end_time, office_location, required_booking, booking_link
    )
    select
        p_user_id,
        v_syllabus_id,
        nullif(item ->> 'day_of_week', '')::smallint,
        nullif(item ->> 'start_time', '')::time,
        nullif(item ->> 'end_time', '')::time,
        nullif(item ->> 'office_location', ''),
        coalesce((item ->> 'required_booking')::boolean, false),
        nullif(item ->> 'booking_link', '')
    from jsonb_array_elements(coalesce(p_info -> 'office_hours', '[]'::jsonb)) item
    where nullif(item ->> 'day_of_week', '') is not null
       or nullif(item ->> 'start_time', '') is not null
       or nullif(item ->> 'end_time', '') is not null
       or nullif(item ->> 'office_location', '') is not null
       or nullif(item ->> 'booking_link', '') is not null
       or coalesce((item ->> 'required_booking')::boolean, false)
    on conflict do nothing;

    perform public.replace_class_meetings(p_user_id, v_syllabus_id, p_info);

    delete from public.grading_topics where syllabus_id = v_syllabus_id;
    if v_grading_method = 'weighted_categories' then
        insert into public.grading_topics (syllabus_id, title, percentage, total_count)
        select
            v_syllabus_id,
            item ->> 'title',
            nullif(item ->> 'percentage', '')::numeric,
            nullif(item ->> 'total_count', '')::integer
        from jsonb_array_elements(coalesce(p_info -> 'topics', '[]'::jsonb)) item
        where nullif(item ->> 'title', '') is not null;
    end if;

    update public.courses
    set syllabus_info_confirmed_at = now()
    where id = p_course_id and user_id = p_user_id;

    return v_syllabus_id;
end;
$$;

revoke all on function public.save_course_syllabus_review(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_course_syllabus_review(uuid, uuid, jsonb) to service_role;
revoke all on function public.save_manual_syllabus_by_course_id(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_manual_syllabus_by_course_id(uuid, uuid, jsonb) to service_role;

notify pgrst, 'reload schema';
