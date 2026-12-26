import { isbn13, isbnCore } from './editions';
import type { Book } from './types';

interface Doc { key: string; title: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number; first_publish_year?: number; [stars: `ratings_count_${number}`]: number | undefined }
export interface Page { books: Book[]; /** Whether there is another page after this one */ more: boolean }
const SIZE = 50;

async function ask(q: string, page: number, signal: AbortSignal, sort?: string): Promise<Page> {
  const p = new URLSearchParams({ q, limit: String(SIZE), page: String(page), fields: 'key,title,author_name,cover_i,number_of_pages_median,first_publish_year,' + [1, 2, 3, 4, 5].map((n) => 'ratings_count_' + n).join(), ...(sort && { sort }) });
  const r = await fetch('https://openlibrary.org/search.json?' + p, { signal });
  if (!r.ok) throw new Error('Search failed: ' + r.status);
  const { docs, numFound } = (await r.json()) as { docs: Doc[]; numFound: number };
  return { more: docs.length > 0 && page * SIZE < numFound, books: docs.filter((d) => d.title && d.author_name?.length).map((d) => ({
    id: d.key.split('/').pop()!, t: d.title, a: d.author_name![0], y: d.first_publish_year ?? 0, c: d.cover_i ?? 0, p: d.number_of_pages_median ?? 0, g: [], th: [], r: [1, 2, 3, 4, 5].map((n) => d[`ratings_count_${n}`] ?? 0),
  })) };
}
/** Live search, for books the app doesn't know. Fifty at a time, from page 1. Throws when there is no connection. */
export function searchOpenLibrary(q: string, page: number, signal: AbortSignal): Promise<Page> {
  const n = isbnCore(q);
  return ask(n === undefined ? q : 'isbn:' + isbn13(n), page, signal);
}
export const openLibraryBy = (author: string, page: number, signal: AbortSignal): Promise<Page> => ask(`author:"${author.replace(/["\\]/g, ' ')}"`, page, signal, 'readinglog');
