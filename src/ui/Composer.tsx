import { useEffect, useRef, useState } from 'react';
import type { Mode, ModelId, Order, Photo, Quality, Server, Shape } from '../lib/types';
import { photoFrom } from '../lib/photos';
import { Glass } from './Glass';
import { CAMERAS, HINT, IDEAS } from './copy';
import { Chev, Close, Plus, Swap } from './icons';

const MODES: [Mode, string][] = [['words', 'Words'], ['photo', 'One photo'], ['pair', 'First and last']];
export type Paying = 'free' | 'own' | 'owner' | 'guest' | 'none';

function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const shown = options.find(([v]) => v === value)?.[1] ?? '';
  return (
    <label className="pick">
      <span className="pick-name">{label}</span>
      <span className="pick-value">{shown}<Chev /></span>
      <select aria-label={label} value={String(value)} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
        {options.map(([v, n]) => <option key={String(v)} value={String(v)}>{n}</option>)}
      </select>
    </label>
  );
}

function Slot({ name, photo, onPhoto, onProblem }: { name: string; photo: Photo | null; onPhoto: (p: Photo | null) => void; onProblem: (m: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = async (f?: File | null) => {
    if (!f) return;
    try {
      onPhoto(await photoFrom(f));
    } catch (e) {
      onProblem((e as Error).message);
    }
  };
  return (
    <div
      className={`slot ${photo ? 'full' : ''} ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); take(e.dataTransfer.files[0]); }}
    >
      <button type="button" className="slot-open" onClick={() => input.current?.click()} aria-label={photo ? `Change ${name.toLowerCase()}` : `Add ${name.toLowerCase()}`}>
        {photo ? <img key={photo.url.slice(-40)} src={photo.url} alt="" /> : <><Plus /><span>{name}</span></>}
      </button>
      {photo && <span className="slot-tag">{name}</span>}
      {photo && <button type="button" className="slot-x" aria-label={`Remove ${name.toLowerCase()}`} onClick={() => onPhoto(null)}><Close /></button>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

type Props = {
  order: Order; server: Server | null; paying: Paying; busy: boolean; problem: string;
  set: (p: Partial<Order>) => void; onMode: (m: Mode) => void; onMake: () => void; onProblem: (m: string) => void; onType: () => void; price: number; sending: string; onSignIn?: () => void;
};
export function Composer({ order, server, paying, busy, problem, set, onMode, onMake, onProblem, onType, price, sending, onSignIn }: Props) {
  const { mode } = order;
  const typing = useRef(0);
  const last = useRef(-1);
  const area = useRef<HTMLTextAreaElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const guest = paying === 'guest';

  const stopTyping = () => {
    clearInterval(typing.current);
    typing.current = 0;
  };
  useEffect(() => stopTyping, [mode]);
  useEffect(() => {
    const a = area.current!;
    a.style.height = 'auto';
    a.style.height = `${Math.min(a.scrollHeight, 168)}px`;
  }, [order.prompt, mode]);

  const idea = () => {
    stopTyping();
    const list = IDEAS[mode];
    last.current = (last.current + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    const text = list[last.current];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return set({ prompt: text });
    let i = 0;
    typing.current = window.setInterval(() => {
      i = Math.min(text.length, i + 2);
      set({ prompt: text.slice(0, i) });
      if (i % 12 === 0) onType();
      if (i >= text.length) stopTyping();
    }, 22);
  };

  const free = paying === 'free';
  const lengths = (free ? [2, 3, 5] : [3, 5, 8, 10, 15]).filter((s) => !guest || s <= (server?.guestSeconds ?? 5)).map((s) => [s, `${s} seconds`] as [number, string]);
  const at = MODES.findIndex(([m]) => m === mode);
  const missing =
    mode === 'words' ? (!order.prompt.trim() ? 'Describe the shot first' : '')
      : mode === 'photo' ? (!order.first ? 'Add a photo first' : '')
        : !order.first ? 'Add the first photo' : !order.last ? 'Add the last photo' : '';

  const cost =
    free ? 'Free, 480p, no sound'
    : paying === 'none' ? 'Needs an OpenRouter key'
      : guest ? (server?.left ? `Free, ${server.left} left today` : 'Today’s free clips are used up')
        : `About $${price.toFixed(2)}`;

  return (
    <Glass as="section" className="composer" aria-label="Make a clip">
      <div className="tabs" role="tablist" aria-label="Start from" ref={tabs} style={{ '--at': at } as React.CSSProperties}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!d) return;
          const n = (at + d + 3) % 3;
          onMode(MODES[n][0]);
          (tabs.current!.querySelectorAll('button')[n] as HTMLElement).focus();
        }}>
        <span className="tabs-thumb" />
        {MODES.map(([m, n]) => (
          <button key={m} role="tab" type="button" aria-selected={m === mode} tabIndex={m === mode ? 0 : -1} onClick={() => onMode(m)}>{n}</button>
        ))}
      </div>

      <div className={`make ${mode}`}>
        {mode !== 'words' && (
          <div className="slots">
            <Slot name={mode === 'pair' ? 'First photo' : 'Your photo'} photo={order.first} onPhoto={(first) => { set({ first }); onType(); }} onProblem={onProblem} />
            {mode === 'pair' && (
              <>
                <button type="button" className="swap" aria-label="Swap the two photos" disabled={!order.first || !order.last} onClick={() => set({ first: order.last, last: order.first })}><Swap /></button>
                <Slot name="Last photo" photo={order.last} onPhoto={(l) => { set({ last: l }); onType(); }} onProblem={onProblem} />
              </>
            )}
          </div>
        )}
        <div className="say">
          <textarea
            ref={area} rows={mode === 'words' ? 3 : 2} maxLength={1800} value={order.prompt} placeholder={HINT[mode]} aria-label={HINT[mode]}
            onChange={(e) => { stopTyping(); set({ prompt: e.target.value }); onType(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onMake(); } }}
          />
          <button type="button" className="idea" onClick={idea}>Give me an idea</button>
        </div>
      </div>

      <div className="picks" data-n={free ? (mode === 'words' ? 4 : 3) : mode === 'words' ? 6 : 5}>
        <Pick<ModelId> label="Model" value={order.model} onChange={(model) => set({ model })} options={[['wan22', 'Wan 2.2, free'], ['happywan', 'HappyWan'], ['happywan-prime', 'HappyWan Prime']]} />
        <Pick label="Length" value={order.seconds} onChange={(seconds) => set({ seconds })} options={lengths} />
        {!free && <Pick<Quality> label="Quality" value={order.quality} onChange={(quality) => set({ quality })} options={guest ? [['480p', '480p']] : [['480p', '480p'], ['720p', '720p'], ['1080p', '1080p']]} />}
        {mode === 'words' && <Pick<Shape> label="Shape" value={order.shape} onChange={(shape) => set({ shape })} options={[['16:9', 'Wide'], ['9:16', 'Tall'], ['1:1', 'Square'], ['4:3', 'Classic'], ['21:9', 'Cinema']]} />}
        <Pick label="Camera" value={order.camera} onChange={(camera) => set({ camera })} options={CAMERAS} />
        {!free && <Pick label="Sound" value={order.sound ? 'on' : 'off'} onChange={(v) => set({ sound: v === 'on' })} options={[['on', 'On'], ['off', 'Off']]} />}
      </div>

      <div className="go">
        <p className={problem ? 'go-note bad' : 'go-note'} role={problem ? 'alert' : undefined}>{problem || cost}{free && !problem && onSignIn && <>. <button type="button" className="link" onClick={onSignIn}>Sign in for your own free time</button></>}</p>
        <button type="button" className="main" disabled={busy || (paying !== 'none' && !!missing)} onClick={onMake}>
          {busy ? sending : paying === 'none' ? 'Add your key' : missing || 'Make the clip'}
        </button>
      </div>
    </Glass>
  );
}
