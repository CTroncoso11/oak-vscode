import * as oak from 'oak-format';
import type { DrawAnswer, DrawJob } from '../drawer.ts';
import { answerOf } from './answer.ts';
import { hear, type FileName } from './files.ts';

export type ToWorker = { type: 'draw'; key: string; job: DrawJob } | { type: 'file'; name: FileName; data?: Uint8Array };
export type FromWorker = { type: 'answer'; key: string; answer: DrawAnswer } | { type: 'file'; name: FileName };

// The page where the extensions of the browser live lets no code come from memory. So the engine works in this same thread, with
// its parts inside, and its layout too.
Reflect.deleteProperty(self, 'Worker');
Object.defineProperty(self, 'Worker', { value: undefined });

self.addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'file') return hear(data.name, data.data);
  const answer: FromWorker = { type: 'answer', key: data.key, answer: await answerOf(oak, data.job) };
  self.postMessage(answer);
});
