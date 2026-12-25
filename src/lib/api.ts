import type { Clip, Keys, Order, Server } from './types';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public detail?: string) {
    super(message);
  }
}
async function ask(path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError('offline', 'You seem to be offline. Check the connection and try again.', 0);
  }
  if (!res.ok) {
    const b = await res.json().catch(() => null);
    throw new ApiError(b?.code ?? 'server', b?.message ?? 'Something broke on our side. Try again in a minute.', res.status);
  }
  return res;
}
export const getServer = async (): Promise<Server> => (await ask('/api/config')).json();

export const fullPrompt = (o: Order) => [o.prompt.trim(), o.camera].filter(Boolean).join('. ').replace(/\.\. /g, '. ');

export async function startClip(o: Order, keys: Keys): Promise<{ id: string; ticket: string; estimate: number }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (keys.own) headers['x-own-key'] = keys.own;
  else if (keys.pass) headers['x-passcode'] = keys.pass;
  const res = await ask('/api/clips', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: o.model,
      prompt: fullPrompt(o),
      seconds: o.seconds,
      resolution: o.quality,
      shape: o.mode === 'words' ? o.shape : undefined,
      sound: o.sound,
      first: o.mode === 'words' ? null : o.first?.url,
      last: o.mode === 'pair' ? o.last?.url : null,
    }),
  });
  return res.json();
}
const proof = (c: Clip, keys: Keys): Record<string, string> => (c.own ? { 'x-own-key': keys.own } : { 'x-ticket': c.ticket });
export const checkClip = async (c: Clip, keys: Keys): Promise<{ state: Clip['state']; cost: number | null; problem: string | null }> =>
  (await ask(`/api/clip-status?id=${encodeURIComponent(c.job)}`, { headers: proof(c, keys) })).json();
export const fetchClip = async (c: Clip, keys: Keys): Promise<Blob> => {
  const b = await (await ask(`/api/clip-file?id=${encodeURIComponent(c.job)}`, { headers: proof(c, keys) })).blob();
  return b.type === 'video/mp4' ? b : new Blob([b], { type: 'video/mp4' });
};
