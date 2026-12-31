import { describe, expect, it } from 'vitest';
import { shownOf } from '../src/shown.ts';

describe('shownOf', () => {
  it('gives a right text as it is', () => {
    const text = 'flow right format 4\na "A"\nb "B"\na -> b\n';
    expect(shownOf({ text })).toEqual({ text, pages: [], errors: 0 });
  });

  it('gives the part without errors of a text that is half written', () => {
    const { text, errors } = shownOf({ text: 'flow right format 4\na "A"\nb "B"\na -> b\na -> nowhere\n' });
    expect(errors).toBe(1);
    expect(text).toContain('a -> b');
    expect(text).not.toContain('nowhere');
  });

  it('gives no text when nothing can be drawn', () => {
    expect(shownOf({ text: 'what is this' }).text).toBeUndefined();
  });

  it('names the pages', () => {
    const { pages } = shownOf({ text: 'pages "Shop"\npage one "First"\n  flow right\n  a "A"\npage two "Second"\n  flow right\n  b "B"\n' });
    expect(pages).toEqual([
      { id: 'one', name: 'First' },
      { id: 'two', name: 'Second' },
    ]);
  });
});
