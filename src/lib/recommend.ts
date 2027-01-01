import raw from '../data/links.json';
import { BOOKS, LISTS, TOP, bestRank, catalogueBook, fold, genreName, isNew, isOut, seriesOf, topName } from './catalogue';
import { COUNTRIES } from './shops';
import { bookOf, isOff } from './store';
import type { Book, GenreId, Rating, State } from './types';

/**
 * How suggestions work. Everything runs on the reader's own device.
 * 1. Every book the reader has touched becomes evidence for or against (seedsOf).
 * 2. The evidence adds up to a taste: genres, themes and authors (tasteOf).
 * 3. Each unread book is scored by how closely it is linked to those books, how well it fits
 *    the taste, and, a little, by how well known and well rated it is (judge).
 * 4. The first few are chosen as a set, so they follow the reader's mix of genres (varied).
 * 5. The five matches draw on three sources: two from taste, across every book in the app, two new bestsellers from the
 *    reader's country, and one new book that is buzzing. The new ones also have to suit the reader, and a reader who keeps
 *    turning new books down gets fewer of them (mix).
 * A series is offered in order, one book at a time.
 * Book-to-book links come from scripts/build_links.py. scripts/score_engine.ts measures the result.
 */
export interface Pick { book: Book; why: string; src?: Book; score: number; /** Which of the three sources put it among the five */ from?: Source }
/** The reader's own taste, what is selling in their country, and what is talked about */
export type Source = 'taste' | 'best' | 'buzz';

/** How much each part counts. Tuned with scripts/score_engine.ts. */
export const WEIGHTS = { links: 6, genre: 1.5, theme: 0.5, author: 2, known: 0.4, quality: 0.3, top: 0.2, buzz: 0.25 };
/** What one book says about the reader */
export const SAYS = { loved: 1, liked: 0.6, read: 0.35, want: 0.45, current: 0.45, no: -0.7, genre: -0.5, off: -0.3 };

// ---- how alike two books are
const links = raw as unknown as { ids: string[]; near: Record<string, [number, number][]> };
const near = new Map<string, Map<string, number>>();
/** Likeness of one book to every book in the catalogue, kept so that long shelves stay quick */
const rows = new Map<string, Float32Array>(), place = new Map(BOOKS.map((b, i) => [b.id, i]));
/** Books that borrow their links, found once for each set of links */
let borrowers: number[] | undefined;
/** Links work both ways. Exported so that the engine can be tested on links that leave the test readers out. */
export function useLinks({ ids, near: all }: typeof links) {
  near.clear(); rows.clear(); borrowers = undefined;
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

/** What a hand-made link is worth: one for a well-known book, and one written for a new book when it joins the lists */
const MADE = 0.8, KIN = 0.5;
/** What a book nobody has linked yet borrows from the links of the same author's other books */
const BORROWED = 0.6;
const made = (a: Book, b: Book) => (a.like?.includes(b.id) || b.like?.includes(a.id) ? MADE : a.kin?.includes(b.id) || b.kin?.includes(a.id) ? KIN : 0);
/** The author's linked books, for a book that has no links of its own */
const lenders = (b: Book) => (near.has(b.id) || b.kin ? [] : (byWriter.get(writer(b)) ?? []).filter((x) => near.has(x.id)));
const linked = (a: Book, b: Book) => Math.max(near.get(a.id)?.get(b.id) ?? 0, ...lenders(a).map((x) => BORROWED * (near.get(x.id)!.get(b.id) ?? 0)), ...lenders(b).map((x) => BORROWED * (near.get(x.id)!.get(a.id) ?? 0)));

/** From 0 to 1: hand-made links, then links from readers and subjects, helped by a shared author or rare shared themes */
export function likeness(a: Book, b: Book): number {
  const themes = a.th.filter((t) => b.th.includes(t)).reduce((n, t) => n - Math.log(themeShare.get(t) ?? 1), 0);
  const genre = a.g.some((g) => b.g.includes(g));
  return Math.min(1, Math.max(made(a, b), linked(a, b)) + (writer(a) === writer(b) ? 0.3 : 0) + (genre ? 0.03 + Math.min(0.15, themes / 40) : 0));
}

/** The same, for one book against the whole catalogue at once: most pairs share little, so only what they share is visited */
function rowOf(a: Book): Float32Array {
  let row = rows.get(a.id); if (row) return row;
  const n = BOOKS.length, th = new Float32Array(n), genre = new Uint8Array(n);
  row = new Float32Array(n);
  for (const t of a.th) { const w = -Math.log(themeShare.get(t) ?? 1); for (const i of byTheme.get(t) ?? []) th[i] += w; }
  for (const g of a.g) for (const i of byGenre.get(g) ?? []) genre[i] = 1;
  for (const [id, v] of near.get(a.id) ?? []) { const i = place.get(id); if (i !== undefined) row[i] = v; }
  for (const x of lenders(a)) for (const [id, v] of near.get(x.id)!) { const i = place.get(id); if (i !== undefined) row[i] = Math.max(row[i], BORROWED * v); }
  // Other way round: a book without links stands where its author's linked books stand
  for (const i of unlinked()) for (const x of lenders(BOOKS[i])) row[i] = Math.max(row[i], BORROWED * (near.get(x.id)!.get(a.id) ?? 0));
  const put = (i: number | undefined, v: number) => { if (i !== undefined) row![i] = Math.max(row![i], v); };
  for (const i of likedBy.get(a.id) ?? []) put(i, MADE);
  for (const id of a.like ?? []) put(place.get(id), MADE);
  for (const i of kinOf.get(a.id) ?? []) put(i, KIN);
  for (const id of a.kin ?? []) put(place.get(id), KIN);
  for (const b of byWriter.get(writer(a)) ?? []) row[place.get(b.id)!] += 0.3;
  for (let i = 0; i < n; i++) row[i] = Math.min(1, row[i] + (genre[i] ? 0.03 + Math.min(0.15, th[i] / 40) : 0));
  rows.set(a.id, row);
  return row;
}
const lookup = <K,>(of: (b: Book) => readonly K[]) => { const m = new Map<K, number[]>(); BOOKS.forEach((b, i) => { for (const k of new Set(of(b))) { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } }); return m; };
const byTheme = lookup((b) => b.th), byGenre = lookup((b) => b.g), likedBy = lookup((b) => b.like ?? []), kinOf = lookup((b) => b.kin ?? []);
const unlinked = () => (borrowers ??= BOOKS.flatMap((b, i) => (lenders(b).length ? [i] : [])));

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
  // Too long, too new, wrong moment and wrong author say nothing against the book's subject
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

/** What the reader's books say about one book: the total, and the book that speaks for it most */
interface Evidence { sum: number; close: number; from?: Seed }
const pulls = new WeakMap<State, { sum: Float64Array; close: Float64Array; from: Int32Array }>();
/** The same for the whole catalogue, worked out once per state: one pass per book on the shelf, over plain arrays */
function pullOf(s: State) {
  const had = pulls.get(s); if (had) return had;
  const n = BOOKS.length, sum = new Float64Array(n), best = new Float64Array(n), close = new Float64Array(n), from = new Int32Array(n).fill(-1), like = new Float64Array(n);
  tasteOf(s).seeds.forEach((x, k) => {
    const own = x.via[0] === x.b, self = place.get(x.b.id) ?? -1, w = x.w;
    let row: Float32Array | Float64Array = like;
    if (own) row = rowOf(x.b);
    else { like.fill(0); for (const v of x.via) { const r = rowOf(v); for (let i = 0; i < n; i++) if (r[i] > like[i]) like[i] = r[i]; } for (let i = 0; i < n; i++) like[i] *= 0.6; }
    for (let i = 0; i < n; i++) {
      if (i === self) continue;
      const v = row[i] * w;
      sum[i] += v;
      if (v > best[i]) { best[i] = v; close[i] = row[i]; from[i] = k; }
    }
  });
  const all = { sum, close, from };
  pulls.set(s, all);
  return all;
}
function evidence(s: State, b: Book): Evidence {
  const { seeds } = tasteOf(s), i = place.get(b.id);
  if (i !== undefined) { const p = pullOf(s); return { sum: p.sum[i], close: p.close[i], from: seeds[p.from[i]] }; }
  // A book from outside the catalogue has no row, so it is compared pair by pair
  let sum = 0, best = 0, close = 0, from: Seed | undefined;
  for (const x of seeds) {
    if (x.b.id === b.id) continue;
    const like = Math.max(0, ...x.via.map((v) => likeness(v, b))) * (x.via[0] === x.b ? 1 : 0.6), v = like * x.w;
    sum += v;
    if (v > best) { best = v; from = x; close = like; }
  }
  return { sum, close, from };
}

export function judge(s: State, b: Book): Pick {
  const taste = tasteOf(s), W = WEIGHTS;
  const { sum, close, from } = evidence(s, b);
  const mine = b.g.filter((g) => (taste.genres.get(g) ?? 0) > 0);
  let score = W.links * sum / Math.sqrt(1 + taste.weight);
  score += W.genre * (b.g.length ? Math.max(...b.g.map((g) => taste.genres.get(g) ?? 0)) : 0);
  score += W.theme * b.th.reduce((n, t) => n + (taste.themes.get(t) ?? 0), 0) / Math.sqrt(Math.max(1, b.th.length));
  score += W.author * Math.max(-1, Math.min(1.5, taste.authors.get(writer(b)) ?? 0));
  score += W.known * known(b) + W.quality * quality(b) + (buzzing.has(b.id) ? W.buzz : 0);
  const after = nextAfter(s, b);
  if (after) score += NEXT[after.r];
  const spot = mine.map((g) => ({ g, rank: TOP[g].indexOf(b.id) + 1 })).filter((x) => x.rank).sort((x, y) => x.rank - y.rank)[0], top = spot ?? bestRank.get(b.id);
  if (spot) score += W.top * Math.max(0, 1 - spot.rank / 100);

  // Young adult covers books for children too, so they wait until the reader shows a taste for it
  if (b.g.includes('ya') && b.g[0] !== 'romantasy' && !((taste.genres.get('ya') ?? 0) > 0)) score -= YOUNG;

  // What the reader has ruled out
  if (s.avoid.authors.includes(b.a)) score -= 20;
  if (b.g.some((g) => s.avoid.genres.includes(g))) score -= 4;
  score -= Math.min(4, 2.5 * Math.max(0, ...b.g.map((g) => taste.refused.get(g) ?? 0)));
  if (s.avoid.maxPages && b.p >= s.avoid.maxPages) score -= 4;

  // The reason names what really weighed most
  let why = '', src: Book | undefined;
  if (after) { why = `Next in the series after ${after.b.t}`; src = after.b; }
  else if (s.authors.includes(b.a) && !(from?.kind === 'loved' && close >= 0.6)) why = `By ${b.a}, one of your authors`;
  else if (from && close >= 0.2) { why = BECAUSE[from.kind]!(from.b.t); src = from.b; }
  const shared = b.th.filter((t) => (taste.themes.get(t) ?? 0) >= 0.4).sort((x, y) => taste.themes.get(y)! - taste.themes.get(x)!).slice(0, 2);
  if (!why && shared.length && mine.length) why = 'You often read about ' + shared.map(lower).join(' and ');
  if (!why && top) why = `Number ${top.rank} in the ${topName(top.g)}`;
  if (!why && mine[0]) why = 'A match for ' + genreName(mine[0]).toLowerCase();
  return { book: b, why: why || (s.genres.length ? 'A wild card, outside your usual genres' : 'A popular pick to start with'), src, score };
}

/** What a young adult book loses with a reader who hasn't shown a taste for them */
const YOUNG = 0.8;

// ---- series
/** What finishing one book adds to the next in its series */
const NEXT: Record<Rating, number> = { loved: 2, liked: 1, '': 0.6, no: 0 };
const volumes = new Map<string, { b: Book; n: number }[]>();
for (const b of BOOKS) { const at = seriesOf(b); if (at) volumes.set(at[0], [...(volumes.get(at[0]) ?? []), { b, n: at[1] }].sort((x, y) => x.n - y.n)); }
/** The last book the reader finished in this one's series, when this one comes next */
function nextAfter(s: State, b: Book): { b: Book; r: Rating } | undefined {
  const at = seriesOf(b); if (!at) return;
  const all = volumes.get(at[0])!, last = all.filter((v) => s.read[v.b.id]).pop();
  return last && at[1] === last.n + 1 ? { b: last.b, r: s.read[last.b.id].r } : undefined;
}
/** A series is offered from its first book, then one at a time, and no further once a book in it was not liked or is being read */
function inOrder(s: State, b: Book): boolean {
  const at = seriesOf(b); if (!at) return true;
  const all = volumes.get(at[0])!;
  if (all.some((v) => v.b.id === s.current || s.read[v.b.id]?.r === 'no')) return false;
  return all.some((v) => s.read[v.b.id]) ? !!nextAfter(s, b) : at[1] === 1;
}

/** Books that are only here because they're on a sales chart, often in that country's language */
const onCharts = new Set(BOOKS.filter((b) => !bestRank.has(b.id) && raters(b) < 5 && !buzzing.has(b.id) && Object.values(LISTS.best).some((c) => c.rows.some((r) => r.id === b.id))).map((b) => b.id));
/** Everything the reader could be offered, best first */
export function ranked(s: State): Pick[] {
  const here = new Set(LISTS.best[s.country].rows.map((r) => r.id));
  return BOOKS
    .filter((b) => isOut(b) && (!onCharts.has(b.id) || here.has(b.id)) && !s.read[b.id] && !isOff(s, b.id) && s.current !== b.id && (s.genres.includes('smut') || !b.g.includes('smut')) && inOrder(s, b))
    .map((b) => judge(s, b)).sort((a, b) => b.score - a.score || a.book.id.localeCompare(b.book.id));
}

/** What it costs a pick to push its genre past the reader's own share of it */
const CROWD = 1.5;
/**
 * The first few picks, chosen as a set: one book per author, no more than two from the same loved book,
 * and genres in about the proportions the reader likes them, so a second favourite isn't crowded out.
 */
export function varied(list: Pick[], n = 5, s?: State): Pick[] {
  const out: Pick[] = [], pool = shortlist(list, s), best = chooser(n, s);
  while (out.length < n) { const top = best(pool, out); if (!top) break; out.push(top); }
  for (const p of list) { if (out.length >= n) break; if (!out.some((o) => o.book.a === p.book.a)) out.push(p); }
  return out;
}
/** The best of the list, with the best few of each chosen genre in case the top is all one kind */
function shortlist(list: Pick[], s?: State): Pick[] {
  const top = new Set(list.slice(0, 150));
  for (const g of s?.genres ?? []) for (const p of list.filter((x) => x.book.g.includes(g)).slice(0, 20)) top.add(p);
  return [...top];
}
/** Picks the best next to go with those already chosen */
function chooser(n: number, s?: State) {
  const taste = s && tasteOf(s), liked = [...(taste?.genres.values() ?? [])].reduce((m, x) => m + Math.max(0, x), 0);
  const share = (g: GenreId) => (liked ? Math.max(0, taste!.genres.get(g) ?? 0) / liked : 0.4);
  return (pool: Pick[], out: Pick[]) => {
    const count = (f: (p: Pick) => unknown) => out.filter((p) => f(p)).length;
    // When everything so far is one genre, the last place goes to another the reader chose
    const only = out.length === n - 1 && s && s.genres.length > 1 && out.length > 1 ? out[0].book.g.find((g) => out.every((o) => o.book.g.includes(g))) : undefined;
    const other = (p: Pick) => !p.book.g.includes(only!) && p.book.g.some((g) => s!.genres.includes(g));
    const strict = !!only && pool.some(other);
    let top: Pick | undefined, most = -Infinity;
    for (const p of pool) {
      if (out.some((o) => o.book.a === p.book.a) || (strict && !other(p))) continue;
      const over = p.book.g.reduce((m, g) => m + Math.max(0, count((o) => o.book.g.includes(g)) + 1 - Math.max(1, share(g) * n)), 0) / Math.max(1, p.book.g.length);
      const v = p.score - CROWD * over - (p.src && count((o) => o.src === p.src) >= 2 ? 3 : 0);
      if (v > most) { most = v; top = p; }
    }
    return top;
  };
}

// ---- the five matches
/** Where each of the five comes from. A reader who keeps turning new books down moves along to the next line. */
const PLACES: Source[][] = [
  ['taste', 'best', 'buzz', 'taste', 'best'],
  ['taste', 'best', 'taste', 'buzz', 'taste'],
  ['taste', 'best', 'taste', 'taste', 'taste'],
];
/** How many more noes than yeses to new books it takes to move one line along. "Too new for me" counts as that many at once. */
const TIRED = 3;
/** The places for this reader. New books they save, read or like bring the new places back. */
export function placesOf(s: State): Source[] {
  const fresh = (id: string) => { const b = bookOf(s, id); return !!b && isNew(b); };
  const no = s.off.filter(fresh).reduce((n, id) => { const why = s.turned[id]?.why; return n + (why === 'new' ? TIRED : why === 'later' ? 0 : 1); }, 0) + Object.keys(s.read).filter((id) => s.read[id].r === 'no' && fresh(id)).length;
  const yes = [...s.want, ...(s.current ? [s.current] : []), ...Object.keys(s.read).filter((id) => s.read[id].r !== 'no')].filter(fresh).length;
  return PLACES[Math.min(PLACES.length - 1, Math.max(0, Math.floor((no - yes) / TIRED)))];
}
/** How far down its source a match may slip before it makes way for a better one */
const STAYS: Record<Source, number> = { taste: 8, best: 4, buzz: 4 };

/** The new books on this week's lists, and what to say about each. Older books that are selling again can still come from taste. */
function current(s: State): Record<'best' | 'buzz', Map<string, string>> {
  const { rows, top = rows.length } = LISTS.best[s.country], where = COUNTRIES[s.country].the;
  const fill = (list: { id: string }[], why: (i: number) => string) => { const m = new Map<string, string>(); list.forEach((r, i) => { const b = catalogueBook(r.id); if (b && isNew(b) && !m.has(r.id)) m.set(r.id, why(i)); }); return m; };
  return { best: fill(rows, (i) => (i < top ? `A bestseller in ${where} this week` : `A recent bestseller in ${where}`)), buzz: fill(LISTS.buzz, () => 'Buzzing on BookTok now') };
}

/**
 * The five matches, from three sources. New bestsellers and buzzing books still have to suit the reader: each is the one
 * that scores best for them, in a genre they like. If a source has nothing that suits, taste fills its place.
 * Matches already on show stay where they are while they still fit.
 */
export function mix(s: State, held: Pick[] = []): Pick[] {
  const taste = tasteOf(s), now = current(s), places = placesOf(s), past = new Set(s.shown), all = ranked(s).filter((p) => !past.has(p.book.id)).filter((p) => !s.want.includes(p.book.id) || held.some((h) => h.book.id === p.book.id));
  const suits = (g: GenreId) => (taste.genres.size ? (taste.genres.get(g) ?? 0) > 0 : true);
  // A book whose only case is its Top 100 rank waits behind those that match something the reader said
  const own = all.map((p) => (p.why.startsWith('Number ') ? { ...p, score: p.score - 1 } : p)).sort((a, b) => b.score - a.score);
  const listed = (k: 'best' | 'buzz') => all.filter((p) => now[k].has(p.book.id) && p.book.g.some(suits)).map((p) => {
    const fans = p.src && /^Because you (loved|liked)/.test(p.why);
    return { ...p, why: now[k].get(p.book.id)! + (fans ? `, for fans of ${p.src!.t}` : ''), src: fans ? p.src : undefined };
  });
  const from: Record<Source, Pick[]> = { taste: shortlist(own, s), best: listed('best'), buzz: listed('buzz') };
  const best = chooser(places.length, s), out: (Pick | undefined)[] = places.map((place, i) => {
    const h = held[i], k = h?.from; if (!k || (k !== place && k !== 'taste')) return;
    const p = from[k].slice(0, STAYS[k]).find((x) => x.book.id === h.book.id);
    return p && { ...p, from: k };
  });
  // The next book in a series leads, so that another book by its author can't take its place
  if (!out[0]) { const p = best(from.taste.filter((p) => nextAfter(s, p.book)), out.filter((p): p is Pick => !!p)); if (p) out[0] = { ...p, from: 'taste' }; }
  // The narrow sources choose first, so that taste doesn't use up their only match
  for (const k of ['buzz', 'best', 'taste'] as const) places.forEach((place, i) => {
    if (place !== k && !(k === 'taste' && !out[i]) || out[i]) return;
    const chosen = out.filter((p): p is Pick => !!p), p = best(from[k], chosen);
    if (p) out[i] = { ...p, from: k };
  });
  return out.filter((p): p is Pick => !!p);
}

/** How many matches are remembered as shown. After that many, the first ones may come round again. */
const REMEMBER = 100;
/** Puts these matches at the back of the queue, so that mix finds five new ones */
export const shuffle = (s: State, five: Pick[]): State => ({ ...s, shown: [...new Set([...s.shown, ...five.map((p) => p.book.id)])].slice(-REMEMBER) });

/** Unread titles from the reader's Top 100s, taking turns between genres */
export function unreadTop(s: State, skip: string[] = [], n = 10): Book[] {
  const out: string[] = [], genres = s.genres.length ? s.genres : (['classics'] as const);
  for (let i = 0, most = Math.max(...genres.map((g) => TOP[g].length)); i < most && out.length < n; i++) for (const g of genres) {
    const id = TOP[g][i];
    if (id && out.length < n && !s.read[id] && !s.want.includes(id) && s.current !== id && !isOff(s, id) && !skip.includes(id) && !out.includes(id)) out.push(id);
  }
  return out.map((id) => bookOf(s, id)!);
}

/** Three to follow a finished book: closeness to it leads, taste settles the rest */
export function follow(s: State, done: Book, n = 3): Pick[] {
  const r = s.read[done.id]?.r, tilt = r === 'no' ? -2 : 4;
  return varied(ranked(s).filter((p) => !s.want.includes(p.book.id)).map((p) => {
    const like = likeness(p.book, done);
    return { ...p, score: p.score + tilt * like, ...(r !== 'no' && like >= 0.2 && !p.why.startsWith('Next in the series') ? { why: BECAUSE[r || 'read']!(done.t), src: undefined } : {}) };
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
