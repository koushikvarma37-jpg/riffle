import { useEffect, useState } from 'react';
import type { Clip } from '../lib/types';
import type { Progress } from '../lib/free';
import { Glass } from './Glass';
import { Wheel } from './Wheel';
import { WAITING } from './copy';
import { Bin, Close, Down, Next, Pen, Send } from './icons';

export const useUrl = (b: Blob | null) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!b) return setUrl('');
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
};
export const titleOf = (c: Clip) => c.order.prompt.trim() || (c.order.mode === 'pair' ? 'From one photo to another' : 'From a photo');
const fileOf = (c: Clip) => `Riffle ${titleOf(c).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 5).join(' ')}.mp4`;
const canShare = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'a.mp4', { type: 'video/mp4' })] });
  } catch {
    return false;
  }
};

function Making({ clip, onLeave, onCancel, progress }: { clip: Clip; onLeave: () => void; onCancel: () => void; progress?: Progress }) {
  const free = clip.order.model === 'wan22';
  const [n, setN] = useState(() => Math.floor(Math.random() * WAITING.length));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const a = setInterval(() => setN((v) => (v + 1) % WAITING.length), 4200);
    const b = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, []);
  const s = Math.max(0, Math.floor((now - clip.made) / 1000));
  return (
    <Glass as="section" className="waiting" aria-label="Clip in progress">
      <div className="waiting-top">
        <Wheel size={44} turning />
        <p className="waiting-word" key={n} aria-hidden="true">{WAITING[n]}</p>
      </div>
      <p className="waiting-fact" role="status">
        {free
          ? `${progress?.place ? `Number ${progress.place} in line for a free machine.` : progress?.state === 'drawing' ? 'Drawing the first frame.' : progress?.state === 'making' ? 'Wan 2.2 is bringing it to life.' : 'Finding a free machine.'} Usually one to two minutes. Stay on this screen until it’s done.`
          : `${clip.state === 'queued' ? 'Waiting for a machine.' : 'HappyWan is making your clip.'} It usually takes 3 to 5 minutes. You can close Riffle and come back.`}
      </p>
      <div className="waiting-foot">
        <span className="clock">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
        <span className="waiting-title">{titleOf(clip)}</span>
        {free && <button type="button" className="soft" onClick={onCancel}>Cancel</button>}
        <button type="button" className="soft" onClick={onLeave}>{free ? 'Back' : 'Make another meanwhile'}</button>
      </div>
    </Glass>
  );
}

type Props = { onSignIn?: () => void; clip: Clip; progress?: Progress; onClose: () => void; onAgain: () => void; onContinue: () => void; onDelete: () => void; onProblem: (m: string) => void };
export function ClipView({ onSignIn, clip, progress, onClose, onAgain, onContinue, onDelete, onProblem }: Props) {
  const url = useUrl(clip.video);
  const [sure, setSure] = useState(false);
  if (clip.state === 'queued' || clip.state === 'making') return <Making clip={clip} progress={progress} onLeave={onClose} onCancel={onDelete} />;
  const signin = !!onSignIn && clip.order.model === 'wan22' && /free GPU time/.test(clip.problem ?? '');
  if (clip.state === 'failed')
    return (
      <Glass as="section" className="waiting" aria-label="Clip failed">
        <h2>This one didn’t make it</h2>
        <p className="waiting-fact">{clip.problem}</p>
        {clip.detail && <details className="detail"><summary>What the server said</summary><p>{clip.detail}</p></details>}
        <div className="waiting-foot">
          <span className="waiting-title">{titleOf(clip)}</span>
          <button type="button" className="soft" onClick={onDelete}>Delete</button>
          {signin && <button type="button" className="soft" onClick={onAgain}>Edit</button>}
          {signin ? <button type="button" className="main" onClick={onSignIn}>Sign in with Hugging Face</button> : <button type="button" className="main" onClick={onAgain}>Edit and try again</button>}
        </div>
      </Glass>
    );
  const save = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileOf(clip);
    a.click();
  };
  const share = async () => {
    try {
      await navigator.share({ files: [new File([clip.video!], fileOf(clip), { type: 'video/mp4' })] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') onProblem('Sharing did not work here. Use Save instead.');
    }
  };
  return (
    <Glass as="section" className="result" aria-label="Your clip">
      <button type="button" className="round result-x" aria-label="Close clip" onClick={onClose}><Close /></button>
      <div className="screen">{url && <video src={url} poster={clip.poster ?? undefined} controls autoPlay loop muted playsInline />}</div>
      <p className="result-title">{titleOf(clip)}</p>
      <p className="result-facts">
        {{ wan22: 'Wan 2.2', happywan: 'HappyWan', 'happywan-prime': 'HappyWan Prime' }[clip.order.model]}, {clip.order.seconds} seconds, {clip.order.model === 'wan22' ? 'free' : clip.order.quality}
        {clip.cost != null && `, cost $${clip.cost.toFixed(2)}`}
      </p>
      <div className="acts">
        {canShare() && <button type="button" className="main" onClick={share}><Send />Share</button>}
        <button type="button" className={canShare() ? 'soft' : 'main'} onClick={save}><Down />Save</button>
        <button type="button" className="soft" onClick={onContinue}><Next />Continue from last frame</button>
        <button type="button" className="soft" onClick={onAgain}><Pen />Edit and remake</button>
        <button type="button" className={sure ? 'soft danger' : 'soft'} onClick={() => (sure ? onDelete() : setSure(true))} onBlur={() => setSure(false)}><Bin />{sure ? 'Delete for good' : 'Delete'}</button>
      </div>
    </Glass>
  );
}
