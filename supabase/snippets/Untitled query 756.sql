alter table public.courses
    add column if not exists syllabus_info_confirmed_at timestamptz;