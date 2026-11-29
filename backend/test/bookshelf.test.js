const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');

test('shelf requests use the signed-in reader for both Auth and PostgREST', async (t) => {
  const upstream = 'http://supabase.test';
  // Node's test runner isolates each test file in its own process.
  process.env.SUPABASE_URL = upstream;
  process.env.SUPABASE_KEY = 'test-anon-key';
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const api = `http://127.0.0.1:${server.address().port}`;
  const fetchApi = global.fetch;
  const readers = new Map([['Bearer token-a', 'reader-a'], ['Bearer token-b', 'reader-b']]);
  const queries = [];

  t.mock.method(global, 'fetch', async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, upstream);
    const reader = readers.get(new Headers(options.headers).get('Authorization'));
    if (url.pathname === '/auth/v1/user') {
      return reader
        ? Response.json({ id: reader })
        : Response.json({ message: 'Invalid session' }, { status: 401 });
    }

    assert.equal(url.pathname, '/rest/v1/UserBooks');
    assert.ok(reader);
    assert.equal(url.searchParams.get('user_id'), `eq.${reader}`);
    assert.equal(url.searchParams.get('status'), 'eq.reading');
    queries.push(reader);
    return Response.json([{
      book_id: 1, user_book_id: 2,
      Books: { key: '/works/1', title: `Book for ${reader}`, author: 'An author', cover_i: null }
    }]);
  });

  const path = `${api}/api/books-by-status?status=reading`;
  const titles = await Promise.all(['a', 'b'].map(async suffix => {
    const response = await fetchApi(path, { headers: { Authorization: `Bearer token-${suffix}` } });
    assert.equal(response.status, 200);
    const [book] = await response.json();
    return book.title;
  }));
  assert.deepEqual(titles, ['Book for reader-a', 'Book for reader-b']);

  assert.equal((await fetchApi(path)).status, 401);
  assert.equal((await fetchApi(path, { headers: { Authorization: 'Bearer expired' } })).status, 401);
  assert.deepEqual(queries.sort(), ['reader-a', 'reader-b']);
});

test('saving to Wishlist calls the shelf function as the signed-in reader', async (t) => {
  process.env.SUPABASE_URL = 'http://supabase.test';
  process.env.SUPABASE_KEY = 'test-anon-key';
  const server = require('../server').listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const fetchApi = global.fetch;
  const writes = [];
  t.mock.method(global, 'fetch', async (input, options) => {
    const url = new URL(input);
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer token-a');
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'reader-a' });
    assert.equal(url.pathname, '/rest/v1/rpc/set_bookshelf_status');
    assert.equal(options.method, 'POST');
    writes.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  });

  const book = { openLibraryKey: '/works/1', title: 'A book', author: 'An author' };
  const save = (status, headers = {}) => fetchApi(`http://127.0.0.1:${server.address().port}/api/set-book-status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ book, status, user_id: 'reader-b' })
  });
  const auth = { Authorization: 'Bearer token-a' };
  assert.equal((await save('wishlist')).status, 401);
  assert.equal((await save('invalid', auth)).status, 400);
  const response = await save('wishlist', auth);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { openLibraryKey: book.openLibraryKey, status: 'wishlist' });
  assert.deepEqual(writes, [{
    p_key: book.openLibraryKey, p_title: book.title, p_author: book.author,
    p_cover_i: null, p_status: 'wishlist'
  }]);
});

test('deletion confirms a removed shelf entry and scopes both ID formats to the reader', async (t) => {
  process.env.SUPABASE_URL = 'http://supabase.test';
  process.env.SUPABASE_KEY = 'test-anon-key';
  const server = require('../server').listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const fetchApi = global.fetch;
  t.mock.method(global, 'fetch', async (input, options) => {
    const url = new URL(input);
    const headers = new Headers(options.headers);
    assert.equal(headers.get('Authorization'), 'Bearer token-a');
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'reader-a' });
    assert.equal(url.pathname, '/rest/v1/UserBooks');
    assert.equal(options.method, 'DELETE');
    assert.equal(url.searchParams.get('user_id'), 'eq.reader-a');
    assert.equal(url.searchParams.get('select'), 'user_book_id');
    assert.match(headers.get('Prefer'), /return=representation/);
    const entry = url.searchParams.get('user_book_id');
    const catalog = url.searchParams.get('book_id');
    assert.ok(Boolean(entry) !== Boolean(catalog));
    return Response.json(entry === 'eq.2' || catalog === 'eq.1' ? [{ user_book_id: 2 }] : []);
  });
  const remove = (body, token = 'token-a') => fetchApi(`http://127.0.0.1:${server.address().port}/api/delete-user-book`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body)
  });
  assert.equal((await remove({ user_book_id: 2 }, null)).status, 401);
  assert.equal((await remove({})).status, 400);
  assert.equal((await remove({ user_book_id: 2, user_id: 'reader-b' })).status, 200);
  assert.equal((await remove({ book_id: 1 })).status, 200);
  assert.equal((await remove({ user_book_id: 3, book_id: 1 })).status, 404);
});
