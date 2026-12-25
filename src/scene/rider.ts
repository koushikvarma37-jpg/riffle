// A cyclist drawn with code. Origin is the point on the ground midway between the wheels,
// up is negative y, and the whole figure is about 118 units tall.
export type Pose = {
  spin: number; // wheel angle in radians
  crank: number; // pedal angle in radians
  speed: number; // 0 standing, 1 cruising
  park: number; // 1 foot on the ground, 0 riding
  t: number; // seconds, for scarf and drawing wobble
};
export type Parts = { wheelA: number; wheelB: number; frame: number; person: number; paint: number };
export type Ink = { line: string; coat: string; leg: string; legFar: string; skin: string; cap: string; scarf: string; tyre: string };

export const WHOLE: Parts = { wheelA: 1, wheelB: 1, frame: 1, person: 1, paint: 1 };

const R = 23;
const REAR = { x: -31, y: -R };
const FRONT = { x: 34, y: -R };
const HUB = { x: -3, y: -R };
type P = { x: number; y: number };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// Small redraw wobble, stepped at 8 drawings a second like pencil animation.
function wob(seed: number, t: number) {
  const f = Math.floor(t * 8);
  const n = Math.sin(seed * 127.1 + f * 311.7) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 1.1;
}

// Middle joint of a two-bone limb.
function joint(a: P, b: P, l1: number, l2: number, bend: number): P {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 0.01;
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - k * k)) * bend;
  const ux = dx / d;
  const uy = dy / d;
  return { x: a.x + ux * k - uy * h, y: a.y + uy * k + ux * h };
}

export function drawRider(c: CanvasRenderingContext2D, pose: Pose, ink: Ink, parts: Parts = WHOLE, weight = 1) {
  const { t, spin, crank, speed, park } = pose;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const stroke = (pts: P[], w: number, color: string, seed: number, reveal = 1) => {
    if (reveal < 0.06) return;
    c.strokeStyle = color;
    c.lineWidth = w;
    if (reveal < 1) {
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      c.setLineDash([len * reveal, len * 2]);
    }
    c.beginPath();
    pts.forEach((p, i) => {
      const x = p.x + wob(seed + i * 3.1, t) * 0.7;
      const y = p.y + wob(seed + i * 5.7, t) * 0.7;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
    if (reveal < 1) c.setLineDash([]);
  };

  const wheel = (at: P, seed: number, show: number) => {
    if (show <= 0) return;
    c.save();
    c.translate(at.x, at.y);
    c.strokeStyle = ink.tyre;
    c.lineWidth = 3.4 * weight;
    c.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2 * show - Math.PI / 2;
      const r = R - 1.7 + wob(seed + i * 1.7, t) * 0.35;
      i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.stroke();
    if (show > 0.6) {
      c.globalAlpha *= clamp((show - 0.6) / 0.4);
      c.rotate(spin);
      c.lineWidth = 1.1 * weight;
      c.strokeStyle = ink.line;
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        c.moveTo(Math.cos(a) * 2.5, Math.sin(a) * 2.5);
        c.lineTo(Math.cos(a) * (R - 3.5), Math.sin(a) * (R - 3.5));
      }
      c.stroke();
    }
    c.restore();
  };

  const saddle = { x: -13, y: -59 };
  const headLow = { x: 24, y: -46 };
  const headTop = { x: 21, y: -57 };
  const grip = { x: 25, y: -67 };
  const pedal = (a: number): P => ({ x: HUB.x + Math.cos(a) * 9.5, y: HUB.y + Math.sin(a) * 9.5 });
  const pNear = pedal(crank);
  const pFar = pedal(crank + Math.PI);

  const bob = Math.sin(crank * 2) * 0.9 * speed;
  const hip = { x: mix(-12, 0, park), y: mix(-65, -54, park) + bob * 0.5 };
  const shoulder = { x: mix(9, 6, park), y: mix(-95, -90, park) + bob };
  const head = { x: mix(17, 10, park), y: mix(-110, -108, park) + bob * 1.2 };
  const footNear = { x: mix(pNear.x, 3, park), y: mix(pNear.y - 2, -3, park) };
  const footFar = { x: pFar.x, y: pFar.y - 2 };
  const seen = clamp(parts.person);
  const paint = clamp(parts.paint);

  const leg = (foot: P, color: string, seed: number) => {
    const knee = joint(hip, foot, 27, 27, -1);
    stroke([hip, knee, foot], (7.4 * paint + 2.2 * (1 - paint)) * weight, color, seed);
    stroke([foot, { x: foot.x + 7, y: foot.y + 1 }], 5 * weight * mix(0.5, 1, paint), ink.line, seed + 9);
  };

  if (seen > 0) {
    c.save();
    c.globalAlpha *= seen;
    leg(footFar, ink.legFar, 40);
    c.restore();
  }
  stroke([HUB, pFar], 2.6 * weight, ink.line, 11, parts.frame);

  wheel(REAR, 1, parts.wheelA);
  wheel(FRONT, 2, parts.wheelB);

  const f = parts.frame;
  stroke([REAR, HUB, headLow], 3 * weight, ink.line, 20, f);
  stroke([REAR, { x: -11, y: -50 }, headTop], 3 * weight, ink.line, 23, f);
  stroke([HUB, saddle], 3 * weight, ink.line, 26, f);
  stroke([FRONT, headLow, headTop, grip], 3 * weight, ink.line, 29, f);
  stroke([{ x: -20, y: -60 }, { x: -7, y: -60 }], 5 * weight, ink.line, 33, f);
  stroke([grip, { x: 31, y: -66 }, { x: 33, y: -61 }], 3 * weight, ink.line, 36, f);
  stroke([HUB, pNear], 2.6 * weight, ink.line, 38, f);

  if (seen <= 0) return;
  c.save();
  c.globalAlpha *= seen;

  // Scarf: hangs when still, streams behind when moving.
  const neck = { x: mix(shoulder.x, head.x, 0.45), y: shoulder.y - 5 };
  const tail: P[] = [neck];
  for (let i = 1; i <= 7; i++) {
    const lift = clamp(speed * 1.25);
    const wave = Math.sin(t * (5 + speed * 7) - i * 0.95) * (0.1 + i * 0.045) * (0.35 + lift);
    const a = mix(Math.PI * 0.56, Math.PI * 1.03, lift) + wave;
    const prev = tail[i - 1];
    tail.push({ x: prev.x + Math.cos(a) * 5.6, y: prev.y + Math.sin(a) * 5.6 });
  }
  c.strokeStyle = ink.scarf;
  c.lineWidth = 5.6 * weight * mix(0.4, 1, paint);
  c.beginPath();
  c.moveTo(tail[0].x, tail[0].y);
  for (let i = 1; i < tail.length - 1; i++)
    c.quadraticCurveTo(tail[i].x, tail[i].y, (tail[i].x + tail[i + 1].x) / 2, (tail[i].y + tail[i + 1].y) / 2);
  c.stroke();

  leg(footNear, ink.leg, 50);

  // Coat: one tapered shape reads as a person better than a thick line.
  c.beginPath();
  c.moveTo(hip.x - 8.5, hip.y + 3);
  c.quadraticCurveTo(hip.x - 9, hip.y - 17, shoulder.x - 8, shoulder.y - 1);
  c.quadraticCurveTo(shoulder.x, shoulder.y - 8, shoulder.x + 6, shoulder.y);
  c.quadraticCurveTo(shoulder.x + 4, hip.y - 12, hip.x + 8, hip.y + 4);
  c.closePath();
  if (paint > 0) {
    c.save();
    c.globalAlpha *= paint;
    c.fillStyle = ink.coat;
    c.fill();
    c.restore();
  }
  if (paint < 1) {
    c.strokeStyle = ink.line;
    c.lineWidth = 2.2 * weight * (1 - paint * 0.9);
    c.stroke();
  }

  const elbow = joint({ x: shoulder.x + 1, y: shoulder.y + 3 }, grip, 18, 18, 1);
  stroke([{ x: shoulder.x + 1, y: shoulder.y + 3 }, elbow, grip], (6.4 * paint + 2.2 * (1 - paint)) * weight, paint > 0.5 ? ink.coat : ink.line, 60);
  c.fillStyle = ink.skin;
  c.beginPath();
  c.arc(grip.x, grip.y, 3, 0, 7);
  if (paint > 0) c.fill();

  c.beginPath();
  c.arc(head.x, head.y, 9, 0, Math.PI * 2);
  if (paint > 0) {
    c.save();
    c.globalAlpha *= paint;
    c.fill();
    c.restore();
  }
  if (paint < 1) {
    c.strokeStyle = ink.line;
    c.lineWidth = 2.2 * weight * (1 - paint * 0.9);
    c.stroke();
  }
  // Cap with a short peak
  c.fillStyle = ink.cap;
  c.beginPath();
  c.arc(head.x - 0.5, head.y - 2, 9.8, Math.PI * 0.98, Math.PI * 1.98);
  c.closePath();
  if (paint > 0.2) c.fill();
  stroke([{ x: head.x + 5, y: head.y - 3.4 }, { x: head.x + 15, y: head.y - 2 }], 2.8 * weight, ink.cap, 70);
  // Scarf wrap over the neck
  c.strokeStyle = ink.scarf;
  c.lineWidth = 5.6 * weight * mix(0.5, 1, paint);
  c.beginPath();
  c.moveTo(neck.x - 5, neck.y + 0.5);
  c.lineTo(neck.x + 5, neck.y - 1);
  c.stroke();
  c.restore();
}
