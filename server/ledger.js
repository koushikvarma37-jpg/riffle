// Spending limits, kept in Supabase. Plain fetch, no SDK needed.
export function ledgerFrom(env) {
  const url = (env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY || '';
  if (!url || !key) return null;

  async function rpc(name, args) {
    const headers = { 'content-type': 'application/json', apikey: key };
    // Older service_role keys are JWTs and also need to be the bearer token.
    if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Supabase ${name} answered ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  return {
    hold: (visitor, cost, perVisitor, dailyUsd) =>
      rpc('hold_clip', {
        p_visitor: visitor,
        p_cost: cost,
        p_per_visitor: perVisitor,
        p_daily_usd: dailyUsd,
      }),
    attach: (hold, job) => rpc('attach_clip', { p_id: hold, p_job: job }),
    release: (hold) => rpc('release_clip', { p_id: hold }),
    settle: (job, cost, ok) => rpc('settle_clip', { p_job: job, p_cost: cost, p_ok: ok }),
    left: (visitor, perVisitor, dailyUsd) =>
      rpc('clips_left', { p_visitor: visitor, p_per_visitor: perVisitor, p_daily_usd: dailyUsd }),
  };
}
