/**
 * How good are the suggestions? Takes real readers' public Open Library lists, hides a quarter of each
 * reader's books, and checks how many of the hidden ones the engine brings back near the top.
 * The links it uses are built without the readers being tested.
 *
 *   python3 scripts/build_links.py CACHE --folds CACHE/folds
 *   npx rolldown scripts/score_engine.ts --platform node -o CACHE/score.mjs && node CACHE/score.mjs CACHE/folds
 */
import { readFileSync } from 'node:fs';
import { BOOKS, GENRES, catalogueBook } from '../src/lib/catalogue';
import { mix, ranked, useLinks, varied, type Pick } from '../src/lib/recommend';
import { fresh } from '../src/lib/store';
import type { Rating, State } from '../src/lib/types';

export interface Engine { name: string; rank: (s: State) => Pick[]; five: (s: State, l: Pick[]) => Pick[] }
const readersOf = (b: { r?: number[] }) => (b.r ?? []).reduce((n, x) => n + x, 0);
const popular = [...BOOKS].sort((a, b) => readersOf(b) - readersOf(a));
export const ENGINES: Engine[] = [
  { name: 'Most read, same for everyone', rank: (s) => popular.filter((b) => !s.read[b.id]).map((book) => ({ book, why: '', score: 0 })), five: (_, l) => l.slice(0, 5) },
  { name: 'This engine', rank: ranked, five: (s) => mix(s) },
  { name: 'Taste alone, without the mix', rank: ranked, five: (s, l) => varied(l, 5, s) },
];

/** The reader as the app would know them: their genres, and the books that are not hidden */
export function reader(books: string[], r: Rating): State {
  const n = new Map<string, number>();
  for (const id of books) for (const g of catalogueBook(id)!.g) n.set(g, (n.get(g) ?? 0) + 1);
  const genres = GENRES.map((g) => g.id).filter((g) => n.has(g)).sort((a, b) => n.get(b)! - n.get(a)!);
  for (const g of ['classics', 'literary', 'fantasy'] as const) if (genres.length < 3 && !genres.includes(g)) genres.push(g);
  // Smut is only offered to readers who pick it, so it stays among their genres if they read it
  return { ...fresh(), genres: genres.filter((g, i) => i < 3 || g === 'smut'), read: Object.fromEntries(books.map((id) => [id, { r, on: '' }])) };
}

export function score(engines: Engine[], folds: string[], r: Rating, variant = 'near') {
  const sum = engines.map(() => ({ five: 0, ten: 0, twenty: 0, any: 0, n: 0, seen: new Set<string>(), genres: 0 }));
  for (const f of folds) {
    const d = JSON.parse(readFileSync(f, 'utf8'));
    useLinks({ ids: d.ids, near: d[variant] });
    for (const books of d.test as string[][]) {
      const hidden = books.filter((_, i) => i % 4 === 1), s = reader(books.filter((b) => !hidden.includes(b)), r);
      engines.forEach((e, k) => {
        const list = e.rank(s), at = hidden.map((id) => list.findIndex((p) => p.book.id === id)), five = e.five(s, list), o = sum[k];
        const share = (n: number) => at.filter((i) => i >= 0 && i < n).length / Math.min(n, hidden.length);
        o.n++; o.ten += share(10); o.twenty += share(20); o.any += +five.some((p) => hidden.includes(p.book.id));
        o.five += five.filter((p) => hidden.includes(p.book.id)).length / Math.min(5, hidden.length);
        five.forEach((p) => o.seen.add(p.book.id)); o.genres += new Set(five.map((p) => p.book.g[0])).size;
      });
    }
  }
  return engines.map((e, k) => { const o = sum[k], pc = (x: number) => +(100 * x / o.n).toFixed(1); return { engine: e.name, readers: o.n, 'hit in first 5 %': pc(o.any), 'recall 5 %': pc(o.five), 'recall 10 %': pc(o.ten), 'recall 20 %': pc(o.twenty), 'different books shown': o.seen.size, 'genres in 5': +(o.genres / o.n).toFixed(2) }; });
}

if (process.argv[1]?.includes('score')) {
  const dir = process.argv[2], folds = [0, 1, 2, 3, 4].map((i) => `${dir}/fold${i}.json`);
  for (const [r, name] of [['loved', 'Every book marked as loved'], ['', 'Books only ticked as read, no ratings']] as const) { console.log(name); console.table(score(ENGINES, folds, r)); }
}
