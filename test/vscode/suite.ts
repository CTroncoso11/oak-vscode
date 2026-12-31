import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CodeAction,
  CompletionItemKind,
  DiagnosticSeverity,
  Position,
  Range,
  commands,
  extensions,
  languages,
  window,
  workspace,
  type ColorInformation,
  type CompletionList,
  type Diagnostic,
  type SemanticTokens,
  type TextDocument,
} from 'vscode';
import type { OakExtension } from '../../src/extension.ts';

const ID = 'openarchkit.oak-diagrams';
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

const listAt = (document: TextDocument, at: Position, trigger?: string): Thenable<CompletionList> =>
  commands.executeCommand<CompletionList>('vscode.executeCompletionItemProvider', document.uri, at, trigger);

const api = async (): Promise<OakExtension> => {
  const extension = extensions.getExtension<OakExtension>(ID);
  assert.ok(extension, 'the extension is installed');
  return extension.activate();
};

type Tests = Record<string, () => Promise<void>>;

const TEXT: Tests = {
  async 'an .oak file has its language'() {
    const path = join(tmpdir(), `oak-${Date.now()}.oak`);
    await writeFile(path, GOOD);
    assert.equal((await workspace.openTextDocument(path)).languageId, 'oak');
  },

  async 'a wrong name is underlined on its word, and its fix puts it right'() {
    const document = await open('oak', WRONG);
    const [problem] = await problemsOf(document);
    assert.ok(problem);
    assert.equal(document.getText(problem.range), 'apy');
    assert.equal(problem.severity, DiagnosticSeverity.Error);
    const actions = await commands.executeCommand<CodeAction[]>('vscode.executeCodeActionProvider', document.uri, problem.range);
    const edit = actions[0]?.edit;
    assert.ok(edit);
    await workspace.applyEdit(edit);
    assert.equal(document.getText(), GOOD);
    await until('no problems', () => languages.getDiagnostics(document.uri).length === 0);
  },

  async 'a fix goes to its place in a file with the line ends of Windows'() {
    const document = await open('oak', WRONG.replaceAll('\n', '\r\n'));
    const [problem] = await problemsOf(document);
    assert.ok(problem);
    assert.equal(document.getText(problem.range), 'apy');
    const [action] = await commands.executeCommand<CodeAction[]>('vscode.executeCodeActionProvider', document.uri, problem.range);
    assert.ok(action?.edit);
    await workspace.applyEdit(action.edit);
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
    assert.equal(first?.insertText, 'nestjs');
    assert.ok(first.range instanceof Range);
    assert.equal(document.getText(first.range), 'nest');
    assert.notEqual(first.kind, CompletionItemKind.Text);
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
    const [stillText, movingText] = [still, moving].map((data) => Buffer.from(data).toString('utf8'));
    assert.match(stillText ?? '', /^<svg[\s\S]*<\/svg>\s*$/);
    assert.ok(stillText?.includes('si-react') && stillText.includes('si-nestjs'), 'it has the logos');
    assert.ok(movingText?.includes('@keyframes'));
    assert.equal(Buffer.from(png).subarray(1, 4).toString(), 'PNG');
    assert.ok(png.length > 5000);
    if (process.env.OAK_OUT) await Promise.all([writeFile(join(process.env.OAK_OUT, 'still.svg'), still), writeFile(join(process.env.OAK_OUT, 'picture.png'), png)]);
  },

  async 'the Markdown preview draws the oak blocks, and says why one cannot be drawn'() {
    await api();
    const content = `# Hello\n\n\`\`\`oak\n${GOOD}\`\`\`\n\n\`\`\`oak\n${WRONG}\`\`\`\n\n\`\`\`js\nconst oak = 1;\n\`\`\`\n`;
    const html = await until('the drawing', async () => {
      const now = await commands.executeCommand<string>('markdown.api.render', content);
      return !now.includes('oak-diagram-waiting') && now;
    });
    assert.equal(html.match(/<img src="data:image\/svg\+xml;base64,/g)?.length, 1);
    assert.equal(html.match(/class="oak-diagram-problems"/g)?.length, 1);
    assert.ok(html.includes('language-js'));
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
  for (const [name, test] of Object.entries(GROUPS[process.env.OAK_GROUP ?? ''] ?? { ...TEXT, ...DRAWING })) {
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
