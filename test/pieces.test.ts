import { describe, expect, it } from 'vitest';
import { Pieces } from '../src/pieces.ts';

const SHOP = `architecture right format 4
packet order "Order"
style .hot [weight: 2]
zone shop "Shop"
  web "The web" [tech: react, class: hot]
  api "API"
web -> api -> web : web calls

animate scene
  step : "web goes" hold 1s
    send order web -> api
    set web [weight: 3]
`;

const PAGES = `pages "Shop"
page one "One"
  flow right
  a "A"
  b "B"
  a -> b
page two "Two"
  flow right
  a "Other"
  c "C"
  a -> c
`;

const pieceOf = (pieces: Pieces, name: string, line?: number) => {
  const found = pieces.all.find((piece) => piece.name === name && (line === undefined || piece.at.line === line));
  if (!found) throw new Error(`No ${name}`);
  return found;
};

function rename(text: string, name: string, next: string, line?: number): string | undefined {
  const pieces = new Pieces(text);
  const lines = text.split('\n');
  const spans = pieces.renamed(pieceOf(pieces, name, line), next);
  for (const { line: n, from, to } of spans?.toReversed() ?? []) lines[n] = `${lines[n]?.slice(0, from)}${next}${lines[n]?.slice(to)}`;
  return spans && lines.join('\n');
}

describe('Pieces', () => {
  it('finds what the text defines, with its title', () => {
    expect(new Pieces(SHOP).all.map(({ name, kind, title }) => [name, kind, title])).toEqual([
      ['order', 'packet', undefined],
      ['hot', 'style', undefined],
      ['shop', 'zones', 'Shop'],
      ['web', 'nodes', 'The web'],
      ['api', 'nodes', 'API'],
    ]);
  });

  it('says where a piece ends', () => {
    const pieces = new Pieces(SHOP);
    expect(pieces.endOf(pieceOf(pieces, 'shop'))).toBe(5);
  });

  it('gives a new name in every place, and in no text', () => {
    expect(rename(SHOP, 'web', 'front')).toBe(
      SHOP.replace('  web "The web"', '  front "The web"').replace('web -> api -> web :', 'front -> api -> front :').replace('order web -> api', 'order front -> api').replace('set web', 'set front'),
    );
  });

  it('stays in the page of the piece', () => {
    expect(rename(PAGES, 'a', 'z', 3)).toBe(PAGES.replace('  a "A"', '  z "A"').replace('a -> b', 'z -> b'));
  });

  it.each([
    ['er format 4\nentity users\n  id uuid [pk]\nentity orders\n  users uuid [fk]\nusers ||..o{ orders\n', 'users', 'people', 'er format 4\nentity people\n  id uuid [pk]\nentity orders\n  users uuid [fk]\npeople ||..o{ orders\n'],
    ['sequence format 4\nactor ana "Ana"\nservice api "API"\nana -> api : hi\nalt "x"\n  api --> ana : ok\nend\n', 'ana', 'eva', 'sequence format 4\nactor eva "Ana"\nservice api "API"\neva -> api : hi\nalt "x"\n  api --> eva : ok\nend\n'],
    ['gantt format 4\nsection "Build"\n  api "API" [start: 2027-01-04, duration: 2w]\n  web "Web" [after: api, duration: 1w]\n', 'api', 'core', 'gantt format 4\nsection "Build"\n  core "API" [start: 2027-01-04, duration: 2w]\n  web "Web" [after: core, duration: 1w]\n'],
  ])('knows the other types (%#)', (text, name, next, wanted) => {
    expect(rename(text, name, next)).toBe(wanted);
  });

  it('refuses a name that is taken, one that breaks the text, and one with two owners', () => {
    expect(rename(SHOP, 'web', 'api')).toBeUndefined();
    expect(rename(SHOP, 'web', 'two words')).toBeUndefined();
    expect(rename(SHOP, 'hot', 'cold')).toBeUndefined();
    expect(rename(SHOP.replace('packet order', 'packet web').replace('send order', 'send web'), 'web', 'front', 4)).toBeUndefined();
  });

  it('finds the word at a place, and what defines it', () => {
    const pieces = new Pieces(SHOP);
    const word = pieces.wordAt(4, SHOP.split('\n')[4]?.indexOf('hot]') ?? 0);
    expect(word?.name).toBe('hot');
    expect(pieces.named('hot', 4).map(({ kind }) => kind)).toEqual(['style']);
    expect(pieces.wordAt(9, 12)).toBeUndefined();
  });

  it('finds the piece of a drawing', () => {
    expect(new Pieces(SHOP).drawn({ id: 'api' })?.line).toBe(5);
    expect(new Pieces(PAGES).drawn({ id: 'a', page: 'two' })?.line).toBe(8);
    expect(new Pieces('mindmap format 4\nroot Idea\n  One\n  Two\n').drawn({ id: '0.1', path: 'root.children.1' })?.line).toBe(3);
    expect(new Pieces(SHOP).drawn({ id: 'nobody' })).toBeUndefined();
  });

  const PORTS = 'architecture right format 6\ntemplate service [w: 210]\n  port sql [side: right]\norders "Orders" [as: service]\nold.db "Old"\nbase "Data"\norders.sql -> base\nold.db -> base\n';

  it('knows a box that is named with one of its ports', () => {
    const pieces = new Pieces(PORTS);
    const orders = pieces.all.find(({ name }) => name === 'orders');
    expect(orders && pieces.renamed(orders, 'sales')).toEqual([
      { line: 3, from: 0, to: 6 },
      { line: 6, from: 0, to: 6 },
    ]);
    expect(pieces.wordAt(6, 3)?.name).toBe('orders');
    expect(pieces.wordAt(6, 9)).toBeUndefined();
  });

  it('does not cut a name that has a dot of its own', () => {
    const pieces = new Pieces(PORTS);
    expect(pieces.wordAt(7, 1)?.name).toBe('old.db');
    const old = pieces.all.find(({ name }) => name === 'old.db');
    expect(old && pieces.usesOf(old).map(({ line, to }) => [line, to])).toEqual([[4, 6], [7, 6]]);
  });
});
