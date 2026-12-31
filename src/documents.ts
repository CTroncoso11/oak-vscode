import { Position, Range, type DocumentSelector, type TextDocument } from 'vscode';
import { blocksIn, type OakBlock } from './blocks.ts';

export const FILES: DocumentSelector = [{ language: 'oak' }];
export const FILES_AND_BLOCKS: DocumentSelector = [{ language: 'oak' }, { language: 'markdown' }];

const known = new WeakMap<TextDocument, { version: number; blocks: OakBlock[] }>();

/** Several parts ask for the blocks of the same version of a document. */
export function blocksOf(document: TextDocument): OakBlock[] {
  const last = known.get(document);
  if (last?.version === document.version) return last.blocks;
  const blocks = blocksIn(document.languageId, document.getText());
  known.set(document, { version: document.version, blocks });
  return blocks;
}

export function positionIn(block: OakBlock, offset: number): Position {
  const { line, character } = block.placeOf(offset);
  return new Position(line, character);
}

export const rangeIn = (block: OakBlock, from: number, to: number): Range => new Range(positionIn(block, from), positionIn(block, to));
