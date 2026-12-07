-- ============================================
-- Let the Backend Read and Save Syllabi
-- ============================================
-- The canvas-extension function saves extracted syllabi, office hours and
-- grading topics, and reads them for Canvas features, using the backend's
-- service role. These tables were made without granting it access, so every
-- one of those requests failed with "permission denied for table syllabi"
-- and the extension showed "Something went wrong".
--
-- Students' own access is unchanged: they still only read their own classes'
-- syllabi through row-level security.

grant select, insert, update, delete
on table public.syllabi, public.office_hours, public.grading_topics
to service_role;
