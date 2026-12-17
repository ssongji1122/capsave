import { handle } from './handler.ts';

const check = (value: boolean) => {
  if (!value) throw Error('assertion failed');
};
const key = 'sc1_' + 'a'.repeat(64);
const uid = '00000000-0000-4000-8000-000000000001';
const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/QZkAAAAASUVORK5CYII=';
function request(data: unknown, token = key) {
  return new Request('https://localhost/', {
    method: 'POST',
    headers: { 'X-Scrave-Key': token, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
}
function backend(result = 'saved') {
  const calls: string[] = [];
  let insert: Record<string, string> = {};
  async function send(path: string, init: RequestInit) {
    calls.push((init.method || 'GET') + ' ' + path);
    if (path.startsWith('/rest/v1/shortcut_connections')) {
      return Response.json(result === 'missing' ? [] : [{ user_id: uid }]);
    }
    if (path.startsWith('/storage/v1/object/captures/')) return Response.json({});
    if (path.startsWith('/rest/v1/rpc/')) {
      insert = JSON.parse(String(init.body));
      if (result === 'network') throw Error('unconfirmed');
      return Response.json(result);
    }
    throw Error('unexpected call');
  }
  return { calls, send, inserted: () => insert };
}
Deno.test('missing credentials, invalid credentials and non-images cannot upload', async () => {
  const b = backend('missing');
  check((await handle(request({ image }, ''), b.send)).status === 401);
  check(!b.calls.length);
  check((await handle(request({ image }, key), b.send)).status === 401);
  const valid = backend();
  check((await handle(request({ image: btoa('text data') }), valid.send)).status === 400);
  check([...b.calls, ...valid.calls].every((x) => !x.includes('storage') && !x.includes(key)));
});
Deno.test('saved image belongs only to key owner and title comes from on-device text', async () => {
  const b = backend();
  const r = await handle(
    request({ image, text: '11:20\n클로드에 디자인 재료 붙이는 플러그인 5개', user_id: 'ignored' }),
    b.send,
  );
  check(r.ok && (await r.text()).includes('저장'));
  const row = b.inserted();
  check(
    row.p_title.startsWith('클로드') && row.p_path.startsWith(uid + '/') &&
      /_[a-f0-9]{64}\.png$/.test(row.p_path),
  );
  check(row.p_hash.length === 64 && !JSON.stringify(row).includes(key));
});
Deno.test('duplicate, revoked or full leaves no new upload, uncertain writes never remove saved images', async () => {
  for (const status of ['duplicate', 'invalid', 'full', 'network']) {
    const b = backend(status);
    const res = await handle(request({ image, text: '카페 영업시간' }), b.send);
    check(b.inserted().p_category === 'place');
    check(b.calls.some((x) => x.startsWith('DELETE ')) === (status !== 'network'));
    check(res.ok === (status === 'duplicate'));
  }
});
