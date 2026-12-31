import {
  CodeAction,
  CompletionItemKind,
  DiagnosticSeverity,
  Position,
  Range,
  Uri,
  commands,
  extensions,
  languages,
  window,
  workspace,
  type ColorInformation,
  type CompletionList,
  type Diagnostic,
  type DocumentSymbol,
  type Location,
  type SemanticTokens,
  type TextDocument,
  type WorkspaceEdit,
} from 'vscode';
import type { OakExtension } from '../../src/extension.ts';

/** The script that runs the tests puts the name of a group here; empty for all of them. */
declare const OAK_GROUP: string;

/** Node has these checks, and a browser does not. */
interface Checks {
  ok(value: unknown, message?: string): asserts value;
  equal(now: unknown, wanted: unknown): void;
  deepEqual(now: unknown, wanted: unknown): void;
}

const assert: Checks = {
  ok(value, message = 'it is not so') {
    if (!value) throw new Error(message);
  },
  equal(now: unknown, wanted: unknown): void {
    if (now !== wanted) throw new Error(`Got ${JSON.stringify(now)}, and not ${JSON.stringify(wanted)}`);
  },
  deepEqual(now: unknown, wanted: unknown): void {
    assert.equal(JSON.stringify(now), JSON.stringify(wanted));
  },
};

const textOf = (data: Uint8Array): string => new TextDecoder().decode(data);

const inProject = (path: string): Uri => {
  const [folder] = workspace.workspaceFolders ?? [];
  assert.ok(folder, 'a project is open');
  return Uri.joinPath(folder.uri, path);
};

const ID = 'ctroncoso.oak-diagrams';
const GOOD = 'architecture right format 4\nweb "Web" [tech: react, fill: "#e0f2fe"]\napi "API" [tech: nestjs]\nweb -> api : asks\n\nanimate scene\n  step : "It goes" hold 1s\n    show api\n';
const WRONG = GOOD.replace('web -> api', 'web -> apy');

async function until<T>(what: string, look: () => T | undefined | false | Promise<T | undefined | false>, limit = 15_000): Promise<T> {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    const found = await look();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Too late: ${what}`);
}

const open = async (language: string, content: string): Promise<TextDocument> => {
  const document = await workspace.openTextDocument({ language, content });
  await window.showTextDocument(document);
  return document;
};

const problemsOf = (document: TextDocument): Promise<Diagnostic[]> =>
  until('the problems', () => {
    const found = languages.getDiagnostics(document.uri);
    return found.length > 0 && found;
  });

/** VS Code also asks for the fixes more than once: a slow computer may not have them the first time. */
const fixOf = (document: TextDocument, { range }: Diagnostic): Promise<WorkspaceEdit> =>
  until('the fix', async () => (await commands.executeCommand<CodeAction[]>('vscode.executeCodeActionProvider', document.uri, range))[0]?.edit);

const listAt = (document: TextDocument, at: Position, trigger?: string): Thenable<CompletionList> =>
  commands.executeCommand<CompletionList>('vscode.executeCompletionItemProvider', document.uri, at, trigger);

const api = async (): Promise<OakExtension> => {
  const extension = extensions.getExtension<OakExtension>(ID);
  assert.ok(extension, 'the extension is installed');
  return extension.activate();
};

type Tests = Record<string, () => Promise<void>>;

const TEXT: Tests = {
  async 'an .oak file has its language, and its pages and pieces are in the outline'() {
    await api();
    const document = await workspace.openTextDocument(inProject('maps/shop.oak'));
    assert.equal(document.languageId, 'oak');
    const symbols = await commands.executeCommand<DocumentSymbol[]>('vscode.executeDocumentSymbolProvider', document.uri);
    assert.deepEqual(symbols.map(({ name, children }) => [name, children.map((child) => child.name)]), [['Now', ['Today']], ['Plan', ['Tomorrow']]]);
  },

  async 'a piece gets another name in all its places, also in a block of a quote'() {
    const document = await open('markdown', '> ```oak\n> flow right\n> a "A"\n> b "B"\n> a -> b\n> ```\n');
    const edit = await commands.executeCommand<WorkspaceEdit>('vscode.executeDocumentRenameProvider', document.uri, new Position(4, 2), 'first');
    await workspace.applyEdit(edit);
    assert.equal(document.getText(), '> ```oak\n> flow right\n> first "A"\n> b "B"\n> first -> b\n> ```\n');
  },

  async 'a name leads to what defines it and to where it is used'() {
    const document = await open('oak', GOOD);
    const at = new Position(3, 8);
    const found = await commands.executeCommand<Location[]>('vscode.executeDefinitionProvider', document.uri, at);
    assert.deepEqual(found.map(({ range }) => range.start.line), [2]);
    const uses = await commands.executeCommand<Location[]>('vscode.executeReferenceProvider', document.uri, at);
    assert.deepEqual(uses.map(({ range }) => range.start.line), [2, 3, 7]);
  },

  async 'the logos of brands are suggested, and the engine knows what they write'() {
    const document = await open('oak', 'flow right format 4\na "A" [icon: si:githu]\n');
    const { items } = await listAt(document, new Position(1, 21));
    const [first] = items;
    assert.ok(first?.range instanceof Range);
    assert.equal(first.insertText, '"si:github"');
    assert.equal(first.filterText, 'si:githu');
    const editor = window.activeTextEditor;
    assert.ok(editor);
    const { range } = first;
    await editor.edit((edit) => edit.replace(range, '"si:github"'));
    const { draw } = await api();
    const svg = textOf(await draw(document.uri, 'svg'));
    assert.ok(svg.includes('-github'), `the logo is drawn: ${document.getText()} ${svg.match(/<use[^>]*>/g)?.join('')}`);
    assert.equal(languages.getDiagnostics(document.uri).length, 0);
  },

  async 'a wrong name is underlined on its word, and its fix puts it right'() {
    const document = await open('oak', WRONG);
    const [problem] = await problemsOf(document);
    assert.ok(problem);
    assert.equal(document.getText(problem.range), 'apy');
    assert.equal(problem.severity, DiagnosticSeverity.Error);
    await workspace.applyEdit(await fixOf(document, problem));
    assert.equal(document.getText(), GOOD);
    await until('no problems', () => languages.getDiagnostics(document.uri).length === 0);
  },

  async 'a fix goes to its place in a file with the line ends of Windows'() {
    const document = await open('oak', WRONG.replaceAll('\n', '\r\n'));
    const [problem] = await problemsOf(document);
    assert.ok(problem);
    assert.equal(document.getText(problem.range), 'apy');
    await workspace.applyEdit(await fixOf(document, problem));
    assert.equal(document.getText().replaceAll('\r\n', '\n'), GOOD);
  },

  async 'the block of a Markdown file has problems and suggestions, and the rest of it has none'() {
    const document = await open('markdown', `# Hello\n\nweb -> apy\n\n\`\`\`oak\n${WRONG}\`\`\`\n`);
    const problems = await problemsOf(document);
    assert.deepEqual(problems.map(({ range }) => document.getText(range)), ['apy']);
    assert.equal(problems[0]?.range.start.line, 8);
    const { items } = await listAt(document, new Position(7, 18));
    assert.ok(items.some(({ label }) => (typeof label === 'string' ? label : label.label) === 'nestjs'));
  },

  async 'suggestions come from the engine, in its order, and replace what is written'() {
    const document = await open('oak', 'architecture right format 4\napi "API" [tech: nest]\n');
    const { items } = await listAt(document, new Position(1, 21));
    const [first] = items;
    assert.ok(first);
    assert.equal(first.insertText, 'nestjs');
    assert.ok(first.range instanceof Range);
    assert.equal(document.getText(first.range), 'nest');
    assert.ok(first.kind !== CompletionItemKind.Text);
  },

  async 'a space in a free text opens no list'() {
    const document = await open('oak', 'flow right format 4\na "A" \n');
    assert.equal((await listAt(document, new Position(1, 6), ' ')).items.length, 0);
  },

  async 'the colours of the language and of the drawing are told'() {
    const document = await open('oak', GOOD);
    const tokens = await commands.executeCommand<SemanticTokens>('vscode.provideDocumentSemanticTokens', document.uri);
    assert.ok(tokens.data.length > 50);
    const colors = await commands.executeCommand<ColorInformation[]>('vscode.executeDocumentColorProvider', document.uri);
    assert.deepEqual(colors.map(({ range }) => document.getText(range)), ['"#e0f2fe"']);
  },
};

const DRAWING: Tests = {
  async 'the preview draws SVG, SVG that moves and PNG, with the icons'() {
    const document = await open('oak', GOOD);
    const { draw } = await api();
    const [still, moving, png] = [await draw(document.uri, 'svg'), await draw(document.uri, 'animated'), await draw(document.uri, 'png')];
    const [stillText, movingText] = [textOf(still), textOf(moving)];
    assert.ok(/^<svg[\s\S]*<\/svg>\s*$/.test(stillText), 'it is an SVG');
    assert.ok(stillText.includes('si-react') && stillText.includes('si-nestjs'), 'it has the logos');
    assert.ok(movingText.includes('@keyframes'));
    assert.equal(textOf(png.subarray(1, 4)), 'PNG');
    assert.ok(png.length > 5000);
  },

  async 'the Markdown preview draws the oak blocks, and says why one cannot be drawn'() {
    await api();
    const content = `# Hello\n\n\`\`\`oak\n${GOOD}\`\`\`\n\n\`\`\`oak\n${WRONG}\`\`\`\n\n\`\`\`js\nconst oak = 1;\n\`\`\`\n`;
    const html = await until('the drawing', async () => {
      const now = await commands.executeCommand<string>('markdown.api.render', content);
      return !now.includes('oak-diagram-waiting') && now;
    });
    assert.ok(html.includes('<img src='), html.replace(/base64,[^"]*/g, 'base64').slice(0, 1500));
    assert.equal(html.match(/<img src="data:image\/svg\+xml;base64,/g)?.length, 1);
    assert.equal(html.match(/class="oak-diagram-problems"/g)?.length, 1);
    assert.ok(html.includes('language-js'));
  },

  async 'a note shows a page of a file, and follows it while it is written'() {
    await api();
    const note = await workspace.openTextDocument(inProject('notes/note.md'));
    let html = '';
    const drawing = (): Promise<string> =>
      until('the drawing of the file', async () => {
        html = await commands.executeCommand<string>('markdown.api.render', note);
        const [, data] = /<img src="data:image\/svg\+xml;base64,([^"]+)"/.exec(html) ?? [];
        return data !== undefined && textOf(Uint8Array.from(atob(data), (char) => char.charCodeAt(0)));
      }).catch((error: unknown) => {
        const seen = html.slice(html.indexOf('oak-diagram')).replace(/\s+/g, ' ').slice(0, 1500);
        throw new Error(`${String(error)}. The note ${note.uri.toString()}, in ${workspace.workspaceFolders?.map(({ uri }) => uri.toString()).join()}, shows: ${seen}`);
      });
    assert.ok((await drawing()).includes('Tomorrow'), 'it is the page that the note asks for');
    await drawing();
    assert.equal(html.match(/oak-diagram/g)?.length, 1);
    const file = await workspace.openTextDocument(inProject('maps/shop.oak'));
    const editor = await window.showTextDocument(file);
    const at = file.getText().indexOf('Tomorrow');
    await editor.edit((edit) => edit.replace(new Range(file.positionAt(at), file.positionAt(at + 8)), 'Someday'));
    await until('the new drawing', async () => (await drawing()).includes('Someday'));
    await commands.executeCommand('workbench.action.files.revert');
  },

  async 'a note says that its file is not there, and reads none outside of the project'() {
    await api();
    for (const path of ['nowhere.oak', '../../../../outside.oak', '../../suite.ts']) {
      const html = await until('the answer', async () => {
        const now = await commands.executeCommand<string>('markdown.api.render', `\`\`\`oak\nfile: ${path}\n\`\`\`\n`);
        return !now.includes('oak-diagram-waiting') && now;
      });
      assert.ok(html.includes('oak-diagram-problems'), path);
    }
  },

  async 'a new diagram opens with its drawing'() {
    await commands.executeCommand('workbench.action.closeAllEditors');
    await commands.executeCommand('oak.newDiagram');
    assert.equal(window.activeTextEditor?.document.languageId, 'oak');
    await until('the preview', () => window.tabGroups.all.flatMap(({ tabs }) => tabs).length === 2);
  },
};

const GROUPS: Record<string, Tests> = { text: TEXT, drawing: DRAWING };

/** VS Code calls it, in the process of the extensions. */
export async function run(): Promise<void> {
  const failed: string[] = [];
  for (const [name, test] of Object.entries(GROUPS[OAK_GROUP] ?? { ...TEXT, ...DRAWING })) {
    const start = Date.now();
    try {
      await test();
      console.log(`  ✓ ${name} (${Date.now() - start} ms)`);
    } catch (error) {
      failed.push(name);
      console.log(`  ✗ ${name}\n${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  if (failed.length > 0) throw new Error(`${failed.length} failed`);
}
