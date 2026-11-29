-- The policy may already have been applied in the hosted SQL Editor.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'UserBooks'
      and policyname = 'Readers can read their own bookshelf'
  ) then
    create policy "Readers can read their own bookshelf"
    on public."UserBooks"
    for select to authenticated
    using (user_id = (select auth.uid()));
  end if;
end;
$$;
