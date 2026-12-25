import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Clip, Keys, Server } from '../lib/types';
import { desk } from '../lib/store';
import { titleOf, useUrl } from './ClipView';
import { Close } from './icons';
import { Wheel } from './Wheel';

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={box} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === box.current && onClose()}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button type="button" className="round" aria-label="Close" onClick={onClose}><Close /></button></header>
        {children}
      </div>
    </dialog>
  );
}

function Card({ clip, onOpen }: { clip: Clip; onOpen: () => void }) {
  const url = useUrl(clip.video);
  const v = useRef<HTMLVideoElement>(null);
  const making = clip.state === 'queued' || clip.state === 'making';
  const still = clip.poster ?? (clip.order.mode !== 'words' ? clip.order.first?.url : undefined);
  return (
    <button type="button" className="card" onClick={onOpen}
      onPointerEnter={() => v.current?.play().catch(() => {})} onPointerLeave={() => { if (v.current) { v.current.pause(); v.current.currentTime = 0; } }}>
      <span className="card-pic">
        {url ? <video ref={v} src={url} poster={clip.poster ?? undefined} muted loop playsInline preload="none" /> : still ? <img src={still} alt="" /> : null}
        {making && <span className="card-over"><Wheel size={30} turning /></span>}
        {clip.state === 'failed' && <span className="card-over">Didn’t finish</span>}
        {clip.state === 'done' && !clip.seen && <span className="card-new">New</span>}
      </span>
      <span className="card-title">{titleOf(clip)}</span>
    </button>
  );
}

export function Library({ clips, onOpen, onClose }: { clips: Clip[]; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Your clips" onClose={onClose}>
      {clips.length ? (
        <>
          <div className="grid">{clips.map((c) => <Card key={c.id} clip={c} onOpen={() => onOpen(c.id)} />)}</div>
          <p className="fine">Clips are kept on this device only. Save the ones you want to keep for good.</p>
        </>
      ) : (
        <div className="empty"><p>Nothing here yet. Your first clip will land on this shelf.</p><button type="button" className="main" onClick={onClose}>Make one</button></div>
      )}
    </Sheet>
  );
}

const onIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

type SProps = { onSignIn?: () => void; keys: Keys; server: Server | null; intro: boolean; onKeys: (k: Keys) => void; onIntro: (v: boolean) => void; onPlay: () => void; onClose: () => void };
export function Settings({ onSignIn, keys, server, intro, onKeys, onIntro, onPlay, onClose }: SProps) {
  const [own, setOwn] = useState(keys.own);
  const [pass, setPass] = useState(keys.pass);
  const [hf, setHf] = useState(keys.hfName ? '' : keys.hf);
  const oddHf = hf.trim() !== '' && !/^hf_/.test(hf.trim());
  const odd = own.trim() !== '' && !/^sk-or-/.test(own.trim());
  const changed = own.trim() !== keys.own || pass.trim() !== keys.pass || hf.trim() !== (keys.hfName ? '' : keys.hf);
  return (
    <Sheet title="Settings" onClose={onClose}>
      {onSignIn && (
        <div className="who">
          <div><strong>{keys.hf ? (keys.hfName ? `Signed in to Hugging Face as ${keys.hfName}` : 'Using your Hugging Face token') : 'Free clips'}</strong>
            <p>{keys.hf ? 'Free clips use your own daily GPU time, about 5 minutes.' : 'Sign in with a free Hugging Face account to get your own daily GPU time.'}</p></div>
          {keys.hf ? <button type="button" className="soft" onClick={() => onKeys({ own: keys.own, pass: keys.pass, hf: '' })}>Sign out</button>
            : <button type="button" className="main" onClick={onSignIn}>Sign in with Hugging Face</button>}
        </div>
      )}
      {import.meta.env.VITE_PREVIEW ? <p>This is a design preview, so there are no keys to add here.</p> : <form onSubmit={(e) => { e.preventDefault(); if (!odd && !oddHf) onKeys({ ...(hf.trim() || !keys.hfName ? { hf: hf.trim() } : { hf: keys.hf, hfName: keys.hfName, hfUntil: keys.hfUntil }), own: own.trim(), pass: pass.trim() }); }}>
        <label className="field">
          <span>{onSignIn ? 'Or paste a Hugging Face token' : 'Hugging Face token, for free clips'}</span>
          <input type="password" value={hf} onChange={(e) => setHf(e.target.value)} autoComplete="off" spellCheck={false} placeholder="hf_…" />
          <small className={oddHf ? 'bad' : ''}>
            {oddHf ? 'Hugging Face tokens start with hf_. Check you copied all of it.' : <>Optional. Make a free read token at <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer">huggingface.co/settings/tokens</a>.</>}
          </small>
        </label>
        <label className="field">
          <span>OpenRouter key, for HappyWan</span>
          <input type="password" value={own} onChange={(e) => setOwn(e.target.value)} autoComplete="off" spellCheck={false} placeholder="sk-or-…" />
          <small className={odd ? 'bad' : ''}>
            {odd ? 'OpenRouter keys start with sk-or-. Check you copied all of it.' : <>HappyWan is billed to this key by the second. Set a credit limit when you create it at <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">openrouter.ai/keys</a>. {desk ? 'It is stored encrypted on this computer.' : 'It is stored in this browser and only sent when you make or fetch a clip.'}</>}
          </small>
        </label>
        {server?.passcode && (
          <label className="field">
            <span>Owner passcode</span>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" />
            <small>Only for whoever runs this site. Skips the daily free limit.</small>
          </label>
        )}
        <button className="main" disabled={!changed || odd || oddHf}>Save keys</button>
      </form>}
      <div className="row">
        <label className="switch"><input type="checkbox" checked={intro} onChange={(e) => onIntro(e.target.checked)} /><i /><span>Play the flipbook when Riffle opens</span></label>
        <button type="button" className="soft" onClick={onPlay}>Play it now</button>
      </div>
      {onIphone && !installed && (
        <div className="tip"><strong>Put Riffle on your home screen</strong><p>In Safari, tap Share, then Add to Home Screen. It opens full screen like any other app.</p></div>
      )}
      <p className="fine">Use photos you took or have permission to use, and don’t make clips that mislead people about someone real. Your words and photos go to Hugging Face for Wan 2.2, or to OpenRouter and Alibaba for HappyWan.</p>
    </Sheet>
  );
}
