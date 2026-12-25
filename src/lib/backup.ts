import { findSame } from './catalogue';
import { fresh, revive } from './store';
import type { Book, Rating, State } from './types';

export const backupName = (day: string) => `bookworm-guide-${day}.json`;
export const toBackup = (s: State) => JSON.stringify({ app: 'bookworm-guide', ...s });
export function fromBackup(text: string): State | null { try { return revive(JSON.parse(text)); } catch { return null; } }

/** CSV rows, with quoted fields, doubled quotes and line breaks inside quotes */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}

export interface Import { state: State; read: number; want: number; skipped: number }

/** Goodreads' own export file. What the reader already has here always wins. */
export function fromGoodreads(s: State, text: string): Import | null {
  const [head, ...rows] = parseCsv(text);
  const col = (n: string) => head?.indexOf(n) ?? -1;
  const at = { id: col('Book Id'), t: col('Title'), a: col('Author'), r: col('My Rating'), p: col('Number of Pages'), y: col('Original Publication Year'), d: col('Date Read'), s: col('Exclusive Shelf') };
  if (at.t < 0 || at.a < 0 || at.s < 0) return null;
  const read = { ...s.read }, own = { ...s.own }, want = [...s.want], out = { read: 0, want: 0, skipped: 0 };
  const get = (r: string[], i: number) => (i < 0 ? '' : (r[i] ?? '').trim());
  for (const r of rows) {
    const t = get(r, at.t), a = get(r, at.a).replace(/\s+/g, ' '), shelf = get(r, at.s);
    if (!t || !a || !['read', 'to-read', 'currently-reading'].includes(shelf)) { out.skipped++; continue; }
    const id = findSame(t, a)?.id ?? 'gr-' + (get(r, at.id) || encodeURIComponent(t + a));
    const had = !!read[id] || want.includes(id) || s.current === id;
    if (had) { out.skipped++; continue; }
    if (id.startsWith('gr-')) own[id] = { id, t: t.replace(/\s*\([^)]*#[^)]*\)$/, ''), a, y: +get(r, at.y) || 0, c: 0, p: +get(r, at.p) || 0, g: [], th: [] } satisfies Book;
    if (shelf === 'read') {
      const n = +get(r, at.r), rating: Rating = n >= 5 ? 'loved' : n >= 3 ? 'liked' : n >= 1 ? 'no' : '';
      read[id] = { r: rating, on: get(r, at.d).replace(/\//g, '-') }; out.read++;
    } else { want.push(id); out.want++; }
  }
  return { state: { ...s, read, own, want }, ...out };
}

export const reset = () => fresh();
