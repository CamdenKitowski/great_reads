alter table public."UserBooks" enable row level security;
grant delete on public."UserBooks" to authenticated;

create policy "Readers can delete their own bookshelf entries"
on public."UserBooks"
for delete to authenticated
using (user_id = (select auth.uid()));
