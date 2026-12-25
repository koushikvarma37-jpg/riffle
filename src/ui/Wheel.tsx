import { useEffect, useRef } from 'react';

// The thinking mark: nine spokes that keep rearranging themselves into small drawings
// (a dot, a spark, a flower, a wheel) in stepped, hand-animated frames.
const N = 9;
type Key = { a: number[]; b: number[]; rim: number };
const all = (v: number) => Array(N).fill(v) as number[];
const KEYS: Key[] = [
  { a: all(0), b: all(1.6), rim: 0 },
  { a: all(1.5), b: [9, 6, 9, 6, 9, 6, 9, 6, 7.5], rim: 0 },
  { a: all(3), b: all(9), rim: 0 },
  { a: all(5.6), b: all(8.4), rim: 0 },
  { a: all(1.4), b: all(8.2), rim: 1 },
  { a: all(1.4), b: all(8.2), rim: 1 },
  { a: all(4.8), b: [9.4, 7, 9.4, 7, 9.4, 7, 9.4, 7, 8.4], rim: 0 },
];
const HOLD = 0.62;

export function Wheel({ size = 24, turning = false }: { size?: number; turning?: boolean }) {
  const g = useRef<SVGGElement>(null);
  const rim = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const lines = Array.from(g.current!.querySelectorAll('line'));
    const set = (k: Key, turn: number, seed: number) => {
      if (!rim.current) return; // already gone from the page
      lines.forEach((l, i) => {
        const w = Math.sin(seed * 12.9 + i * 7.7) * 0.035;
        const an = (i / N) * Math.PI * 2 - Math.PI / 2 + turn + w;
        const cx = Math.cos(an);
        const cy = Math.sin(an);
        l.setAttribute('x1', (12 + cx * k.a[i]).toFixed(2));
        l.setAttribute('y1', (12 + cy * k.a[i]).toFixed(2));
        l.setAttribute('x2', (12 + cx * k.b[i]).toFixed(2));
        l.setAttribute('y2', (12 + cy * k.b[i]).toFixed(2));
      });
      rim.current.style.opacity = String(k.rim);
    };
    set(KEYS[4], 0, 1);
    if (!turning || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const id = setInterval(() => {
      frame++;
      const t = frame / 12 / HOLD;
      const i = Math.floor(t) % KEYS.length;
      const f = Math.min(1, (t % 1) * 1.7);
      const e = f * f * (3 - 2 * f);
      const p = KEYS[i];
      const q = KEYS[(i + 1) % KEYS.length];
      const mix = (a: number, b: number) => a + (b - a) * e;
      set({ a: p.a.map((v, j) => mix(v, q.a[j])), b: p.b.map((v, j) => mix(v, q.b[j])), rim: mix(p.rim, q.rim) }, frame * 0.055, frame >> 1);
    }, 1000 / 12);
    return () => clearInterval(id);
  }, [turning]);
  return (
    <svg className="wheel" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle ref={rim} cx="12" cy="12" r="10.3" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <g ref={g} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        {Array.from({ length: N }, (_, i) => <line key={i} />)}
      </g>
    </svg>
  );
}
