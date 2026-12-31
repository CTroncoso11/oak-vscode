import { suggestAt } from 'oak-format/engine/analysis/suggest-at.js';
import type { Picture, Suggestion, Suggestions } from 'oak-format/engine/analysis/types.js';
import { CompletionItem, CompletionItemKind, CompletionList, CompletionTriggerKind, SnippetString, type CompletionItemProvider } from 'vscode';
import { brandSuggestions } from './brands.ts';
import { blocksOf, rangeIn } from './documents.ts';

export const TRIGGERS = ['[', ':', ',', ' ', '>', '{', '"'];

/** After one of the letters that open the list, only where something must follow: a space is also the start of a free text. */
export function opensAlone(text: string, at: number, { prefix }: Suggestions): boolean {
  const line = text.slice(text.lastIndexOf('\n', at - 1) + 1, at);
  return prefix === '' && /(?:[[:,>]|\{\{)\s*$/.test(line);
}

type Glyph = Extract<Picture, { kind: 'glyph' }>['name'];

const KINDS: Record<Glyph, CompletionItemKind> = {
  node: CompletionItemKind.Class,
  zone: CompletionItemKind.Module,
  text: CompletionItemKind.Text,
  arrow: CompletionItemKind.Operator,
  key: CompletionItemKind.Property,
  word: CompletionItemKind.Keyword,
  time: CompletionItemKind.Unit,
  motion: CompletionItemKind.Event,
  packet: CompletionItemKind.Struct,
  step: CompletionItemKind.Event,
  action: CompletionItemKind.Function,
  table: CompletionItemKind.Struct,
  column: CompletionItemKind.Field,
  body: CompletionItemKind.File,
  endpoint: CompletionItemKind.Interface,
  data: CompletionItemKind.Value,
  chart: CompletionItemKind.Struct,
  style: CompletionItemKind.Color,
};

const PICTURE_KINDS = { icon: CompletionItemKind.Constant, color: CompletionItemKind.Color, ease: CompletionItemKind.Enum } as const;

const kindOf = (picture: Picture): CompletionItemKind => (picture.kind === 'glyph' ? KINDS[picture.name] : PICTURE_KINDS[picture.kind]);

const plain = (text: string): string => text.replace(/[\\$}]/g, '\\$&');

/** A snippet only when the caret does not go at the end. */
function insertOf({ insert, back = 0 }: Suggestion, written: (text: string) => string): string | SnippetString {
  const caret = insert.length - back;
  return back === 0 ? written(insert) : new SnippetString(`${plain(written(insert.slice(0, caret)))}$0${plain(written(insert.slice(caret)))}`);
}

export const suggestions: CompletionItemProvider = {
  provideCompletionItems(document, position, _token, { triggerKind }) {
    for (const block of blocksOf(document)) {
      const at = block.offsetOf(position);
      if (at === undefined) continue;
      const found = suggestAt(block.text, at);
      if (!found || (triggerKind === CompletionTriggerKind.TriggerCharacter && !opensAlone(block.text, at, found))) return undefined;
      const range = rangeIn(block, found.from, found.to);
      const items = [...found.items, ...brandSuggestions(found)].map((suggestion, order) => {
        const item = new CompletionItem({ label: suggestion.label, description: suggestion.help }, kindOf(suggestion.picture));
        item.range = range;
        item.insertText = insertOf(suggestion, (text) => block.written(text, found.from));
        // The engine already looked for what is written and gives the best first, so VS Code neither filters nor sorts.
        item.filterText = block.text.slice(found.from, at);
        item.sortText = String(order).padStart(5, '0');
        // The lines of a suggestion come with their indent.
        item.keepWhitespace = true;
        if (suggestion.picture.kind === 'color') item.documentation = suggestion.picture.value;
        if (suggestion.more) item.command = { command: 'editor.action.triggerSuggest', title: '' };
        return item;
      });
      return new CompletionList(items, true);
    }
    return undefined;
  },
};
