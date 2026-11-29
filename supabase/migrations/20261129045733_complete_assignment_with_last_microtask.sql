-- Finishing an assignment's last microtask completes the assignment (#197).
-- Done in the database so it works wherever the task is finished: the
-- assignment details screen, a focus session, or anything added later.
-- Without this, assignments with no due date never left List.

create function public.complete_assignment_with_last_microtask()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    -- Runs as the student, so row-level security still applies.
    -- Undoing a task never reopens the assignment, e.g. one submitted on Canvas.
    update public.assignments
    set completed = true
    where id = new.assignment_id
      and completed = false
      and not exists (
          select 1
          from public.assignment_microtasks task
          where task.assignment_id = new.assignment_id
            and not task.completed
      );

    return null;
end;
$$;

create trigger complete_assignment_with_last_microtask
after update of completed on public.assignment_microtasks
for each row
when (new.completed and not old.completed)
execute function public.complete_assignment_with_last_microtask();

-- Complete assignments whose microtasks were all finished before this
-- migration, so students don't have to undo and redo a task.
-- track_assignment_completion_date dates them when this runs.
update public.assignments assignment
set completed = true
where assignment.completed = false
  and exists (
      select 1
      from public.assignment_microtasks task
      where task.assignment_id = assignment.id
  )
  and not exists (
      select 1
      from public.assignment_microtasks task
      where task.assignment_id = assignment.id
        and not task.completed
  );
