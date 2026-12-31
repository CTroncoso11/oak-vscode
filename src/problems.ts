import { analyze } from 'oak-format/engine/analysis/analyze.js';
import type { Fix, Problem } from 'oak-format/engine/analysis/types.js';
import {
  CodeAction,
  CodeActionKind,
  Diagnostic,
  DiagnosticSeverity,
  Range,
  WorkspaceEdit,
  languages,
  workspace,
  type CodeActionProvider,
  type Disposable,
  type TextDocument,
} from 'vscode';
import type { OakBlock } from './blocks.ts';
import { blocksOf, rangeIn } from './documents.ts';
import { texts } from './texts.ts';

const WAIT_MS = 300;
const MOST_FIXES = 3;

function labelOf(fix: Fix): string {
  const { fixes } = texts();
  switch (fix.kind) {
    case 'use':
      return fixes.use(fix.word);
    case 'create':
      return fixes.create(fix.name);
    case 'close':
      return fixes.close(fix.text.trim());
    case 'add':
      return fixes.add(fix.text.trim());
    case 'remove':
      return fixes.remove;
  }
}

/** A problem on its words, with what puts it right. */
class OakDiagnostic extends Diagnostic {
  override source = 'Oak';

  constructor(
    { line, col, endCol, message, isNotice, fixes }: Problem,
    private readonly block: OakBlock,
  ) {
    const start = block.placeAt(line - 1, col - 1);
    super(new Range(start.line, start.character, start.line, start.character + Math.max(0, endCol - col)), message, isNotice ? DiagnosticSeverity.Warning : DiagnosticSeverity.Error);
    this.fixes = fixes.slice(0, MOST_FIXES);
  }

  private readonly fixes: readonly Fix[];

  actionsFor(document: TextDocument): CodeAction[] {
    return this.fixes.map((fix, order) => {
      const action = new CodeAction(labelOf(fix), CodeActionKind.QuickFix);
      action.edit = new WorkspaceEdit();
      for (const { from, to, insert } of fix.edits) action.edit.replace(document.uri, rangeIn(this.block, from, to), this.block.written(insert, from));
      action.diagnostics = [this];
      action.isPreferred = order === 0;
      return action;
    });
  }
}

/** The other side of a change of git is not a text that somebody is writing. */
const isWritten = ({ uri, languageId }: TextDocument): boolean => (languageId === 'oak' || languageId === 'markdown') && uri.scheme !== 'git';

/** Tells the problems of the open texts, a moment after each change. */
export class Problems implements Disposable, CodeActionProvider {
  private readonly shown = languages.createDiagnosticCollection('oak');
  private readonly read = new Map<string, { version: number; problems: OakDiagnostic[] }>();
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly events: Disposable[];

  constructor() {
    this.events = [
      workspace.onDidOpenTextDocument((document) => this.check(document)),
      workspace.onDidChangeTextDocument(({ document }) => this.checkSoon(document)),
      workspace.onDidCloseTextDocument((document) => this.forget(document)),
    ];
    workspace.textDocuments.forEach((document) => this.check(document));
  }

  provideCodeActions(document: TextDocument, range: Range): CodeAction[] {
    const last = this.read.get(document.uri.toString());
    // The fixes are for the text that was read, and not for a newer one.
    if (last?.version !== document.version) return [];
    return last.problems.filter((problem) => problem.range.intersection(range)).flatMap((problem) => problem.actionsFor(document));
  }

  dispose(): void {
    this.waiting.forEach((timer) => clearTimeout(timer));
    this.events.forEach((event) => event.dispose());
    this.shown.dispose();
  }

  private checkSoon(document: TextDocument): void {
    if (!isWritten(document)) return;
    const key = document.uri.toString();
    clearTimeout(this.waiting.get(key));
    this.waiting.set(key, setTimeout(() => this.check(document), WAIT_MS));
  }

  private check(document: TextDocument): void {
    if (!isWritten(document) || document.isClosed) return;
    const key = document.uri.toString();
    this.waiting.delete(key);
    const problems = blocksOf(document).flatMap((block) => analyze(block.text, 'oak').problems.map((problem) => new OakDiagnostic(problem, block)));
    this.read.set(key, { version: document.version, problems });
    this.shown.set(document.uri, problems);
  }

  private forget({ uri }: TextDocument): void {
    const key = uri.toString();
    clearTimeout(this.waiting.get(key));
    this.waiting.delete(key);
    this.read.delete(key);
    this.shown.delete(uri);
  }
}
