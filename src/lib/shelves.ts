import url from '../data/shelves.txt?url';
import { BOOKS, bestRank, catalogueBook, findSame, fold, isBuiltIn } from './catalogue';
import type { Book } from './types';

/** Search over every book the app knows: its own catalogue, plus a long list built from Open Library's data by
 *  scripts/build_shelves.py. The list is large, so it's only read once the reader searches. It needs no connection. */
interface Entry { b: Book; t: string; a: string; /** both, with other titles, for matching */ all: string; /** 0 to 1, by how many readers have shelved it */ pop: number }

/** "J. K. Rowling", "JK Rowling" and "j.k. rowling" all read the same */
const plain = (s: string) => fold(s).replace(/(?<=(?:^| )\p{L}) (?=\p{L}(?: |$))/gu, '');
const full = (b: Book) => plain(b.t) + '|' + (plain(b.a.split(/,| and | & /)[0]).split(' ').pop() ?? '');

let long: Entry[] = [], loading: Promise<void> | undefined;
const enter = (b: Book, pop: number): Entry => { const t = plain(b.t), a = plain(b.a); return { b, t, a, all: ` ${t} ${a}`, pop }; };
const rankPop = (b: Book) => 0.5 + Math.max(0, 101 - (bestRank.get(b.id)?.rank ?? 100)) / 400;
let own = BOOKS.map((b) => enter(b, rankPop(b)));
export const shelvesReady = () => long.length > 0;

/** One book a line, most shelved first: number, title, author, year, cover, star counts, pages */
export function readLine(line: string): Book {
  const [n, t, a, y = '', c = '', r = '', p = ''] = line.split('\t');
  return { id: `OL${n}W`, t, a, y: +y || 0, c: +c || 0, p: +p || 0, g: [], th: [], r: r ? r.split(',').map(Number) : [0, 0, 0, 0, 0] };
}

export async function fill(text: string, pause = () => new Promise<void>((ok) => setTimeout(ok))) {
  const lines = text.split('\n'), out: Entry[] = [], seen = new Set(BOOKS.map(full)), pops = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    // A short rest now and then keeps typing smooth
    if (i % 4000 === 3999) await pause();
    const b = readLine(lines[i]), pop = 1 - i / lines.length;
    if (isBuiltIn(b.id)) { pops.set(b.id, pop); continue; }
    const k = full(b); if (seen.has(k)) continue;
    seen.add(k); out.push(enter(b, pop));
  }
  own = BOOKS.map((b) => enter(b, pops.get(b.id) ?? rankPop(b)));
  long = out;
}
export const loadShelves = () => (loading ??= fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then((t) => fill(t)).catch((e) => { loading = undefined; throw e; }));

/** A name typed in full puts that author's own books ahead of books about them */
const score = (e: Entry, q: string, author: boolean) => (author && e.a === q ? 6 : e.t === q ? 5 : e.a === q ? 4 : e.t.startsWith(q + ' ') ? 3 : e.a.includes(q) || (e.t + ' ' + e.a).startsWith(q) || (e.a + ' ' + e.t).startsWith(q) ? 2.5 : 0) + e.pop * 2;
function match(words: string[], extra: Book[], alt?: Map<string, string>): Entry[] {
  const hit = (all: string) => words.every((w) => all.includes(' ' + w) || (w.length > 3 && all.includes(w)));
  const mine = extra.filter((b) => !isBuiltIn(b.id)).map((b) => enter(b, 1)), ids = new Set(mine.map((e) => e.b.id));
  return [...mine, ...own.filter((e) => hit(e.all + (alt?.get(e.b.id) ?? ''))), ...long.filter((e) => hit(e.all))].filter((e, i) => (i < mine.length ? hit(e.all) : !ids.has(e.b.id)));
}

/** One slip of the finger: a letter missing, added, wrong or swapped */
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, x = a.length, y = b.length;
  while (i < x && a[i] === b[i]) i++;
  while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  return x - i + (y - i) <= 1 || (x - i === 1 && y - i === 1) || (x - i === 2 && y - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}
/** Mends words nothing contains, using the most read books first */
function mend(words: string[]): string[] {
  const every = [...own, ...long];
  return words.map((w) => {
    if (w.length < 4 || every.some((e) => e.all.includes(' ' + w))) return w;
    for (const e of every) for (const x of e.all.split(' ')) if (x.length > 3 && near(w, x)) return x;
    return w;
  });
}

/** Every match, best first */
export function searchShelves(q: string, extra: Book[] = [], alt?: Map<string, string>): { books: Book[]; /** What was searched for instead, after a typing slip */ as?: string } {
  let words = plain(q).split(' ').filter(Boolean), as: string | undefined;
  if (!words.length) return { books: [] };
  let found = match(words, extra, alt);
  if (!found.length) { const fixed = mend(words); if (fixed.join() !== words.join()) { found = match(fixed, extra, alt); if (found.length) { words = fixed; as = fixed.join(' '); } } }
  const joined = words.join(' ');
  const author = found.filter((e) => e.a === joined).length > 2;
  return { books: found.map((e) => [score(e, joined, author), e.b] as const).sort((x, y) => y[0] - x[0]).map((x) => x[1]), as };
}

/** Whose books these are, when the words typed are part of a name. Most books first. */
export function authorsNamed(q: string, books: Book[]): { name: string; n: number }[] {
  const words = plain(q).split(' ').filter(Boolean), by = new Map<string, { name: string; n: number }>();
  if (!words.length || words.join('').length < 3) return [];
  for (const b of books) { const k = plain(b.a), a = ' ' + k; if (!words.every((w) => a.includes(' ' + w))) continue; const e = by.get(k) ?? { name: b.a, n: 0 }; e.n++; by.set(k, e); }
  return [...by.values()].filter((x) => x.n > 1).sort((x, y) => y.n - x.n).slice(0, 3);
}
/** Everything by one author, most read first */
export function booksBy(name: string, extra: Book[] = []): Book[] {
  const k = plain(name), by = (a: string) => a === k || (a.includes(k) && a.split(' ').length > k.split(' ').length);
  const all = [...own, ...long].filter((e) => by(e.a)), ids = new Set(all.map((e) => e.b.id));
  return [...all.sort((x, y) => y.pop - x.pop).map((e) => e.b), ...extra.filter((b) => !ids.has(b.id) && plain(b.a) === k)];
}
/** Adds what a wider search found, leaving out books already there */
export function join(here: Book[], more: Book[]): Book[] {
  const ids = new Set(here.map((b) => b.id)), keys = new Set(here.map(full));
  return [...here, ...more.map((b) => catalogueBook(b.id) ?? findSame(b.t, b.a) ?? b).filter((b) => { const k = full(b); if (ids.has(b.id) || keys.has(k)) return false; ids.add(b.id); keys.add(k); return true; })];
}
