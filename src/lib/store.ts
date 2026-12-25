import type { Clip, Keys, Order } from './types';

// Clips live on this device, in IndexedDB. Nothing is uploaded for storage.
const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('riffle', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
let db: Promise<IDBDatabase> | null = null;
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  db ??= open();
  const s = (await db).transaction('clips', mode).objectStore('clips');
  return new Promise((ok, no) => {
    const r = work(s);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
export const allClips = async (): Promise<Clip[]> => {
  const list = await run<Clip[]>('readonly', (s) => s.getAll());
  return list.sort((a, b) => b.made - a.made);
};
export const putClip = (c: Clip) => run('readwrite', (s) => s.put(c));
export const dropClip = (id: string) => run('readwrite', (s) => s.delete(id));

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

type Desk = { read: () => Promise<Keys>; write: (k: Keys) => Promise<void>; ink: (dark: boolean) => void };
export const desk = (window as unknown as { riffleDesktop?: Desk }).riffleDesktop;
export const loadKeys = async (): Promise<Keys> => {
  const none = { own: '', pass: '', hf: '' };
  const k: Keys = desk ? { ...none, ...(await desk.read().catch(() => none)) } : read<Keys>('riffle.keys', none);
  return k.hfUntil && Date.now() > k.hfUntil ? { own: k.own, pass: k.pass, hf: '' } : k;
};
export const saveKeys = async (k: Keys) => (desk ? desk.write(k) : write('riffle.keys', k));

export type Prefs = { intro: boolean; model: Order['model']; quality: Order['quality']; seconds: number; shape: Order['shape']; sound: boolean };
export const loadPrefs = () =>
  read<Prefs>('riffle.prefs', { intro: true, model: 'wan22', quality: '480p', seconds: 5, shape: '16:9', sound: true });
export const savePrefs = (p: Prefs) => write('riffle.prefs', p);
