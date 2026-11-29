const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');

test('password resets use the account authenticated by Supabase', async (t) => {
  process.env.SUPABASE_URL = 'http://supabase.test';
  process.env.SUPABASE_KEY = 'test-anon-key';
  const server = require('../server').listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const fetchApi = global.fetch;
  const password = 'new-test-password';
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    const headers = new Headers(options.headers);
    requests.push({
      url: String(url), method: options.method, apiKey: headers.get('apikey'),
      authorization: headers.get('Authorization'), body: JSON.parse(options.body)
    });
    if (headers.get('Authorization') === 'Bearer recovery-session') {
      return Response.json({ id: 'reader-a' });
    }
    return Response.json({ msg: 'Invalid session' }, { status: 401 });
  });

  const reset = (body) => fetchApi(`http://127.0.0.1:${server.address().port}/api/auth/reset-password-confirm`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal((await reset({ newPassword: password })).status, 400);
  assert.equal((await reset({ token: 'expired', newPassword: password })).status, 401);
  const result = await reset({ token: 'recovery-session', newPassword: password, user_id: 'reader-b' });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { message: 'Password updated successfully' });
  assert.deepEqual(requests, ['expired', 'recovery-session'].map(token => ({
    url: 'http://supabase.test/auth/v1/user', method: 'PUT', apiKey: 'test-anon-key',
    authorization: `Bearer ${token}`, body: { password }
  })));
});
