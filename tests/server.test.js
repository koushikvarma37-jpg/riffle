import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { handle } from '../server/core.js';
import { fakeOpenRouter } from './fake-openrouter.js';

let or, db, sb, env;
const order = (x = {}) => ({ model: 'happywan', prompt: 'a paper boat in the rain', seconds: 5, resolution: '480p', shape: '16:9', ...x });
const call = (path, { method = 'GET', headers = {}, body, e = env } = {}) =>
  handle(new Request('http://riffle.test' + path, { method, headers, body: body && JSON.stringify(body) }), e);
const make = (body, headers = {}, e) => call('/api/clips', { method: 'POST', body, headers, e });
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

before(async () => {
  or = await fakeOpenRouter({ polls: 1 });
  // A real Postgres engine running the real schema, behind Supabase's RPC address.
  db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  sb = createServer(async (req, res) => {
    let t = '';
    for await (const c of req) t += c;
    if (req.headers.apikey !== 'sb_secret_test') return res.writeHead(401).end('{}');
    const fn = req.url.split('/').pop();
    const a = JSON.parse(t);
    const keys = Object.keys(a);
    try {
      const out = await db.query(`select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) as r`, Object.values(a));
      res.writeHead(200).end(JSON.stringify(out.rows[0].r === '' ? null : out.rows[0].r));
    } catch (e) {
      res.writeHead(400).end(JSON.stringify({ message: e.message }));
    }
  });
  await new Promise((ok) => sb.listen(0, '127.0.0.1', ok));
  env = {
    OPENROUTER_BASE: or.base, OPENROUTER_API_KEY: 'sk-or-good', OWNER_PASSCODE: 'long-pass', SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`,
    SUPABASE_SECRET_KEY: 'sb_secret_test', DAILY_BUDGET_USD: '1', CLIPS_PER_VISITOR: '2', HOSTED_MAX_SECONDS: '5',
  };
});
after(async () => {
  or.close();
  sb.close();
  await db.close();
});
const wipe = () => db.exec('delete from public.clip_ledger');
const from = (ip) => ({ 'x-real-ip': ip });

test('own key: first and last photo reach OpenRouter in its format', async () => {
  const r = await make(order({ first: PNG, last: PNG, sound: true, model: 'happywan-prime', shape: undefined }), { 'x-own-key': 'sk-or-good' });
  assert.equal(r.status, 202);
  const sent = or.seen.at(-1);
  assert.equal(sent.model, 'alibaba/happywan-prime');
  assert.deepEqual(sent.frame_images.map((f) => f.frame_type), ['first_frame', 'last_frame']);
  assert.equal(sent.generate_audio, true);
  assert.equal('aspect_ratio' in sent, false);
});

test('only HappyWan and HappyWan Prime are allowed', async () => {
  const n = or.seen.length;
  for (const model of ['alibaba/wan-3.0', 'google/veo-3.1', '__proto__', 'constructor']) assert.equal((await make(order({ model }), { 'x-own-key': 'sk-or-good' })).status, 400);
  assert.equal(or.seen.length, n);
});

test('bad input never reaches OpenRouter', async () => {
  const n = or.seen.length;
  const bad = [{ prompt: '' }, { seconds: 1 }, { seconds: 46 }, { seconds: 'x' }, { resolution: '8k' }, { shape: '5:1' }, { first: 'https://evil.test/a.png' }, { first: 'data:text/html;base64,AAAA' }, { last: PNG }, { prompt: 'x'.repeat(2001) }, { prompt: 'make her undress' }];
  for (const b of bad) assert.equal((await make(order(b), { 'x-own-key': 'sk-or-good' })).status, 400, JSON.stringify(b).slice(0, 60));
  assert.equal(or.seen.length, n);
});

test('key problems come back in plain words', async () => {
  const a = await make(order(), { 'x-own-key': 'sk-or-wrong' });
  assert.equal(a.status, 401);
  assert.equal((await a.json()).code, 'bad_key');
  const b = await make(order(), { 'x-own-key': 'sk-or-broke' });
  assert.equal((await b.json()).code, 'no_credit');
});

test('without Supabase, strangers cannot spend the server key', async () => {
  const e = { ...env, SUPABASE_URL: '', SUPABASE_SECRET_KEY: '' };
  const n = or.seen.length;
  assert.equal((await make(order(), from('1.1.1.1'), e)).status, 403);
  assert.equal(or.seen.length, n);
  assert.equal((await make(order(), { 'x-passcode': 'long-pass' }, e)).status, 202);
  assert.equal((await make(order(), { 'x-passcode': 'guess' }, e)).status, 403);
});

test('if Supabase is down, guests are refused rather than unlimited', async () => {
  const n = or.seen.length;
  assert.equal((await make(order(), from('1.1.1.1'), { ...env, SUPABASE_URL: 'http://127.0.0.1:1' })).status, 500);
  assert.equal(or.seen.length, n);
});

test('each visitor gets their limit, then stops', async () => {
  await wipe();
  assert.equal((await make(order(), from('2.2.2.2'))).status, 202);
  assert.equal((await (await call('/api/config', { headers: from('2.2.2.2') })).json()).left, 1);
  assert.equal((await make(order(), from('2.2.2.2'))).status, 202);
  const r = await make(order(), from('2.2.2.2'));
  assert.equal((await r.json()).code, 'visitor_limit');
  assert.equal((await make(order({ seconds: 10 }), from('9.9.9.9'))).status, 400);
  assert.equal((await make(order({ resolution: '1080p' }), from('9.9.9.9'))).status, 400);
});

test('the daily budget holds even when 25 people press the button together', async () => {
  await wipe();
  const all = await Promise.all(Array.from({ length: 25 }, (_, i) => make(order(), from(`3.3.3.${i}`))));
  assert.equal(all.filter((r) => r.status === 202).length, 4); // 4 x $0.25 = $1.00
  const { rows } = await db.query("select sum(cost_usd)::float as s from public.clip_ledger where state <> 'returned'");
  assert.equal(rows[0].s, 1);
});

test('a failed clip gives the budget back, a finished one records the real price', async () => {
  await wipe();
  const bad = await (await make(order({ prompt: 'FAIL please' }), from('4.4.4.4'))).json();
  const s = await (await call(`/api/clip-status?id=${bad.id}`, { headers: { 'x-ticket': bad.ticket } })).json();
  assert.equal(s.state, 'failed');
  assert.match(s.problem, /safety/);
  const ok = await (await make(order(), from('4.4.4.4'))).json();
  const h = { headers: { 'x-ticket': ok.ticket } };
  assert.equal((await (await call(`/api/clip-status?id=${ok.id}`, h)).json()).state, 'queued');
  assert.equal((await (await call(`/api/clip-status?id=${ok.id}`, h)).json()).state, 'done');
  const { rows } = await db.query('select state from public.clip_ledger order by created_at');
  assert.deepEqual(rows.map((r) => r.state), ['returned', 'spent']);
  const f = await call(`/api/clip-file?id=${ok.id}`, h);
  assert.equal(f.headers.get('content-type'), 'video/mp4');
  assert.ok((await f.arrayBuffer()).byteLength > 1000);
});

test('nobody can open someone else’s clip', async () => {
  const c = await (await make(order(), { 'x-passcode': 'long-pass' })).json();
  assert.equal((await call(`/api/clip-status?id=${c.id}`)).status, 403);
  assert.equal((await call(`/api/clip-file?id=${c.id}`, { headers: { 'x-ticket': 'nope' } })).status, 403);
  assert.equal((await call('/api/clip-file?id=../../keys', { headers: { 'x-ticket': c.ticket } })).status, 400);
});

test('public database roles cannot touch the ledger', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query('select * from public.clip_ledger'));
    await assert.rejects(db.query("select public.hold_clip('x', 0.1, 1, 1)"));
    await db.exec('reset role');
  }
});

test('the server key never appears in a response', async () => {
  for (const r of [await call('/api/config'), await make(order(), { 'x-passcode': 'long-pass' })]) assert.ok(!(await r.text()).includes('sk-or-good'));
});
