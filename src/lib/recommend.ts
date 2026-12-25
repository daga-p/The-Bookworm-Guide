import { BOOKS, LISTS, TOP, bestRank, genreName } from './catalogue';
import { bookOf } from './store';
import type { Book, State } from './types';

export interface Pick { book: Book; why: string; src?: Book; score: number }

const themeCount = new Map<string, number>();
for (const b of BOOKS) for (const t of b.th) themeCount.set(t, (themeCount.get(t) ?? 0) + 1);
/** Rare shared themes say more than common ones */
const weight = (t: string) => Math.log(BOOKS.length / (themeCount.get(t) ?? 1)) / 3;

/** How alike two books are: hand-made links first, then author, shared genres and shared themes */
export function likeness(a: Book, b: Book): number {
  if (a.like?.includes(b.id) || b.like?.includes(a.id)) return 5;
  const genres = a.g.filter((g) => b.g.includes(g)).length;
  if (!genres) return 0;
  const themes = a.th.filter((t) => b.th.includes(t)).reduce((n, t) => n + weight(t), 0);
  return Math.min(4.5, genres * 0.8 + themes + (a.a === b.a ? 1.5 : 0));
}

const buzzing = new Set(LISTS.buzz.map((r) => r.id));

export function judge(s: State, b: Book): Pick {
  let score = 0, why = '', src: Book | undefined;
  const rated = { loved: [] as Book[], liked: [] as Book[], no: [] as Book[] };
  for (const [id, e] of Object.entries(s.read)) if (e.r) { const r = bookOf(s, id); if (r) rated[e.r].push(r); }
  const closest = (l: Book[]) => l.reduce<[number, Book | undefined]>((m, r) => { const n = likeness(b, r); return n > m[0] ? [n, r] : m; }, [0, undefined]);

  const [love, lovedBook] = closest(rated.loved);
  score += love * 1.3;
  if (lovedBook && love >= 2) { why = 'Because you loved ' + lovedBook.t; src = lovedBook; }
  if (s.authors.includes(b.a)) { score += 4; if (!why || love < 3.5) { why = 'By ' + b.a + ', one of your authors'; src = undefined; } }
  const [liked, likedBook] = closest(rated.liked);
  score += liked * 0.6;
  if (!why && likedBook && liked >= 2) { why = 'Because you liked ' + likedBook.t; src = likedBook; }
  score -= closest(rated.no)[0] * 0.6;

  const shared = b.g.filter((g) => s.genres.includes(g));
  score += Math.min(2, shared.length) * 2;
  const mine = shared.map((g) => ({ g, rank: TOP[g].indexOf(b.id) + 1 })).filter((x) => x.rank).sort((x, y) => x.rank - y.rank)[0];
  const top = mine ?? bestRank.get(b.id);
  if (top) score += (mine ? 1.5 : 0.5) * (1 - top.rank / 100);
  if (b.tone) score += 0.6;
  if (buzzing.has(b.id)) score += 0.5;

  if (s.avoid.authors.includes(b.a)) score -= 20;
  if (b.g.some((g) => s.avoid.genres.includes(g))) score -= 4;
  if (s.avoid.maxPages && b.p >= s.avoid.maxPages) score -= 4;

  if (!why && top) why = `Number ${top.rank} in the ${genreName(top.g)} Top 100`;
  if (!why && shared[0]) why = 'A match for ' + genreName(shared[0]).toLowerCase();
  return { book: b, why: why || 'A wild card, outside your usual genres', src, score };
}

/** Everything the reader could be offered, best first */
export function ranked(s: State): Pick[] {
  const off = new Set(s.off);
  return BOOKS
    .filter((b) => !s.read[b.id] && !off.has(b.id) && s.current !== b.id && (s.genres.includes('smut') || !b.g.includes('smut')))
    .map((b) => judge(s, b)).sort((a, b) => b.score - a.score || a.book.id.localeCompare(b.book.id));
}

/** The first few picks, kept varied: one book per author, and no single loved book or genre behind all of them */
export function varied(list: Pick[], n = 5): Pick[] {
  const out: Pick[] = [];
  const count = (f: (p: Pick) => unknown) => out.filter((p) => f(p)).length;
  for (const strict of [true, false]) for (const p of list) {
    if (out.length >= n) return out;
    if (out.includes(p) || out.some((o) => o.book.a === p.book.a)) continue;
    if (strict && ((p.src && count((o) => o.src === p.src) >= 2) || count((o) => o.book.g[0] === p.book.g[0]) >= 2)) continue;
    out.push(p);
  }
  return out;
}

/** Unread titles from the reader's Top 100s, taking turns between genres */
export function unreadTop(s: State, skip: string[] = [], n = 10): Book[] {
  const out: string[] = [], genres = s.genres.length ? s.genres : (['classics'] as const);
  for (let i = 0; i < 100 && out.length < n; i++) for (const g of genres) {
    const id = TOP[g][i];
    if (out.length < n && !s.read[id] && !s.want.includes(id) && s.current !== id && !s.off.includes(id) && !skip.includes(id) && !out.includes(id)) out.push(id);
  }
  return out.map((id) => bookOf(s, id)!);
}

/** Three to follow a finished book: closeness to it leads, taste settles the rest */
export function follow(s: State, done: Book, n = 3): Pick[] {
  const tilt = s.read[done.id]?.r === 'no' ? -1 : 2;
  return varied(ranked(s).map((p) => ({ ...p, score: p.score + tilt * likeness(p.book, done) })).filter((p) => !s.want.includes(p.book.id)).sort((a, b) => b.score - a.score), n);
}

export type Length = 'Any' | 'Short' | 'Medium' | 'Long';
export type Mood = 'Any' | 'Gentle' | 'Gripping' | 'Thoughtful';
/** Books without a hand-written mood get one from their first genre */
const MOOD: Record<string, Mood> = { crime: 'Gripping', horror: 'Gripping', sf: 'Gripping', fantasy: 'Gripping', smut: 'Gripping', romance: 'Gentle', funny: 'Gentle', nature: 'Gentle' };
export const moodOf = (b: Book) => (b.m as Mood) ?? MOOD[b.g[0]] ?? 'Thoughtful';
export const fits = (b: Book, len: Length) => len === 'Any' || (!!b.p && (len === 'Short' ? b.p <= 250 : len === 'Medium' ? b.p > 250 && b.p <= 400 : b.p > 400));

/** "Pick one for me": from the reader's own list, or their matches while the list is empty */
export function choose(s: State, len: Length, mood: Mood): { books: Book[]; exact: boolean } {
  const pool = s.want.length ? [...s.want].reverse().map((id) => bookOf(s, id)!).filter(Boolean) : varied(ranked(s), 12).map((p) => p.book);
  const both = pool.filter((b) => fits(b, len) && (mood === 'Any' || moodOf(b) === mood));
  if (both.length) return { books: both, exact: true };
  const either = pool.filter((b) => fits(b, len));
  return { books: either.length ? either : pool.filter((b) => mood === 'Any' || moodOf(b) === mood).concat(pool), exact: false };
}
