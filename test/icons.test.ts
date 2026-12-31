import { analyze } from 'oak-format/engine/analysis/analyze.js';
import { describe, expect, it } from 'vitest';
import { searchBrands } from '../src/brands.ts';

const problemsWith = (icon: string): number => analyze(`flow right format 4\na "A" [icon: "${icon}"]\n`, 'oak').problems.length;

describe('the icons of a text', () => {
  it.each(['si:github', 'cloud:gcp-vpc', 'aws4:iot-core', 'db'])('%s is known', (icon) => expect(problemsWith(icon)).toBe(0));
  it.each(['si:nope', 'aws4:nope', 'nope:x', 'constructor:x'])('%s is told as wrong', (icon) => expect(problemsWith(icon)).toBe(1));
});

describe('searchBrands', () => {
  it('gives the exact one first, then those that start with it', () => {
    const slugs = searchBrands('github').map(([slug]) => slug);
    expect(slugs[0]).toBe('github');
    expect(slugs).toContain('githubactions');
  });

  it('looks in the names too, and gives a short list', () => {
    expect(searchBrands('Node.js').map(([slug]) => slug)).toContain('nodedotjs');
    expect(searchBrands('').length).toBe(40);
    expect(searchBrands('zzzzzz')).toEqual([]);
  });

  it('only has logos that the engine draws', () => {
    for (const [slug] of searchBrands('a')) expect(problemsWith(`si:${slug}`)).toBe(0);
  });
});
