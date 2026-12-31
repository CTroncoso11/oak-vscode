import type { DrawAnswer, DrawJob, Drawer, StartDrawer } from './drawer.ts';

const MOST_KEPT = 200;
const TELL_WAIT_MS = 50;
/** While there is more to draw, the notes show themselves again only this often. */
const TELL_EVERY_MS = 400;
const DRAW_LIMIT_MS = 30_000;
const REST_AFTER_MS = 60_000;

interface Place {
  key: string;
  /** What it showed last, to keep it while a new one is drawn. */
  html?: string;
}

interface Events {
  htmlOf(answer: DrawAnswer): string;
  tooLong(): string;
  /** There is something new to show. */
  changed(): void;
}

/**
 * The drawings of the notes. They are made one at a time, so what a person has already written over is never drawn, and the thread
 * that makes them goes when nobody needs it.
 */
export class Drawings {
  private readonly done = new Map<string, string>();
  private readonly waiting = new Map<string, { job: DrawJob; isNamed: boolean }>();
  private readonly notes = new Map<string, Map<number, Place>>();
  private current: { key: string; isNamed: boolean; limit: ReturnType<typeof setTimeout> } | undefined;
  private drawer: Drawer | undefined;
  private rest: ReturnType<typeof setTimeout> | undefined;
  private telling: ReturnType<typeof setTimeout> | undefined;
  private toldAt = 0;

  constructor(
    private readonly startDrawer: StartDrawer,
    private readonly events: Events,
  ) {}

  /** The drawing for a place of a note. While it is made, the one that was there; undefined when there was none. */
  at(note: string | undefined, order: number, job: DrawJob): string | undefined {
    const key = JSON.stringify(job);
    const places = this.notes.get(note ?? '') ?? new Map<number, Place>();
    this.notes.set(note ?? '', places);
    const place: Place = { ...places.get(order), key };
    places.set(order, place);
    const html = this.done.get(key);
    if (html !== undefined) {
      place.html = html;
      // The last ones that were seen are the last ones to go.
      this.done.delete(key);
      this.done.set(key, html);
      return html;
    }
    if (this.current?.key !== key && !this.waiting.has(key)) {
      this.waiting.set(key, { job, isNamed: note !== undefined });
      this.next();
    }
    // Without a note, the place may be the one of another text.
    return note === undefined ? undefined : place.html;
  }

  /** What a place showed last. */
  last(note: string | undefined, order: number): string | undefined {
    return note === undefined ? undefined : this.notes.get(note)?.get(order)?.html;
  }

  /** The note is closed. */
  forget(note: string): void {
    this.notes.delete(note);
  }

  dispose(): void {
    clearTimeout(this.telling);
    this.waiting.clear();
    this.stop();
  }

  private stop(): void {
    clearTimeout(this.rest);
    clearTimeout(this.current?.limit);
    this.current = undefined;
    this.drawer?.dispose();
    this.drawer = undefined;
  }

  private wanted(): Set<string> {
    return new Set([...this.notes.values()].flatMap((places) => Array.from(places.values(), ({ key }) => key)));
  }

  private next(): void {
    if (this.current) return;
    clearTimeout(this.rest);
    const wanted = this.wanted();
    for (const [key, { job, isNamed }] of this.waiting) {
      this.waiting.delete(key);
      if (isNamed && !wanted.has(key)) continue;
      this.current = { key, isNamed, limit: setTimeout(() => this.fail(this.events.tooLong()), DRAW_LIMIT_MS) };
      this.drawer ??= this.start();
      this.drawer.draw(key, job);
      return;
    }
    if (this.drawer) this.rest = setTimeout(() => this.stop(), REST_AFTER_MS);
  }

  private start(): Drawer {
    const drawer: Drawer = this.startDrawer({
      answer: (key, answer) => drawer === this.drawer && key === this.current?.key && this.keep(answer),
      broken: (message) => drawer === this.drawer && this.fail(message),
    });
    return drawer;
  }

  /** The thread cannot go on. Its text is not tried again, so one that breaks the engine cannot do it without end. */
  private fail(message: string): void {
    const { current } = this;
    this.stop();
    this.current = current;
    if (current) this.keep({ problems: [], message });
  }

  private keep(answer: DrawAnswer): void {
    const { current } = this;
    if (!current) return;
    clearTimeout(current.limit);
    this.current = undefined;
    this.done.set(current.key, this.events.htmlOf(answer));
    const wanted = this.wanted();
    // One that a note still shows never goes: it would be drawn again and take the place of another, without end.
    for (const key of this.done.keys()) {
      if (this.done.size <= MOST_KEPT) break;
      if (!wanted.has(key)) this.done.delete(key);
    }
    this.next();
    if (!current.isNamed || wanted.has(current.key)) this.tellSoon();
  }

  private tellSoon(): void {
    const wait = this.current ? Math.max(TELL_WAIT_MS, this.toldAt + TELL_EVERY_MS - Date.now()) : TELL_WAIT_MS;
    clearTimeout(this.telling);
    this.telling = setTimeout(() => {
      this.toldAt = Date.now();
      this.events.changed();
    }, wait);
  }
}
