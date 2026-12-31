import { Range, TabInputText, Uri, ViewColumn, commands, window, workspace, type Disposable, type ExtensionContext, type TextDocument, type Webview, type WebviewPanel, type WebviewPanelSerializer } from 'vscode';
import { bytesOf } from './base64.ts';
import { blocksOf } from './documents.ts';
import { piecesOf } from './pieces.ts';
import type { ExportKind, FromPreview, PreviewState, ToPreview } from './protocol.ts';
import { shownOf } from './shown.ts';
import { lang, texts } from './texts.ts';

export const VIEW_TYPE = 'oak.preview';
const DRAW_WAIT_MS = 150;
const EXPORT_LIMIT_MS = 90_000;

const THEMES = ['light', 'dark', 'print'] as const;

const nameOf = (uri: Uri): string => uri.path.slice(uri.path.lastIndexOf('/') + 1);

interface Asked {
  resolve(data: Uint8Array): void;
  reject(error: Error): void;
}

/** The drawing of one document, beside its text. */
class Preview implements Disposable {
  private readonly asked = new Map<number, Asked>();
  private readonly ready: Promise<void>;
  private readonly events: Disposable[];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private count = 0;
  /** The text changed while nobody saw the drawing. */
  private isOld = false;

  constructor(
    readonly panel: WebviewPanel,
    readonly uri: Uri,
    root: Uri,
    page: string | undefined,
  ) {
    const { webview } = panel;
    let isReady = (): void => undefined;
    this.ready = new Promise((resolve) => (isReady = resolve));
    panel.title = texts().preview(nameOf(uri));
    panel.iconPath = Uri.joinPath(root, 'media/file.svg');
    webview.options = { enableScripts: true, localResourceRoots: [Uri.joinPath(root, 'dist')] };
    this.events = [
      webview.onDidReceiveMessage((message: FromPreview) => {
        if (message.type === 'ready') {
          isReady();
          void this.show();
        } else this.hear(message);
      }),
      panel.onDidChangeViewState(() => this.isOld && panel.visible && void this.show()),
    ];
    webview.html = pageOf(webview, root, { uri: uri.toString(), ...(page === undefined ? {} : { page }) });
  }

  showSoon(): void {
    clearTimeout(this.timer);
    this.isOld = !this.panel.visible;
    if (this.isOld) return;
    this.timer = setTimeout(() => void this.show(), DRAW_WAIT_MS);
  }

  async show(): Promise<void> {
    clearTimeout(this.timer);
    this.isOld = false;
    const document = await this.document();
    if (!document) return;
    const { page, showProblems, hasProblems } = texts();
    const { text, pages, errors } = shownOf(blocksOf(document)[0] ?? { text: document.getText().replaceAll('\r\n', '\n') });
    const chosen = workspace.getConfiguration('oak', this.uri).get<string>('preview.theme');
    const theme = THEMES.find((name) => name === chosen);
    this.post({
      type: 'show',
      ...(text === undefined ? {} : { text }),
      pages,
      ...(theme ? { theme } : {}),
      lang: lang(),
      labels: { page, showProblems },
      ...(errors > 0 ? { notice: hasProblems(errors) } : {}),
    });
  }

  async export(kind: ExportKind): Promise<Uint8Array> {
    await this.ready;
    // What was written a moment ago goes too.
    await this.show();
    const id = ++this.count;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.settle(id)?.reject(new Error('Timeout')), EXPORT_LIMIT_MS);
      this.asked.set(id, {
        resolve: (data) => (clearTimeout(timer), resolve(data)),
        reject: (error) => (clearTimeout(timer), reject(error)),
      });
      this.post({ type: 'export', id, kind });
    });
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.events.forEach((event) => event.dispose());
    for (const { reject } of this.asked.values()) reject(new Error('Closed'));
    this.asked.clear();
  }

  private post(message: ToPreview): void {
    void this.panel.webview.postMessage(message);
  }

  /** The file may be gone, for example when VS Code opens again. */
  private async document(): Promise<TextDocument | undefined> {
    try {
      return await workspace.openTextDocument(this.uri);
    } catch {
      return undefined;
    }
  }

  /** Goes to the text of a piece, in the editor that already shows it if there is one. */
  private async reveal(piece: Extract<FromPreview, { type: 'reveal' }>): Promise<void> {
    const document = await this.document();
    const [block] = document ? blocksOf(document) : [];
    const span = block && piecesOf(block).drawn(piece);
    if (!document || !block || !span) return;
    const { line, character } = block.placeAt(span.line, span.from);
    const selection = new Range(line, character, line, character + span.to - span.from);
    const shown = window.tabGroups.all.find(({ tabs }) => tabs.some(({ input }) => input instanceof TabInputText && input.uri.toString() === this.uri.toString()));
    await window.showTextDocument(document, { selection, viewColumn: shown?.viewColumn ?? ViewColumn.Beside });
  }

  private settle(id: number): Asked | undefined {
    const asked = this.asked.get(id);
    this.asked.delete(id);
    return asked;
  }

  private hear(message: Exclude<FromPreview, { type: 'ready' }>): void {
    if (message.type === 'exported') this.settle(message.id)?.resolve(bytesOf(message.data));
    if (message.type === 'failed') this.settle(message.id)?.reject(new Error(message.message));
    if (message.type === 'reveal') void this.reveal(message);
    if (message.type === 'problems') void commands.executeCommand('workbench.actions.view.problems');
  }
}

function pageOf(webview: Webview, root: Uri, state: PreviewState): string {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const fileOf = (path: string): string => webview.asWebviewUri(Uri.joinPath(root, 'dist', path)).toString();
  const data = JSON.stringify({ state, icons: fileOf('engine/icons') }).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const policy = [
    `default-src 'none'`,
    `img-src ${webview.cspSource} data: blob:`,
    `font-src ${webview.cspSource} data:`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    // The engine keeps its workers and its WebAssembly inside, and starts them from memory.
    `script-src 'nonce-${nonce}' blob: 'wasm-unsafe-eval'`,
    `worker-src blob:`,
    `connect-src ${webview.cspSource} blob: data:`,
  ].join('; ');
  return `<!doctype html>
<html lang="${lang()}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${fileOf('preview.css')}">
</head>
<body data-oak="${data}">
<div id="bar" hidden><select id="pages" hidden></select><div id="notice" role="status" hidden><span></span><button type="button"></button></div></div>
<main id="drawing"></main>
<script type="module" nonce="${nonce}" src="${fileOf('preview.js')}"></script>
</body>
</html>`;
}

const isState = (value: unknown): value is PreviewState => typeof value === 'object' && value !== null && 'uri' in value && typeof value.uri === 'string';

const EXTENSIONS: Record<ExportKind, 'svg' | 'png'> = { svg: 'svg', animated: 'svg', png: 'png' };

/** One preview for each document. */
export class Previews implements Disposable, WebviewPanelSerializer {
  private readonly open = new Map<string, Preview>();
  private readonly events: Disposable[];

  constructor(private readonly context: ExtensionContext) {
    this.events = [
      // A file that is saved also says that it changed.
      workspace.onDidChangeTextDocument(({ document, contentChanges }) => contentChanges.length > 0 && this.open.get(document.uri.toString())?.showSoon()),
      workspace.onDidChangeConfiguration((change) => {
        if (change.affectsConfiguration('oak.preview')) for (const preview of this.open.values()) void preview.show();
      }),
      window.registerWebviewPanelSerializer(VIEW_TYPE, this),
    ];
  }

  /** Beside its text; the caret stays in the text. */
  show(uri: Uri): Preview {
    const known = this.open.get(uri.toString());
    if (known) {
      known.panel.reveal(undefined, true);
      return known;
    }
    const isBesideText = window.activeTextEditor?.document.uri.toString() === uri.toString();
    const panel = window.createWebviewPanel(VIEW_TYPE, '', { viewColumn: isBesideText ? ViewColumn.Beside : ViewColumn.Active, preserveFocus: true }, { retainContextWhenHidden: true });
    return this.add(panel, uri);
  }

  async deserializeWebviewPanel(panel: WebviewPanel, state: unknown): Promise<void> {
    if (!isState(state)) return panel.dispose();
    this.add(panel, Uri.parse(state.uri), state.page);
  }

  async export(uri: Uri): Promise<void> {
    const { exportAs, kinds, kindHelp, exported, open, notExported } = texts();
    const choices = (['svg', 'animated', 'png'] as const).map((kind) => ({ file: kind, label: kinds[kind], description: kindHelp[kind] }));
    const chosen = await window.showQuickPick(choices, { title: exportAs });
    if (!chosen) return;
    const extension = EXTENSIONS[chosen.file];
    try {
      const data = await this.show(uri).export(chosen.file);
      const target = await window.showSaveDialog({ defaultUri: beside(uri, extension), filters: { [extension.toUpperCase()]: [extension] } });
      if (!target) return;
      await workspace.fs.writeFile(target, data);
      const answer = await window.showInformationMessage(exported(nameOf(target)), open);
      if (answer === open) await commands.executeCommand('vscode.open', target);
    } catch (error) {
      void window.showErrorMessage(notExported(error instanceof Error ? error.message : String(error)));
    }
  }

  /** The diagram that a command without a file is for: the one of the preview in front, else the text. */
  current(): Uri | undefined {
    const inFront = [...this.open.values()].find(({ panel }) => panel.active)?.uri;
    if (inFront) return inFront;
    const document = window.activeTextEditor?.document;
    if (document?.languageId === 'oak') return document.uri;
    const input = window.tabGroups.activeTabGroup.activeTab?.input;
    return input instanceof TabInputText && input.uri.path.endsWith('.oak') ? input.uri : undefined;
  }

  /** The drawing as a file, without asking where it goes. */
  dataOf(uri: Uri, kind: ExportKind): Promise<Uint8Array> {
    return this.show(uri).export(kind);
  }

  dispose(): void {
    this.events.forEach((event) => event.dispose());
    for (const { panel } of [...this.open.values()]) panel.dispose();
  }

  private add(panel: WebviewPanel, uri: Uri, page?: string): Preview {
    const key = uri.toString();
    const preview = new Preview(panel, uri, this.context.extensionUri, page);
    this.open.set(key, preview);
    panel.onDidDispose(() => {
      if (this.open.get(key) === preview) this.open.delete(key);
      preview.dispose();
    });
    return preview;
  }
}

/** `maps/shop.oak` is exported as `maps/shop.svg`. A text without a file goes to the folder of the project. */
function beside(uri: Uri, extension: string): Uri | undefined {
  const name = `${nameOf(uri).replace(/\.oak$/, '')}.${extension}`;
  if (uri.scheme !== 'untitled') return Uri.joinPath(uri, '..', name);
  const folder = workspace.workspaceFolders?.[0]?.uri;
  return folder && Uri.joinPath(folder, name);
}
