import { catalogueBook, fold, isBuiltIn, matchKey } from './catalogue';
import { bookByIsbn, bookByTitle, isbn13, isbnCore } from './editions';
import { isOff } from './store';
import type { Book, Rating, State } from './types';

export type Shelf = 'read' | 'want' | 'now' | 'off';
export type Source = 'Goodreads' | 'StoryGraph' | 'Babelio';
export interface Row { b: Book; shelf: Shelf; r: Rating; on: string; isbn: string }
/** What a file holds, before anything is changed */
export interface Plan { from: Source; rows: Row[]; /** Already on a shelf here, so left alone */ already: number; /** Lines we can't place */ skipped: number }

/** CSV rows, with quoted fields, doubled quotes and line breaks inside quotes */
export function parseCsv(text: string, sep = ','): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}

/** Files from older sites aren't always UTF-8 */
export function decode(bytes: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const NAMED: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', oelig: 'œ', OElig: 'Œ', aelig: 'æ', AElig: 'Æ', szlig: 'ß', oslash: 'ø', Oslash: 'Ø', deg: '°' };
const MARKS: Record<string, string> = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303', cedil: '\u0327', ring: '\u030a', caron: '\u030c' };
/** Accents written as codes, such as &eacute; */
export const plain = (s: string) => s
  .replace(/&#(x[\da-f]+|\d+);/gi, (all, n: string) => { const c = /^x/i.test(n) ? parseInt(n.slice(1), 16) : +n; return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : all; })
  .replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron);/gi, (_, l: string, m: string) => (l + MARKS[m.toLowerCase()]).normalize('NFC'))
  .replace(/&([a-z]+);/gi, (all, n: string) => NAMED[n] ?? all).replace(/\s+/g, ' ').trim();

const SHELVES: Record<string, Shelf> = {
  read: 'read', 'to read': 'want', 'currently reading': 'now', 'did not finish': 'off', dnf: 'off', abandoned: 'off',
  lu: 'read', lus: 'read', 'a lire': 'want', 'non lu': 'want', 'pense bete': 'want', 'en cours': 'now', 'en cours de lecture': 'now', abandonne: 'off', abandonnes: 'off',
};
const FORMATS: { from: Source; needs: string[]; t: string; a: string; isbn: string[]; shelf: string; stars: string[]; on: string[]; pages: string[]; year: string[]; id: string }[] = [
  { from: 'Goodreads', needs: ['title', 'author', 'exclusive shelf'], t: 'title', a: 'author', isbn: ['isbn13', 'isbn'], shelf: 'exclusive shelf', stars: ['my rating'], on: ['date read'], pages: ['number of pages'], year: ['original publication year', 'year published'], id: 'book id' },
  { from: 'StoryGraph', needs: ['title', 'authors', 'read status'], t: 'title', a: 'authors', isbn: ['isbn uid', 'isbn'], shelf: 'read status', stars: ['star rating'], on: ['last date read', 'dates read'], pages: [], year: [], id: '' },
  { from: 'Babelio', needs: ['titre', 'auteur'], t: 'titre', a: 'auteur', isbn: ['isbn', 'ean'], shelf: 'statut', stars: ['note'], on: ['date de lecture', 'date de fin de lecture', 'date de fin'], pages: ['pages', 'nombre de pages'], year: [], id: '' },
];

/** Whole days only. Files also hold bare years and months, which say too little to use. */
function day(x: string): string {
  const a = /(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!.*\d{4}[/.-])/.exec(x), b = a ? null : /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(x);
  const [y, m, d] = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : ['', '', ''];
  return +y > 1900 && +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
}
const rate = (x: string): Rating => { const n = parseFloat(x.replace(',', '.')) || 0; return n >= 4.5 ? 'loved' : n >= 3 ? 'liked' : n > 0 ? 'no' : ''; };

/** Reads a file from any app we know, working out which one it came from. Null if it's something else. Call loadEditions first. */
export function readFile(s: State, text: string): Plan | null {
  const line = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0], sep = (line.match(/;/g)?.length ?? 0) > (line.match(/,/g)?.length ?? 0) ? ';' : ',';
  const [head = [], ...lines] = parseCsv(text, sep), names = head.map((h) => fold(plain(h)));
  const f = FORMATS.find((x) => x.needs.every((n) => names.includes(n)));
  if (!f) return null;
  const col = (n: string) => (n ? names.indexOf(n) : -1), cols = (ns: string[]) => ns.map(col).filter((i) => i >= 0);
  const at = { t: col(f.t), a: col(f.a), shelf: col(f.shelf), id: col(f.id), isbn: cols(f.isbn), stars: cols(f.stars), on: cols(f.on), pages: cols(f.pages), year: cols(f.year) };
  const rows: Row[] = []; let skipped = 0;
  for (const r of lines) {
    const get = (i: number) => (i < 0 ? '' : plain(r[i] ?? '')), first = (is: number[]) => is.map(get).find(Boolean) ?? '';
    const t = get(at.t), a = get(at.a), on = day(first(at.on)), stars = rate(first(at.stars));
    // Babelio's wishlist is a file of its own and may not say so on every line
    const status = fold(get(at.shelf)), shelf = SHELVES[status] ?? (f.from === 'Babelio' && !status ? (stars || on ? 'read' : 'want') : undefined);
    if (!t || !a || !shelf) { skipped++; continue; }
    const core = at.isbn.map((i) => isbnCore(get(i))).find((n) => n !== undefined), isbn = core === undefined ? '' : isbn13(core);
    const b = (isbn && bookByIsbn(isbn)) || bookByTitle(t, a) || {
      id: get(at.id) ? 'gr-' + get(at.id) : isbn ? 'isbn-' + isbn : 'own-' + encodeURIComponent(matchKey(t, a)),
      t: t.replace(/\s*\([^)]*#[^)]*\)$/, ''), a: f.from === 'StoryGraph' ? a.split(',')[0].trim() : a, y: +first(at.year) || 0, c: 0, p: Math.min(20000, +first(at.pages) || 0), g: [], th: [],
    };
    rows.push({ b, shelf, r: shelf === 'read' ? stars : '', on, isbn });
  }
  return settle(s, { from: f.from, rows, already: 0, skipped });
}

/** Drops repeats, and books the reader has already placed here: what they said in the app always wins */
export function settle(s: State, p: Plan): Plan {
  const mine = new Map(Object.values(s.own).map((b) => [matchKey(b.t, b.a), b])), seen = new Set<string>(), rows: Row[] = [];
  let already = p.already;
  for (const row of p.rows) {
    const b = isBuiltIn(row.b.id) ? row.b : s.own[row.b.id] ?? mine.get(matchKey(row.b.t, row.b.a)) ?? row.b;
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    if (s.read[b.id] || s.want.includes(b.id) || s.current === b.id || isOff(s, b.id)) { already++; continue; }
    rows.push({ ...row, b });
  }
  return { ...p, rows, already };
}
export const onShelf = (p: Plan, x: Shelf) => p.rows.filter((r) => r.shelf === x);
/** Books from outside the catalogue that haven't been looked up: no cover, no details */
export const unknown = (p: Plan) => p.rows.filter((r) => !isBuiltIn(r.b.id) && !r.b.c);

/** Adds a plan to the shelves. The app follows one book at a time, so `now` says which; the others wait on Want to read. */
export function bring(s: State, p: Plan, now = ''): State {
  const read = { ...s.read }, own = { ...s.own }, want = [...s.want], off = [...s.off]; let current = s.current, progress = s.progress;
  for (const { b, shelf, r, on } of p.rows) {
    if (!isBuiltIn(b.id)) own[b.id] = b;
    if (shelf === 'read') read[b.id] = { r, on };
    else if (shelf === 'off') off.push(b.id);
    else if (shelf === 'now' && b.id === now) { if (current) want.unshift(current); current = b.id; progress = { ...progress, [b.id]: progress[b.id] ?? { page: 0, total: b.p || 300 } }; }
    else want.push(b.id);
  }
  return { ...s, read, own, want, off, current, progress };
}

interface Found { key: string; title: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number; first_publish_year?: number; isbn?: string[] }
const BATCH = 20;
/** Asks Open Library about books we don't know, by ISBN. Sends nothing else. Throws when it can't be reached. */
export async function lookUp(s: State, p: Plan, signal: AbortSignal, step: (done: number, of: number) => void, wait = 1000): Promise<Plan> {
  const todo = unknown(p).filter((r) => r.isbn), found = new Map<string, Book>();
  for (let i = 0; i < todo.length; i += BATCH) {
    step(i, todo.length);
    if (i) await new Promise((ok) => setTimeout(ok, wait));
    const part = todo.slice(i, i + BATCH), want = new Map(part.map((r) => [isbnCore(r.isbn)!, r]));
    const q = new URLSearchParams({ q: `isbn:(${part.map((r) => r.isbn).join(' OR ')})`, limit: '60', fields: 'key,title,author_name,cover_i,number_of_pages_median,first_publish_year,isbn' });
    const ask = () => fetch('https://openlibrary.org/search.json?' + q, { signal });
    // Connections to Open Library drop now and then, so one failure isn't the end
    const r = await ask().catch(async (e) => { if (signal.aborted) throw e; await new Promise((ok) => setTimeout(ok, wait)); return ask(); });
    if (!r.ok) throw new Error('Look-up failed: ' + r.status);
    for (const d of ((await r.json()) as { docs: Found[] }).docs) for (const x of d.isbn ?? []) {
      const n = isbnCore(x), row = n === undefined ? undefined : want.get(n); if (!row || found.has(row.isbn)) continue;
      const id = d.key.split('/').pop()!, b = row.b;
      found.set(row.isbn, catalogueBook(id) ?? bookByTitle(d.title, d.author_name?.[0] ?? b.a) ?? { ...b, id, y: b.y || (d.first_publish_year ?? 0), c: d.cover_i ?? 0, p: b.p || (d.number_of_pages_median ?? 0) });
    }
  }
  return settle(s, { ...p, rows: p.rows.map((r) => { const b = r.isbn && found.get(r.isbn); return b ? { ...r, b } : r; }) });
}
