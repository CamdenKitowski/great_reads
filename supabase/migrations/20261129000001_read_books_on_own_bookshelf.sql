-- The policy may already have been applied in the hosted SQL Editor.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'Books'
      and policyname = 'Readers can read books on their own bookshelf'
  ) then
    create policy "Readers can read books on their own bookshelf"
    on public."Books"
    for select to authenticated
    using (exists (
      select 1 from public."UserBooks" as shelf
      where shelf.book_id = "Books".book_id
        and shelf.user_id = (select auth.uid())
    ));
  end if;
end;
$$;
