import type { Mode } from '../lib/types';

export const HEAD: Record<Mode, string> = {
  words: 'Describe a shot. Watch it happen.',
  photo: 'Pick a photo. Set it moving.',
  pair: 'Pick both ends. We’ll fill the middle.',
};
export const HINT: Record<Mode, string> = {
  words: 'What happens in the shot? Say who or what, where, and how it moves.',
  photo: 'What should move? Leave it empty and HappyWan decides.',
  pair: 'How does the first photo become the last one?',
};
export const IDEAS: Record<Mode, string[]> = {
  words: [
    'A chai seller pours tea from high above the glass at a railway platform, early morning, steam drifting through the light',
    'A paper boat rides rainwater down a narrow lane, dodging pebbles, seen from right behind it',
    'An old yellow taxi crosses Howrah Bridge in heavy fog, headlights cutting two soft beams',
    'A cat watches fish kites tug at their strings on a rooftop, wind picking up',
    'A potter’s hands pull a tall vase from spinning clay, close up, side light from a window',
    'Fishing boats leave a small harbour at first light, gulls lifting off as they pass',
  ],
  photo: [
    'A light wind moves through the scene and the clouds drift slowly',
    'The camera moves gently closer while the background slides past',
    'Rain starts to fall and puddles begin to ripple',
    'Evening arrives and the lights come on one by one',
  ],
  pair: [
    'The seasons turn from one to the other in one steady shot',
    'The camera travels smoothly from the first place to the second',
    'The light shifts from morning to evening as shadows sweep across',
  ],
};
export const CAMERAS: [string, string][] = [
  ['', 'Any'],
  ['Locked-off camera, no camera movement', 'Still'],
  ['Slow push in towards the subject', 'Push in'],
  ['Slow pull back revealing the surroundings', 'Pull back'],
  ['Smooth pan from left to right', 'Pan'],
  ['Camera circles slowly around the subject', 'Circle'],
  ['Handheld camera following the subject', 'Follow'],
];
export const WAITING = [
  'Pumping the tyres', 'Sharpening the pencils', 'Drawing the in-betweens', 'Colouring the hills', 'Checking the wind',
  'Turning the page', 'Oiling the chain', 'Chasing the light', 'Ringing the bell', 'Taking the scenic route', 'Counting the frames', 'Tying the scarf',
];
