import type * as Oak from 'oak-format';
import type { DrawAnswer, DrawJob } from '../drawer.ts';

type Engine = Pick<typeof Oak, 'OakError' | 'parse' | 'render'>;

function titleOf({ parse }: Engine, text: string): string {
  const { data } = parse(text);
  return typeof data === 'object' && data !== null && 'title' in data && typeof data.title === 'string' ? data.title : '';
}

export async function answerOf(engine: Engine, { text, ...options }: DrawJob): Promise<DrawAnswer> {
  try {
    const { svg, width } = await engine.render(text, { ...options, background: 'transparent' });
    return { svg, width, title: titleOf(engine, text) };
  } catch (error) {
    return { problems: error instanceof engine.OakError ? error.errors : [], message: error instanceof Error ? error.message : String(error) };
  }
}
