import { analyze } from 'oak-format/engine/analysis/analyze.js';
import { parseOak, toOak } from 'oak-format/engine/dsl/index.js';
import type { PageName } from './protocol.ts';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The pages of a diagram; none when it has only one. */
function pagesOf(data: unknown): PageName[] {
  if (!isObject(data) || !Array.isArray(data.pages)) return [];
  return data.pages.filter(isObject).flatMap(({ id, name }) => (typeof id === 'string' ? [{ id, name: typeof name === 'string' ? name : id }] : []));
}

export interface Shown {
  /** Undefined when nothing of the text can be drawn. */
  text?: string;
  pages: PageName[];
  errors: number;
}

/** What the preview draws of a text that somebody is writing: all of it, or the part without errors. */
export function shownOf(text: string): Shown {
  // A diagram in JSON goes as it is: the viewer reads it and says what is wrong.
  if (text.trimStart().startsWith('{')) return { text, pages: [], errors: 0 };
  const { problems, drawable } = analyze(text, 'oak');
  const errors = problems.filter(({ isNotice }) => !isNotice).length;
  if (errors === 0) return { text, pages: pagesOf(parseOak(text).data), errors };
  if (drawable === undefined) return { pages: [], errors };
  return { text: toOak(drawable), pages: pagesOf(drawable), errors };
}
