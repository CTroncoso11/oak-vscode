import { Uri, workspace, type Disposable, type TextDocument } from 'vscode';

/** Folders that nobody writes notes about. */
const NOT_IN = '**/{node_modules,.git}/**';
/** While a file is written, and while many of them change, like in a change of branch. */
const WAIT_MS = 200;

interface Entry {
  path: string;
  note: Uri | undefined;
  /** The file that it is; undefined when there is none, or while it is looked for. */
  uri?: string;
  /** Undefined while it is read for the first time, and null when there is no file. */
  text?: string | null;
  /** Only the last of several readings counts. */
  turn: number;
}

interface Found {
  uri: string;
  text: string;
}

/** The texts of the files that the notes show. The preview wants them at once, so they are read before and kept. */
export class MarkdownFiles implements Disposable {
  private readonly entries = new Map<string, Entry>();
  private readonly toRead = new Set<Entry>();
  private events: Disposable[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly changed: () => void) {}

  /** The text of a file, by the path that a note gives. */
  read(path: string, note: Uri | undefined): string | null | undefined {
    if (this.events.length === 0) this.watch();
    const key = JSON.stringify([path, note?.toString()]);
    const known = this.entries.get(key);
    if (known) return known.text;
    const entry: Entry = { path, note, turn: 0 };
    this.entries.set(key, entry);
    void this.find(entry);
    return undefined;
  }

  /** The note is closed. */
  forget(note: string): void {
    for (const [key, entry] of this.entries) if (entry.note?.toString() === note) this.entries.delete(key);
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.events.forEach((event) => event.dispose());
  }

  /** Only once a note shows a file. */
  private watch(): void {
    const watcher = workspace.createFileSystemWatcher('**/*.oak');
    // A new file or one that is gone may change where any path leads.
    const all = (): void => this.findSoon(() => true);
    this.events = [
      watcher,
      watcher.onDidChange((uri) => this.findSoon((entry) => entry.uri === uri.toString())),
      watcher.onDidCreate(all),
      watcher.onDidDelete(all),
      // What is written and not saved yet is shown too.
      workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
        if (contentChanges.length > 0 && document.languageId === 'oak') this.findSoon((entry) => entry.uri === document.uri.toString());
      }),
    ];
  }

  private findSoon(isChanged: (entry: Entry) => boolean): void {
    const changed = [...this.entries.values()].filter(isChanged);
    if (changed.length === 0) return;
    changed.forEach((entry) => this.toRead.add(entry));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const entries = [...this.toRead];
      this.toRead.clear();
      for (const entry of entries) void this.find(entry);
    }, WAIT_MS);
  }

  /** The notes are only told when the text is another one. */
  private async find(entry: Entry): Promise<void> {
    const turn = ++entry.turn;
    const found = await fileOf(entry.path, entry.note);
    if (turn !== entry.turn) return;
    const text = found?.text ?? null;
    const isNew = text !== entry.text;
    Object.assign(entry, { uri: found?.uri, text });
    if (isNew) this.changed();
  }
}

/** In Windows the same disk may come as `C:` or as `c:`, and only the whole address writes it always in the same way. */
const isIn = (folder: Uri, file: Uri): boolean => file.toString().startsWith(`${folder.toString().replace(/\/$/, '')}/`);

/** Beside the note, then from the folder of the project, then anywhere in it by the end of its path, like the links of Obsidian. */
async function fileOf(path: string, note: Uri | undefined): Promise<Found | undefined> {
  const folders = workspace.workspaceFolders ?? [];
  const own = note && (workspace.getWorkspaceFolder(note)?.uri ?? Uri.joinPath(note, '..'));
  const near = [...(note ? [Uri.joinPath(note, '..', path)] : []), ...folders.map(({ uri }) => Uri.joinPath(uri, path))];
  // A note of somebody else must not reach the files outside of the project.
  const roots = [...folders.map(({ uri }) => uri), ...(own ? [own] : [])];
  const inside = near.filter((uri) => roots.some((root) => isIn(root, uri)));
  for (const uri of inside) {
    const found = await textOf(uri);
    if (found) return found;
  }
  const name = path.replaceAll('\\', '/').replace(/^(?:\.?\/)+/, '');
  if (!name.endsWith('.oak') || name.includes('..') || /[*?{}[\]]/.test(name)) return undefined;
  const [uri] = await workspace.findFiles(`**/${name}`, NOT_IN, 1);
  return uri && textOf(uri);
}

async function textOf(uri: Uri): Promise<Found | undefined> {
  if (!uri.path.endsWith('.oak')) return undefined;
  const key = uri.toString();
  const isIt = (document: TextDocument): boolean => document.uri.toString() === key;
  const open = workspace.textDocuments.find(isIt);
  if (open) return { uri: key, text: open.getText() };
  try {
    return { uri: key, text: new TextDecoder().decode(await workspace.fs.readFile(uri)) };
  } catch {
    return undefined;
  }
}
