import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage, type StageHandle } from './scene/Stage';
import { hourNow, type Hour } from './scene/world';
import { ApiError, checkClip, fetchClip, getServer, startClip } from './lib/api';
import { makeFree, type Progress } from './lib/free';
import { canSignIn, finishSignIn, returning, signIn, takeDraft } from './lib/signin';
import { hasPerson } from './lib/people';
import { refused, REFUSAL } from '../server/words.js';
import { frameOf, matchShape, photoFrom } from './lib/photos';
import { allClips, desk, dropClip, loadKeys, loadPrefs, putClip, saveKeys, savePrefs } from './lib/store';
import type { Clip, Keys, Mode, Order, Server, Spaces } from './lib/types';
import { Composer, type Paying } from './ui/Composer';
import { ClipView } from './ui/ClipView';
import { Library, Settings } from './ui/Sheets';
import { HEAD } from './ui/copy';
import { Gear, Reel } from './ui/icons';
import { Wheel } from './ui/Wheel';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const forced = new URLSearchParams(location.search).get('hour') as Hour | null;
const HOURS = ['dawn', 'day', 'dusk', 'night'];
const pickHour = (): Hour => (forced && HOURS.includes(forced) ? forced : hourNow());
const SPACES: Spaces = { image: 'black-forest-labs/FLUX.1-schnell', photo: 'zerogpu-aoti/wan2-2-fp8da-aoti-faster', backup: 'r3gm/wan2-2-fp8da-aoti-preview', pair: 'multimodalart/wan-2-2-first-last-frame' };
const moving = (c: Clip) => c.state === 'queued' || c.state === 'making';

export function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [calm, setCalm] = useState(quiet.matches);
  const [intro, setIntro] = useState(prefs.intro && !quiet.matches && !returning);
  const [ready, setReady] = useState(!intro);
  const [run, setRun] = useState(0);
  const [hour, setHour] = useState<Hour>(pickHour);
  const [server, setServer] = useState<Server | null>(null);
  const [keys, setKeys] = useState<Keys>({ own: '', pass: '', hf: '' });
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [sending, setSending] = useState('Sending');
  const running = useRef(new Map<string, AbortController>());
  const [clips, setClips] = useState<Clip[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'library' | 'settings' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [order, setOrder] = useState<Order>(() => ({
    mode: 'words', prompt: '', camera: '', first: null, last: null,
    model: prefs.model, quality: prefs.quality, seconds: prefs.seconds, shape: prefs.shape, sound: prefs.sound,
  }));
  const stage = useRef<StageHandle>(null);
  const latest = useRef({ clips, keys, open });
  latest.current = { clips, keys, open };

  const patch = useCallback((id: string, p: Partial<Clip>) => {
    setClips((list) => list.map((c) => {
      if (c.id !== id) return c;
      const next = { ...c, ...p };
      putClip(next).catch(() => {});
      return next;
    }));
  }, []);

  useEffect(() => {
    getServer().then(setServer).catch(() => {});
    loadKeys().then(async (k) => {
      setKeys(k);
      if (!returning) return;
      const draft = takeDraft();
      if (draft) setOrder(draft);
      try {
        const next = { ...k, ...(await finishSignIn()) };
        setKeys(next);
        await saveKeys(next);
      } catch (e) {
        setProblem((e as Error).message);
      }
    });
    allClips().then((list) => setClips(list.map((c) => {
      // Free clips are made over a live connection, so closing the app ends them.
      if (c.order.model !== 'wan22' || !moving(c)) return c;
      const lost: Clip = { ...c, state: 'failed', problem: 'Riffle was closed before this free clip was finished.' };
      putClip(lost).catch(() => {});
      return lost;
    }))).catch(() => {});
    const t = setInterval(() => setHour(pickHour()), 60_000);
    const q = () => setCalm(quiet.matches);
    quiet.addEventListener('change', q);
    return () => {
      clearInterval(t);
      quiet.removeEventListener('change', q);
    };
  }, []);

  useEffect(() => {
    const { model, quality, seconds, shape, sound } = order;
    const next = { ...prefs, model, quality, seconds, shape, sound };
    setPrefs(next);
    savePrefs(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.model, order.quality, order.seconds, order.shape, order.sound]);

  const paying: Paying = order.model === 'wan22' ? 'free' : keys.own ? 'own' : keys.pass && server?.passcode ? 'owner' : server?.guests ? 'guest' : 'none';
  useEffect(() => {
    if (paying === 'free') return setOrder((o) => (o.seconds > 5 ? { ...o, seconds: 5 } : o.seconds === 8 ? { ...o, seconds: 5 } : o));
    setOrder((o) => (o.seconds === 2 ? { ...o, seconds: 3 } : o));
    if (paying !== 'guest' || !server) return;
    setOrder((o) => ({ ...o, quality: '480p', seconds: Math.min(o.seconds, server.guestSeconds) }));
  }, [paying, server]);

  // Follow every unfinished clip. Jobs keep running at OpenRouter while Riffle is closed,
  // so this also picks up clips started in an earlier visit.
  useEffect(() => {
    let live = true;
    const working = new Set<string>();
    const look = async () => {
      if (!live || document.visibilityState === 'hidden') return;
      const { clips: list, keys: k } = latest.current;
      await Promise.all(list.filter((c) => moving(c) && c.order.model !== 'wan22' && !working.has(c.id) && (!c.own || k.own)).map(async (c) => {
        working.add(c.id);
        try {
          const s = await checkClip(c, k);
          if (s.state === 'done') {
            const video = await fetchClip(c, k);
            const poster = await frameOf(video, 'start').then((p) => p.url).catch(() => null);
            patch(c.id, { state: 'done', video, poster, cost: s.cost, seen: latest.current.open === c.id });
          } else if (s.state !== c.state) patch(c.id, { state: s.state, problem: s.problem, cost: s.cost });
        } catch (e) {
          const a = e as ApiError;
          if (['gone', 'not_yours', 'bad_id'].includes(a.code)) patch(c.id, { state: 'failed', problem: a.message });
          else if (['bad_key', 'key_limit'].includes(a.code)) setProblem(a.message);
        } finally {
          working.delete(c.id);
        }
      }));
    };
    const id = setInterval(look, 6000);
    document.addEventListener('visibilitychange', look);
    const first = setTimeout(look, 800);
    return () => {
      live = false;
      clearInterval(id);
      clearTimeout(first);
      document.removeEventListener('visibilitychange', look);
    };
  }, [patch]);

  const set = useCallback((p: Partial<Order>) => {
    setProblem('');
    setOrder((o) => ({ ...o, ...p }));
  }, []);
  const onMode = (mode: Mode) => set({ mode });

  // Drop or paste a photo anywhere.
  useEffect(() => {
    const take = async (f?: File | null) => {
      if (!f || !f.type.startsWith('image/')) return;
      try {
        const p = await photoFrom(f);
        setOpen(null);
        setProblem('');
        setOrder((o) => (o.mode === 'pair' && o.first ? { ...o, last: p } : { ...o, mode: o.mode === 'pair' ? 'pair' : 'photo', first: p }));
        stage.current?.nudge(3);
      } catch (e) {
        setProblem((e as Error).message);
      }
    };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      take(e.dataTransfer?.files[0]);
    };
    const paste = (e: ClipboardEvent) => take(e.clipboardData?.files[0]);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, []);

  const price = useMemo(() => (order.model === 'wan22' ? 0 : server?.rates[order.model][order.quality] ?? 0.05) * order.seconds, [server, order.model, order.quality, order.seconds]);

  const runFree = async (clip: Clip, spaces: Spaces, token: string) => {
    const stop = new AbortController();
    running.current.set(clip.id, stop);
    // A sleeping phone drops the live connection, so keep the screen on until it's done.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
      const video = await makeFree(clip.order, spaces, token, (p) => setProgress((m) => ({ ...m, [clip.id]: p })), stop.signal);
      const poster = await frameOf(video, 'start').then((p) => p.url).catch(() => null);
      patch(clip.id, { state: 'done', video, poster, seen: latest.current.open === clip.id });
    } catch (e) {
      if (!stop.signal.aborted) patch(clip.id, { state: 'failed', problem: (e as Error).message, detail: (e as ApiError).detail });
    } finally {
      running.current.delete(clip.id);
      lock?.release().catch(() => {});
    }
  };

  const make = async () => {
    if (busy) return;
    if (import.meta.env.VITE_PREVIEW) return setProblem('This preview shows the design only. Clips work in the desktop app and on your own site.');
    if (paying === 'none') return setSheet('settings');
    setBusy(true);
    setProblem('');
    try {
      const o: Order = { ...order, first: order.mode === 'words' ? null : order.first, last: order.mode === 'pair' ? order.last : null };
      if (o.first && o.last) o.last = await matchShape(o.last, o.first);
      const base = { made: Date.now(), order: o, state: 'queued' as const, cost: null, problem: null, video: null, poster: null, seen: false };
      if (paying === 'free') {
        if (running.current.size) throw new Error('One free clip at a time. Wait for the first one to finish.');
        if (refused(`${o.prompt}`)) throw new Error(REFUSAL);
        if (o.first || o.last) {
          setSending('Checking the photo');
          let person = true;
          try {
            person = (o.first && (await hasPerson(o.first.url))) || (!!o.last && (await hasPerson(o.last.url)));
          } catch {
            throw new Error('This device could not check the photo for people, so the free engine is off here. Use HappyWan for photos.');
          }
          if (person) throw new Error('This photo looks like it has a person in it. Switch the model to HappyWan, which screens edits of real people.');
        }
        const clip: Clip = { ...base, id: crypto.randomUUID(), job: '', ticket: '', own: false, estimate: 0 };
        await putClip(clip).catch(() => {});
        setClips((l) => [clip, ...l]);
        setOpen(clip.id);
        navigator.storage?.persist?.().catch(() => {});
        runFree(clip, server?.spaces ?? SPACES, keys.hf);
        return;
      }
      const r = await startClip(o, keys);
      const clip: Clip = {
        ...base, id: crypto.randomUUID(), job: r.id, ticket: r.ticket, own: paying === 'own', estimate: r.estimate,
      };
      await putClip(clip).catch(() => {});
      setClips((l) => [clip, ...l]);
      setOpen(clip.id);
      navigator.storage?.persist?.().catch(() => {});
      if (paying === 'guest') getServer().then(setServer).catch(() => {});
    } catch (e) {
      setProblem((e as Error).message);
      if ((e as ApiError).code === 'bad_key' || (e as ApiError).code === 'bad_pass') setSheet('settings');
    } finally {
      setSending('Sending');
      setBusy(false);
    }
  };

  const current = clips.find((c) => c.id === open) ?? null;
  useEffect(() => {
    if (current?.state === 'done' && !current.seen) patch(current.id, { seen: true });
  }, [current, patch]);

  const again = (c: Clip) => {
    setOrder({ ...c.order });
    setProblem('');
    setOpen(null);
  };
  const carryOn = async (c: Clip) => {
    try {
      const first = await frameOf(c.video!, 'end');
      setOrder({ ...c.order, mode: 'photo', first, last: null, prompt: '' });
      setOpen(null);
      setProblem('');
      stage.current?.nudge(3);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  const remove = (c: Clip) => {
    running.current.get(c.id)?.abort();
    setOpen(null);
    setClips((l) => l.filter((x) => x.id !== c.id));
    dropClip(c.id).catch(() => {});
  };

  const pending = clips.filter(moving);
  const fresh = clips.filter((c) => c.state === 'done' && !c.seen).length;
  const riding = !!current && moving(current);
  const dark = hour === 'dusk' || hour === 'night';
  useEffect(() => desk?.ink(dark), [dark]);

  return (
    <div className={`app ${ready ? 'ready' : ''} ${dark ? 'dark' : ''} ${desk ? 'desk' : ''}`} data-hour={hour}>
      <Stage key={run} ref={stage} intro={intro} riding={riding} hour={hour} calm={calm} onIntroOpen={() => setReady(true)} onIntroDone={() => setIntro(false)} />
      {desk && <div className="grip" />}
      {!ready && (
        <div className="cue">
          <p>Drag to flick the pages</p>
          <button type="button" className="pill" onPointerDown={(e) => e.stopPropagation()} onClick={() => stage.current?.skip()}>Skip</button>
        </div>
      )}
      <div className="ui" inert={!ready}>
        <header className="bar">
          <button type="button" className="brand" onClick={() => { setOpen(null); stage.current?.nudge(3); }} aria-label="Riffle, make a new clip"><Wheel size={26} turning={pending.length > 0} /><span>Riffle</span></button>
          <nav>
            {pending.length > 0 && !riding && (
              <button type="button" className="pill" onClick={() => setOpen(pending[0].id)}><Wheel size={18} turning />{pending.length === 1 ? '1 clip on its way' : `${pending.length} clips on their way`}</button>
            )}
            <button type="button" className="pill" aria-label={fresh ? `Your clips, ${fresh} new` : 'Your clips'} onClick={() => setSheet('library')}><Reel /><span className="wide">Your clips</span>{fresh > 0 && <b className="count" aria-label={`${fresh} new`}>{fresh}</b>}</button>
            <button type="button" className="pill only" aria-label="Settings" onClick={() => setSheet('settings')}><Gear /></button>
          </nav>
        </header>
        <main className={current ? 'viewing' : ''}>
          {current ? (
            <>
              {riding || current.state === 'failed' ? <div className="sky" /> : null}
              <ClipView key={current.id + (current.state === 'done')} clip={current} progress={progress[current.id]} onClose={() => setOpen(null)} onAgain={() => again(current)} onContinue={() => carryOn(current)} onDelete={() => remove(current)} onSignIn={canSignIn && !keys.hf ? () => signIn(current.order) : undefined} onProblem={setProblem} />
            </>
          ) : (
            <>
              <div className="sky"><h1 key={order.mode}>{HEAD[order.mode]}</h1></div>
              <Composer order={order} server={server} paying={paying} busy={busy} problem={problem} set={set} onMode={onMode} onMake={make} onProblem={setProblem} onType={() => stage.current?.nudge()} price={price} sending={sending} onSignIn={canSignIn && !keys.hf ? () => signIn(order) : undefined} />
            </>
          )}
        </main>
      </div>
      {sheet === 'library' && <Library clips={clips} onClose={() => setSheet(null)} onOpen={(id) => { setOpen(id); setSheet(null); }} />}
      {sheet === 'settings' && (
        <Settings
          onSignIn={canSignIn ? () => signIn(order) : undefined}
          keys={keys} server={server} intro={prefs.intro} onClose={() => setSheet(null)}
          onKeys={(k) => { setKeys(k); setProblem(''); setSheet(null); saveKeys(k).catch(() => setProblem('Your key works for now but could not be saved. You will need to add it again next time.')); }}
          onIntro={(v) => { const n = { ...prefs, intro: v }; setPrefs(n); savePrefs(n); }}
          onPlay={() => { setSheet(null); setOpen(null); setReady(false); setIntro(true); setRun((r) => r + 1); }}
        />
      )}
    </div>
  );
}
