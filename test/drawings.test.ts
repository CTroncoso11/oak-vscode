import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrawJob, DrawerEvents } from '../src/drawer.ts';
import { Drawings } from '../src/drawings.ts';

const jobOf = (text: string): DrawJob => ({ text, animated: false, theme: 'light', lang: 'en' });

/** A thread that takes 10 ms for each drawing, and notes that show themselves again when they are told. */
function setUp({ breaksWith = '', hangsWith = '' } = {}) {
  const drawn: string[] = [];
  let started = 0;
  let stopped = 0;
  let told = 0;
  const notes = new Map<string, string[]>();
  const show = (note: string): (string | undefined)[] => (notes.get(note) ?? []).map((text, order) => drawings.at(note, order, jobOf(text)));
  const startDrawer = ({ answer, broken }: DrawerEvents) => {
    started++;
    return {
      draw(key: string, { text }: DrawJob) {
        drawn.push(text);
        if (text === hangsWith) return;
        setTimeout(() => (text === breaksWith ? broken('It broke') : answer(key, { svg: text, width: 1, title: '' })), 10);
      },
      dispose: () => void stopped++,
    };
  };
  const drawings: Drawings = new Drawings(startDrawer, {
    htmlOf: (answer) => ('svg' in answer ? answer.svg : answer.message),
    tooLong: () => 'Too long',
    changed: () => (told++, [...notes.keys()].forEach(show)),
  });
  return { drawings, drawn, notes, show, count: () => ({ started, stopped, told }) };
}

describe('the drawings of the notes', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('are made once each, also in a note with more of them than are kept', async () => {
    const { drawn, notes, show, count } = setUp();
    const texts = Array.from({ length: 450 }, (_, n) => `d${n}`);
    notes.set('a', texts);
    show('a');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(drawn).toEqual(texts);
    expect(show('a')).toEqual(texts);
    // 4.5 seconds of work, told a few times each second.
    expect(count().told).toBeLessThan(15);
  });

  it('skip what is already written over, and keep the last one in its place', async () => {
    const { drawn, notes, show } = setUp();
    notes.set('a', ['one']);
    show('a');
    await vi.advanceTimersByTimeAsync(100);
    for (const text of ['two', 'three', 'four', 'five']) {
      notes.set('a', [text]);
      expect(show('a')).toEqual(['one']);
    }
    await vi.advanceTimersByTimeAsync(100);
    expect(drawn).toEqual(['one', 'two', 'five']);
    expect(show('a')).toEqual(['five']);
  });

  it('still make one that another place wants', async () => {
    const { notes, show } = setUp();
    notes.set('a', ['first', 'same', 'same']);
    show('a');
    notes.set('a', ['first', 'other', 'same']);
    show('a');
    await vi.advanceTimersByTimeAsync(100);
    expect(show('a')).toEqual(['first', 'other', 'same']);
  });

  it('do not try again a text that breaks the thread, and go on with the others', async () => {
    const { drawn, notes, show, count } = setUp({ breaksWith: 'bad' });
    notes.set('a', ['bad', 'good']);
    show('a');
    await vi.advanceTimersByTimeAsync(5000);
    expect(show('a')).toEqual(['It broke', 'good']);
    expect(drawn).toEqual(['bad', 'good']);
    expect(count().started).toBe(2);
  });

  it('leave one that does not end', async () => {
    const { notes, show } = setUp({ hangsWith: 'endless' });
    notes.set('a', ['endless', 'good']);
    show('a');
    await vi.advanceTimersByTimeAsync(31_000);
    expect(show('a')).toEqual(['Too long', 'good']);
  });

  it('let the thread go when nobody needs it, and start another one later', async () => {
    const { notes, show, count } = setUp();
    notes.set('a', ['one']);
    show('a');
    await vi.advanceTimersByTimeAsync(59_000);
    expect(count()).toEqual({ started: 1, stopped: 0, told: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(count().stopped).toBe(1);
    notes.set('a', ['two']);
    show('a');
    await vi.advanceTimersByTimeAsync(100);
    expect(show('a')).toEqual(['two']);
    expect(count().started).toBe(2);
  });
});
