import type { MarkdownIt } from 'markdown-it';
import { ColorThemeKind, Uri, commands, window, type Disposable } from 'vscode';
import { base64Of } from './base64.ts';
import { fileBlockOf, isOakFence } from './blocks.ts';
import type { DrawAnswer, DrawJob, Drawer, StartDrawer } from './drawer.ts';
import { MarkdownFiles } from './markdown-files.ts';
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
  private readonly drawings = new Map<string, DrawAnswer | undefined>();
  /** What each place of a document showed last, to keep it while a new one is drawn. */
  private readonly last = new Map<string, string>();
  private readonly files = new MarkdownFiles(() => this.refreshSoon());
  private readonly themeChange = window.onDidChangeActiveColorTheme(() => this.last.size > 0 && this.refreshSoon());
  private drawer: Drawer | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly startDrawer: StartDrawer) {}

  readonly extend = (md: MarkdownIt): MarkdownIt => {
    const { fence } = md.renderer.rules;
    md.renderer.rules.fence = (tokens, index, options, env, self) => {
      const token = tokens[index];
      if (!token || !isOakFence(token.info)) return fence ? fence(tokens, index, options, env, self) : self.renderToken(tokens, index, options);
      const order = tokens.slice(0, index).filter(({ type, info }) => type === 'fence' && isOakFence(info)).length;
      const note = noteOf(env);
      token.attrJoin('class', 'oak-diagram');
      return `<div${self.renderAttrs(token)}>${this.htmlOf(token.content, /\sanimated\b/.test(token.info), note, note && `${note}#${order}`)}</div>\n`;
    };
    return md;
  };

  dispose(): void {
    clearTimeout(this.timer);
    this.themeChange.dispose();
    this.files.dispose();
    this.drawer?.dispose();
  }

  private htmlOf(content: string, animated: boolean, note: Uri | undefined, place: string | undefined): string {
    const waiting = (): string => (place === undefined ? undefined : this.last.get(place)) ?? `<p class="oak-diagram-waiting">${escaped(texts().drawing)}</p>`;
    const shown = fileBlockOf(content);
    const text = shown ? this.files.read(shown.file, note) : content;
    if (text === undefined) return waiting();
    if (text === null) return problemsOf({ problems: [], message: texts().noFile(shown?.file ?? '') });
    const job: DrawJob = { text, animated, theme: isDark() ? 'dark' : 'light', lang: lang(), ...(shown?.page === undefined ? {} : { page: shown.page }) };
    const key = JSON.stringify(job);
    if (!this.drawings.has(key)) this.draw(key, job);
    const drawing = this.drawings.get(key);
    if (!drawing) return waiting();
    const html = 'svg' in drawing ? pictureOf(drawing) : problemsOf(drawing);
    if (place !== undefined) this.last.set(place, html);
    return html;
  }

  private draw(key: string, job: DrawJob): void {
    this.drawings.set(key, undefined);
    const oldest = this.drawings.size > MOST_KEPT ? this.drawings.keys().next().value : undefined;
    if (oldest !== undefined) this.drawings.delete(oldest);
    this.drawer ??= this.startDrawer({
      answer: (done, answer) => this.keep(done, answer),
      broken: (message) => {
        this.drawer = undefined;
        // The same texts are not tried again, so a text that breaks the engine cannot do it without end.
        for (const [lost, drawing] of this.drawings) if (!drawing) this.keep(lost, { problems: [], message });
      },
    });
    this.drawer.draw(key, job);
  }

  private keep(key: string, answer: DrawAnswer): void {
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
function noteOf(env: unknown): Uri | undefined {
  const note = typeof env === 'object' && env !== null && 'currentDocument' in env ? env.currentDocument : undefined;
  return note instanceof Uri ? note : undefined;
}

function pictureOf({ svg, width, title }: Extract<DrawAnswer, { svg: string }>): string {
  return `<img src="data:image/svg+xml;base64,${base64Of(svg)}" width="${Math.round(width)}" alt="${escaped(title || texts().diagram)}">`;
}

function problemsOf({ problems, message }: Extract<DrawAnswer, { message: string }>): string {
  const { notDrawn, line } = texts();
  const lines = problems.map((problem) => `<li>${line} ${problem.line}: ${escaped(problem.message)}</li>`);
  return `<div class="oak-diagram-problems"><strong>${escaped(notDrawn)}</strong>${lines.length > 0 ? `<ul>${lines.join('')}</ul>` : `<p>${escaped(message)}</p>`}</div>`;
}
