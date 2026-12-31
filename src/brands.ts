import type { Suggestion, Suggestions } from 'oak-format/engine/analysis/types.js';
import { brands } from 'virtual:oak-icons';

const MOST = 40;

/** The logos of a search, the nearest first: those that start with it, then those that have it. */
export function searchBrands(query: string): readonly (readonly [slug: string, title: string])[] {
  const wanted = query.toLowerCase();
  const rank = ([slug, title]: readonly [string, string]): number => {
    if (slug === wanted) return 0;
    if (slug.startsWith(wanted) || title.toLowerCase().startsWith(wanted)) return 1;
    return slug.includes(wanted) || title.toLowerCase().includes(wanted) ? 2 : 3;
  };
  return brands
    .map((brand) => ({ brand, order: rank(brand) }))
    .filter(({ order }) => order < 3)
    .sort((a, b) => a.order - b.order || a.brand[0].length - b.brand[0].length)
    .slice(0, MOST)
    .map(({ brand }) => brand);
}

/** The logos that go with what is written after `si:`, which the engine leaves to who asks. A name with a colon goes in quotes, and those that are there are replaced too. */
export function brandSuggestions({ brands: query }: Suggestions): Suggestion[] {
  if (query === undefined) return [];
  return searchBrands(query).map(([slug, title]) => ({ label: `si:${slug}`, insert: `"si:${slug}"`, help: title, picture: { kind: 'icon', name: `si:${slug}` } }));
}
