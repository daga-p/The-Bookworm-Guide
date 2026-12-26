import raw from '../data/links.json';
import { BOOKS, LISTS, TOP, bestRank, catalogueBook, fold, genreName } from './catalogue';
import { bookOf, isOff } from './store';
import type { Book, GenreId, State } from './types';

/**
 * How suggestions work. Everything runs on the reader's own device.
 * 1. Every book the reader has touched becomes evidence for or against (seedsOf).
 * 2. The evidence adds up to a taste: genres, themes and authors (tasteOf).
 * 3. Each unread book is scored by how closely it is linked to those books, how well it fits
 *    the taste, and, a little, by how well known and well rated it is (judge).
 * 4. The first few are chosen as a set, so they follow the reader's mix of genres (varied).
 * Book-to-book links come from scripts/build_links.py. scripts/score_engine.ts measures the result.
 */
export interface Pick { book: Book; why: string; src?: Book; score: number }

/** How much each part counts. Tuned with scripts/score_engine.ts. */
export const WEIGHTS = { links: 6, genre: 1.5, theme: 0.5, author: 2, known: 0.4, quality: 0.3, top: 0.2, buzz: 0.25 };
/** What one book says about the reader */
export const SAYS = { loved: 1, liked: 0.6, read: 0.35, want: 0.45, current: 0.45, no: -0.7, genre: -0.5, off: -0.1 };

// ---- how alike two books are
const links = raw as unknown as { ids: string[]; near: Record<string, [number, number][]> };
const near = new Map<string, Map<string, number>>();
/** Likeness of one book to every book in the catalogue, kept so that long shelves stay quick */
const rows = new Map<string, Float32Array>(), place = new Map(BOOKS.map((b, i) => [b.id, i]));
/** Links work both ways. Exported so that the engine can be tested on links that leave the test readers out. */
export function useLinks({ ids, near: all }: typeof links) {
  near.clear(); rows.clear();
  const put = (a: string, b: string, v: number) => { const m = near.get(a) ?? new Map<string, number>(); m.set(b, Math.max(m.get(b) ?? 0, v)); near.set(a, m); };
  for (const [a, list] of Object.entries(all)) for (const [i, v] of list) { put(a, ids[i], v / 100); put(ids[i], a, v / 100); }
}
useLinks(links);

const themeShare = new Map<string, number>();
for (const b of BOOKS) for (const t of b.th) themeShare.set(t, (themeShare.get(t) ?? 0) + 1 / BOOKS.length);
/** An author's name without accents, capitals and spaces. Kept per book, because likeness asks for it for every pair. */
const names = new WeakMap<Book, string>();
const writer = (b: Book) => { let n = names.get(b); if (n === undefined) names.set(b, n = fold(b.a).replace(/ /g, '')); return n; };
const byWriter = new Map<string, Book[]>();
for (const b of BOOKS) byWriter.set(writer(b), [...(byWriter.get(writer(b)) ?? []), b]);

/** From 0 to 1: hand-made links, then links from readers and subjects, helped by a shared author or rare shared themes */
export function likeness(a: Book, b: Book): number {
  const made = a.like?.includes(b.id) || b.like?.includes(a.id) ? 0.8 : 0;
  const themes = a.th.filter((t) => b.th.includes(t)).reduce((n, t) => n - Math.log(themeShare.get(t) ?? 1), 0);
  const genre = a.g.some((g) => b.g.includes(g));
  return Math.min(1, Math.max(made, near.get(a.id)?.get(b.id) ?? 0) + (writer(a) === writer(b) ? 0.3 : 0) + (genre ? 0.03 + Math.min(0.15, themes / 40) : 0));
}

function alike(a: Book, b: Book): number {
  const i = place.get(b.id); if (i === undefined || !place.has(a.id)) return likeness(a, b);
  let row = rows.get(a.id);
  if (!row) rows.set(a.id, row = Float32Array.from(BOOKS, (x) => likeness(a, x)));
  return row[i];
}

// ---- what the reader has told us
interface Seed { b: Book; w: number; kind: keyof typeof SAYS; via: Book[] }
const YEAR = 365.25 * 864e5;
/** Tastes move: a book finished long ago counts for less, down to half. Without a date it sits in between. */
const fresh = (on: string) => { const t = Date.parse(on); return Number.isNaN(t) ? 0.75 : 0.5 + 0.5 * 0.5 ** (Math.max(0, Date.now() - t) / YEAR / 2); };

function seedsOf(s: State): Seed[] {
  const out: Seed[] = [], seen = new Set<string>();
  const add = (id: string, kind: Seed['kind'], k = 1) => {
    const b = seen.has(id) ? undefined : bookOf(s, id); if (!b) return;
    seen.add(id);
    // A book from outside the catalogue has no genres or links, so its author's books here speak for it
    const known = !!catalogueBook(id), via = known ? [b] : byWriter.get(writer(b)) ?? [];
    out.push({ b, w: SAYS[kind] * k, kind, via });
  };
  for (const [id, e] of Object.entries(s.read)) add(id, e.r || 'read', e.r === 'no' ? 1 : fresh(e.on));
  if (s.current) add(s.current, 'current');
  for (const id of s.want) add(id, 'want');
  // Too long, wrong moment and wrong author say nothing against the book's subject
  for (const id of s.off) { const why = s.turned[id]?.why; if (!why || why === 'genre') add(id, why ? 'genre' : 'off'); }
  return out;
}

export interface Taste { seeds: Seed[]; genres: Map<GenreId, number>; themes: Map<string, number>; authors: Map<string, number>; refused: Map<GenreId, number>; weight: number }
const tastes = new WeakMap<State, Taste>();
/** The reader's taste so far. Chosen genres and authors set the start; books take over as they add up. */
export function tasteOf(s: State): Taste {
  const had = tastes.get(s); if (had) return had;
  const seeds = seedsOf(s), genres = new Map<GenreId, number>(), themes = new Map<string, number>(), authors = new Map<string, number>(), refused = new Map<GenreId, number>();
  const add = <K,>(m: Map<K, number>, k: K, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const g of s.genres) add(genres, g, 3 / s.genres.length);
  for (const a of s.authors) add(authors, fold(a).replace(/ /g, ''), 1);
  let weight = 0, themed = 0;
  for (const x of seeds) {
    if (x.w > 0) weight += x.w;
    add(authors, writer(x.b), x.kind === 'genre' ? 0 : x.w);
    // "Not my genre" is about the genre, so it counts there in full
    const w = x.kind === 'genre' ? -1 : x.w, b = x.via[0] === x.b ? x.b : undefined;
    // A chosen genre that was turned down steps back for a while, even next to a loved book
    if (x.kind === 'genre') add(refused, x.b.g[0], fresh(s.turned[x.b.id].on));
    const gs = b ? b.g : [...new Set(x.via.flatMap((v) => v.g))];
    for (const g of gs) add(genres, g, w / Math.max(1, gs.length) ** 0.5);
    if (b?.th.length) { themed += Math.abs(x.w); for (const t of b.th) add(themes, t, x.w); }
  }
  // Themes count by how much more often they turn up than they do in the catalogue
  for (const [t, n] of themes) { const usual = themeShare.get(t) ?? 0.01; themes.set(t, Math.max(-1, Math.min(1.5, (n - usual * themed) / (2 + usual * themed)))); }
  const top = Math.max(0.01, ...genres.values());
  for (const [g, n] of genres) genres.set(g, Math.max(-1, n / top));
  const taste = { seeds, genres, themes, authors, refused, weight };
  tastes.set(s, taste);
  return taste;
}

// ---- the books themselves
const raters = (b: Book) => (b.r ?? []).reduce((n, x) => n + x, 0);
const most = Math.log(1 + Math.max(...BOOKS.map(raters)));
const usualStars = BOOKS.reduce((n, b) => n + (b.r ?? []).reduce((m, x, i) => m + x * (i + 1), 0), 0) / Math.max(1, BOOKS.reduce((n, b) => n + raters(b), 0));
/** Stars held close to the usual score until enough readers agree, from about -1 to 1 */
const quality = (b: Book) => ((b.r ?? []).reduce((m, x, i) => m + x * (i + 1), 0) + 25 * usualStars) / (raters(b) + 25) - usualStars;
const known = (b: Book) => Math.log(1 + raters(b)) / most;
const buzzing = new Set(LISTS.buzz.map((r) => r.id));

const lower = (t: string) => (t === 'Second World War' ? 'the Second World War' : t.toLowerCase().replace('robots and ai', 'robots and AI'));
const BECAUSE: Partial<Record<Seed['kind'], (t: string) => string>> = {
  loved: (t) => 'Because you loved ' + t, liked: (t) => 'Because you liked ' + t, read: (t) => 'Because you read ' + t,
  want: (t) => `Goes well with ${t}, on your list`, current: (t) => `Goes well with ${t}, which you’re reading`,
};

export function judge(s: State, b: Book): Pick {
  const taste = tasteOf(s), W = WEIGHTS;
  let sum = 0, best = 0, close = 0, from: Seed | undefined;
  for (const x of taste.seeds) {
    if (x.b.id === b.id) continue;
    const own = x.via[0] === x.b;
    const like = x.via.reduce((n, v) => Math.max(n, alike(v, b) * (own ? 1 : 0.6)), 0), n = like * x.w;
    sum += n;
    if (n > best) { best = n; from = x; close = like; }
  }
  const mine = b.g.filter((g) => (taste.genres.get(g) ?? 0) > 0);
  let score = W.links * sum / Math.sqrt(1 + taste.weight);
  score += W.genre * (b.g.length ? Math.max(...b.g.map((g) => taste.genres.get(g) ?? 0)) : 0);
  score += W.theme * b.th.reduce((n, t) => n + (taste.themes.get(t) ?? 0), 0) / Math.sqrt(Math.max(1, b.th.length));
  score += W.author * Math.max(-1, Math.min(1.5, taste.authors.get(writer(b)) ?? 0));
  score += W.known * known(b) + W.quality * quality(b) + (buzzing.has(b.id) ? W.buzz : 0);
  const spot = mine.map((g) => ({ g, rank: TOP[g].indexOf(b.id) + 1 })).filter((x) => x.rank).sort((x, y) => x.rank - y.rank)[0], top = spot ?? bestRank.get(b.id);
  if (spot) score += W.top * (1 - spot.rank / 100);

  // What the reader has ruled out
  if (s.avoid.authors.includes(b.a)) score -= 20;
  if (b.g.some((g) => s.avoid.genres.includes(g))) score -= 4;
  score -= Math.min(4, 2.5 * Math.max(0, ...b.g.map((g) => taste.refused.get(g) ?? 0)));
  if (s.avoid.maxPages && b.p >= s.avoid.maxPages) score -= 4;

  // The reason names what really weighed most
  let why = '', src: Book | undefined;
  if (s.authors.includes(b.a) && !(from?.kind === 'loved' && close >= 0.6)) why = `By ${b.a}, one of your authors`;
  else if (from && close >= 0.2) { why = BECAUSE[from.kind]!(from.b.t); src = from.b; }
  const shared = b.th.filter((t) => (taste.themes.get(t) ?? 0) >= 0.4).sort((x, y) => taste.themes.get(y)! - taste.themes.get(x)!).slice(0, 2);
  if (!why && shared.length && mine.length) why = 'You often read about ' + shared.map(lower).join(' and ');
  if (!why && top) why = `Number ${top.rank} in the ${genreName(top.g)} Top 100`;
  if (!why && mine[0]) why = 'A match for ' + genreName(mine[0]).toLowerCase();
  return { book: b, why: why || 'A wild card, outside your usual genres', src, score };
}

/** Books that are only here because they're on a sales chart, often in that country's language */
const onCharts = new Set(BOOKS.filter((b) => !bestRank.has(b.id) && raters(b) < 5 && !buzzing.has(b.id) && Object.values(LISTS.best).some((c) => c.rows.some((r) => r.id === b.id))).map((b) => b.id));
/** Everything the reader could be offered, best first */
export function ranked(s: State): Pick[] {
  const here = new Set(LISTS.best[s.country].rows.map((r) => r.id));
  return BOOKS
    .filter((b) => (!onCharts.has(b.id) || here.has(b.id)) && !s.read[b.id] && !isOff(s, b.id) && s.current !== b.id && (s.genres.includes('smut') || !b.g.includes('smut')))
    .map((b) => judge(s, b)).sort((a, b) => b.score - a.score || a.book.id.localeCompare(b.book.id));
}

/** What it costs a pick to push its genre past the reader's own share of it */
const CROWD = 1.5;
/**
 * The first few picks, chosen as a set: one book per author, no more than two from the same loved book,
 * and genres in about the proportions the reader likes them, so a second favourite isn't crowded out.
 */
export function varied(list: Pick[], n = 5, s?: State): Pick[] {
  const out: Pick[] = [], taste = s && tasteOf(s), pool = list.slice(0, 150);
  const count = (f: (p: Pick) => unknown) => out.filter((p) => f(p)).length;
  const liked = [...(taste?.genres.values() ?? [])].reduce((m, x) => m + Math.max(0, x), 0);
  const share = (g: GenreId) => (liked ? Math.max(0, taste!.genres.get(g) ?? 0) / liked : 0.4);
  while (out.length < n) {
    let top: Pick | undefined, most = -Infinity;
    for (const p of pool) {
      if (out.some((o) => o.book.a === p.book.a)) continue;
      const over = p.book.g.reduce((m, g) => m + Math.max(0, count((o) => o.book.g.includes(g)) + 1 - Math.max(1, share(g) * n)), 0) / Math.max(1, p.book.g.length);
      const v = p.score - CROWD * over - (p.src && count((o) => o.src === p.src) >= 2 ? 3 : 0);
      if (v > most) { most = v; top = p; }
    }
    if (!top) break;
    out.push(top);
  }
  for (const p of list) { if (out.length >= n) break; if (!out.some((o) => o.book.a === p.book.a)) out.push(p); }
  return out;
}

/** Unread titles from the reader's Top 100s, taking turns between genres */
export function unreadTop(s: State, skip: string[] = [], n = 10): Book[] {
  const out: string[] = [], genres = s.genres.length ? s.genres : (['classics'] as const);
  for (let i = 0; i < 100 && out.length < n; i++) for (const g of genres) {
    const id = TOP[g][i];
    if (out.length < n && !s.read[id] && !s.want.includes(id) && s.current !== id && !isOff(s, id) && !skip.includes(id) && !out.includes(id)) out.push(id);
  }
  return out.map((id) => bookOf(s, id)!);
}

/** Three to follow a finished book: closeness to it leads, taste settles the rest */
export function follow(s: State, done: Book, n = 3): Pick[] {
  const r = s.read[done.id]?.r, tilt = r === 'no' ? -2 : 4;
  return varied(ranked(s).filter((p) => !s.want.includes(p.book.id)).map((p) => {
    const like = likeness(p.book, done);
    return { ...p, score: p.score + tilt * like, ...(r !== 'no' && like >= 0.2 ? { why: BECAUSE[r || 'read']!(done.t), src: undefined } : {}) };
  }).sort((a, b) => b.score - a.score), n, s);
}

export type Length = 'Any' | 'Short' | 'Medium' | 'Long';
export type Mood = 'Any' | 'Gentle' | 'Gripping' | 'Thoughtful';
/** Books without a hand-written mood get one from their first genre */
const MOOD: Record<string, Mood> = { crime: 'Gripping', horror: 'Gripping', sf: 'Gripping', fantasy: 'Gripping', smut: 'Gripping', romance: 'Gentle', funny: 'Gentle', nature: 'Gentle' };
export const moodOf = (b: Book) => (b.m as Mood) ?? MOOD[b.g[0]] ?? 'Thoughtful';
export const fits = (b: Book, len: Length) => len === 'Any' || (!!b.p && (len === 'Short' ? b.p <= 250 : len === 'Medium' ? b.p > 250 && b.p <= 400 : b.p > 400));

/** "Pick one for me": from the reader's own list, or their matches while the list is empty */
export function choose(s: State, len: Length, mood: Mood): { books: Book[]; exact: boolean } {
  const pool = s.want.length ? [...s.want].reverse().map((id) => bookOf(s, id)!).filter(Boolean) : varied(ranked(s), 12, s).map((p) => p.book);
  const both = pool.filter((b) => fits(b, len) && (mood === 'Any' || moodOf(b) === mood));
  if (both.length) return { books: both, exact: true };
  const either = pool.filter((b) => fits(b, len));
  return { books: either.length ? either : pool.filter((b) => mood === 'Any' || moodOf(b) === mood).concat(pool), exact: false };
}
