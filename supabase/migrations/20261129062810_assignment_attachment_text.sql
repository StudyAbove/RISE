-- Instructions read from files attached to an assignment's Canvas description,
-- e.g. a PDF, an image, or slides (#200). Kept apart from `description`,
-- because every Canvas sync rewrites the description.
alter table public.assignments
    add column attachment_text text
        check (char_length(attachment_text) <= 6000),
    -- The Canvas files the text was read from, so each file is read only once.
    add column attachment_file_ids text[] not null default '{}';
