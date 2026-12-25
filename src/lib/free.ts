import type { Order, Shape, Spaces } from './types';
import { ApiError, fullPrompt } from './api';

// Wan 2.2 on Hugging Face's shared GPUs. The app talks to them straight from this device, so
// the GPU time comes out of this person's own daily allowance.
//
// No dependable public server runs Wan 2.2 from words alone, so words take two steps:
// FLUX.1 schnell (Apache 2.0) draws the first frame, then Wan 2.2 sets it moving.
export type Progress = { state: 'queued' | 'drawing' | 'making'; place: number | null; part: number | null };
type Param = { parameter_name?: string; parameter_has_default?: boolean };
type Fill = (name: string) => unknown;
const SIZE: Record<Shape, [number, number]> = { '16:9': [832, 480], '9:16': [480, 832], '1:1': [640, 640], '4:3': [768, 576], '3:4': [576, 768], '21:9': [832, 352] };

const fileOf = (b: Blob, name: string) => new File([b], name, { type: b.type || 'image/jpeg' });
const blobAt = async (url: string) => (await fetch(url)).blob();
const say = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e));

function explain(raw: string, space: string, token: string, hid: boolean): ApiError {
  const m = raw.toLowerCase();
  const detail = `${space}: ${raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}`.slice(0, 400);
  const out = (code: string, text: string) => new ApiError(code, text, 0, detail);
  if (/quota|runs limit|gpu limit|larger than the maximum|requested vs/.test(m))
    return out('free_used', token
      ? 'Today’s free GPU time is used up. It comes back 24 hours after you first used it.'
      : 'There isn’t enough free GPU time left for this clip. Add a free Hugging Face token in Settings to get more, or come back tomorrow.');
  if (/no gpu|queue|too many|429/.test(m)) return out('busy', 'The free machines are full right now. Try again in a few minutes.');
  if (token && /401|unauthor|invalid[^.]*token|token[^.]*invalid/.test(m)) return out('bad_hf', 'Hugging Face did not accept your token. Check it in Settings.');
  if (hid) return out('left', 'The connection dropped when Riffle left the screen. Try again and stay on this screen until it’s done.');
  return out('free_down', 'The free server is not answering. Try again later, or switch to HappyWan.');
}

// One job on one server. Servers name their inputs differently, so they are filled in by meaning.
async function run(space: string, token: string, signal: AbortSignal, fill: Fill, tell: (place: number | null, part: number | null) => void): Promise<Blob> {
  const { Client } = await import('@gradio/client');
  // A crashed server can leave the connection hanging, so stop waiting after 40 seconds.
  let timer = 0;
  const app = await Promise.race([
    Client.connect(space, { events: ['data', 'status'], ...(token ? { token: token as `hf_${string}` } : null) }),
    new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error('No answer after 40 seconds.')), 40_000); }),
  ]).finally(() => clearTimeout(timer));
  try {
    const { named_endpoints: ends } = (await app.view_api()) as { named_endpoints: Record<string, { parameters: Param[] }> };
    const route = ['/generate_video', '/infer', '/generate_image'].find((n) => ends[n]) ?? Object.keys(ends).find((n) => /gen|video|infer|predict/i.test(n));
    if (!route) throw new Error('This server has no matching endpoint.');
    const input: Record<string, unknown> = {};
    for (const p of ends[route].parameters) {
      const n = p.parameter_name ?? '';
      const v = fill(n);
      if (v !== undefined) input[n] = v;
      else if (!p.parameter_has_default) throw new Error(`This server needs an input Riffle does not know: ${n}`);
    }
    if (signal.aborted) throw new Error('aborted');
    const job = app.submit(route, input);
    signal.addEventListener('abort', () => job.cancel().catch(() => {}), { once: true });
    let url: string | null = null;
    for await (const e of job) {
      if (signal.aborted) throw new Error('aborted');
      if (e.type === 'status') {
        if (e.stage === 'error') throw new Error([e.title, typeof e.message === 'string' ? e.message : ''].filter(Boolean).join(': ') || 'The server stopped without saying why.');
        const step = e.progress_data?.at(-1);
        const waiting = e.stage === 'pending' && (e.position ?? 0) > 0;
        tell(waiting ? e.position! : null, step?.progress ?? (step?.index != null && step.length ? step.index / step.length : null));
      } else if (e.type === 'data') {
        const v = (e.data as unknown[]).find((d) => d && typeof d === 'object') as { url?: string; video?: { url?: string } } | undefined;
        url = v?.url ?? v?.video?.url ?? null;
      }
    }
    if (signal.aborted) throw new Error('aborted');
    if (!url) throw new Error('The server finished without sending a file.');
    const res = await fetch(url, token && new URL(url).hostname.endsWith('.hf.space') ? { headers: { authorization: `Bearer ${token}` } } : {});
    if (!res.ok) throw new Error(`Downloading the result failed (${res.status}).`);
    return await res.blob();
  } finally {
    app.close();
  }
}

export async function makeFree(o: Order, spaces: Spaces, token: string, tell: (p: Progress) => void, signal: AbortSignal): Promise<Blob> {
  let hid = document.visibilityState === 'hidden';
  const watch = () => { if (document.visibilityState === 'hidden') hid = true; };
  document.addEventListener('visibilitychange', watch);
  let at = '';
  const report = (state: Progress['state']) => (place: number | null, part: number | null) => tell({ state: place ? 'queued' : state, place, part });
  const step = async (space: string, state: Progress['state'], fill: Fill) => {
    at = space;
    report(state)(null, null);
    return run(space, token, signal, fill, report(state));
  };
  try {
    const prompt = fullPrompt(o) || 'The scene comes gently alive with natural, realistic movement';
    let first: Blob;
    if (o.mode === 'words') {
      const [w, h] = SIZE[o.shape];
      first = await step(spaces.image, 'drawing', (n) =>
        /negative/.test(n) ? undefined : /prompt/.test(n) ? prompt : /randomi[sz]e/.test(n) ? true : n === 'width' ? w : n === 'height' ? h : undefined);
    } else first = await blobAt(o.first!.url);
    const last = o.mode === 'pair' ? await blobAt(o.last!.url) : null;

    const moves: Fill = (n) =>
      /negative|neg_/.test(n) ? undefined
        : last && /end|last/.test(n) ? fileOf(last, 'last.jpg')
          : /image|img|start|first/.test(n) && !/end|last/.test(n) ? fileOf(first, 'first.jpg')
            : /prompt/.test(n) ? prompt
              : /duration|seconds/.test(n) ? o.seconds
                : /randomi[sz]e/.test(n) ? true
                  : undefined;
    let clip: Blob;
    try {
      clip = await step(last ? spaces.pair : spaces.photo, 'making', moves);
    } catch (e) {
      // A server that is down gets one stand-in. Running out of GPU time would fail there too.
      const p = explain(say(e), at, token, hid);
      if (signal.aborted || last || p.code !== 'free_down' || !spaces.backup) throw e;
      clip = await step(spaces.backup, 'making', moves);
    }
    return new Blob([await clip.arrayBuffer()], { type: 'video/mp4' });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const raw = say(e);
    console.warn('Free engine:', at, raw);
    throw explain(raw, at, token, hid);
  } finally {
    document.removeEventListener('visibilitychange', watch);
  }
}
