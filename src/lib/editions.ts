import { BOOKS, catalogueBook, fold, surnameOf, titleKey } from './catalogue';
import type { Book } from './types';

/** Every known ISBN and other title of the catalogue's books. Large, so it's only read when books are brought in or searched. */
let isbns: Map<number, string> | undefined;
const titles = new Map<string, string[]>();
export const altTitles = new Map<string, string>();
let loading: Promise<void> | undefined;

/** 978 numbers as their nine digits, 979 numbers as those plus a billion. Undefined unless the check digit is right. */
export function isbnCore(raw: string): number | undefined {
  const s = raw.toUpperCase().replace(/[^0-9X]/g, '');
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((n, c, i) => n + (10 - i) * (c === 'X' ? 10 : +c), 0) % 11 ? undefined : +s.slice(0, 9);
  if (/^97[89]\d{10}$/.test(s)) return [...s].reduce((n, c, i) => n + +c * (i % 2 ? 3 : 1), 0) % 10 ? undefined : +s.slice(3, 12) + (s[2] === '9' ? 1e9 : 0);
  return undefined;
}
/** The 13 digits printed under the barcode */
export function isbn13(core: number): string {
  const s = (core >= 1e9 ? '979' : '978') + String(core % 1e9).padStart(9, '0');
  return s + ((10 - ([...s].reduce((n, c, i) => n + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10);
}

export const loadEditions = () => (loading ??= import('../data/editions.json').then(({ default: d }) => {
  const map = new Map<number, string>(), add = (t: string, id: string) => { const k = titleKey(t); if (k) titles.set(k, [...(titles.get(k) ?? []), id]); };
  for (const b of BOOKS) add(b.t, b.id);
  for (const [id, [packed, other]] of Object.entries(d as unknown as Record<string, [string, string[]]>)) {
    if (!catalogueBook(id)) continue;
    let n = 0;
    if (packed) for (const x of packed.split(' ')) map.set((n += parseInt(x, 36)), id);
    for (const t of other) add(t, id);
    if (other.length) altTitles.set(id, ' ' + other.map(fold).join(' '));
  }
  isbns = map;
}).catch((e) => { loading = undefined; throw e; }));

/** The catalogue's book for an ISBN, or for a title in any language we know. Call loadEditions first. */
export const bookByIsbn = (raw: string): Book | undefined => { const n = isbnCore(raw), id = n === undefined ? undefined : isbns?.get(n); return id ? catalogueBook(id) : undefined; };
/** Files write authors as "First Last", "Last, First" or "Last First", so the surname may be anywhere */
export function bookByTitle(title: string, author: string): Book | undefined {
  const words = new Set(fold(author).split(' '));
  return (titles.get(titleKey(title)) ?? []).map((id) => catalogueBook(id)!).find((b) => words.has(surnameOf(b.a)));
}
