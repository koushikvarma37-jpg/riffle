import { drawRider, WHOLE, type Ink, type Parts, type Pose } from './rider';

export type Hour = 'dawn' | 'day' | 'dusk' | 'night';
export type Palette = {
  sky: [string, string]; disc: string; cloud: string;
  far: string; mid: string; near: string; front: string; tree: string; road: string;
  line: string; ink: Ink;
};

export const PALETTES: Record<Hour, Palette> = {
  dawn: {
    sky: ['#BFD9DC', '#F6E3C5'], disc: '#FFF6DF', cloud: '#FFFFFF',
    far: '#A9C4BE', mid: '#79A297', near: '#4C7F6E', front: '#2F5F53', tree: '#28564A', road: '#E9D9B4',
    line: '#1D3B35',
    ink: { line: '#17302C', coat: '#E0A021', leg: '#21485E', legFar: '#18374A', skin: '#C98F68', cap: '#17302C', scarf: '#C8412E', tyre: '#17302C' },
  },
  day: {
    sky: ['#A9D3E2', '#E3F0EA'], disc: '#FFFDF2', cloud: '#FFFFFF',
    far: '#9CC5B8', mid: '#6BA58A', near: '#43855F', front: '#2B6349', tree: '#245540', road: '#EADDB6',
    line: '#17372F',
    ink: { line: '#142E2A', coat: '#EDAE2B', leg: '#1F4B66', legFar: '#173A50', skin: '#C98F68', cap: '#142E2A', scarf: '#CF4530', tyre: '#142E2A' },
  },
  dusk: {
    sky: ['#2C5A70', '#EBB273'], disc: '#FFE3A6', cloud: '#F3C99A',
    far: '#5E7F86', mid: '#3B656C', near: '#254E55', front: '#17393F', tree: '#12323A', road: '#D9B07C',
    line: '#0F2529',
    ink: { line: '#0D2226', coat: '#F0B23A', leg: '#17384C', legFar: '#102B3B', skin: '#BC815A', cap: '#0D2226', scarf: '#DB5138', tyre: '#0D2226' },
  },
  night: {
    sky: ['#0E2233', '#2B4F62'], disc: '#F4EED6', cloud: '#40677A',
    far: '#29505E', mid: '#1C3F4A', near: '#143138', front: '#0D242A', tree: '#0A1D23', road: '#8C9A8C',
    line: '#081519',
    ink: { line: '#06131A', coat: '#EBB03C', leg: '#33617C', legFar: '#24495F', skin: '#BC815A', cap: '#E9E4D0', scarf: '#DE5A40', tyre: '#06131A' },
  },
};

export function hourNow(d = new Date()): Hour {
  const h = d.getHours();
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

export type Shot = {
  w: number; h: number;
  dist: number;
  pose: Pose;
  palette: Palette;
  tint: number; // 0 pencil on white paper, 1 full colour
  land: number; // 0 only the road line, 1 every hill
  parts?: Parts;
  zoom?: number;
  weight?: number;
  t: number;
  look?: number; // pointer parallax, -1..1
  birds?: boolean;
};

// Where things sit. The panel covers the lower part, so the road runs across the upper half.
export function layout(w: number, h: number) {
  const tall = h > w * 1.1;
  return {
    road: tall ? h * 0.38 : h * (h < 780 ? 0.425 : 0.47),
    riderX: tall ? w * 0.5 : w * 0.5,
    scale: tall ? Math.min(1.02, w / 400) : Math.min(1.5, Math.max(1, h / 720)),
  };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const rnd = (i: number) => {
  const n = Math.sin(i * 91.7 + 13.3) * 43758.5453;
  return n - Math.floor(n);
};

export const roadY = (x: number, h: number, base: number) =>
  base + Math.sin(x * 0.0031) * h * 0.014 + Math.sin(x * 0.0073 + 1.3) * h * 0.007;

// Roadside trees, by index. Shared with the ride so nobody parks inside one.
const TREE_GAP = 330;
const treeAt = (i: number) => (rnd(i + 21) < 0.62 ? i * TREE_GAP + rnd(i + 40) * 170 : null);
const treeClose = (dist: number, reach: number) => {
  for (let i = Math.floor(dist / TREE_GAP) - 1; i <= Math.floor(dist / TREE_GAP) + 1; i++) {
    const x = treeAt(i);
    if (x !== null && Math.abs(x - dist) < reach) return true;
  }
  return false;
};

export function drawWorld(c: CanvasRenderingContext2D, s: Shot) {
  const { w, h, dist, palette: p, tint, land, t } = s;
  const { road, riderX, scale } = layout(w, h);
  const look = s.look ?? 0;
  const zoom = s.zoom ?? 1;
  const weight = s.weight ?? 1;
  const roadAt = (x: number) => roadY(x - riderX + dist, h, road);
  const ground = roadAt(riderX);

  c.save();
  if (zoom !== 1) {
    // Pull back from the rider while keeping them in frame.
    const k = (zoom - 1) / 1.6;
    const eye = road / h;
    c.translate(w / 2, h * (eye + 0.2 * k));
    c.scale(zoom, zoom);
    c.translate(-riderX, -(ground - 40 * scale * Math.min(1, k)) + (ground - h * eye) * (1 - Math.min(1, k)));
  }

  const hill = (seed: number, base: number, amp: number, par: number, color: string, show: number) => {
    if (show <= 0) return (x: number) => base + x * 0;
    const off = dist * par + look * 26 * par;
    const y = (x: number) => {
      const u = x + off + seed * 997;
      return base - (Math.sin(u * 0.0021 + seed) * 0.6 + Math.sin(u * 0.0052 + seed * 2.1) * 0.28 + Math.sin(u * 0.0113) * 0.08) * amp;
    };
    c.beginPath();
    c.moveTo(-20, h + 20);
    for (let x = -20; x <= w + 20; x += 10) c.lineTo(x, y(x));
    c.lineTo(w + 20, h + 20);
    c.closePath();
    c.globalAlpha = show * tint;
    c.fillStyle = color;
    c.fill();
    if (tint < 1) {
      c.globalAlpha = show * (1 - tint) * 0.65;
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.strokeStyle = p.line;
      c.lineWidth = 1.6 * weight;
      c.stroke();
    }
    c.globalAlpha = 1;
    return y;
  };

  if (tint > 0) {
    const g = c.createLinearGradient(0, 0, 0, road + h * 0.05);
    g.addColorStop(0, p.sky[0]);
    g.addColorStop(1, p.sky[1]);
    c.globalAlpha = tint;
    c.fillStyle = g;
    c.fillRect(-w, -h, w * 3, h * 3);
    c.globalAlpha = 1;
  }

  const lit = Math.max(0, Math.min(1, land * 1.4 - 0.2));
  if (lit > 0) {
    // Sun or moon: a flat disc, no glow.
    c.globalAlpha = lit * Math.max(tint, 0.25);
    c.fillStyle = p.disc;
    c.strokeStyle = p.line;
    c.lineWidth = 1.4 * weight;
    c.beginPath();
    c.arc(w * 0.88 - look * 5, h * (h > w * 1.1 ? 0.23 : 0.235), Math.min(w, h) * 0.045, 0, 7);
    c.fill();
    if (tint < 0.6) c.stroke();

    // Clouds: overlapping rounded bars
    for (let i = 0; i < 4; i++) {
      const span = w + 420;
      const x = mod(i * span * 0.29 + 90 - dist * 0.03 - t * 2.2 - look * 8, span) - 210;
      const y = h * (0.1 + rnd(i) * 0.16);
      const k = 0.75 + rnd(i + 9) * 0.5;
      c.globalAlpha = lit * (0.3 + tint * 0.4);
      c.fillStyle = p.cloud;
      c.beginPath();
      c.roundRect(x, y, 120 * k, 15 * k, 9);
      c.roundRect(x + 26 * k, y - 11 * k, 66 * k, 17 * k, 9);
      c.roundRect(x - 22 * k, y + 10 * k, 92 * k, 11 * k, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  hill(1.7, road - h * 0.075, h * 0.085, 0.07, p.far, land);
  const midY = hill(4.2, road - h * 0.022, h * 0.06, 0.22, p.mid, land);

  const tree = (x: number, y: number, k: number, kind: number, color: string, show: number) => {
    c.globalAlpha = show * Math.max(tint, 0.15);
    c.fillStyle = color;
    c.strokeStyle = tint > 0.6 ? color : p.line;
    c.lineWidth = Math.max(1.4, 2.6 * k);
    c.beginPath();
    c.moveTo(x, y + 3);
    c.lineTo(x, y - 20 * k);
    c.stroke();
    c.beginPath();
    if (kind < 0.5) {
      c.moveTo(x, y - 66 * k);
      c.quadraticCurveTo(x + 15 * k, y - 26 * k, x + 12 * k, y - 14 * k);
      c.quadraticCurveTo(x, y - 8 * k, x - 12 * k, y - 14 * k);
      c.quadraticCurveTo(x - 15 * k, y - 26 * k, x, y - 66 * k);
    } else {
      c.ellipse(x, y - 36 * k, 18 * k, 21 * k, 0, 0, 7);
    }
    c.fill();
    if (tint < 0.6) {
      c.globalAlpha = show;
      c.lineWidth = 1.5 * weight;
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  // Trees on the middle hill
  if (land > 0.35) {
    const gap = 210;
    const off = dist * 0.22 + look * 26 * 0.22;
    for (let i = Math.floor((off - 60) / gap); i * gap - off < w + 60; i++) {
      const x = i * gap + rnd(i) * 130 - off;
      tree(x, midY(x) + 2, 0.42 + rnd(i + 3) * 0.3, rnd(i + 7), p.near, Math.min(1, (land - 0.35) * 2.5));
    }
  }

  // The hill the road runs along
  c.beginPath();
  c.moveTo(-20, h + 20);
  for (let x = -20; x <= w + 20; x += 10) c.lineTo(x, roadAt(x));
  c.lineTo(w + 20, h + 20);
  c.closePath();
  if (tint > 0) {
    c.globalAlpha = tint;
    c.fillStyle = p.near;
    c.fill();
  }
  if (tint < 1) {
    c.globalAlpha = (1 - tint) * Math.min(1, land * 2);
    c.fillStyle = '#FFFFFF';
    c.fill();
  }
  c.globalAlpha = 1;
  c.beginPath();
  for (let x = -20; x <= w + 20; x += 8) {
    const y = roadAt(x) + (tint < 1 ? Math.sin(x * 0.6 + Math.floor(t * 8) * 2) * 0.35 : 0);
    x === -20 ? c.moveTo(x, y) : c.lineTo(x, y);
  }
  c.strokeStyle = tint > 0.5 ? p.road : p.line;
  c.lineWidth = tint > 0.5 ? 5 * scale : 2.4 * weight;
  c.stroke();

  // Roadside: fence posts, grass and the odd tree
  if (land > 0.55) {
    const show = Math.min(1, (land - 0.55) * 3);
    for (let i = Math.floor((dist - riderX - 90) / TREE_GAP) - 1; i * TREE_GAP - dist + riderX < w + 90; i++) {
      const at = treeAt(i);
      if (at === null) continue;
      const x = at - dist + riderX;
      tree(x, roadAt(x), 1 + rnd(i + 5) * 0.75, rnd(i + 11), p.tree, show);
    }
  }

  // Rider
  const slope = Math.atan2(roadAt(riderX + 30) - roadAt(riderX - 30), 60);
  c.save();
  c.translate(riderX, ground - 2.5 * scale * tint);
  c.rotate(slope);
  c.scale(scale, scale);
  const parts = s.parts ?? WHOLE;
  drawRider(c, s.pose, p.ink, { ...parts, paint: Math.min(parts.paint, tint) }, weight);
  c.restore();

  // Foreground slope with furrows, so the glass has something real to bend
  if (land > 0.2) {
    const show = Math.min(1, (land - 0.2) * 2);
    const off = dist * 1.5 + look * 40;
    const fy = (x: number) => road + h * 0.13 + Math.sin((x + off) * 0.0026) * h * 0.022 + Math.sin((x + off) * 0.0061) * h * 0.008;
    c.beginPath();
    c.moveTo(-20, h + 20);
    for (let x = -20; x <= w + 20; x += 10) c.lineTo(x, fy(x));
    c.lineTo(w + 20, h + 20);
    c.closePath();
    c.globalAlpha = show * tint;
    c.fillStyle = p.front;
    c.fill();
    if (tint < 1) {
      c.globalAlpha = show * (1 - tint);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.strokeStyle = p.line;
      c.lineWidth = 1.8 * weight;
      c.stroke();
    }
    c.globalAlpha = show * (0.12 + 0.2 * tint);
    c.strokeStyle = tint > 0.5 ? p.near : p.line;
    c.lineWidth = 2.5;
    for (let k = 1; k < 9; k++) {
      const d = h * 0.022 * k * (1 + k * 0.22);
      c.beginPath();
      for (let x = -20; x <= w + 20; x += 24) {
        const y = fy(x * (1 - k * 0.012)) + d;
        x === -20 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.setLineDash([60 + k * 16, 90 + k * 22]);
      c.lineDashOffset = off + k * 71;
      c.stroke();
    }
    c.setLineDash([]);
    // Wildflowers, bigger towards the viewer
    const deep = h - road - h * 0.13;
    for (let row = 0; row < 5; row++) {
      const near = row / 4;
      const step = 46 + near * 60;
      const shift = off * (1 + near * 0.5);
      for (let i = Math.floor((shift - 30) / step); i * step - shift < w + 30; i++) {
        const r = rnd(i * 5.3 + row * 17);
        if (r < 0.52) continue;
        const x = i * step + rnd(i + row * 31) * step - shift;
        const y = fy(x) + 12 + deep * (near * 0.82 + rnd(i * 3 + row) * 0.12);
        const k = 0.75 + near * 1.15;
        const sway = Math.sin(t * 1.3 + i * 1.7 + row) * 1.6 * k;
        c.globalAlpha = show * (tint < 1 ? tint : 1);
        c.strokeStyle = p.near;
        c.lineWidth = 1.7 * k;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x, y - 7 * k, x + sway, y - 13 * k);
        c.stroke();
        c.fillStyle = r > 0.86 ? p.ink.scarf : r > 0.7 ? p.ink.coat : p.disc;
        c.beginPath();
        c.arc(x + sway, y - 14 * k, 3.1 * k, 0, 7);
        c.fill();
      }
    }
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  // Three birds crossing now and then
  if (land > 0.6) {
    c.strokeStyle = p.line;
    c.globalAlpha = 0.75 * Math.min(1, (land - 0.6) * 3);
    c.lineWidth = 1.9 * Math.max(1, weight * 0.8);
    const lead = mod(t * 26 + 240, w + 900) - 120;
    for (let i = 0; i < 3; i++) {
      const x = lead - i * 34;
      const y = h * (h > w * 1.1 ? 0.225 : 0.17) + i * 11 + Math.sin(t * 0.8 + i) * 6;
      const flap = Math.sin(t * 7 + i * 1.4) * 5;
      c.beginPath();
      c.moveTo(x - 9, y - flap);
      c.quadraticCurveTo(x - 4, y - 3, x, y);
      c.quadraticCurveTo(x + 4, y - 3, x + 9, y - flap);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  c.restore();
}

// Live state: eases speed, turns the wheels, and puts a foot down when stopped.
export class Ride {
  dist = 0;
  speed = 0;
  target = 0;
  crank = 0.6;
  park = 1;
  t = 0;
  look = 0;
  lookTo = 0;
  private push = 0;

  nudge(amount = 1) {
    this.push = Math.min(1, this.push + 0.28 * amount);
  }
  step(dt: number, scale: number) {
    this.t += dt;
    this.push = Math.max(0, this.push - dt * 0.55);
    let want = Math.max(this.target, this.push > 0.02 ? 0.25 + this.push * 0.5 : 0);
    // Coast a little further rather than stopping in front of a tree.
    if (want === 0 && this.speed > 0.05 && treeClose(this.dist, 105 * scale)) want = 0.3;
    this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 1.7 : 1.15));
    if (this.speed < 0.004 && want === 0) this.speed = 0;
    const px = this.speed * 165 * scale;
    this.dist += px * dt;
    this.crank += (px * dt) / (23 * scale) / 2.1;
    const wantPark = this.speed < 0.07 && want === 0 ? 1 : 0;
    this.park += (wantPark - this.park) * Math.min(1, dt * 6);
    this.look += (this.lookTo - this.look) * Math.min(1, dt * 3);
  }
  pose(scale: number): Pose {
    return { spin: this.dist / (23 * scale), crank: this.crank, speed: this.speed, park: this.park, t: this.t };
  }
}
