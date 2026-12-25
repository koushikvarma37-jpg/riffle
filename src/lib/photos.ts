import type { Photo } from './types';

const LONG = 1280;
const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('That file could not be opened as a photo. Try a JPG or PNG.'));
    i.src = src;
  });

function render(src: CanvasImageSource, sw: number, sh: number, ratio?: number): Photo {
  let cw = sw;
  let ch = sh;
  if (ratio) {
    if (sw / sh > ratio) cw = sh * ratio;
    else ch = sw / ratio;
  }
  const k = Math.min(1, LONG / Math.max(cw, ch));
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round((cw * k) / 2) * 2);
  c.height = Math.max(2, Math.round((ch * k) / 2) * 2);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height };
}

export async function photoFrom(file: Blob): Promise<Photo> {
  if (file.type && !file.type.startsWith('image/')) throw new Error('That is not a photo. Try a JPG or PNG.');
  const url = URL.createObjectURL(file);
  try {
    const i = await load(url);
    if (Math.min(i.naturalWidth, i.naturalHeight) < 240) throw new Error('That photo is too small. Use one at least 240 pixels wide.');
    return render(i, i.naturalWidth, i.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Both ends of a clip need the same shape, so the last photo is trimmed to match the first.
export async function matchShape(p: Photo, to: Photo): Promise<Photo> {
  if (Math.abs(p.w / p.h - to.w / to.h) < 0.01) return p;
  return render(await load(p.url), p.w, p.h, to.w / to.h);
}

export async function frameOf(video: Blob, where: 'start' | 'end'): Promise<Photo> {
  const url = URL.createObjectURL(video);
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  try {
    await new Promise<void>((ok, no) => {
      v.onloadeddata = () => ok();
      v.onerror = () => no(new Error('This video could not be read.'));
      v.src = url;
    });
    await new Promise<void>((ok) => {
      v.onseeked = () => ok();
      v.currentTime = where === 'end' ? Math.max(0, v.duration - 0.04) : Math.min(0.1, v.duration / 2);
    });
    return render(v, v.videoWidth, v.videoHeight);
  } finally {
    v.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
