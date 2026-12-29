import builtIn from '../../feed/shops.json';
import type { Book, Country } from './types';

/**
 * `search` opens the shop's own search, with {q} (title and author), {title} or {author} filled in.
 * `track` is the partner link, once a programme has approved the app: it carries the search link as {url}.
 * `terms` says that a purchase may earn a commission, in the words that programme asks for. A shop that earns must have it, and it shows while that shop is chosen.
 */
export interface Shop { name: string; note: string; search: string; track?: string; terms?: string }
interface Shops { format: 1; date: string; shops: Record<Country, Shop[]> }

export const COUNTRIES: Record<Country, { name: string; the: string }> = {
  uk: { name: 'United Kingdom', the: 'the UK' }, us: { name: 'United States', the: 'the US' }, de: { name: 'Germany', the: 'Germany' },
  es: { name: 'Spain', the: 'Spain' }, fr: { name: 'France', the: 'France' }, pl: { name: 'Poland', the: 'Poland' },
};
export const isCountry = (x: string): x is Country => x in COUNTRIES;

/**
 * The only addresses a shop link may open, whatever feed/shops.json says. A new one needs an app update.
 * Shops for ebooks and audiobooks are left out on purpose: they should come with an update that Apple reviews.
 */
const SITES = ['uk.bookshop.org', 'bookshop.org', 'www.amazon.co.uk', 'www.amazon.com', 'www.amazon.de', 'www.amazon.es', 'www.amazon.fr', 'www.amazon.pl', 'www.genialokal.de', 'www.hugendubel.de', 'www.thalia.de', 'www.medimops.de',
  'www.casadellibro.com', 'www.fnac.com', 'www.fnac.es', 'www.leslibraires.fr', 'www.taniaksiazka.pl', 'www.empik.com', 'www.worldofbooks.com', 'www.waterstones.com', 'www.lovereading.co.uk', 'www.barnesandnoble.com'];
/** Partner networks: Awin, Tradedoubler and Adtraction */
const NETWORKS = ['www.awin1.com', 'clk.tradedoubler.com', 'clkuk.tradedoubler.com', 'clkde.tradedoubler.com', 'track.adtraction.com'];

const str = (x: unknown): x is string => typeof x === 'string' && !!x;
const opens = (link: unknown, sites: string[]) => { try { const u = new URL((link as string).replace(/\{\w+\}/g, 'x')); return u.protocol === 'https:' && !u.username && !u.port && sites.includes(u.hostname); } catch { return false; } };
/** Whether a purchase may earn a commission. Amazon has no partner link of its own: its tag goes in the search link. */
export const earns = (s: Shop) => s.track !== undefined || /[?&]tag=/.test(s.search);
const isShop = (s: Shop) => !!s && str(s.name) && str(s.note) && opens(s.search, SITES) && /\{(q|title)\}/.test(s.search)
  && (s.track === undefined || (opens(s.track, NETWORKS) && s.track.includes('{url}'))) && (earns(s) ? str(s.terms) : s.terms === undefined);

/** The file if every shop in it can be shown, otherwise null */
export function readShops(x: unknown): Shops | null {
  const f = x as Shops;
  if (!f || typeof f !== 'object' || f.format !== 1 || !/^\d{4}-\d\d-\d\d$/.test(f.date) || !f.shops) return null;
  return (Object.keys(COUNTRIES) as Country[]).every((c) => Array.isArray(f.shops[c]) && f.shops[c].length && f.shops[c].every(isShop)) ? f : null;
}

const FILE = 'https://raw.githubusercontent.com/daga-p/The-Bookworm-Guide/main/feed/shops.json', KEY = 'bookworm-guide:shops';
let now = builtIn as Shops;
/** The shops for a country, in the order to show them */
export const shopsIn = (c: Country) => now.shops[c];

/** Gets the newest shop links, so that a newly approved shop needs no app update. Offline, the last ones stay. */
export async function refreshShops(get: typeof fetch = fetch) {
  if (import.meta.env.VITE_BUNDLED_COVERS) return;
  const use = (f: Shops | null) => { if (f && f.date >= now.date) now = f; return f; };
  try { use(readShops(JSON.parse(localStorage.getItem(KEY) ?? 'null'))); } catch { /* not readable, so the built-in ones stay */ }
  try {
    const r = await get(FILE, { cache: 'no-cache' }); if (!r.ok) return;
    const f = use(readShops(await r.json())); if (f && f === now) localStorage.setItem(KEY, JSON.stringify(f));
  } catch { /* the last ones stay */ }
}

export const shopFor = (c: Country, name: string) => shopsIn(c).find((s) => s.name === name) ?? shopsIn(c)[0];
const fill = (link: string, x: Record<string, string>) => link.replace(/\{(\w+)\}/g, (all, k: string) => (k in x ? encodeURIComponent(x[k]) : all));
export function shopLink(s: Shop, b: Book) {
  const url = fill(s.search, { q: `${b.t} ${b.a}`, title: b.t, author: b.a });
  return s.track ? fill(s.track, { url }) : url;
}
