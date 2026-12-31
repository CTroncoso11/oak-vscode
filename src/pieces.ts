import { analyze } from 'oak-format/engine/analysis/analyze.js';
import { knownNames } from 'oak-format/engine/analysis/names.js';
import { tonesOf } from 'oak-format/engine/analysis/tones.js';
import { parseOak, type OakResult } from 'oak-format/engine/dsl/index.js';
import type { JsonObject } from 'oak-format/engine/model/model.js';
import { once } from './reading.ts';

type Path = (string | number)[];

/** Some letters of a line of the text, all counted from 0. */
export interface Span {
  line: number;
  from: number;
  to: number;
}

/** Something with a name that the text defines. */
export interface Piece {
  name: string;
  title?: string;
  /** The list that it is in (`nodes`, `zones`), or the word that defines it (`style`, `packet`). */
  kind: string;
  /** Where it is in the data. The things that a word defines have none, and cannot get another name. */
  path?: Path;
  at: Span;
}

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Each text inside of the data, with its path. */
function* textsIn(value: unknown, path: Path = []): Generator<{ path: Path; text: string }> {
  if (typeof value === 'string') yield { path, text: value };
  else if (Array.isArray(value)) for (const [n, child] of value.entries()) yield* textsIn(child, [...path, n]);
  else if (isObject(value)) for (const [key, child] of Object.entries(value)) yield* textsIn(child, [...path, key]);
}

function at(data: unknown, path: Path): unknown {
  return path.reduce<unknown>((value, key) => (typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined), data);
}

const DEFINED = /^\s*(style|color|motion|packet|dataset|template|transition|effect|body|scenario|value|icon)\s+\.?([\p{L}\p{N}_][\p{L}\p{N}_.-]*)/u;

const indentOf = (line: string): number => (line.trim() === '' ? Infinity : line.length - line.trimStart().length);

const same = (a: Span, b: Span): boolean => a.line === b.line && a.from === b.from;

/** The names of a text: what defines them and where they are used. */
export class Pieces {
  readonly all: readonly Piece[];
  private readonly lines: readonly string[];
  private readonly read: OakResult;

  constructor(readonly text: string) {
    this.lines = text.split('\n');
    this.read = parseOak(text);
    const defined = this.lines.flatMap((line, n): Piece[] => {
      const [whole, kind = '', name = ''] = DEFINED.exec(line) ?? [];
      return whole === undefined ? [] : [{ name, kind, at: { line: n, from: whole.length - name.length, to: whole.length } }];
    });
    const inData = [...textsIn(this.read.data)].flatMap(({ path, text: name }): Piece[] => {
      const span = path.at(-1) === 'id' ? this.spanOf(path, name) : undefined;
      if (!span) return [];
      const owner = path.slice(0, -1);
      const element = at(this.read.data, owner);
      const title = isObject(element) ? [element.label, element.title, element.name].find((text) => typeof text === 'string') : undefined;
      return [{ name, kind: String(owner.findLast((key) => typeof key === 'string') ?? ''), path: owner, at: span, ...(typeof title === 'string' ? { title } : {}) }];
    });
    this.all = [...inData, ...defined.filter((piece) => !inData.some((other) => same(piece.at, other.at)))].sort((a, b) => a.at.line - b.at.line || a.at.from - b.at.from);
  }

  /** The last line that is inside of a piece: those after it with more indent. */
  endOf({ at: { line } }: Piece): number {
    const indent = indentOf(this.lines[line] ?? '');
    let end = line;
    for (let n = line + 1; n < this.lines.length && indentOf(this.lines[n] ?? '') > indent; n++) if (this.lines[n]?.trim()) end = n;
    return end;
  }

  lengthOf(line: number): number {
    return this.lines[line]?.length ?? 0;
  }

  /** The word at a place of the text. */
  wordAt(line: number, column: number): (Span & { name: string }) | undefined {
    const text = this.lines[line] ?? '';
    for (const { from, to, tone } of tonesOf(this.text)[line] ?? []) {
      if (column < from || column > to || !['id', 'value', 'key'].includes(tone)) continue;
      const dot = text[from] === '.' ? 1 : 0;
      const end = tone === 'id' ? this.endOfBox(text, from, to) : to;
      return column > end ? undefined : { name: text.slice(from + dot, end), line, from: from + dot, to: end };
    }
    return undefined;
  }

  /** What a name in a line may be: the pieces of its page, and what the whole file shares. */
  named(name: string, line: number): Piece[] {
    const page = this.pageAt(line);
    return this.all.filter((piece) => piece.name === name && [undefined, page].includes(this.pageAt(piece.at.line)));
  }

  /** The piece of a drawing: by its path when the drawing says it, else by its name in the page. */
  drawn({ id, path, page }: { id?: string; path?: string; page?: string }): Span | undefined {
    if (path !== undefined) {
      const keys: Path = path.split('.').map((key) => (/^\d+$/.test(key) ? Number(key) : key));
      const pages = at(this.read.data, ['pages']);
      const before: Path = Array.isArray(pages) ? ['pages', Math.max(0, pages.findIndex((one) => isObject(one) && one.id === page)), 'diagram'] : [];
      const place = this.read.locate([...before, ...keys]);
      if (place) return { line: place.line - 1, from: place.col - 1, to: place.endCol - 1 };
    }
    const start = page === undefined ? undefined : this.all.find(({ kind, name }) => kind === 'pages' && name === page);
    return id === undefined ? undefined : this.all.find((piece) => piece.name === id && piece.path && (!start || (piece.at.line > start.at.line && this.pageAt(piece.at.line) === start)))?.at;
  }

  /** Every place that names a piece, with the one that defines it. */
  usesOf(piece: Piece): Span[] {
    const page = this.pageAt(piece.at.line);
    const isHere = ({ line }: Span): boolean => page === undefined || this.pageAt(line) === page;
    const others = [
      ...this.all.filter(({ at: span }) => !same(span, piece.at)).map(({ at: span }) => span),
      // The column of a table can have the name of another thing.
      ...[...textsIn(this.read.data)].flatMap(({ path, text }) => (path.at(-1) === 'name' && text === piece.name ? (this.spanOf(path, text) ?? []) : [])),
    ];
    const words = tonesOf(this.text).flatMap((tokens, line) =>
      tokens.flatMap(({ from, to, tone }): Span[] => {
        const text = this.lines[line] ?? '';
        const end = tone === 'id' ? this.endOfBox(text, from, to) : to;
        return tone === 'id' && text.slice(from, end) === piece.name ? [{ line, from, to: end }] : [];
      }),
    );
    const fields = [...textsIn(this.read.data)].flatMap(({ path, text }) => (text === piece.name && this.names(path, text) ? (this.spanOf(path, text) ?? []) : []));
    const found = [piece.at, ...words, ...fields].filter((span) => isHere(span) && !others.some((other) => same(other, span)));
    return found.filter((span, n) => found.findIndex((other) => same(other, span)) === n).sort((a, b) => a.line - b.line || a.from - b.from);
  }

  /** The places to write a new name in; undefined when the text would not say the same with it. */
  renamed(piece: Piece, name: string): Span[] | undefined {
    if (!piece.path || this.named(piece.name, piece.at.line).length > 1 || this.named(name, piece.at.line).length > 0) return undefined;
    const uses = this.usesOf(piece);
    const lines = [...this.lines];
    for (const { line, from, to } of uses.toReversed()) lines[line] = `${lines[line]?.slice(0, from)}${name}${lines[line]?.slice(to)}`;
    const text = lines.join('\n');
    const isSame = sameBut(this.read.data, parseOak(text).data, piece.name, name) && analyze(text, 'oak').problems.length === analyze(this.text, 'oak').problems.length;
    return isSame ? uses : undefined;
  }

  /** Where the name of a box ends in `orders.sql`, which names one of its ports. A name may also have a dot of its own. */
  private endOfBox(text: string, from: number, to: number): number {
    const word = text.slice(from, to);
    const dot = word.lastIndexOf('.');
    const isNamed = (name: string): boolean => this.all.some((piece) => piece.name === name);
    return dot > 0 && !isNamed(word) && isNamed(word.slice(0, dot)) ? from + dot : to;
  }

  private pageAt(line: number): Piece | undefined {
    return this.all?.findLast((piece) => piece.kind === 'pages' && piece.at.line < line && line <= this.endOf(piece));
  }

  /** Whether a field names a piece. */
  private names(path: Path, name: string): boolean {
    const isInPage = path[0] === 'pages' && path[2] === 'diagram';
    const diagram = isInPage ? at(this.read.data, path.slice(0, 3)) : this.read.data;
    if (!isObject(diagram)) return false;
    const format = isObject(this.read.data) ? this.read.data.format : undefined;
    return knownNames(diagram, isInPage ? path.slice(3) : path, format)?.includes(name) ?? false;
  }

  /** Undefined when the text there is not the name itself, for example the title that a name gives. */
  private spanOf(path: Path, name: string): Span | undefined {
    const place = this.read.locate(path);
    if (!place) return undefined;
    const span = { line: place.line - 1, from: place.col - 1, to: place.endCol - 1 };
    return this.lines[span.line]?.slice(span.from, span.to) === name ? span : undefined;
  }
}

/** Whether two data are equal, with the new name in the places of the old one. */
function sameBut(before: unknown, after: unknown, name: string, next: string): boolean {
  if (typeof before === 'string') {
    // The end of a connection may also say a port: `orders.sql`.
    return before === after || (before === name && after === next) || (before.startsWith(`${name}.`) && after === next + before.slice(name.length));
  }
  if (typeof before !== 'object' || before === null || typeof after !== 'object' || after === null) return before === after;
  const old = Object.entries(before);
  const now = Object.entries(after);
  return old.length === now.length && old.every(([key, value], n) => {
    const [newKey, newValue] = now[n] ?? [];
    return (newKey === key || (key === name && newKey === next)) && sameBut(value, newValue, name, next);
  });
}

/** The pieces of a block, read once. */
export const piecesOf: (block: { text: string }) => Pieces = once((text) => new Pieces(text));
