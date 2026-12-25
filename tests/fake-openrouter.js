// Stand-in for OpenRouter's video API, following its published request and response shapes.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const sample = readFileSync(new URL('./sample.mp4', import.meta.url));
export function fakeOpenRouter({ port = 0, polls = 2, good = 'sk-or-good' } = {}) {
  const jobs = new Map();
  const seen = [];
  const srv = createServer(async (req, res) => {
    const say = (s, b) => res.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(b));
    const err = (s, message) => say(s, { error: { code: s, message } });
    const key = (req.headers.authorization || '').replace('Bearer ', '');
    if (key === 'sk-or-broke') return err(402, 'Insufficient credits');
    if (key !== good) return err(401, 'Invalid API key');
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/videos') {
      let t = '';
      for await (const c of req) t += c;
      const b = JSON.parse(t);
      seen.push(b);
      if (!['alibaba/happywan', 'alibaba/happywan-prime'].includes(b.model)) return err(404, 'unknown model');
      if (!Number.isInteger(b.duration) || b.duration < 2 || b.duration > 45) return err(400, 'duration');
      if (!['480p', '720p', '1080p'].includes(b.resolution)) return err(400, 'resolution');
      if (b.aspect_ratio && !['16:9', '4:3', '1:1', '3:4', '9:16', '21:9'].includes(b.aspect_ratio)) return err(400, 'aspect_ratio');
      if (!b.prompt && !b.frame_images) return err(400, 'prompt');
      for (const f of b.frame_images || []) if (f.type !== 'image_url' || !f.image_url?.url || !['first_frame', 'last_frame'].includes(f.frame_type)) return err(400, 'frame');
      const id = `job-${jobs.size + 1}abc`;
      jobs.set(id, { n: 0, b });
      return say(202, { id, generation_id: 'gen-1', polling_url: `/api/v1/videos/${id}`, status: 'pending' });
    }
    const m = url.pathname.match(/^\/videos\/([^/]+)(\/content)?$/);
    const job = m && jobs.get(m[1]);
    if (!job) return err(404, 'unknown job');
    if (m[2]) return res.writeHead(200, { 'content-type': 'video/mp4' }).end(sample);
    job.n++;
    if (job.b.prompt?.includes('FAIL')) return say(200, { id: m[1], status: 'failed', error: 'The provider’s safety check stopped this clip.' });
    if (job.n > polls) return say(200, { id: m[1], status: 'completed', unsigned_urls: ['https://x/v.mp4'], usage: { cost: job.b.duration * 0.05 } });
    say(200, { id: m[1], status: job.n === 1 ? 'pending' : 'in_progress' });
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ base: `http://127.0.0.1:${srv.address().port}`, seen, close: () => srv.close() })));
}
if (process.argv[1]?.endsWith('fake-openrouter.js')) fakeOpenRouter({ port: 5999, polls: Number(process.env.POLLS || 2) });
