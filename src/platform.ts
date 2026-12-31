import type { Platform } from 'oak-format/engine/platform/types.js';
import { names } from 'virtual:oak-icons';

const notHere = (): never => {
  throw new Error('This part of the engine only reads texts: the drawings are made in the preview and in the Markdown worker.');
};

const known = new Map<string, Set<string>>();

/** Whether the engine has a file with this icon. */
export function hasIcon(name: string): boolean {
  const colon = name.indexOf(':');
  const family = name.slice(0, Math.max(0, colon));
  if (!Object.hasOwn(names, family)) return false;
  const icons = known.get(family) ?? new Set(names[family]?.split(' '));
  known.set(family, icons);
  return icons.has(name.slice(colon + 1));
}

/**
 * The build puts it in place of the platform of Node, so that the extension carries no layout engine. Reading a text only asks
 * whether an icon exists: which one it is does not matter, because nothing is drawn here.
 */
export const platform: Platform = {
  theme: notHere,
  icons: { resolve: (name) => (hasIcon(name) ? { kind: 'local', id: 'i-box' } : undefined), symbol: () => undefined },
  elk: notHere,
  lang: { run: (_lang, draw) => draw(), current: () => undefined },
  files: { read: notHere, resolve: notHere },
};
