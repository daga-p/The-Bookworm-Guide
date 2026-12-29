import type { Book, Country } from './types';

export interface ListRow { id: string; why: string }
/** The first `top` rows are this week's chart, and `ranked` says whether their order is the chart's own. Earlier bestsellers follow. */
export interface Best { source: string; rows: ListRow[]; top?: number; ranked?: boolean }
/** `popular` is only read by app versions up to build 3. Newer versions show the week's chart at the top of Bestsellers instead. */
export interface Lists { week: string; buzz: ListRow[]; popular: ListRow[]; best: Record<Country, Best> }
/** This week's lists, with full details of any book on them that is outside the Top 100s */
export interface Feed extends Lists { format: 1; books: Book[] }

/** Written by scripts/build_catalogue.py. New lists reach installed apps without an app update. */
const URL = 'https://raw.githubusercontent.com/daga-p/The-Bookworm-Guide/main/feed/week.json';
const KEY = 'bookworm-guide:feed', COUNTRIES: Country[] = ['uk', 'us', 'de', 'es', 'fr', 'pl'];

const str = (x: unknown): x is string => typeof x === 'string';
const rows = (x: unknown, known: (id: string) => boolean) => Array.isArray(x) && x.every((r) => r && str(r.id) && str(r.why) && known(r.id));
const isBook = (b: Book) => !!b && [b.id, b.t, b.a].every((x) => str(x) && x) && [b.y, b.c, b.p].every((x) => typeof x === 'number') && Array.isArray(b.g) && Array.isArray(b.th);

/** The feed if every part of it can be shown, otherwise null. Half a list is worse than last week's. */
export function readFeed(x: unknown, inCatalogue: (id: string) => boolean): Feed | null {
  const f = x as Feed;
  if (!f || typeof f !== 'object' || f.format !== 1 || !/^\d{4}-\d\d-\d\d$/.test(f.week) || !Array.isArray(f.books) || !f.books.every(isBook)) return null;
  const extra = new Set(f.books.map((b) => b.id)), known = (id: string) => inCatalogue(id) || extra.has(id);
  if (!rows(f.buzz, known) || !f.buzz.length || !rows(f.popular, known) || !f.best) return null;
  return COUNTRIES.every((c) => str(f.best[c]?.source) && rows(f.best[c].rows, known)) ? f : null;
}

/** The last feed that was fetched, if it is newer than the lists built into the app */
export function savedFeed(builtIn: string, inCatalogue: (id: string) => boolean): Feed | null {
  try { const f = readFeed(JSON.parse(localStorage.getItem(KEY) ?? 'null'), inCatalogue); return f && f.week > builtIn ? f : null; } catch { return null; }
}

/** Fetches the newest lists. They show the next time the app starts, so nothing moves under the reader's finger. */
export async function refreshFeed(current: string, inCatalogue: (id: string) => boolean, get: typeof fetch = fetch) {
  if (import.meta.env.VITE_BUNDLED_COVERS) return;
  try {
    const r = await get(URL, { cache: 'no-cache' }); if (!r.ok) return;
    const f = readFeed(await r.json(), inCatalogue);
    if (f && f.week > current) localStorage.setItem(KEY, JSON.stringify(f));
  } catch { /* last week's lists stay */ }
}
