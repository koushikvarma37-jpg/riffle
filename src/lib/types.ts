export type Mode = 'words' | 'photo' | 'pair';
export type PaidModel = 'happywan' | 'happywan-prime';
export type ModelId = 'wan22' | PaidModel;
export type Spaces = { image: string; photo: string; backup: string; pair: string };
export type Quality = '480p' | '720p' | '1080p';
export type Shape = '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '21:9';
export type Photo = { url: string; w: number; h: number };
export type Order = {
  mode: Mode; prompt: string; camera: string; model: ModelId; quality: Quality;
  seconds: number; shape: Shape; sound: boolean; first: Photo | null; last: Photo | null;
};
export type Clip = {
  id: string; // ours
  made: number;
  order: Order;
  state: 'queued' | 'making' | 'done' | 'failed';
  job: string;
  ticket: string;
  own: boolean;
  cost: number | null;
  estimate: number;
  problem: string | null;
  detail?: string; // what the server actually said, for tracking down faults
  video: Blob | null;
  poster: string | null;
  seen: boolean;
};
export type Server = {
  guests: boolean; left: number | null; passcode: boolean; guestSeconds: number;
  spaces: Spaces;
  rates: Record<PaidModel, Record<Quality, number>>;
};
export type Keys = { own: string; pass: string; hf: string; hfName?: string; hfUntil?: number };
