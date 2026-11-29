-- Shelf moves use set_bookshelf_status. Direct updates only need the notes column.
revoke update on public."UserBooks" from authenticated;
grant update (notes) on public."UserBooks" to authenticated;

create policy "Readers can update their own bookshelf notes"
on public."UserBooks"
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
