import { parentPort } from 'node:worker_threads';
import { OakError, parse, render, type OakLang, type OakProblem, type OakTheme } from 'oak-format';

export interface MarkdownJob {
  text: string;
  animated: boolean;
  theme: OakTheme;
  lang: OakLang;
}

export type MarkdownAnswer = { svg: string; width: number; title: string } | { problems: readonly OakProblem[]; message: string };

function titleOf(text: string): string {
  const { data } = parse(text);
  return typeof data === 'object' && data !== null && 'title' in data && typeof data.title === 'string' ? data.title : '';
}

async function answerOf({ text, ...options }: MarkdownJob): Promise<MarkdownAnswer> {
  try {
    const { svg, width } = await render(text, { ...options, background: 'transparent' });
    return { svg, width, title: titleOf(text) };
  } catch (error) {
    return { problems: error instanceof OakError ? error.errors : [], message: error instanceof Error ? error.message : String(error) };
  }
}

parentPort?.on('message', async ({ key, job }: { key: string; job: MarkdownJob }) => {
  parentPort?.postMessage({ key, answer: await answerOf(job) });
});
