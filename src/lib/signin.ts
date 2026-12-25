import type { Keys, Order } from './types';
import { desk } from './store';

// Sign in with Hugging Face, so free clips use this person's own daily GPU time instead of
// the small allowance shared by everyone on the same network. OAuth with PKCE: no secret and
// no password ever reaches Riffle. The site describes itself at /.well-known/oauth-cimd.
const HUB = 'https://huggingface.co';
const BACK = '/oauth/callback/huggingface';
const NOTE = 'riffle.signin';
const DRAFT = 'riffle.draft';
export const canSignIn = !desk && location.protocol === 'https:' || location.hostname === 'localhost';

const text = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => text(crypto.getRandomValues(new Uint8Array(32)));
const store = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const take = <T,>(k: string): T | null => {
  try {
    const v = localStorage.getItem(k);
    localStorage.removeItem(k);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

export async function signIn(order: Order) {
  // Keep what they were making. Big photos may not fit, so fall back to the words alone.
  if (!store(DRAFT, order)) store(DRAFT, { ...order, first: null, last: null });
  const verifier = random();
  const state = random();
  store(NOTE, { verifier, state });
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({
    client_id: `${location.origin}/.well-known/oauth-cimd`, redirect_uri: location.origin + BACK, response_type: 'code',
    scope: 'openid profile', state, code_challenge: text(hash), code_challenge_method: 'S256',
  });
  location.assign(`${HUB}/oauth/authorize?${q}`);
}

export const returning = location.pathname === BACK;
let once: Promise<Pick<Keys, 'hf' | 'hfName' | 'hfUntil'>> | null = null;
export const finishSignIn = () => (once ??= finish());
async function finish() {
  const q = new URLSearchParams(location.search);
  history.replaceState(null, '', '/');
  const note = take<{ verifier: string; state: string }>(NOTE);
  if (q.get('error')) throw new Error(q.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : `Hugging Face could not sign you in: ${q.get('error_description') ?? q.get('error')}`);
  if (!note || !q.get('code') || q.get('state') !== note.state) throw new Error('That sign-in expired. Please try again.');
  const res = await fetch(`${HUB}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: location.origin + BACK, client_id: `${location.origin}/.well-known/oauth-cimd`, code_verifier: note.verifier }),
  });
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) throw new Error(`Hugging Face could not finish the sign-in (${t.error_description ?? t.error ?? res.status}).`);
  const who = await fetch(`${HUB}/oauth/userinfo`, { headers: { authorization: `Bearer ${t.access_token}` } }).then((r) => r.json()).catch(() => ({}));
  return { hf: String(t.access_token), hfName: String(who.preferred_username ?? who.name ?? 'you'), hfUntil: Date.now() + (Number(t.expires_in) || 3600) * 1000 - 60_000 };
}
export const takeDraft = () => take<Order>(DRAFT);
