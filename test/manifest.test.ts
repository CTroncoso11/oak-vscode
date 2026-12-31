import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const read = async (path: string): Promise<unknown> => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'));
const keysOf = (value: unknown): string[] => Object.keys(value as object).sort();

describe('the texts of package.json', () => {
  it('are in both languages', async () => {
    expect(keysOf(await read('package.nls.es.json'))).toEqual(keysOf(await read('package.nls.json')));
  });

  it('exist for every %name%', async () => {
    const names = [...(await readFile(new URL('../package.json', import.meta.url), 'utf8')).matchAll(/"%([\w.]+)%"/g)].map(([, name]) => name);
    const known = keysOf(await read('package.nls.json'));
    expect(names.filter((name) => name !== undefined && !known.includes(name))).toEqual([]);
  });
});
