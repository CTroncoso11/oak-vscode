import { tonesOf } from 'oak-format/engine/analysis/tones.js';
import type { Tone } from 'oak-format/engine/analysis/types.js';
import {
  Color,
  ColorInformation,
  ColorPresentation,
  Range,
  SemanticTokensBuilder,
  SemanticTokensLegend,
  type DocumentColorProvider,
  type DocumentSemanticTokensProvider,
  type SemanticTokens,
  type TextDocument,
} from 'vscode';
import type { OakBlock } from './blocks.ts';
import { blocksOf } from './documents.ts';

/** The nearest names of VS Code, which every theme colours. */
const TYPES: Partial<Record<Tone, string>> = {
  keyword: 'keyword',
  id: 'variable',
  string: 'string',
  key: 'property',
  value: 'enumMember',
  number: 'number',
  arrow: 'operator',
  label: 'string',
  comment: 'comment',
  raw: 'string',
};

function rangeAt(block: OakBlock, line: number, from: number, to: number): Range {
  const start = block.placeAt(line, from);
  return new Range(start.line, start.character, start.line, start.character + to - from);
}

export const legend = new SemanticTokensLegend([...new Set(Object.values(TYPES))]);

export const semanticTokens: DocumentSemanticTokensProvider = {
  provideDocumentSemanticTokens(document: TextDocument): SemanticTokens {
    const builder = new SemanticTokensBuilder(legend);
    for (const block of blocksOf(document)) {
      for (const [n, tokens] of tonesOf(block.text).entries()) {
        for (const { from, to, tone } of tokens) {
          const type = TYPES[tone];
          if (type && from < to) builder.push(rangeAt(block, n, from, to), type);
        }
      }
    }
    return builder.build();
  },
};

function colorOf(hex: string): Color {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  return new Color(red, green, blue, 1);
}

const twoDigits = (part: number): string =>
  Math.round(part * 255)
    .toString(16)
    .padStart(2, '0');

export const colorPicker: DocumentColorProvider = {
  provideDocumentColors(document: TextDocument): ColorInformation[] {
    return blocksOf(document).flatMap((block) =>
      tonesOf(block.text).flatMap((tokens, n) =>
        tokens.flatMap(({ from, to, color }) => (color ? [new ColorInformation(rangeAt(block, n, from, to), colorOf(color))] : [])),
      ),
    );
  },
  provideColorPresentations({ red, green, blue }: Color): ColorPresentation[] {
    return [new ColorPresentation(`"#${[red, green, blue].map(twoDigits).join('')}"`)];
  },
};
