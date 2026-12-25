// Is there a person in this photo? Runs entirely on this device; the photo is not sent anywhere.
// Photos of people only go to HappyWan, because Alibaba screens every request for nude and
// sexual edits and the public Wan 2.2 servers make no such promise.
type Human = InstanceType<typeof import('@vladmandic/human').Human>;
const ANIMALS = new Set<string>(['bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe']);
let ready: Promise<Human> | null = null;

async function load() {
  const { Human } = await import('@vladmandic/human');
  const h = new Human({
    backend: 'webgl', modelBasePath: `${location.origin}/detect/`, debug: false, cacheModels: false, async: true, warmup: 'none', cacheSensitivity: 0,
    filter: { enabled: false }, gesture: { enabled: false }, hand: { enabled: false }, segmentation: { enabled: false },
    face: { enabled: true, detector: { modelPath: 'blazeface.json', maxDetected: 5, minConfidence: 0.35, rotation: false }, mesh: { enabled: false }, iris: { enabled: false }, emotion: { enabled: false }, description: { enabled: false }, antispoof: { enabled: false }, liveness: { enabled: false } },
    body: { enabled: true, modelPath: 'movenet-lightning.json', minConfidence: 0.35 },
    object: { enabled: true, modelPath: 'centernet.json', minConfidence: 0.3, maxDetected: 20 },
  });
  await h.load();
  return h;
}

export async function hasPerson(url: string): Promise<boolean> {
  ready ??= load().catch((e) => {
    ready = null;
    throw e;
  });
  const h = await ready;
  const img = new Image();
  img.src = url;
  await img.decode();
  const r = await h.detect(img);
  if (r.error) throw new Error(String(r.error));
  const parts = r.body.map((b) => b.keypoints.filter((k) => k.score > 0.35).length);
  if (new URLSearchParams(location.search).has('debug')) console.log('people', JSON.stringify({ face: r.face.map((f) => f.score), body: r.body.map((b, i) => [b.score, parts[i]]), object: r.object.map((o) => [o.label, o.score]) }));
  if (r.object.some((o) => o.label === 'person') || r.body.some((b, i) => b.score > 0.4 && parts[i] >= 8)) return true;
  // Pets have faces too. A face that sits inside an animal's outline is the animal's.
  const animals = r.object.filter((o) => ANIMALS.has(o.label));
  const faces = r.face.filter((f) => f.score >= 0.5);
  const human = faces.filter((f) => !animals.some((a) => {
    const x = f.boxRaw[0] + f.boxRaw[2] / 2;
    const y = f.boxRaw[1] + f.boxRaw[3] / 2;
    return x > a.boxRaw[0] && x < a.boxRaw[0] + a.boxRaw[2] && y > a.boxRaw[1] && y < a.boxRaw[1] + a.boxRaw[3];
  }));
  return human.length > 0 || faces.length > animals.length;
}
