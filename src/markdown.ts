import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { MarkdownIt } from 'markdown-it';
import { ColorThemeKind, commands, window, type Disposable } from 'vscode';
import { isOakFence } from './blocks.ts';
import type { MarkdownAnswer, MarkdownJob } from './markdown-worker.ts';
import { lang, texts } from './texts.ts';

const MOST_KEPT = 200;
const REFRESH_WAIT_MS = 50;

const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const isDark = (): boolean => [ColorThemeKind.Dark, ColorThemeKind.HighContrast].includes(window.activeColorTheme.kind);

/**
 * Draws the `oak` blocks of the Markdown preview. That preview wants its HTML at once and lets no WebAssembly run in its page, so
 * the drawings are made in a thread apart, and the preview is asked to show itself again when they are here.
 */
export class MarkdownDrawings implements Disposable {
  /** Undefined while it is being drawn. */
  private readonly drawings = new Map<string, MarkdownAnswer | undefined>();
  /** What each place of a document showed last, to keep it while a new one is drawn. */
  private readonly last = new Map<string, string>();
  private readonly themeChange = window.onDidChangeActiveColorTheme(() => this.refreshSoon());
  private worker: Worker | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly dist: string) {}

  readonly extend = (md: MarkdownIt): MarkdownIt => {
    const { fence } = md.renderer.rules;
    md.renderer.rules.fence = (tokens, index, options, env, self) => {
      const token = tokens[index];
      if (!token || !isOakFence(token.info)) return fence ? fence(tokens, index, options, env, self) : self.renderToken(tokens, index, options);
      const order = tokens.slice(0, index).filter(({ type, info }) => type === 'fence' && isOakFence(info)).length;
      token.attrJoin('class', 'oak-diagram');
      return `<div${self.renderAttrs(token)}>${this.htmlOf(token.content, /\sanimated\b/.test(token.info), `${documentOf(env)}#${order}`)}</div>\n`;
    };
    return md;
  };

  dispose(): void {
    clearTimeout(this.timer);
    this.themeChange.dispose();
    void this.worker?.terminate();
  }

  private htmlOf(text: string, animated: boolean, place: string): string {
    const job: MarkdownJob = { text, animated, theme: isDark() ? 'dark' : 'light', lang: lang() };
    const key = JSON.stringify(job);
    if (!this.drawings.has(key)) this.draw(key, job);
    const drawing = this.drawings.get(key);
    if (!drawing) return this.last.get(place) ?? `<p class="oak-diagram-waiting">${escaped(texts().drawing)}</p>`;
    const html = 'svg' in drawing ? pictureOf(drawing) : problemsOf(drawing);
    this.last.set(place, html);
    return html;
  }

  private draw(key: string, job: MarkdownJob): void {
    this.drawings.set(key, undefined);
    const oldest = this.drawings.size > MOST_KEPT ? this.drawings.keys().next().value : undefined;
    if (oldest !== undefined) this.drawings.delete(oldest);
    this.worker ??= this.start();
    this.worker.postMessage({ key, job });
  }

  private start(): Worker {
    const worker = new Worker(join(this.dist, 'markdown-worker.js'));
    worker.unref();
    worker.on('message', ({ key, answer }: { key: string; answer: MarkdownAnswer }) => this.keep(key, answer));
    worker.on('error', ({ message }) => {
      this.worker = undefined;
      // The same texts are not tried again, so a text that breaks the engine cannot do it without end.
      for (const [key, drawing] of this.drawings) if (!drawing) this.keep(key, { problems: [], message });
    });
    return worker;
  }

  private keep(key: string, answer: MarkdownAnswer): void {
    if (this.drawings.has(key)) this.drawings.set(key, answer);
    this.refreshSoon();
  }

  /** Several drawings of a document end almost together. */
  private refreshSoon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void commands.executeCommand('markdown.preview.refresh'), REFRESH_WAIT_MS);
  }
}

/** VS Code says which document it shows. */
function documentOf(env: unknown): string {
  const document = typeof env === 'object' && env !== null && 'currentDocument' in env ? env.currentDocument : undefined;
  return document === undefined ? '' : String(document);
}

function pictureOf({ svg, width, title }: Extract<MarkdownAnswer, { svg: string }>): string {
  const address = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return `<img src="${address}" width="${Math.round(width)}" alt="${escaped(title || texts().diagram)}">`;
}

function problemsOf({ problems, message }: Extract<MarkdownAnswer, { message: string }>): string {
  const { notDrawn, line } = texts();
  const lines = problems.map((problem) => `<li>${line} ${problem.line}: ${escaped(problem.message)}</li>`);
  return `<div class="oak-diagram-problems"><strong>${escaped(notDrawn)}</strong>${lines.length > 0 ? `<ul>${lines.join('')}</ul>` : `<p>${escaped(message)}</p>`}</div>`;
}
