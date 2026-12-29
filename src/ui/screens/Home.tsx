import { useEffect, type CSSProperties } from 'react';
import { GENRES, TOP, catalogueBook, genreName } from '../../lib/catalogue';
import { ahead } from '../../lib/covers';
import { DAYS, clock } from '../../lib/reminders';
import { bookOf, useStore, week } from '../../lib/store';
import type { Book } from '../../lib/types';
import { Cover, ICON, Icon, Score, Worm, WormBar, plural } from '../kit';
import { useNav } from '../nav';
import { TabTop } from '../shelf';
import { rowsOf, useFive } from './Discover';

/** Those with a cover to show come first */
const pictured = (list: Book[]) => [...list.filter((b) => b.c), ...list.filter((b) => !b.c)];
/** Overlapping covers, the first one in front */
const Pile = ({ books, w, r = 8 }: { books: Book[]; w: number; r?: number }) => <span className="pile" style={{ '--n': books.length } as CSSProperties}>{books.map((b, i) => <Cover key={b.id} b={b} w={w} r={r} style={{ '--i': i } as CSSProperties} />)}</span>;

/** The front page: one tile for each main part of the app, sized by how much it has to say */
export function Home() {
  const nav = useNav(), s = useStore(), five = useFive(s), top = five[0], r = s.reminders;
  // Smut stays off this page unless the reader chose it
  const fine = (b?: Book): b is Book => !!b && (s.genres.includes('smut') || !b.g.includes('smut'));
  const now = s.current ? bookOf(s, s.current) : undefined, { page, total } = (now && s.progress[now.id]) ?? { page: 0, total: now?.p || 300 };
  const days = week(s), count = days.filter((d) => d.read).length;
  const want = pictured(s.want.map((id) => bookOf(s, id)).filter(fine)).slice(0, 4), read = Object.keys(s.read).length;
  const buzz = pictured(rowsOf(s, 'buzz').map((x) => x.book).filter(fine)).slice(0, 3);
  const genre = s.genres[0] ?? GENRES[0].id, list = TOP[genre], ticked = list.filter((id) => s.read[id]).length;
  // The covers behind each tile are fetched now, so the next screen has them
  useEffect(() => {
    const c = (l: Book[]) => l.map((b) => b.c);
    ahead(c([...five.map((p) => p.book), ...rowsOf(s, 'buzz').slice(0, 12).map((x) => x.book), ...rowsOf(s, 'popular').slice(0, 10).map((x) => x.book), ...s.want.slice(0, 12).flatMap((id) => bookOf(s, id) ?? []), ...list.slice(0, 24).flatMap((id) => catalogueBook(id) ?? [])]));
    ahead(c(five.slice(0, 3).map((p) => p.book)), 'L');
  }, [five]); // eslint-disable-line
  return (
    <>
      <TabTop />
      <div className="sc under front">
        <div className="brand"><img src="./icon-192.png" width={32} height={32} alt="" /><h1>The Bookworm Guide</h1></div>
        {!s.genres.length && <button type="button" className="gl invite" onClick={() => nav.go({ name: 'genres' })}><span>These are popular picks. Tell us your taste for better ones.</span><b className="go">Start</b></button>}
        <div className="bento">
          <button type="button" className="bt hero" onClick={() => nav.reset({ name: 'next' })}>
            <span className="glow" aria-hidden="true"><Cover b={top.book} w={110} /></span>
            <span className="say"><b>Next read</b><span><strong>{top.book.t}</strong><span className="by">{top.book.a}</span><span>{top.why}</span><Score b={top.book} small /></span></span>
            <Pile books={five.slice(0, 3).map((p) => p.book)} w={114} r={10} />
          </button>
          {now ? (
            <button type="button" className="bt gl now" onClick={() => nav.reset({ name: 'reading' })}>
              {fine(now) && <Cover b={now} w={62} r={7} />}
              <span className="say"><b>Reading</b><span className="cut">{fine(now) ? now.t : 'Your current book'}</span><WormBar frac={page / total} /><span className="ends"><span>Page {page} of {total}</span><span>{count ? `${plural(count, 'day')} this week` : ''}</span></span></span>
            </button>
          ) : <button type="button" className="bt gl now idle" onClick={() => nav.reset({ name: 'reading' })}><span className="say"><b>Reading</b><span>Nothing on the go. Wake the worm!</span></span><Worm pose="sleep" w={112} /></button>}
          <button type="button" className="bt trend" onClick={() => nav.go({ name: 'charts', list: 'buzz' })}><b>Trending</b><span>Buzzing this week</span><Pile books={buzz} w={104} r={9} /></button>
          <button type="button" className="bt choose" onClick={() => nav.go({ name: 'choose' })}><b>Pick for me</b><span>Can’t decide?</span><Worm pose="inch" w={118} /></button>
          <button type="button" className="bt done" onClick={() => nav.list('done')}><b>Already read</b>{read ? <span className="ends"><strong>{read}</strong><span>{read === 1 ? 'book' : 'books'}</span></span> : <span className="ends"><span>Add books you know</span><Icon d={ICON.plus} size={26} w={2.2} /></span>}</button>
          <button type="button" className="bt tops" onClick={() => nav.reset({ name: 'tops' })}>
            <span className="ends"><b>Top 100</b><span>{ticked ? `${ticked} of ${list.length} read in ${genreName(genre)}` : `Lists for ${GENRES.length} genres`}</span></span>
            <span className="stand">{list.slice(0, 5).map((id) => catalogueBook(id)!).map((b) => <span key={b.id}><Cover b={b} r={7} />{s.read[b.id] && <i><Icon d={ICON.check} size={16} w={2.8} /></i>}</span>)}</span>
          </button>
          <button type="button" className="bt want" onClick={() => nav.list('want')}><b>Want to read</b><span>{s.want.length ? plural(s.want.length, 'book') : 'Save books for later'}</span>{want.length ? <Pile books={want} w={58} r={6} /> : !s.want.length && <span className="gap" aria-hidden="true"><Icon d={ICON.plus} size={24} w={2} /></span>}</button>
          <button type="button" className="bt gl rem" onClick={() => nav.go({ name: 'times' })}><b>Reminders</b><span>{r.on && r.days.length ? <><strong>{clock(r.time)}</strong>{r.days.length === 7 ? 'Every day' : [...r.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, r.days.length > 3 ? 2 : 3)).join(', ')}</> : <><strong>Off</strong>Turn on</>}</span></button>
        </div>
      </div>
    </>
  );
}
