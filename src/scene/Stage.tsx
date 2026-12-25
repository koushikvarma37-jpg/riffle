import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { drawWorld, hourNow, layout, PALETTES, Ride, type Hour } from './world';
import { Flipbook } from './flipbook';

export type StageHandle = { nudge: (n?: number) => void; skip: () => void };
type Props = {
  intro: boolean;
  riding: boolean;
  hour: Hour;
  calm: boolean; // the person asked for less motion
  onIntroDone: () => void;
  onIntroOpen: () => void;
};

export const Stage = forwardRef<StageHandle, Props>(function Stage({ intro, riding, hour, calm, onIntroDone, onIntroOpen }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ride = useRef(new Ride());
  const book = useRef<Flipbook | null>(null);
  const live = useRef({ riding, hour, calm, onIntroDone, onIntroOpen });
  live.current = { riding, hour, calm, onIntroDone, onIntroOpen };
  const kick = useRef<() => void>(() => {});

  useImperativeHandle(ref, () => ({
    nudge: (n = 1) => {
      if (!live.current.calm) ride.current.nudge(n);
      kick.current();
    },
    skip: () => book.current?.skip(),
  }));

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d', { alpha: false })!;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let opened = false;
    let stop = false;

    const size = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      book.current?.resize(w, h);
      kick.current();
    };

    const paint = () => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (book.current) return book.current.draw(c);
      const { scale } = layout(w, h);
      const r = ride.current;
      drawWorld(c, { w, h, dist: r.dist, pose: r.pose(scale), palette: PALETTES[live.current.hour], tint: 1, land: 1, t: r.t, look: r.look });
    };

    const tick = (now: number) => {
      if (stop) return;
      // Full rate while something moves, about 24 drawings a second while idle.
      const r = ride.current;
      const busy = book.current || r.speed > 0.01 || live.current.riding;
      if (!busy && now - last < 40) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (book.current) {
        const z = book.current.step(dt);
        if (z > 0.55 && !opened) {
          opened = true;
          r.speed = 0.95;
          r.park = 0;
          live.current.onIntroOpen();
        }
        if (book.current.done) {
          book.current = null;
          live.current.onIntroDone();
        }
      } else {
        const m = live.current;
        r.target = m.riding ? 1 : 0;
        if (m.calm) r.target = 0;
        r.step(dt, layout(w, h).scale);
      }
      paint();
      if (live.current.calm && !book.current) return; // still picture
      raf = requestAnimationFrame(tick);
    };
    kick.current = () => {
      if (live.current.calm) paint();
    };

    size();
    const start = async () => {
      if (intro) {
        await Promise.race([document.fonts.load('640 40px "Shantell Sans Variable"'), new Promise((r) => setTimeout(r, 900))]).catch(() => {});
        if (stop) return;
        book.current = new Flipbook(w, h, dpr, PALETTES[live.current.hour], ride.current);
      }
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    start();

    let x = 0;
    const down = (e: PointerEvent) => {
      if (!book.current) return;
      x = e.clientX;
      book.current.grab();
    };
    const move = (e: PointerEvent) => {
      ride.current.lookTo = (e.clientX / w) * 2 - 1;
      if (!book.current || !e.buttons) return;
      book.current.drag(e.clientX - x);
      x = e.clientX;
    };
    const up = () => book.current?.drop();
    const roll = (e: WheelEvent) => book.current?.wheel(e.deltaY + e.deltaX);
    const key = (e: KeyboardEvent) => {
      if (!book.current) return;
      if (e.key === 'Escape' || e.key === 'Enter') book.current.skip();
      if (e.key === 'ArrowRight') book.current.wheel(60);
      if (e.key === 'ArrowLeft') book.current.wheel(-120);
    };
    window.addEventListener('resize', size);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('wheel', roll, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      book.current = null;
      window.removeEventListener('resize', size);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('wheel', roll);
      window.removeEventListener('keydown', key);
    };
  }, [intro]);

  useEffect(() => kick.current(), [hour, calm]);
  return <canvas ref={canvas} className="stage" aria-hidden="true" />;
});
export { hourNow };
