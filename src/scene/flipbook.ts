import { drawWorld, layout, type Palette, type Ride } from './world';

const N = 30; // drawn pages after the cover
const AIR = 4.2; // how many pages are in the air at once
const END = N - 1 + AIR; // the last sheet has landed
const STRIPS = 76;
const PAGE_DIST = 17;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

// A real flipbook: you can drag to riffle it, or leave it to play. The last page is the
// app's own landscape, so when the book fills the window the app is already there.
export class Flipbook {
  pos = 0; // pages turned
  done = false;
  private vel = 0;
  private wait = 0.95;
  private held = false;
  private zoom = 0;
  private t = 0;
  private pages: HTMLCanvasElement[] = [];
  private cover: HTMLCanvasElement | null = null;
  private back: HTMLCanvasElement | null = null;
  private pw = 0;
  private ph = 0;
  touched = false;

  constructor(private w: number, private h: number, private dpr: number, private palette: Palette, private ride: Ride) {
    this.resize(w, h);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const tall = h > w * 1.1;
    const s = tall ? 0.56 : 0.5;
    this.pw = w * s;
    this.ph = h * s;
    this.pages = [];
    this.cover = this.paintCover();
    this.back = this.sheet((c, pw, ph) => {
      c.fillStyle = '#FBFCFA';
      c.fillRect(0, 0, pw, ph);
    });
  }

  private sheet(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const el = document.createElement('canvas');
    el.width = Math.round(this.pw * this.dpr);
    el.height = Math.round(this.ph * this.dpr);
    const c = el.getContext('2d')!;
    c.scale(this.dpr, this.dpr);
    draw(c, this.pw, this.ph);
    return el;
  }

  // Paint pages lazily so the first frame shows at once.
  private page(i: number) {
    const at = clamp(i, 0, N - 1);
    if (this.pages[at]) return this.pages[at];
    const p = at / (N - 1);
    const { scale } = layout(this.w, this.h);
    const dist = this.ride.dist - (N - 1 - at) * PAGE_DIST * scale;
    const roll = dist / (23 * scale);
    this.pages[at] = this.sheet((c, pw) => {
      c.fillStyle = '#FCFDFB';
      c.fillRect(0, 0, this.pw, this.ph);
      c.scale(pw / this.w, pw / this.w);
      drawWorld(c, {
        w: this.w,
        h: this.h,
        dist,
        pose: { spin: roll, crank: this.ride.crank - ((N - 1 - at) * PAGE_DIST) / 23 / 2.1, speed: 0.25 + 0.7 * span(p, 0.2, 0.6), park: 0, t: this.ride.t - (N - 1 - at) / 12 },
        palette: this.palette,
        tint: ease(span(p, 0.58, 0.86)),
        land: span(p, 0.4, 0.78),
        parts: { wheelA: span(p, 0, 0.12), wheelB: span(p, 0.1, 0.2), frame: span(p, 0.17, 0.32), person: span(p, 0.3, 0.4), paint: 1 },
        zoom: 1 + 1.6 * (1 - ease(span(p, 0.34, 0.94))),
        weight: 1 + 0.35 * span(p, 0.25, 0.5) * (1 - span(p, 0.66, 0.97)),
        t: this.ride.t,
      });
    });
    return this.pages[at];
  }

  private paintCover() {
    return this.sheet((c, w, h) => {
      const p = this.palette;
      c.fillStyle = '#1D4F43';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.fillRect(0, 0, w * 0.045, h);
      const k = Math.min(w, h * 1.3);
      // A wheel, drawn loosely in white pencil
      c.strokeStyle = '#F7F5EA';
      c.lineCap = 'round';
      const cx = w * 0.52;
      const cy = h * 0.38;
      const r = k * 0.15;
      c.lineWidth = k * 0.011;
      c.beginPath();
      for (let i = 0; i <= 44; i++) {
        const a = (i / 44) * Math.PI * 2.08;
        const rr = r + Math.sin(i * 1.9) * k * 0.002;
        c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      c.stroke();
      c.lineWidth = k * 0.0075;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r * 0.13, cy + Math.sin(a) * r * 0.13);
        c.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
        c.stroke();
      }
      c.fillStyle = '#F7F5EA';
      c.textAlign = 'center';
      c.font = `640 ${k * 0.135}px "Shantell Sans Variable", sans-serif`;
      c.fillText('Riffle', cx, cy + r + k * 0.175);
      c.fillStyle = p.ink.coat;
      c.fillRect(cx - k * 0.1, cy + r + k * 0.215, k * 0.2, k * 0.008);
    });
  }

  grab() {
    this.held = true;
    this.touched = true;
    this.vel = 0;
    this.wait = 0;
  }
  drag(dx: number) {
    if (!this.held || this.zoom > 0) return;
    const step = (-dx / this.pw) * 17;
    this.pos = clamp(this.pos + step, 0, END);
    this.vel = this.vel * 0.6 + step * 60 * 0.4;
  }
  drop() {
    this.held = false;
    this.vel = clamp(this.vel, -14, 26);
  }
  wheel(d: number) {
    this.touched = true;
    this.wait = 0;
    this.vel = clamp(this.vel + d * 0.05, -16, 26);
  }
  skip() {
    this.pos = END;
    this.wait = 0;
    this.held = false;
  }

  // Returns how far the book has opened into the window, 0 to 1.
  step(dt: number) {
    this.t += dt;
    if (this.wait > 0) this.wait -= dt;
    else if (!this.held && this.pos < END) {
      const goal = 5.5 + 9.5 * Math.sin(clamp(this.pos / N) * Math.PI * 0.82);
      this.vel += (goal - this.vel) * Math.min(1, dt * 2.6);
      this.pos = clamp(this.pos + this.vel * dt, 0, END);
    }
    if (this.pos >= N - 0.4 && !this.held) this.zoom = Math.min(1, this.zoom + dt / 1.15);
    if (this.zoom >= 1) this.done = true;
    return this.zoom;
  }

  draw(c: CanvasRenderingContext2D) {
    const { w, h, pw, ph, palette } = this;
    const z = ease(this.zoom);
    const open = clamp(this.pos / 3);
    const enter = ease(clamp(this.t / 0.7));

    // Desk
    c.fillStyle = palette.sky[0];
    c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,.28)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // Book rectangle, growing to fill the window
    const k = 1 + (w / pw - 1) * z;
    const left0 = (w - pw) / 2 + pw * 0.1 * open + (1 - enter) * w * 0.04;
    const top0 = (h - ph) / 2 - h * 0.015;
    const left = left0 * (1 - z);
    const top = top0 * (1 - z);
    c.save();
    c.translate(left, top);
    c.scale(k, k);
    c.rotate((-0.022 + (1 - enter) * 0.05) * (1 - z));

    // Pages still to come, as a thick edge
    const remain = clamp(1 - this.pos / N);
    const thick = Math.round(2 + remain * 13);
    c.fillStyle = `rgba(20,46,42,${0.2 * (1 - z)})`;
    c.beginPath();
    c.roundRect(5, 9, pw + thick * 0.7, ph + thick * 0.9, 5);
    c.fill();
    for (let i = thick; i > 0; i--) {
      c.fillStyle = i % 2 ? '#DCE2DB' : '#F6F8F4';
      c.fillRect(0, 0, pw + i * 0.62 * (1 - z), ph + i * 0.7 * (1 - z));
    }

    // Lowest visible page lies flat; the ones above it are mid-turn.
    const turning = Math.min(N, Math.floor(this.pos) + 1);
    c.drawImage(this.page(turning - 1), 0, 0, pw, ph);
    const flatIndex = turning; // sheet index: 0 cover, i page i-1
    const firstUp = Math.max(0, Math.ceil(this.pos - AIR));

    // Shade on the flat page from the sheet leaving it
    const lift = clamp((this.pos - (flatIndex - 1)) / AIR);
    if (this.pos < N) {
      const s = c.createLinearGradient(0, 0, pw * (0.45 + lift), 0);
      s.addColorStop(0, 'rgba(16,38,34,.34)');
      s.addColorStop(1, 'rgba(16,38,34,0)');
      c.fillStyle = s;
      c.fillRect(0, 0, pw, ph);
    }

    // Left of the binding, later sheets land on top. Right of it, earlier sheets are on top.
    const up: { i: number; q: number }[] = [];
    for (let i = firstUp; i < flatIndex; i++) {
      const q = clamp((this.pos - i) / AIR);
      if (q < 1) up.push({ i, q });
    }
    const order = [...up.filter((s) => s.q > 0.5), ...up.filter((s) => s.q <= 0.5).reverse()];
    for (const { i, q } of order) this.sheetInAir(c, i === 0 ? this.cover! : this.page(i - 1), q, i === 0);
    // Binding
    c.fillStyle = `rgba(16,38,34,${0.16 * (1 - z)})`;
    c.fillRect(0, 0, 3, ph);
    c.restore();
    // Fade the whole picture in together, so the pages never show through the cover.
    if (enter < 1) {
      c.globalAlpha = 1 - enter;
      c.fillStyle = palette.sky[0];
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }

  private sheetInAir(c: CanvasRenderingContext2D, img: HTMLCanvasElement, q: number, stiff: boolean) {
    const { pw, ph } = this;
    if (q <= 0) {
      c.drawImage(img, 0, 0, pw, ph);
      return;
    }
    const theta = Math.PI * ease(q) * 0.97;
    // Paper lags at the free edge while it lifts, then whips over.
    const curl = (stiff ? 0.12 : 0.95) * Math.sin(q * Math.PI) * (q < 0.5 ? 1 : 0.55);
    const f = pw * 2.6;
    const ds = pw / STRIPS;
    const vy = ph * 0.46;
    const fade = q > 0.6 ? 1 - ease((q - 0.6) / 0.36) : 1;
    let x = 0;
    let z = 0;
    let px = 0;
    let ps = 1;
    const sw = img.width / STRIPS;
    c.save();
    c.globalAlpha *= fade;
    for (let i = 0; i < STRIPS; i++) {
      const u = i / STRIPS;
      const a = theta - curl * (u * 1.5 - 0.35);
      x += Math.cos(a) * ds;
      z += Math.sin(a) * ds;
      const s1 = f / (f - z * 0.62);
      const x1 = x * s1;
      const face = x1 >= px;
      const lo = Math.min(px, x1);
      const exact = Math.abs(x1 - px);
      const wide = exact + (fade < 1 ? 0.12 : 0.7);
      const sm = (ps + s1) / 2;
      const y = vy - vy * sm;
      const tall = ph * sm;
      if (face) c.drawImage(img, i * sw, 0, sw, img.height, lo, y, wide, tall);
      else c.drawImage(this.back!, 0, 0, 2, 2, lo, y, wide, tall);
      const slope = Math.abs(Math.sin(a));
      c.fillStyle = `rgba(16,38,34,${(face ? 0.02 + slope * 0.17 : 0.02 + slope * 0.13).toFixed(3)})`;
      c.fillRect(lo, y, exact, tall);
      px = x1;
      ps = s1;
    }
    c.restore();
  }
}
