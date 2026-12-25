import type { Mode, Order, Spaces } from './types';
import { ApiError, fullPrompt } from './api';

// Wan 2.2 on Hugging Face's shared GPUs. The app talks to them straight from this device, so
// the GPU time comes out of this person's own daily allowance.
export type Progress = { state: 'queued' | 'making'; place: number | null; part: number | null };
type Param = { parameter_name?: string; parameter_has_default?: boolean; label?: string };

const blobOf = async (url: string, name: string) => new File([await (await fetch(url)).blob()], name, { type: 'image/jpeg' });

function explain(raw: string): ApiError {
  const m = raw.toLowerCase();
  if (/quota|zerogpu runs|gpu (limit|time)|runs limit/.test(m))
    return new ApiError('free_used', 'Today’s free GPU time is used up. It comes back 24 hours after you first used it. A free Hugging Face token in Settings gives you more.', 429);
  if (/queue|too many|429/.test(m)) return new ApiError('busy', 'The free machines are full right now. Try again in a few minutes.', 429);
  if (/token|401|unauthor/.test(m)) return new ApiError('bad_hf', 'Hugging Face did not accept your token. Check it in Settings.', 401);
  if (/aborted|cancel/.test(m)) return new ApiError('cancelled', 'Cancelled.', 0);
  return new ApiError('free_down', 'The free Wan 2.2 server is not answering. Try again later, or switch to HappyWan.', 502);
}

export async function makeFree(o: Order, spaces: Spaces, token: string, tell: (p: Progress) => void, signal: AbortSignal): Promise<Blob> {
  const { Client } = await import('@gradio/client');
  const space = spaces[o.mode as Mode];
  let app: Awaited<ReturnType<typeof Client.connect>> | null = null;
  try {
    app = await Client.connect(space, { events: ['data', 'status'], ...(token ? { token: token as `hf_${string}` } : null) });
    const api = (await app.view_api()) as { named_endpoints: Record<string, { parameters: Param[] }> };
    const route = api.named_endpoints['/generate_video'] ? '/generate_video' : Object.keys(api.named_endpoints).find((n) => /gen|video|infer|predict/i.test(n));
    if (!route) throw new Error('no endpoint');
    const first = o.first && o.mode !== 'words' ? await blobOf(o.first.url, 'first.jpg') : null;
    const last = o.last && o.mode === 'pair' ? await blobOf(o.last.url, 'last.jpg') : null;
    const prompt = fullPrompt(o) || 'The scene comes gently alive with natural, realistic movement';
    // Servers name their inputs differently, so fill them in by meaning and leave the rest alone.
    const input: Record<string, unknown> = {};
    for (const p of api.named_endpoints[route].parameters) {
      const n = p.parameter_name ?? '';
      if (/negative|neg_/.test(n)) continue;
      if (/end|last/.test(n) && last) input[n] = last;
      else if (/image|img|start|first/.test(n) && first) input[n] = first;
      else if (/prompt|text/.test(n)) input[n] = prompt;
      else if (/duration|seconds|length/.test(n)) input[n] = o.seconds;
      else if (/randomi[sz]e/.test(n)) input[n] = true;
      else if (!p.parameter_has_default) throw new Error(`unknown input ${n}`);
    }
    if (signal.aborted) throw new Error('aborted');
    const job = app.submit(route, input);
    signal.addEventListener('abort', () => job.cancel().catch(() => {}), { once: true });
    let out: string | null = null;
    for await (const e of job) {
      if (signal.aborted) throw new Error('aborted');
      if (e.type === 'status') {
        if (e.stage === 'error') throw new Error(typeof e.message === 'string' ? e.message : 'failed');
        const step = e.progress_data?.at(-1);
        const part = step?.progress ?? (step?.index != null && step.length ? step.index / step.length : null);
        const waiting = e.stage === 'pending' && (e.position ?? 0) > 0;
        tell({ state: waiting ? 'queued' : 'making', place: waiting ? e.position! : null, part });
      } else if (e.type === 'data') {
        const v = (e.data as unknown[]).find((d) => d && typeof d === 'object') as { url?: string; video?: { url?: string } } | undefined;
        out = v?.url ?? v?.video?.url ?? null;
      }
    }
    if (signal.aborted) throw new Error('aborted');
    if (!out) throw new Error('no video');
    const res = await fetch(out, token && new URL(out).hostname.endsWith('.hf.space') ? { headers: { authorization: `Bearer ${token}` } } : {});
    if (!res.ok) throw new Error(`video ${res.status}`);
    return new Blob([await res.arrayBuffer()], { type: 'video/mp4' });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
    console.warn('Free engine:', raw);
    throw explain(raw);
  } finally {
    app?.close();
  }
}
