import { describe, expect, it } from 'vitest';
import { OakBlock, blocksIn, fileBlockOf, isOakFence, markdownBlocks } from '../src/blocks.ts';

const FENCE = '```';

describe('markdownBlocks', () => {
  it('finds the oak blocks with the line where their text starts', () => {
    const blocks = markdownBlocks(['# Title', `${FENCE}oak animated`, 'flow right', 'a -> b', FENCE, `${FENCE}js`, 'oak', FENCE].join('\n'));
    expect(blocks.map(({ text, firstLine }) => ({ text, firstLine }))).toEqual([{ text: 'flow right\na -> b', firstLine: 2 }]);
  });

  it('leaves alone a block that is not closed, one inside of another and one in JSON', () => {
    expect(markdownBlocks(`${FENCE}oak\nflow right`)).toEqual([]);
    expect(markdownBlocks(`${FENCE}${FENCE}md\n${FENCE}oak\nflow right\n${FENCE}\n${FENCE}${FENCE}`)).toEqual([]);
    expect(markdownBlocks(`${FENCE}oak\n{"type":"flow"}\n${FENCE}`)).toEqual([]);
  });

  it.each([
    ['a quote', '> ', '> '],
    ['a list', '- ', '  '],
    ['a list in a quote', '> 1. ', '>    '],
  ])('finds the place of a block in %s', (_name, first, rest) => {
    const lines = [`${first}${FENCE}oak`, `${rest}flow right`, `${rest}a -> b`, `${rest}${FENCE}`];
    const [block] = markdownBlocks(lines.join('\n'));
    expect(block?.text).toBe('flow right\na -> b');
    const offset = 'flow right\na -> '.length;
    expect(block?.placeOf(offset)).toEqual({ line: 2, character: rest.length + 5 });
    expect(block?.offsetOf({ line: 2, character: rest.length + 5 })).toBe(offset);
    expect(block?.offsetOf({ line: 2, character: 0 })).toBeUndefined();
    expect(block?.written('x\ny', offset)).toBe(`x\n${rest}y`);
  });

  it('leaves alone a block that shows a file', () => {
    expect(markdownBlocks(`${FENCE}oak\nfile: maps/shop.oak\n${FENCE}`)).toEqual([]);
  });

  it('reads files with the line ends of Windows', () => {
    const [block] = markdownBlocks(`${FENCE}oak\r\nflow right\r\na -> b\r\n${FENCE}\r\n`);
    expect(block?.text).toBe('flow right\na -> b');
  });
});

describe('fileBlockOf', () => {
  it('reads the file and the page', () => {
    expect(fileBlockOf('file: maps/my shop.oak\n')).toEqual({ file: 'maps/my shop.oak' });
    expect(fileBlockOf('file: shop.oak\npage: plan')).toEqual({ file: 'shop.oak', page: 'plan' });
  });

  it.each(['flow right\na -> b', 'file:', 'file: a.oak\nb "B"', 'file: a.oak\npage: x\ny'])('leaves alone %j', (text) => expect(fileBlockOf(text)).toBeUndefined());
});

describe('isOakFence', () => {
  it.each(['oak', ' oak', 'oak animated'])('takes "%s"', (info) => expect(isOakFence(info)).toBe(true));
  it.each(['', 'oaks', 'js oak', 'oak-tree'])('refuses "%s"', (info) => expect(isOakFence(info)).toBe(false));
});

describe('OakBlock', () => {
  const block = new OakBlock('ab\n\ncde', 10);

  it('goes from an offset to its place and back', () => {
    for (let offset = 0; offset <= block.text.length; offset++) expect(block.offsetOf(block.placeOf(offset))).toBe(offset);
    expect(block.placeOf(4)).toEqual({ line: 12, character: 0 });
  });

  it('has no offset for a place outside of it', () => {
    expect(block.offsetOf({ line: 9, character: 0 })).toBeUndefined();
    expect(block.offsetOf({ line: 13, character: 0 })).toBeUndefined();
  });

  it('gives a file with the line ends of Windows the same lines', () => {
    expect(blocksIn('oak', 'flow right\r\na -> b')[0]?.placeOf(11)).toEqual({ line: 1, character: 0 });
  });
});
