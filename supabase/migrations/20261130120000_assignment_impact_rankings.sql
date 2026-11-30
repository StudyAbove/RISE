-- ============================================
-- Saved Assignment Impact Rankings
-- ============================================
-- rank-assignment-impact asks Claude to rank the student's due-soon
-- assignments from most to least impactful on their grades. The ranked list
-- is saved, so when the student finishes the top assignment the next one
-- moves up without asking Claude again.
--
-- context_fingerprint is a hash of what the whole list depends on (the
-- model, the instructions and the day). item_fingerprints holds a hash per
-- assignment of what its place depends on (its details and overdue status,
-- and its class's syllabus, grading categories and assignments). The
-- function reuses the list only while the context matches and every current
-- assignment's hash matches. Finished assignments just drop out of the list;
-- new or changed work, syllabus changes, the day changing or a different
-- model lead to a fresh ranking.
--
-- One saved list per student: only the latest set of due-soon work matters.

create table public.assignment_impact_rankings (
    user_id uuid primary key
        references auth.users(id)
        on delete cascade,

    context_fingerprint text not null,

    -- { "<assignment id>": "<hash>" }
    item_fingerprints jsonb not null
        check (jsonb_typeof(item_fingerprints) = 'object'),

    -- Most to least impactful:
    -- [{ id, gradingCategory, percentOfGrade, lateAdjustedPercent }]
    assignments jsonb not null check (jsonb_typeof(assignments) = 'array'),

    -- Claude's sentence for the student, about reason_assignment_id (the
    -- assignment that was first when Claude ranked). Shown only while that
    -- assignment is still first.
    reason text check (reason is null or char_length(reason) <= 200),

    reason_assignment_id uuid
        references public.assignments(id)
        on delete set null,

    model text not null,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index assignment_impact_rankings_reason_assignment_id_idx
on public.assignment_impact_rankings(reason_assignment_id);

-- ============================================
-- Row Level Security
-- ============================================

alter table public.assignment_impact_rankings enable row level security;

create policy "Users can view their own impact ranking"
on public.assignment_impact_rankings
for select
to authenticated
using (user_id = (select auth.uid()));

-- The app reads its ranking. Only the backend saves validated rankings.
revoke all on table public.assignment_impact_rankings
from public, anon, authenticated;

grant select on table public.assignment_impact_rankings
to authenticated;

grant all on table public.assignment_impact_rankings
to service_role;
