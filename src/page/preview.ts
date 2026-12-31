import { loadIconsWith, mount, render, type OakTheme, type OakViewer } from 'oak-format/embedded';
import type { Export, FromPreview, PageName, PreviewState, Show, ToPreview } from '../protocol.ts';

declare function acquireVsCodeApi(): {
  postMessage(message: FromPreview): void;
  setState(state: PreviewState): void;
  getState(): PreviewState | undefined;
};

const PNG_SCALE = 2;
/** Browsers refuse a canvas with more pixels than this. */
const MOST_PIXELS = 100_000_000;
const LONGEST_SIDE = 16_000;

const vscode = acquireVsCodeApi();
const { state: first, icons } = JSON.parse(document.body.dataset.oak ?? '{}') as { state: PreviewState; icons: string };
let state = vscode.getState() ?? first;
vscode.setState(state);

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`There is no ${selector}.`);
  return element;
}

const place = find('#drawing', HTMLElement);
const bar = find('#bar', HTMLElement);
const pages = find('#pages', HTMLSelectElement);
const notice = find('#notice', HTMLElement);
const noticeText = find('#notice span', HTMLElement);
const problems = find('#notice button', HTMLButtonElement);

// The icons come with the extension, so nothing is asked of the network.
loadIconsWith(async ({ url }) => {
  const response = await fetch(`${icons}/${url.slice(url.lastIndexOf('/') + 1)}`);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
});

let shown: Show | undefined;
let viewer: OakViewer | undefined;
/** A viewer cannot change it once it is made. */
let theme: OakTheme | undefined;

function themeNow(): OakTheme {
  if (shown?.theme) return shown.theme;
  const { classList } = document.body;
  return classList.contains('vscode-dark') || (classList.contains('vscode-high-contrast') && !classList.contains('vscode-high-contrast-light')) ? 'dark' : 'light';
}

const pageNow = (): string | undefined => shown?.pages.find(({ id }) => id === state.page)?.id ?? shown?.pages[0]?.id;

function draw(): void {
  if (shown?.text === undefined) return;
  const { text, lang } = shown;
  const page = pageNow();
  if (viewer && theme === themeNow()) {
    // The viewer itself shows what is wrong, and draws nothing when all is as it was.
    for (const done of [viewer.update(text), viewer.showPage(page)]) done.catch(() => undefined);
    return;
  }
  viewer?.destroy();
  theme = themeNow();
  document.body.dataset.theme = theme;
  viewer = mount(place, text, { theme, page, background: 'transparent', lang });
}

const isSame = (some: readonly PageName[] = [], others: readonly PageName[]): boolean =>
  some.length === others.length && some.every(({ id, name }, n) => id === others[n]?.id && name === others[n]?.name);

function show(message: Show): void {
  const last = shown;
  shown = { ...message, ...(message.text === undefined && last?.text !== undefined ? { text: last.text, pages: last.pages } : {}) };
  // A new list would close the one that is open.
  if (!isSame(last?.pages, shown.pages)) pages.replaceChildren(...shown.pages.map(({ id, name }) => new Option(name, id)));
  pages.setAttribute('aria-label', shown.labels.page);
  pages.value = pageNow() ?? '';
  pages.hidden = shown.pages.length < 2;
  noticeText.textContent = shown.notice ?? '';
  problems.textContent = shown.labels.showProblems;
  notice.hidden = shown.notice === undefined;
  bar.hidden = pages.hidden && notice.hidden;
  draw();
}

function inBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ''));
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function pngOf(svg: string, width: number, height: number): Promise<Blob> {
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await picture.decode();
  const scale = Math.min(PNG_SCALE, Math.sqrt(MOST_PIXELS / (width * height)), LONGEST_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((file) => (file ? resolve(file) : reject(new Error('The picture is too big.'))), 'image/png'));
}

async function exported({ kind }: Export): Promise<Blob> {
  if (shown?.text === undefined) throw new Error(shown?.notice ?? '');
  const { svg, width, height } = await render(shown.text, { theme: themeNow(), page: pageNow(), background: 'solid', lang: shown.lang, animated: kind === 'animated' });
  return kind === 'png' ? pngOf(svg, width, height) : new Blob([svg], { type: 'image/svg+xml' });
}

window.addEventListener('message', ({ data }: MessageEvent<ToPreview>) => {
  if (data.type === 'show') show(data);
  if (data.type === 'export') {
    const { id } = data;
    exported(data)
      .then(inBase64)
      .then(
        (file) => vscode.postMessage({ type: 'exported', id, data: file }),
        (error: unknown) => vscode.postMessage({ type: 'failed', id, message: error instanceof Error ? error.message : String(error) }),
      );
  }
});

pages.addEventListener('change', () => {
  state = { ...state, page: pages.value };
  vscode.setState(state);
  draw();
});
/** The piece under the pointer. The viewer holds the pointer while it is down, so later events do not say where they were. */
let pressed: DOMStringMap | undefined;
place.addEventListener('pointerdown', (event) => {
  const piece = event.composedPath().find((element): element is SVGElement => element instanceof SVGElement && element.matches('[data-id], [data-path]'));
  pressed = piece?.dataset;
});
// One click is for the pieces that answer to a touch, and a drag moves the drawing.
place.addEventListener('dblclick', () => {
  if (!pressed) return;
  const { id, path } = pressed;
  const page = pageNow();
  // The path is the one of the text that is drawn: with errors, some lines of the file are not in it.
  vscode.postMessage({ type: 'reveal', ...(id === undefined ? {} : { id }), ...(path === undefined || shown?.notice !== undefined ? {} : { path }), ...(page === undefined ? {} : { page }) });
});
problems.addEventListener('click', () => vscode.postMessage({ type: 'problems' }));
// VS Code also writes there things that are not the theme.
new MutationObserver(() => theme !== themeNow() && draw()).observe(document.body, { attributeFilter: ['class'] });

vscode.postMessage({ type: 'ready' });
