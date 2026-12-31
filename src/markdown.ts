import type { MarkdownIt } from 'markdown-it';
import { ColorThemeKind, Uri, commands, window, workspace, type Disposable } from 'vscode';
import { base64Of } from './base64.ts';
import { fileBlockOf, isOakFence } from './blocks.ts';
import type { DrawAnswer, StartDrawer } from './drawer.ts';
import { Drawings } from './drawings.ts';
import { MarkdownFiles } from './markdown-files.ts';
import { lang, texts } from './texts.ts';

const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const isDark = (): boolean => [ColorThemeKind.Dark, ColorThemeKind.HighContrast].includes(window.activeColorTheme.kind);

const refresh = (): void => void commands.executeCommand('markdown.preview.refresh');

/**
 * Draws the `oak` blocks of the Markdown preview. That preview wants its HTML at once and lets no WebAssembly run in its page, so
 * the drawings are made in a thread apart, and the preview is asked to show itself again when they are here.
 */
export class MarkdownDrawings implements Disposable {
  private readonly files = new MarkdownFiles(refresh);
  private readonly drawings: Drawings;
  private readonly events: Disposable[];
  private isUsed = false;

  constructor(startDrawer: StartDrawer) {
    this.drawings = new Drawings(startDrawer, {
      htmlOf: (answer) => ('svg' in answer ? pictureOf(answer) : problemsOf(answer)),
      tooLong: () => texts().tooLong,
      changed: refresh,
    });
    this.events = [
      this.files,
      this.drawings,
      window.onDidChangeActiveColorTheme(() => this.isUsed && refresh()),
      workspace.onDidCloseTextDocument(({ uri, languageId }) => {
        if (languageId !== 'markdown') return;
        this.files.forget(uri.toString());
        this.drawings.forget(uri.toString());
      }),
    ];
  }

  readonly extend = (md: MarkdownIt): MarkdownIt => {
    const { fence } = md.renderer.rules;
    md.renderer.rules.fence = (tokens, index, options, env, self) => {
      const token = tokens[index];
      if (!token || !isOakFence(token.info)) return fence ? fence(tokens, index, options, env, self) : self.renderToken(tokens, index, options);
      const order = tokens.slice(0, index).filter(({ type, info }) => type === 'fence' && isOakFence(info)).length;
      const note = noteOf(env);
      // VS Code keeps the tokens of a note and shows them many times.
      if (!String(token.attrGet('class') ?? '').split(' ').includes('oak-diagram')) token.attrJoin('class', 'oak-diagram');
      return `<div${self.renderAttrs(token)}>${this.htmlOf(token.content, /\sanimated\b/.test(token.info), note, order)}</div>\n`;
    };
    return md;
  };

  dispose(): void {
    this.events.forEach((event) => event.dispose());
  }

  private htmlOf(content: string, animated: boolean, note: Uri | undefined, order: number): string {
    this.isUsed = true;
    const place = note?.toString();
    const shown = fileBlockOf(content);
    const text = shown ? this.files.read(shown.file, note) : content;
    if (text === null) return problemsOf({ problems: [], message: texts().noFile(shown?.file ?? '') });
    const html =
      text === undefined
        ? this.drawings.last(place, order)
        : this.drawings.at(place, order, { text, animated, theme: isDark() ? 'dark' : 'light', lang: lang(), ...(shown?.page === undefined ? {} : { page: shown.page }) });
    return html ?? `<p class="oak-diagram-waiting">${escaped(texts().drawing)}</p>`;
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
