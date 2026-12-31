import { parentPort } from 'node:worker_threads';
import * as oak from 'oak-format';
import type { DrawJob } from '../drawer.ts';
import { answerOf } from './answer.ts';

parentPort?.on('message', async ({ key, job }: { key: string; job: DrawJob }) => {
  parentPort?.postMessage({ key, answer: await answerOf(oak, job) });
});
