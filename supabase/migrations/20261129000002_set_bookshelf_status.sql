-- Saving a new title needs access to its catalog row before the reader's
-- shelf entry exists. Keep that lookup and the shelf write in one transaction.
create or replace function public.set_bookshelf_status(
  p_key text, p_title text, p_author text, p_cover_i integer, p_status text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  reader_id uuid := auth.uid();
  catalog_id public."Books".book_id%type;
  shelf_status public."UserBooks".status%type;
begin
  if reader_id is null then
    raise exception 'Sign in to change your bookshelf' using errcode = '42501';
  end if;
  if nullif(btrim(p_key), '') is null or nullif(btrim(p_title), '') is null
     or p_status is null or p_status not in ('wishlist', 'reading', 'done') then
    raise exception 'Invalid book or shelf' using errcode = '22023';
  end if;
  shelf_status := p_status;

  -- Serialize saves of the same work, including its first catalog insert.
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  update public."UserBooks" as shelf set status = shelf_status
    from public."Books" as book
    where shelf.user_id = reader_id and shelf.book_id = book.book_id
      and book.key = p_key;
  if found then
    return;
  end if;

  select book_id into catalog_id from public."Books"
    where key = p_key order by book_id limit 1;
  if not found then
    insert into public."Books" (key, title, author, cover_i)
      values (p_key, p_title, p_author, p_cover_i) returning book_id into catalog_id;
  end if;
  insert into public."UserBooks" (user_id, book_id, status)
    values (reader_id, catalog_id, shelf_status);
end;
$$;

revoke all on function public.set_bookshelf_status(text, text, text, integer, text)
  from public, anon;
grant execute on function public.set_bookshelf_status(text, text, text, integer, text)
  to authenticated;
