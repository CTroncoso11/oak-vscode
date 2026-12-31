import type { MarkdownIt } from 'markdown-it';
import { langFrom } from 'oak-format/engine/i18n/lang.js';
import { CodeActionKind, Uri, commands, languages, window, workspace, type ExtensionContext } from 'vscode';
import { colorPicker, legend, semanticTokens } from './colors.ts';
import { FILES, FILES_AND_BLOCKS } from './documents.ts';
import { MarkdownDrawings } from './markdown.ts';
import { Previews } from './preview.ts';
import { Problems } from './problems.ts';
import type { ExportKind } from './protocol.ts';
import { TRIGGERS, suggestions } from './suggestions.ts';
import { lang, texts } from './texts.ts';

export interface OakExtension {
  /** VS Code calls it for its Markdown preview. */
  extendMarkdownIt(md: MarkdownIt): MarkdownIt;
  /** The drawing of a file as SVG or PNG. */
  draw(uri: Uri, kind: ExportKind): Promise<Uint8Array>;
}

export function activate(context: ExtensionContext): OakExtension {
  langFrom(lang);
  const problems = new Problems();
  const previews = new Previews(context);
  const markdown = new MarkdownDrawings(Uri.joinPath(context.extensionUri, 'dist').fsPath);

  /** A menu gives the file; the palette and a key do not. */
  const forDiagram =
    (work: (uri: Uri) => unknown) =>
    (uri?: unknown): unknown => {
      const chosen = uri instanceof Uri ? uri : previews.current();
      return chosen ? work(chosen) : window.showInformationMessage(texts().nothingToShow);
    };

  context.subscriptions.push(
    problems,
    previews,
    markdown,
    languages.registerDocumentSemanticTokensProvider(FILES, semanticTokens, legend),
    languages.registerColorProvider(FILES_AND_BLOCKS, colorPicker),
    languages.registerCompletionItemProvider(FILES_AND_BLOCKS, suggestions, ...TRIGGERS),
    languages.registerCodeActionsProvider(FILES_AND_BLOCKS, problems, { providedCodeActionKinds: [CodeActionKind.QuickFix] }),
    commands.registerCommand('oak.openPreview', forDiagram((uri) => void previews.show(uri))),
    commands.registerCommand('oak.export', forDiagram((uri) => previews.export(uri))),
    commands.registerCommand('oak.newDiagram', async () => {
      const document = await workspace.openTextDocument({ language: 'oak', content: texts().starter });
      await window.showTextDocument(document);
      previews.show(document.uri);
    }),
  );
  return { extendMarkdownIt: markdown.extend, draw: (uri, kind) => previews.dataOf(uri, kind) };
}
