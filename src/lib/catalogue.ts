import raw from '../data/catalogue.json';
import rawMore from '../data/more.json';
import rawLists from '../data/lists.json';
import { savedFeed, type Lists } from './feed';
import type { Book, GenreId } from './types';

const data = raw as unknown as { books: Book[]; ranks: Record<GenreId, string[]>; wall: string[][]; authors: { name: string; g: GenreId[]; b: string }[] };
/** Books beyond the Top 100s and the weekly lists, there to be suggested, and where catalogue books stand in their series */
const more = rawMore as unknown as { books: Book[]; earlier: Record<string, [string, number]> };

/** In the order they are shown. `kind` stands in for a name that doesn't fit into a sentence. */
export const GENRES: { id: GenreId; name: string; kind?: string }[] = [
  { id: 'selfhelp', name: 'Self-help & personal growth' },
  { id: 'fantasy', name: 'Fantasy' }, { id: 'romantasy', name: 'Romantasy' }, { id: 'romance', name: 'Romance' }, { id: 'smut', name: 'Smut' },
  { id: 'crime', name: 'Crime and thrillers' }, { id: 'classics', name: 'Classics' }, { id: 'literary', name: 'Literary fiction' }, { id: 'sf', name: 'Science fiction' },
  { id: 'historical', name: 'Historical fiction' }, { id: 'horror', name: 'Horror' }, { id: 'funny', name: 'Witty reads', kind: 'Humour' }, { id: 'manga', name: 'Manga & graphic novels' },
  { id: 'memoir', name: 'Memoir & biography' }, { id: 'history', name: 'History' },
  { id: 'nature', name: 'Nature and science' }, { id: 'ya', name: 'Young adult' },
];
export const genreName = (id: GenreId) => GENRES.find((g) => g.id === id)!.name;
export const genreKind = (id: GenreId) => GENRES.find((g) => g.id === id)?.kind ?? genreName(id);

const inApp = new Set(data.books.map((b) => b.id)), all = [...data.books, ...more.books.filter((b) => !inApp.has(b.id))];
const builtIn = new Set(all.map((b) => b.id));
export const isBuiltIn = (id: string) => builtIn.has(id);
const bundled = rawLists as Lists, feed = savedFeed(bundled.week, isBuiltIn);
export const LISTS: Lists = feed ?? bundled;
export const BOOKS: Book[] = feed ? [...all, ...feed.books.filter((b) => !isBuiltIn(b.id))] : all;
/** The series a book belongs to and its number, if the app knows */
export const seriesOf = (b: Book) => b.s ?? more.earlier[b.id];
const YEAR = 365.25 * 864e5;
/** Out within about the last 18 months. Only the year is known for most books, so the whole of that year counts. */
export const isNew = (b: Book, now = Date.now()) => b.y >= new Date(now - 1.5 * YEAR).getFullYear();
/** In the shops already */
export const isOut = (b: Book, now = Date.now()) => (b.out ? Date.parse(b.out) <= now : b.y <= new Date(now).getFullYear());
export const TOP = data.ranks;
/** Such as "Fantasy Top 100". Classics has a longer list than the others. */
export const topName = (g: GenreId) => `${genreName(g)} Top ${TOP[g].length}`;
export const WALL = data.wall;

const byId = new Map(BOOKS.map((b) => [b.id, b]));
export const catalogueBook = (id: string) => byId.get(id);

/** The books whose covers stand for a genre: its number one, unless others were chosen */
const FACES: Partial<Record<GenreId, string[]>> = { fantasy: ['OL27495W'], classics: ['OL3140822W', 'OL10263W', 'OL61982W', 'OL29983W'] };
export const facesOf = (g: GenreId) => (FACES[g] ?? [TOP[g][0]]).map((id) => catalogueBook(id)!);

/** Best Top 100 position of each book */
export const bestRank = new Map<string, { g: GenreId; rank: number }>();
for (const g of GENRES) TOP[g.id].forEach((id, i) => { const r = bestRank.get(id); if (!r || i + 1 < r.rank) bestRank.set(id, { g: g.id, rank: i + 1 }); });

/** Authors to offer in onboarding: a hand-picked set first, then those most present in the Top 100s */
export const AUTHORS: { name: string; g: GenreId[]; b: string }[] = (() => {
  const m = new Map<string, { name: string; g: GenreId[]; b: string; n: number }>();
  for (const b of BOOKS) {
    const top = bestRank.get(b.id); if (!top) continue;
    const e = m.get(b.a) ?? { name: b.a, g: [], b: b.id, n: 0 };
    e.n += 1 + Math.max(0, 101 - top.rank) / 60;
    if (top.rank < (bestRank.get(e.b)?.rank ?? 101)) e.b = b.id;
    for (const g of b.g) if (!e.g.includes(g)) e.g.push(g);
    m.set(b.a, e);
  }
  const picked = new Set(data.authors.map((a) => a.name));
  return [...data.authors, ...[...m.values()].filter((a) => !picked.has(a.name)).sort((a, b) => b.n - a.n)];
})();

export const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const titleKey = (title: string) => fold(title.replace(/\s*[(:].*$/, '')).replace(/^(the|a|an) /, '');
export const surnameOf = (author: string) => fold(author.split(/,| and | & /)[0]).split(' ').pop() ?? '';
/** Same book across lists, searches and imports */
export const matchKey = (title: string, author: string) => titleKey(title) + '|' + surnameOf(author);
const byKey = new Map(BOOKS.map((b) => [matchKey(b.t, b.a), b]));
export const findSame = (title: string, author: string) => byKey.get(matchKey(title, author));

export function searchCatalogue(q: string, extra: Book[] = [], limit = 12, alt?: Map<string, string>): Book[] {
  const words = fold(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const scored: [number, Book][] = [];
  for (const b of [...extra, ...BOOKS]) {
    const t = fold(b.t), a = fold(b.a), all = ` ${t} ${a}${alt?.get(b.id) ?? ''}`;
    if (!words.every((w) => all.includes(' ' + w) || (w.length > 3 && all.includes(w)))) continue;
    const joined = words.join(' ');
    scored.push([(t === joined ? 5 : 0) + (t.startsWith(joined) ? 3 : 0) + (a.includes(joined) ? 2 : 0) + Math.max(0, 101 - (bestRank.get(b.id)?.rank ?? 100)) / 100, b]);
  }
  return scored.sort((x, y) => y[0] - x[0]).slice(0, limit).map((x) => x[1]);
}
