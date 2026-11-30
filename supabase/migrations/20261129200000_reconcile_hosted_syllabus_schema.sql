-- Bring the hosted RISE Development database in line with the repo's syllabus schema.
--
-- The hosted project's syllabus tables were built by hand, so the migrations from
-- 20261106120000 to 20261109230000 were never applied there: it was missing
-- grading_topics, syllabus_prototype_runs, office_hours.user_id, the read
-- policies, and the save RPCs that the canvas-extension function calls.
-- Every statement here is idempotent, so on a database that already ran those
-- migrations (local or fresh) this only re-creates the same functions.
-- Nothing is dropped: the hand-made public.topics table is kept and its rows
-- are copied into public.grading_topics.

-- ---------- Prototype results ----------
create table if not exists public.syllabus_prototype_runs (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    canvas_course_id text,
    course_name text not null,
    source_type text not null check (source_type in ('text', 'pdf', 'docx')),
    source_name text,
    input_character_count integer not null default 0,
    extracted_info jsonb not null
);
alter table public.syllabus_prototype_runs enable row level security;
revoke all on public.syllabus_prototype_runs from anon, authenticated;
grant all on public.syllabus_prototype_runs to service_role;
create index if not exists syllabus_prototype_runs_created_at_idx
    on public.syllabus_prototype_runs(created_at desc);

-- ---------- syllabi ----------
alter table public.syllabi add column if not exists course_overview text;
alter table public.syllabi add column if not exists class_location text;
alter table public.syllabi alter column professor_name type varchar(200);
alter table public.syllabi alter column professor_email type varchar(254);
alter table public.syllabi alter column grading_method set default 'points';
-- The old check only allowed points/weighted_categories, which blocked 'other'.
alter table public.syllabi drop constraint if exists syllabi_grading_mode_check;
alter table public.syllabi drop constraint if exists syllabi_grading_method_check;
alter table public.syllabi
    add constraint syllabi_grading_method_check
    check (grading_method in ('points', 'weighted_categories', 'other'));

-- ---------- office_hours ----------
alter table public.office_hours alter column day_of_week drop not null;
alter table public.office_hours alter column start_time drop not null;
alter table public.office_hours alter column end_time drop not null;
alter table public.office_hours add column if not exists office_location text;
alter table public.office_hours add column if not exists created_at timestamptz not null default now();
alter table public.office_hours
    add column if not exists user_id uuid references auth.users(id) on delete cascade;

update public.office_hours oh
set user_id = c.user_id
from public.syllabi s
join public.courses c on c.id = s.course_id
where s.id = oh.syllabus_id and oh.user_id is null;

delete from public.office_hours oh
using (
    select id,
           row_number() over (
               partition by user_id, syllabus_id, day_of_week, start_time, end_time, booking_link
               order by created_at, id
           ) as duplicate_number
    from public.office_hours
) duplicates
where oh.id = duplicates.id and duplicates.duplicate_number > 1;

alter table public.office_hours alter column user_id set not null;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conrelid = 'public.office_hours'::regclass
          and conname = 'office_hours_user_syllabus_schedule_booking_key'
    ) then
        alter table public.office_hours
            add constraint office_hours_user_syllabus_schedule_booking_key
            unique nulls not distinct (user_id, syllabus_id, day_of_week, start_time, end_time, booking_link);
    end if;
end;
$$;

create index if not exists office_hours_syllabus_id_idx on public.office_hours(syllabus_id);

comment on column public.office_hours.required_booking is
    'True when students must arrange an appointment or booking; booking_link may be null.';

-- ---------- grading_topics ----------
create table if not exists public.grading_topics (
    id uuid primary key default gen_random_uuid(),
    syllabus_id uuid not null references public.syllabi(id) on delete cascade,
    title varchar(100) not null,
    percentage numeric(5, 2) check (percentage between 0 and 100),
    total_count integer check (total_count is null or total_count > 0),
    created_at timestamptz not null default now()
);
create index if not exists grading_topics_syllabus_id_idx on public.grading_topics(syllabus_id);

-- Carry over rows from the hand-made topics table, if this database has one.
do $$
begin
    if to_regclass('public.topics') is not null then
        execute $copy$
            insert into public.grading_topics (id, syllabus_id, title, percentage, total_count, created_at)
            select t.id, t.syllabus_id, left(t.title, 100), t.percentage, t.total_count, t.created_at
            from public.topics t
            where not exists (select 1 from public.grading_topics g where g.id = t.id)
        $copy$;
        execute $note$
            comment on table public.topics is
                'Deprecated: hand-made before migrations; rows copied to grading_topics by 20261129200000. Safe to drop once confirmed.'
        $note$;
    end if;
end;
$$;

-- ---------- Read access for the app ----------
alter table public.syllabi enable row level security;
alter table public.office_hours enable row level security;
alter table public.grading_topics enable row level security;

do $$
begin
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'syllabi'
                   and policyname = 'Users can read syllabus details for their courses') then
        create policy "Users can read syllabus details for their courses"
        on public.syllabi for select to authenticated
        using (exists (
            select 1 from public.courses
            where courses.id = syllabi.course_id and courses.user_id = auth.uid()
        ));
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'office_hours'
                   and policyname = 'Users can read office hours for their courses') then
        create policy "Users can read office hours for their courses"
        on public.office_hours for select to authenticated
        using (exists (
            select 1 from public.syllabi
            join public.courses on courses.id = syllabi.course_id
            where syllabi.id = office_hours.syllabus_id and courses.user_id = auth.uid()
        ));
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'grading_topics'
                   and policyname = 'Users can read grading topics for their courses') then
        create policy "Users can read grading topics for their courses"
        on public.grading_topics for select to authenticated
        using (exists (
            select 1 from public.syllabi
            join public.courses on courses.id = syllabi.course_id
            where syllabi.id = grading_topics.syllabus_id and courses.user_id = auth.uid()
        ));
    end if;
end;
$$;

grant select on public.syllabi, public.office_hours, public.grading_topics to authenticated;

-- ---------- Save functions (final versions from the migrations above) ----------
-- Replaces the hand-made version of save_course_syllabus_review that wrote to public.topics.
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

create or replace function public.save_extracted_syllabus(
    p_user_id uuid,
    p_course_code text,
    p_info jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_course_ids uuid[];
begin
    if p_course_code is null or btrim(p_course_code) = '' then
        raise exception 'A course code is required to link syllabus details.';
    end if;

    select array_agg(c.id) into v_course_ids
    from public.courses c
    where c.user_id = p_user_id and lower(btrim(c.code)) = lower(btrim(p_course_code));

    if coalesce(array_length(v_course_ids, 1), 0) = 0 then
        raise exception 'No course matched this user and course code.';
    elsif array_length(v_course_ids, 1) > 1 then
        raise exception 'More than one course matched this user and course code.';
    end if;

    perform public.save_course_syllabus_review(p_user_id, v_course_ids[1], p_info);
    return (select s.id from public.syllabi s where s.course_id = v_course_ids[1]);
end;
$$;

create or replace function public.save_manual_syllabus_by_canvas_id(
    p_user_id uuid,
    p_canvas_course_id text,
    p_info jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_course_id uuid;
    v_syllabus_id uuid;
begin
    select c.id into v_course_id
    from public.courses c
    where c.user_id = p_user_id and c.canvas_course_id = p_canvas_course_id;

    if not found then
        raise exception 'No class matched this Canvas course ID.';
    end if;

    insert into public.syllabi (
        course_id, late_work, professor_name, professor_email, class_location, updated_at
    ) values (
        v_course_id,
        nullif(p_info ->> 'late_work', ''),
        nullif(p_info ->> 'professor_name', ''),
        nullif(p_info ->> 'professor_email', ''),
        nullif(p_info ->> 'class_location', ''),
        now()
    )
    on conflict (course_id) do update set
        late_work = excluded.late_work,
        professor_name = excluded.professor_name,
        professor_email = excluded.professor_email,
        class_location = excluded.class_location,
        updated_at = now()
    returning id into v_syllabus_id;

    update public.courses
    set syllabus_info_confirmed_at = now()
    where id = v_course_id and user_id = p_user_id;

    return v_syllabus_id;
end;
$$;

drop function if exists public.set_syllabus_office_location(uuid, text, text);

create or replace function public.set_syllabus_class_location(
    p_user_id uuid,
    p_course_code text,
    p_class_location text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_syllabus_id uuid;
begin
    select s.id into v_syllabus_id
    from public.syllabi s
    join public.courses c on c.id = s.course_id
    where c.user_id = p_user_id
      and lower(btrim(c.code)) = lower(btrim(p_course_code));

    if not found then
        raise exception 'No syllabus matched this user and course code.';
    end if;

    update public.syllabi
    set class_location = nullif(btrim(p_class_location), ''), updated_at = now()
    where id = v_syllabus_id;
end;
$$;

revoke all on function public.save_course_syllabus_review(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_course_syllabus_review(uuid, uuid, jsonb) to service_role;
revoke all on function public.save_manual_syllabus_by_course_id(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_manual_syllabus_by_course_id(uuid, uuid, jsonb) to service_role;
revoke all on function public.save_extracted_syllabus(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_extracted_syllabus(uuid, text, jsonb) to service_role;
revoke all on function public.save_manual_syllabus_by_canvas_id(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_manual_syllabus_by_canvas_id(uuid, text, jsonb) to service_role;
revoke all on function public.set_syllabus_class_location(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_syllabus_class_location(uuid, text, text) to service_role;

-- ---------- Microtask duration cap (20261109171000) ----------
create or replace function public.enforce_new_microtask_duration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.estimated_minutes > 90 then
        raise exception 'New microtasks cannot exceed 90 minutes.'
            using errcode = '23514';
    end if;

    return new;
end;
$$;

drop trigger if exists enforce_new_microtask_duration on public.assignment_microtasks;
create trigger enforce_new_microtask_duration
before insert on public.assignment_microtasks
for each row
execute function public.enforce_new_microtask_duration();

notify pgrst, 'reload schema';
