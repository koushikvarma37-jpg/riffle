// One set of handlers, written against the standard Request and Response objects.
// Vercel, the desktop app and the local server all call handle().
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { MODELS, RESOLUTIONS, SHAPES, MIN_SECONDS, MAX_SECONDS, estimate } from './models.js';
import { ledgerFrom } from './ledger.js';
import { refused, REFUSAL } from './words.js';

const MAX_BODY = 4_200_000; // Vercel refuses bodies over 4.5 MB
const ID = /^[A-Za-z0-9_-]{4,120}$/;

class Problem extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const same = (a, b) => {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
};

const settings = (env) => ({
  base: (env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
  key: env.OPENROUTER_API_KEY || '',
  pass: env.OWNER_PASSCODE || '',
  perVisitor: Math.max(0, Number(env.CLIPS_PER_VISITOR ?? 1) || 0),
  dailyUsd: Math.max(0, Number(env.DAILY_BUDGET_USD ?? 1) || 0),
  spaces: {
    image: env.SPACE_IMAGE || 'black-forest-labs/FLUX.1-schnell',
    photo: env.SPACE_PHOTO || 'zerogpu-aoti/wan2-2-fp8da-aoti-faster',
    backup: env.SPACE_BACKUP || 'r3gm/wan2-2-fp8da-aoti-preview',
    pair: env.SPACE_PAIR || 'multimodalart/wan-2-2-first-last-frame',
  },
  maxSeconds: Math.min(MAX_SECONDS, Number(env.HOSTED_MAX_SECONDS ?? 5) || 5),
});

function visitorOf(request, s) {
  const ip =
    request.headers.get('x-real-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  return createHmac('sha256', s.key || 'riffle').update(`visitor:${ip}`).digest('hex').slice(0, 32);
}

const ticketFor = (id, s) =>
  createHmac('sha256', s.key).update(`ticket:${id}`).digest('hex').slice(0, 40);

// Who is paying for this request?
//   own    the person brought their own OpenRouter key
//   owner  the server's key, unlocked with the owner's passcode
//   guest  the server's key, inside the public daily limits
function payer(request, s) {
  const own = request.headers.get('x-own-key');
  if (own) return { kind: 'own', key: own.trim() };
  if (!s.key) throw new Problem(401, 'no_key', 'Add your OpenRouter key in Settings to make clips.');
  const pass = request.headers.get('x-passcode');
  if (pass) {
    if (!s.pass || !same(pass, s.pass)) throw new Problem(403, 'bad_pass', 'That passcode is not right. Check it in Settings.');
    return { kind: 'owner', key: s.key };
  }
  return { kind: 'guest', key: s.key };
}

function readImage(value, name) {
  if (value == null) return null;
  if (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value))
    throw new Problem(400, 'bad_photo', `The ${name} photo could not be read. Try a JPG or PNG.`);
  return value;
}

function readOrder(body, who, s) {
  const model = Object.hasOwn(MODELS, String(body.model)) ? body.model : null;
  if (!model) throw new Problem(400, 'bad_model', 'Pick HappyWan or HappyWan Prime.');
  const prompt = String(body.prompt ?? '').trim();
  if (prompt.length > 2000) throw new Problem(400, 'long_prompt', 'Keep the description under 2,000 characters.');
  const first = readImage(body.first, 'first');
  const last = readImage(body.last, 'last');
  if (!prompt && !first) throw new Problem(400, 'empty', 'Describe the shot, or add a photo.');
  if (last && !first) throw new Problem(400, 'no_first', 'Add the first photo too.');
  if (refused(prompt)) throw new Problem(400, 'refused', REFUSAL);
  if (!RESOLUTIONS.includes(body.resolution)) throw new Problem(400, 'bad_quality', 'Pick a quality from the list.');
  const seconds = Math.round(Number(body.seconds));
  if (!(seconds >= MIN_SECONDS && seconds <= MAX_SECONDS)) throw new Problem(400, 'bad_length', 'Pick a length from the list.');
  if (!first && !SHAPES.includes(body.shape)) throw new Problem(400, 'bad_shape', 'Pick a shape from the list.');
  if (who.kind === 'guest' && (seconds > s.maxSeconds || body.resolution !== '480p'))
    throw new Problem(400, 'guest_limit', `Free clips are up to ${s.maxSeconds} seconds at 480p. Use your own key for more.`);
  return { model, prompt, first, last, seconds, resolution: body.resolution, shape: body.shape, sound: body.sound === true };
}

const frame = (url, type) => ({ type: 'image_url', image_url: { url }, frame_type: type });

function toOpenRouter(o) {
  const out = { model: MODELS[o.model].slug, duration: o.seconds, resolution: o.resolution, generate_audio: o.sound };
  if (o.prompt) out.prompt = o.prompt;
  if (o.first) {
    out.frame_images = [frame(o.first, 'first_frame')];
    if (o.last) out.frame_images.push(frame(o.last, 'last_frame'));
  }
  if (o.shape) out.aspect_ratio = o.shape;
  return out;
}

const EXPLAIN = {
  400: ['rejected', 'HappyWan turned this one down. Change the description or photo and try again.'],
  401: ['bad_key', 'OpenRouter did not accept the key. Check it in Settings.'],
  402: ['no_credit', 'The OpenRouter account is out of credit. Top it up, then try again.'],
  403: ['key_limit', 'OpenRouter blocked the request. The key may have reached its spending limit.'],
  404: ['gone', 'OpenRouter can’t find that clip or model right now.'],
  429: ['busy', 'HappyWan is busy. Wait a minute, then try again.'],
};

async function upstream(s, key, path, init = {}) {
  let res;
  try {
    res = await fetch(`${s.base}${path}`, {
      ...init,
      headers: { ...(init.headers || {}), authorization: `Bearer ${key}`, 'x-title': 'Riffle' },
    });
  } catch {
    throw new Problem(502, 'offline', 'Could not reach OpenRouter. Check the connection and try again.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = String((await res.json())?.error?.message ?? '').slice(0, 240);
    } catch {}
    const [code, message] = EXPLAIN[res.status] ?? ['upstream', 'OpenRouter had a problem. You were not charged. Try again.'];
    const p = new Problem(res.status === 401 ? 401 : res.status >= 500 ? 502 : res.status, code, message);
    p.detail = detail;
    throw p;
  }
  return res;
}

async function create(request, s, ledger) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Problem(413, 'big_photo', 'Those photos are too large. Try smaller ones.');
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Problem(400, 'bad_request', 'The request could not be read.');
  }
  const who = payer(request, s);
  const order = readOrder(body, who, s);
  const cost = estimate(order.model, order.resolution, order.seconds);

  let hold = null;
  if (who.kind === 'guest') {
    // No ledger means nothing would stop the bill, so guests are refused.
    if (!ledger) throw new Problem(403, 'closed', 'Free clips are not open yet. Add your own OpenRouter key in Settings.');
    const answer = await ledger.hold(visitorOf(request, s), cost, s.perVisitor, s.dailyUsd);
    if (!answer?.ok) {
      throw answer?.why === 'visitor'
        ? new Problem(429, 'visitor_limit', 'You have used today’s free clips. Come back tomorrow, or use your own key.')
        : new Problem(429, 'day_limit', 'Today’s free clips are all used up. They reset at midnight, India time.');
    }
    hold = answer.id;
  }

  try {
    const res = await upstream(s, who.key, '/videos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(toOpenRouter(order)),
    });
    const job = await res.json();
    if (!ID.test(job?.id ?? '')) throw new Problem(502, 'upstream', 'OpenRouter sent back something unexpected. Try again.');
    if (hold) await ledger.attach(hold, job.id).catch(() => {});
    return json({ id: job.id, ticket: who.kind === 'own' ? '' : ticketFor(job.id, s), estimate: cost }, 202);
  } catch (e) {
    if (hold) await ledger.release(hold).catch(() => {});
    throw e;
  }
}

function claim(request, s) {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!ID.test(id)) throw new Problem(400, 'bad_id', 'That clip link is not valid.');
  const own = request.headers.get('x-own-key');
  if (own) return { id, key: own.trim(), hosted: false };
  // A ticket proves this server started the job, so nobody can fetch other people's clips.
  const ticket = request.headers.get('x-ticket') ?? '';
  if (!s.key || !same(ticket, ticketFor(id, s))) throw new Problem(403, 'not_yours', 'This clip was started somewhere else.');
  return { id, key: s.key, hosted: true };
}

async function status(request, s, ledger) {
  const c = claim(request, s);
  const job = await (await upstream(s, c.key, `/videos/${c.id}`)).json();
  const done = job.status === 'completed';
  const failed = ['failed', 'cancelled', 'expired'].includes(job.status);
  const cost = Number(job.usage?.cost);
  if (c.hosted && ledger && (done || failed))
    await ledger.settle(c.id, Number.isFinite(cost) ? cost : null, done).catch(() => {});
  return json({
    state: done ? 'done' : failed ? 'failed' : job.status === 'pending' ? 'queued' : 'making',
    cost: Number.isFinite(cost) ? cost : null,
    problem: failed ? String(job.error?.message ?? job.error ?? 'HappyWan could not finish this clip.').slice(0, 240) : null,
  });
}

async function file(request, s) {
  const c = claim(request, s);
  const res = await upstream(s, c.key, `/videos/${c.id}/content?index=0`);
  return new Response(res.body, { headers: { 'content-type': 'video/mp4', 'cache-control': 'no-store' } });
}

async function config(request, s, ledger) {
  let left = null;
  if (s.key && ledger) {
    try {
      left = await ledger.left(visitorOf(request, s), s.perVisitor, s.dailyUsd);
    } catch {
      left = 0;
    }
  }
  return json({
    // Free Wan 2.2 servers. Point these at your own Hugging Face Spaces before a public launch.
    spaces: s.spaces,
    guests: Boolean(s.key && ledger && s.perVisitor > 0 && s.dailyUsd > 0),
    left,
    passcode: Boolean(s.key && s.pass),
    guestSeconds: s.maxSeconds,
    rates: Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.rate])),
  });
}

// How this site introduces itself to Hugging Face for "Sign in with Hugging Face".
function identity(request) {
  const { origin } = new URL(request.url);
  return new Response(
    JSON.stringify({
      client_id: `${origin}/.well-known/oauth-cimd`,
      client_name: 'Riffle',
      client_uri: origin,
      logo_uri: `${origin}/icon-512.png`,
      redirect_uris: [`${origin}/oauth/callback/huggingface`],
      token_endpoint_auth_method: 'none',
    }),
    { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } },
  );
}

export async function handle(request, env) {
  const s = settings(env);
  const path = new URL(request.url).pathname;
  try {
    const ledger = ledgerFrom(env);
    if (path === '/.well-known/oauth-cimd' || path === '/api/oauth-cimd') return identity(request);
    if (path === '/api/config' && request.method === 'GET') return await config(request, s, ledger);
    if (path === '/api/clips' && request.method === 'POST') return await create(request, s, ledger);
    if (path === '/api/clip-status' && request.method === 'GET') return await status(request, s, ledger);
    if (path === '/api/clip-file' && request.method === 'GET') return await file(request, s);
    return json({ code: 'not_found', message: 'Nothing here.' }, 404);
  } catch (e) {
    if (e instanceof Problem) return json({ code: e.code, message: e.message, detail: e.detail || undefined }, e.status);
    console.error('Riffle server:', e?.message);
    return json({ code: 'server', message: 'Something broke on our side. Try again in a minute.' }, 500);
  }
}
