import {
  DocumentSymbol,
  Location,
  Range,
  SymbolKind,
  WorkspaceEdit,
  type DefinitionProvider,
  type DocumentSymbolProvider,
  type Position,
  type ReferenceProvider,
  type RenameProvider,
  type TextDocument,
} from 'vscode';
import type { OakBlock } from './blocks.ts';
import { blocksOf } from './documents.ts';
import { piecesOf, type Piece, type Pieces, type Span } from './pieces.ts';
import { texts } from './texts.ts';

const KINDS: Record<string, SymbolKind> = {
  pages: SymbolKind.File,
  zones: SymbolKind.Package,
  lanes: SymbolKind.Package,
  namespaces: SymbolKind.Namespace,
  classes: SymbolKind.Class,
  entities: SymbolKind.Struct,
  states: SymbolKind.Enum,
  participants: SymbolKind.Interface,
  tasks: SymbolKind.Event,
  style: SymbolKind.Constant,
  color: SymbolKind.Constant,
  dataset: SymbolKind.Array,
  motion: SymbolKind.Function,
  transition: SymbolKind.Function,
  effect: SymbolKind.Function,
  scenario: SymbolKind.Event,
  packet: SymbolKind.Object,
};

function rangeOf(block: OakBlock, { line, from, to }: Span): Range {
  const start = block.placeAt(line, from);
  return new Range(start.line, start.character, start.line, start.character + to - from);
}

interface Pointed {
  block: OakBlock;
  pieces: Pieces;
  word: Span & { name: string };
}

function pointed(document: TextDocument, position: Position): Pointed | undefined {
  for (const block of blocksOf(document)) {
    const offset = block.offsetOf(position);
    if (offset === undefined) continue;
    const pieces = piecesOf(block);
    const line = position.line - block.firstLine;
    const word = pieces.wordAt(line, position.character - block.placeAt(line, 0).character);
    return word && { block, pieces, word };
  }
  return undefined;
}

/** What the word at the caret names. On a definition, only that one. */
function namedAt({ pieces, word }: Pointed): Piece[] {
  const named = pieces.named(word.name, word.line);
  const own = named.find(({ at }) => at.line === word.line && at.from === word.from);
  return own ? [own] : named;
}

function outlineOf(block: OakBlock): DocumentSymbol[] {
  const pieces = piecesOf(block);
  const roots: DocumentSymbol[] = [];
  const open: { end: number; symbol: DocumentSymbol }[] = [];
  for (const piece of pieces.all) {
    const { at, name, title, kind } = piece;
    const end = pieces.endOf(piece);
    const last = block.placeAt(end, pieces.lengthOf(end));
    const range = new Range(block.placeAt(at.line, 0).line, block.placeAt(at.line, 0).character, last.line, last.character);
    const symbol = new DocumentSymbol(title && title !== name ? title : name, title && title !== name ? name : '', KINDS[kind] ?? SymbolKind.Object, range, rangeOf(block, at));
    while (open.length > 0 && (open.at(-1)?.end ?? 0) < at.line) open.pop();
    (open.at(-1)?.symbol.children ?? roots).push(symbol);
    if (end > at.line) open.push({ end, symbol });
  }
  return roots;
}

export const outline: DocumentSymbolProvider = {
  provideDocumentSymbols: (document) => blocksOf(document).flatMap(outlineOf),
};

export const definitions: DefinitionProvider = {
  provideDefinition(document, position) {
    const found = pointed(document, position);
    return found && namedAt(found).map(({ at }) => new Location(document.uri, rangeOf(found.block, at)));
  },
};

export const references: ReferenceProvider = {
  provideReferences(document, position, { includeDeclaration }) {
    const found = pointed(document, position);
    if (!found) return undefined;
    return namedAt(found).flatMap((piece) =>
      found.pieces
        .usesOf(piece)
        .filter((span) => includeDeclaration || span !== piece.at)
        .map((span) => new Location(document.uri, rangeOf(found.block, span))),
    );
  },
};

export const renames: RenameProvider = {
  prepareRename(document, position) {
    const found = pointed(document, position);
    if (!found || !namedAt(found).some(({ path }) => path)) throw new Error(texts().noRename);
    return { range: rangeOf(found.block, found.word), placeholder: found.word.name };
  },
  provideRenameEdits(document, position, name) {
    const found = pointed(document, position);
    const [piece] = found ? namedAt(found) : [];
    if (!found || !piece) throw new Error(texts().noRename);
    if (name === piece.name) return undefined;
    const spans = found.pieces.renamed(piece, name);
    if (!spans) throw new Error(texts().badName(name));
    const edit = new WorkspaceEdit();
    for (const span of spans) edit.replace(document.uri, rangeOf(found.block, span), name);
    return edit;
  },
};
