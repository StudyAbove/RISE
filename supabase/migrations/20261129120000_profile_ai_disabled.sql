-- ============================================
-- Turn Off AI Features
-- ============================================

-- A student can turn off every AI feature in Settings. Each AI Edge Function
-- (estimate-assignments, generate-microtasks, generate-extension-email and
-- the canvas-extension syllabus pull) reads this before calling a model,
-- so the choice holds on the server too, not only in the app.
alter table public.profiles
add column if not exists ai_disabled boolean not null default false;

-- authenticated and service_role already have table-wide select and update
-- on profiles, which covers this column.
