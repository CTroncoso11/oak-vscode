import type { MarkdownIt } from 'markdown-it';
import { langFrom } from 'oak-format/engine/i18n/lang.js';
import { CodeActionKind, Uri, commands, languages, window, workspace, type ExtensionContext } from 'vscode';
import { colorPicker, legend, semanticTokens } from './colors.ts';
import { FILES, FILES_AND_BLOCKS } from './documents.ts';
import type { StartDrawer } from './drawer.ts';
import { MarkdownDrawings } from './markdown.ts';
import { definitions, outline, references, renames } from './navigation.ts';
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

/** What is the same in the computer and in a browser. */
export function start(context: ExtensionContext, startDrawer: StartDrawer): OakExtension {
  langFrom(lang);
  const problems = new Problems();
  const previews = new Previews(context);
  const markdown = new MarkdownDrawings(startDrawer);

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
    languages.registerDocumentSymbolProvider(FILES, outline, { label: 'Oak' }),
    languages.registerDefinitionProvider(FILES_AND_BLOCKS, definitions),
    languages.registerReferenceProvider(FILES_AND_BLOCKS, references),
    languages.registerRenameProvider(FILES_AND_BLOCKS, renames),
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
