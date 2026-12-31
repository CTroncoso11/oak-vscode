export interface Place {
  line: number;
  character: number;
}

/** A text of Oak inside a document. Its lines end in \n, so the offsets of the engine do not depend on the ones of the document. */
export class OakBlock {
  private readonly starts: readonly number[];

  constructor(
    readonly text: string,
    /** The line of the document where the text starts. */
    readonly firstLine: number,
  ) {
    this.starts = [0, ...Array.from(text.matchAll(/\n/g), ({ index }) => index + 1)];
  }

  placeOf(offset: number): Place {
    const at = Math.max(0, Math.min(offset, this.text.length));
    let line = this.starts.length - 1;
    while ((this.starts[line] ?? 0) > at) line--;
    return { line: this.firstLine + line, character: at - (this.starts[line] ?? 0) };
  }

  /** Undefined when the place is outside of the text. */
  offsetOf({ line, character }: Place): number | undefined {
    const start = this.starts[line - this.firstLine];
    return start === undefined ? undefined : Math.min(start + character, this.text.length);
  }
}

/** A diagram may also be written in JSON, which has no help here. */
const isJson = (text: string): boolean => text.trimStart().startsWith('{');

/** Up to three spaces, as Markdown says. A block inside of a quote or of a list has other letters in its lines, so it is left alone. */
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const OAK = /^\s*oak(?:\s[^`]*)?$/;

export const isOakFence = (info: string): boolean => OAK.test(info);

interface Fence {
  mark: string;
  isOak: boolean;
  firstLine: number;
}

/** The `oak` blocks that are closed: while its end is not written, a block would take the rest of the file. */
export function markdownBlocks(markdown: string): OakBlock[] {
  if (!markdown.includes('oak')) return [];
  const lines = markdown.split(/\r?\n/);
  const blocks: OakBlock[] = [];
  let open: Fence | undefined;
  for (const [n, line] of lines.entries()) {
    const [, mark = '', info = ''] = FENCE.exec(line) ?? [];
    if (!open) {
      if (mark && !(mark.startsWith('`') && info.includes('`'))) open = { mark, isOak: isOakFence(info), firstLine: n + 1 };
    } else if (mark.startsWith(open.mark) && info.trim() === '') {
      const text = lines.slice(open.firstLine, n).join('\n');
      if (open.isOak && !isJson(text)) blocks.push(new OakBlock(text, open.firstLine));
      open = undefined;
    }
  }
  return blocks;
}

export function blocksIn(languageId: string, text: string): OakBlock[] {
  if (languageId === 'markdown') return markdownBlocks(text);
  return languageId === 'oak' && !isJson(text) ? [new OakBlock(text.replaceAll('\r\n', '\n'), 0)] : [];
}
