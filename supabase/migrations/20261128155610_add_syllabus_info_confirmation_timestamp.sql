-- Track whether a student has confirmed or manually entered syllabus details.
-- The Canvas sync function reads this field to avoid prompting for reviewed courses.
alter table public.courses
    add column if not exists syllabus_info_confirmed_at timestamptz;
