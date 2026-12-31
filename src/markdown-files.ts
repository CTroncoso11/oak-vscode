import { Uri, workspace, type Disposable } from 'vscode';

/** Folders that nobody writes notes about. */
const NOT_IN = '**/{node_modules,.git}/**';

/** The texts of the files that the notes show. The preview wants them at once, so they are read before and kept. */
export class MarkdownFiles implements Disposable {
  /** Undefined while it is being read, and null when there is no file. */
  private readonly texts = new Map<string, string | null | undefined>();
  private readonly events: Disposable[];

  constructor(private readonly changed: () => void) {
    const watcher = workspace.createFileSystemWatcher('**/*.oak');
    const forget = (): void => {
      if (this.texts.size === 0) return;
      this.texts.clear();
      this.changed();
    };
    this.events = [
      watcher,
      watcher.onDidChange(forget),
      watcher.onDidCreate(forget),
      watcher.onDidDelete(forget),
      // What is written and not saved yet is shown too.
      workspace.onDidChangeTextDocument(({ document }) => document.languageId === 'oak' && forget()),
    ];
  }

  /** The text of a file, by the path that a note gives. */
  read(path: string, note: Uri | undefined): string | null | undefined {
    const key = JSON.stringify([path, note?.toString()]);
    if (!this.texts.has(key)) {
      this.texts.set(key, undefined);
      void this.find(path, note).then((text) => {
        this.texts.set(key, text);
        this.changed();
      });
    }
    return this.texts.get(key);
  }

  dispose(): void {
    this.events.forEach((event) => event.dispose());
  }

  /** Beside the note, then from the folder of the project, then anywhere in it by the end of its path, like the links of Obsidian. */
  private async find(path: string, note: Uri | undefined): Promise<string | null> {
    const folders = workspace.workspaceFolders ?? [];
    const own = note && (workspace.getWorkspaceFolder(note)?.uri ?? Uri.joinPath(note, '..'));
    const near = [...(note ? [Uri.joinPath(note, '..', path)] : []), ...folders.map(({ uri }) => Uri.joinPath(uri, path))];
    // A note of somebody else must not reach the files outside of the project.
    const inside = near.filter((uri) => [...folders.map((folder) => folder.uri), ...(own ? [own] : [])].some((folder) => uri.path.startsWith(`${folder.path.replace(/\/$/, '')}/`)));
    for (const uri of inside) {
      const text = await textOf(uri);
      if (text !== undefined) return text;
    }
    const name = path.replaceAll('\\', '/').replace(/^(?:\.?\/)+/, '');
    if (name.includes('..') || /[*?{}[\]]/.test(name)) return null;
    const [found] = await workspace.findFiles(`**/${name}`, NOT_IN, 1);
    return (found && (await textOf(found))) ?? null;
  }
}

async function textOf(uri: Uri): Promise<string | undefined> {
  if (!uri.path.endsWith('.oak')) return undefined;
  const open = workspace.textDocuments.find((document) => document.uri.toString() === uri.toString());
  if (open) return open.getText();
  try {
    return new TextDecoder().decode(await workspace.fs.readFile(uri));
  } catch {
    return undefined;
  }
}
