import { useEffect, useState } from 'react';
import { catalogueBook } from './catalogue';
import type { Book, GenreId } from './types';

/** What sold in each genre, year by year. Written by scripts/build_yearly.py. */
export interface YearRow { book: Book; why: string }
export interface Year { year: number; /** From sales charts */ sold: YearRow[]; /** Big with readers, critics or prize juries, without proof of sales */ big: YearRow[]; /** The final charts aren't all out yet */ open: boolean }
interface Row { id: string; why: string; big?: 1 }
interface File { open: number[]; books: Book[]; years: Record<string, Partial<Record<GenreId, Row[]>>> }

let file: File | undefined, extra = new Map<string, Book>(), loading: Promise<void> | undefined;
/** Only read when a reader opens the yearly lists, so the app starts as fast as before */
export const loadYearly = () => (loading ??= import('../data/yearly.json').then(({ default: d }) => {
  const f = d as unknown as File; extra = new Map(f.books.map((b) => [b.id, b])); file = f;
}).catch((e) => { loading = undefined; throw e; }));

const cache = new Map<GenreId, Year[]>();
/** A genre's years, latest first. Undefined until loadYearly is done. */
export function yearsOf(g: GenreId): Year[] | undefined {
  if (!file) return undefined;
  const had = cache.get(g); if (had) return had;
  const out = Object.keys(file.years).map(Number).sort((a, b) => b - a).flatMap((year) => {
    const rows = file!.years[year][g]; if (!rows) return [];
    const pick = (big: boolean) => rows.filter((r) => !!r.big === big).map((r) => ({ book: (catalogueBook(r.id) ?? extra.get(r.id))!, why: r.why }));
    return [{ year, sold: pick(false), big: pick(true), open: file!.open.includes(year) }];
  });
  cache.set(g, out);
  return out;
}
/** Every genre has yearly lists except Classics, which hardly change from one year to the next */
export const hasYears = (g: GenreId) => g !== 'classics';
/** Whether a book is known from the yearly lists alone */
export const isYearly = (id: string) => extra.has(id);

export function useYears(g: GenreId): { years?: Year[]; failed: boolean; retry: () => void } {
  const [, redraw] = useState(0), [failed, setFailed] = useState(false), years = yearsOf(g);
  const get = () => { setFailed(false); loadYearly().then(() => redraw((n) => n + 1), () => setFailed(true)); };
  useEffect(() => { if (!years) get(); }, [g]); // eslint-disable-line
  return { years, failed, retry: get };
}
