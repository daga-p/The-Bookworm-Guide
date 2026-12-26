import { findSame } from './catalogue';
import { isbn13, isbnCore } from './editions';
import type { Book } from './types';

interface Doc { key: string; title: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number; first_publish_year?: number }

/** Live search for books outside the catalogue. Throws when there is no connection. */
export async function searchOpenLibrary(q: string, signal: AbortSignal): Promise<Book[]> {
  const n = isbnCore(q), p = new URLSearchParams({ q: n === undefined ? q : 'isbn:' + isbn13(n), limit: '12', fields: 'key,title,author_name,cover_i,number_of_pages_median,first_publish_year' });
  const r = await fetch('https://openlibrary.org/search.json?' + p, { signal });
  if (!r.ok) throw new Error('Search failed: ' + r.status);
  const { docs } = (await r.json()) as { docs: Doc[] };
  return docs.filter((d) => d.title && d.author_name?.length).map((d) => findSame(d.title, d.author_name![0]) ?? {
    id: d.key.split('/').pop()!, t: d.title, a: d.author_name![0], y: d.first_publish_year ?? 0, c: d.cover_i ?? 0, p: d.number_of_pages_median ?? 0, g: [], th: [],
  });
}
