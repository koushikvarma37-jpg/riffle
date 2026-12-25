import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';

// Clear glass. Chromium can bend what is behind an element, so the rim refracts like a real
// lens there. Safari and Firefox get the same panel with a plain blur.
const canBend = /Chrome\/\d+/.test(navigator.userAgent);

function rimMap(w: number, h: number, radius: number, rim: number) {
  const k = 0.5;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w * k));
  c.height = Math.max(2, Math.round(h * k));
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  const hw = w / 2;
  const hh = h / 2;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const px = (x + 0.5) / k - hw;
      const py = (y + 0.5) / k - hh;
      const qx = Math.abs(px) - (hw - radius);
      const qy = Math.abs(py) - (hh - radius);
      let nx = 0;
      let ny = 0;
      let d: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        d = radius - l;
        nx = (qx / l) * Math.sign(px);
        ny = (qy / l) * Math.sign(py);
      } else if (qx > qy) {
        d = radius - qx;
        nx = Math.sign(px);
      } else {
        d = radius - qy;
        ny = Math.sign(py);
      }
      const e = Math.max(0, Math.min(1, 1 - d / rim));
      const m = e * e * (3 - 2 * e);
      const i = (y * c.width + x) * 4;
      img.data[i] = 128 - nx * m * 127;
      img.data[i + 1] = 128 - ny * m * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

type Props = HTMLAttributes<HTMLElement> & { radius?: number; rim?: number; as?: 'div' | 'section' | 'aside'; children?: ReactNode };
export function Glass({ radius = 28, rim = 30, as = 'div', className = '', style, children, ...rest }: Props) {
  const id = 'lens' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const el = useRef<HTMLElement>(null);
  const [lens, setLens] = useState<{ w: number; h: number; url: string } | null>(null);
  useEffect(() => {
    if (!canBend || !el.current) return;
    let timer = 0;
    const node = el.current;
    const make = () => {
      const w = Math.round(node.offsetWidth);
      const h = Math.round(node.offsetHeight);
      if (w > 4 && h > 4) setLens({ w, h, url: rimMap(w, h, Math.min(radius, h / 2, w / 2), rim) });
    };
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(make, 90);
    });
    make();
    ro.observe(node);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [radius, rim]);
  const Tag = as as 'div';
  return (
    <Tag
      ref={el as never}
      className={`glass ${className}`}
      style={{ borderRadius: radius, ...(lens ? { backdropFilter: `blur(var(--frost)) url(#${id}) saturate(1.35)` } : null), ...style }}
      {...rest}
    >
      {lens && (
        <svg className="lens" width="0" height="0" aria-hidden="true">
          <filter id={id} x="0" y="0" width={lens.w} height={lens.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={lens.url} x="0" y="0" width={lens.w} height={lens.h} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="64" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </Tag>
  );
}
