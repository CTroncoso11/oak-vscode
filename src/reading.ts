import { analyze } from 'oak-format/engine/analysis/analyze.js';
import { tonesOf } from 'oak-format/engine/analysis/tones.js';
import type { Analysis, ToneToken } from 'oak-format/engine/analysis/types.js';

interface Text {
  text: string;
}

/** Does the work once for each text: after each key, several parts of VS Code ask for the same. */
export function once<T>(work: (text: string) => T): (block: Text) => T {
  const known = new WeakMap<Text, { result: T }>();
  return (block) => {
    const last = known.get(block) ?? { result: work(block.text) };
    known.set(block, last);
    return last.result;
  };
}

export const analysisOf: (block: Text) => Analysis = once((text) => analyze(text, 'oak'));

/** The tokens of each line. */
export const tonesIn: (block: Text) => readonly (readonly ToneToken[])[] = once(tonesOf);
