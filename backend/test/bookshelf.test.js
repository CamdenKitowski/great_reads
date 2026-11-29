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
