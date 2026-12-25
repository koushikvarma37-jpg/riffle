// The only two models this app is allowed to call.
// USD per second of finished video, from OpenRouter's model list on 24 December 2026.
// Used to show a price and to reserve budget. The real cost comes back with each finished
// clip and replaces the estimate. Check https://openrouter.ai/api/v1/videos/models if it changes.
export const MODELS = {
  happywan: {
    slug: 'alibaba/happywan',
    rate: { '480p': 0.05, '720p': 0.1, '1080p': 0.2 },
  },
  'happywan-prime': {
    slug: 'alibaba/happywan-prime',
    rate: { '480p': 0.068, '720p': 0.14, '1080p': 0.28 },
  },
};
export const RESOLUTIONS = ['480p', '720p', '1080p'];
export const SHAPES = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
export const MIN_SECONDS = 2;
export const MAX_SECONDS = 45;

export function estimate(model, resolution, seconds) {
  const cost = MODELS[model].rate[resolution] * seconds;
  return Math.round(cost * 1000) / 1000;
}
