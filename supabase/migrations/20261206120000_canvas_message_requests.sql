-- ============================================
-- Canvas Message Requests
-- ============================================
-- "Send in Canvas" on Ask for an extension: the student approves an email in
-- the app, and the Rise Chrome extension sends it to their professor as a
-- Canvas message from their own Canvas account, since only the extension is
-- signed in to Canvas. The app saves the approved message here; the
-- extension picks it up through the canvas-extension function and reports
-- back whether it was sent.

create table public.canvas_message_requests (
    id uuid primary key default gen_random_uuid(),

    -- Filled in with the signed-in student, so the app doesn't send it.
    user_id uuid not null
        default auth.uid()
        references auth.users(id)
        on delete cascade,

    -- The Canvas class, whose professor the message goes to.
    course_id uuid not null
        references public.courses(id)
        on delete cascade,

    -- The assignment the extension is about, when there is one.
    assignment_id uuid
        references public.assignments(id)
        on delete set null,

    subject text not null check (char_length(trim(subject)) between 1 and 200),
    body text not null check (char_length(trim(body)) between 1 and 5000),

    -- waiting → sending (the extension took it) → sent or failed.
    status text not null default 'waiting'
        check (status in ('waiting', 'sending', 'sent', 'failed')),

    -- Why it failed, in words the student can read.
    error text check (error is null or char_length(error) <= 300),

    created_at timestamptz not null default now(),
    -- When the extension took it, so a send that stopped part way is retried.
    claimed_at timestamptz,
    sent_at timestamptz
);

create index canvas_message_requests_user_status_idx
on public.canvas_message_requests(user_id, status);

-- ============================================
-- Row Level Security
-- ============================================

alter table public.canvas_message_requests enable row level security;

create policy "Users can view their own Canvas messages"
on public.canvas_message_requests
for select
to authenticated
using (user_id = (select auth.uid()));

-- Students only add new, waiting messages for their own classes. Sending and
-- the result are set by the backend for the extension.
create policy "Users can send messages in their own classes"
on public.canvas_message_requests
for insert
to authenticated
with check (
    user_id = (select auth.uid())
    and status = 'waiting'
    and error is null
    and claimed_at is null
    and sent_at is null
    and exists (
        select 1
        from public.courses course
        where course.id = course_id
          and course.user_id = (select auth.uid())
          and course.canvas_course_id is not null
    )
);

-- This project doesn't grant new tables automatically.
revoke all on table public.canvas_message_requests
from public, anon, authenticated;

grant select, insert on table public.canvas_message_requests
to authenticated;

grant all on table public.canvas_message_requests
to service_role;
