import MarkdownIt from 'markdown-it';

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
    /** What the document has before each line of the text: the marks of a quote or the indent of a list. */
    private readonly prefixes: readonly string[] = [],
  ) {
    this.starts = [0, ...Array.from(text.matchAll(/\n/g), ({ index }) => index + 1)];
  }

  get lineCount(): number {
    return this.starts.length;
  }

  placeOf(offset: number): Place {
    const at = Math.max(0, Math.min(offset, this.text.length));
    let line = this.starts.length - 1;
    while ((this.starts[line] ?? 0) > at) line--;
    return this.placeAt(line, at - (this.starts[line] ?? 0));
  }

  /** The place in the document of a line and a column of the text, both from 0. */
  placeAt(line: number, column: number): Place {
    return { line: this.firstLine + line, character: (this.prefixes[line]?.length ?? 0) + column };
  }

  /** Undefined when the place is outside of the text. */
  offsetOf({ line, character }: Place): number | undefined {
    const n = line - this.firstLine;
    const start = this.starts[n];
    const column = character - (this.prefixes[n]?.length ?? 0);
    if (start === undefined || column < 0) return undefined;
    return Math.min(start + column, (this.starts[n + 1] ?? this.text.length + 1) - 1);
  }

  /** What to write in the document for a new text at an offset: each new line stays in the quote or in the list. */
  written(insert: string, offset: number): string {
    const prefix = this.prefixes[this.placeOf(offset).line - this.firstLine] ?? '';
    return prefix === '' ? insert : insert.replaceAll('\n', `\n${prefix}`);
  }
}

/** A diagram may also be written in JSON, which has no help here. */
const isJson = (text: string): boolean => text.trimStart().startsWith('{');

const FILE = /^file:\s*(\S.*?)\s*$/;
const PAGE = /^page:\s*(\S+)\s*$/;

export interface FileBlock {
  file: string;
  page?: string;
}

/** A block that shows a file, written as in the Obsidian plugin: `file: maps/shop.oak` and maybe `page: plan`. */
export function fileBlockOf(text: string): FileBlock | undefined {
  const [first = '', second, ...rest] = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const file = FILE.exec(first)?.[1];
  if (file === undefined || rest.length > 0) return undefined;
  if (second === undefined) return { file };
  const page = PAGE.exec(second)?.[1];
  return page === undefined ? undefined : { file, page };
}

export const isOakFence = (info: string): boolean => /^\s*oak(?:\s|$)/.test(info);

/** Only finds the blocks, in the same way as the preview; what is inside of a paragraph is not read. */
const reader = new MarkdownIt({ html: true });
reader.core.ruler.enableOnly(['normalize', 'block']);

/** The `oak` blocks that are closed: while its end is not written, a block would take the rest of the file. */
export function markdownBlocks(markdown: string): OakBlock[] {
  // Most files have none, and to read them after each key would be for nothing.
  if (!/(?:`{3}|~{3})[ \t]*oak(?:\s|$)/.test(markdown)) return [];
  const lines = markdown.split(/\r?\n/);
  return reader.parse(markdown, {}).flatMap(({ type, info, map, content }) => {
    if (type !== 'fence' || !map || !isOakFence(info)) return [];
    const text = content.replace(/\n$/, '');
    const inside = content === '' ? [] : text.split('\n');
    const [open, end] = map;
    const isClosed = end - open === inside.length + 2;
    if (!isClosed || isJson(text) || fileBlockOf(text)) return [];
    const prefixes = inside.map((line, n) => {
      const whole = lines[open + 1 + n] ?? '';
      return whole.endsWith(line) ? whole.slice(0, whole.length - line.length) : undefined;
    });
    // A tab that is half indent and half text has no place in the document.
    return prefixes.every((prefix) => prefix !== undefined) ? [new OakBlock(text, open + 1, prefixes)] : [];
  });
}

export function blocksIn(languageId: string, text: string): OakBlock[] {
  if (languageId === 'markdown') return markdownBlocks(text);
  return languageId === 'oak' && !isJson(text) ? [new OakBlock(text.replaceAll('\r\n', '\n'), 0)] : [];
}
