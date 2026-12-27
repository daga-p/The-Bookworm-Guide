import { genreName } from '../../lib/catalogue';
import type { GenreId } from '../../lib/types';
import { useYears, type YearRow } from '../../lib/yearly';
import { Button, Segments } from '../kit';
import { useNav } from '../nav';
import { BackTop, BookRow } from '../shelf';
import { Blurb, Shelf } from './Discover';

const Failed = ({ retry }: { retry: () => void }) => <div className="stack"><p className="lead">These lists couldn’t be opened.</p><Button className="gl" onClick={retry}>Try again</Button></div>;

/** The lists have no order of their own, so a shelf can open with real covers */
const pictured = (rows: YearRow[]) => [...rows].sort((a, b) => +!!b.book.c - +!!a.book.c);

/** A genre's bestsellers, one shelf a year with the latest on top */
export function Years({ genre }: { genre: GenreId }) {
  const nav = useNav(), { years, failed, retry } = useYears(genre);
  if (failed) return <Failed retry={retry} />;
  return (
    <>
      <p className="small">Bestsellers from sales charts first, then books that readers and critics picked. In no particular order. Tap a year to see why each book is there.</p>
      <div className="stack" style={{ gap: 28 }}>
        {years?.map((y) => <Shelf key={y.year} title={String(y.year)} onAll={() => nav.go({ name: 'year', genre, year: y.year })} items={[...pictured(y.sold), ...pictured(y.big)].map(({ book }) => ({ book, why: '' }))} />)}
      </div>
    </>
  );
}

const Rows = ({ rows }: { rows: YearRow[] }) => <ul className="hits">{rows.map(({ book, why }) => <BookRow key={book.id} b={book}><em>{why}</em><Blurb b={book} lines={2} link={false} /></BookRow>)}</ul>;

/** One year of a genre, with the reason each book is on the list */
export function YearList({ genre, year, onYear }: { genre: GenreId; year: number; onYear: (y: number) => void }) {
  const { years, failed, retry } = useYears(genre), y = years?.find((x) => x.year === year);
  return (
    <>
      <BackTop />
      <div className="sc under">
        <h1 className="s">{genreName(genre)} bestsellers {year}</h1>
        {years && <Segments label="Year" value={String(year)} onPick={(v) => onYear(+v)} items={years.map((x) => ({ id: String(x.year), name: String(x.year) }))} />}
        {failed && <Failed retry={retry} />}
        {y?.open && <p className="small">The final sales charts for {year} aren’t all out yet, so this list may still change.</p>}
        {y && !!y.sold.length && <Rows rows={y.sold} />}
        {y && !!y.big.length && <div className="stack" style={{ gap: 18, paddingTop: 14 }}><h2>Also big that year</h2><p className="small">Picked by readers, critics or prize juries. We found no sales chart with these on it.</p><Rows rows={y.big} /></div>}
      </div>
    </>
  );
}
