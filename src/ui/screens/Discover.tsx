import { useMemo, useRef, useState } from 'react';
import { LISTS, bestRank, genreName } from '../../lib/catalogue';
import { useAbout } from '../../lib/about';
import { choose, ranked, unreadTop, varied, type Length, type Mood, type Pick } from '../../lib/recommend';
import { COUNTRIES } from '../../lib/shops';
import { bookOf, rateBook, startBook, unread, unwant, update, useStore, wantBook } from '../../lib/store';
import type { Book, State } from '../../lib/types';
import { Button, Cover, ICON, Icon, Round, Score, Segments } from '../kit';
import { useNav } from '../nav';

export type ListName = 'buzz' | 'best' | 'popular';

export const Why = ({ p }: { p: Pick }) => <span className="why">{p.src && <Cover b={p.src} w={22} r={4} />}<span>{p.why}</span></span>;

/** A few lines on what a book is about. Tapping them opens the book. */
export function Blurb({ b, lines = 3, link = true }: { b: Book; lines?: number; link?: boolean }) {
  const nav = useNav(), { text, busy } = useAbout(b), style = { WebkitLineClamp: lines };
  if (busy && !text) return <span className="blurb wait" aria-hidden="true" style={{ height: `${lines * 1.4}em` }} />;
  if (!text) return null;
  return link ? <button type="button" className="blurb" aria-label={`About ${b.t}: ${text}`} onClick={() => nav.open(b)}><span style={style}>{text}</span><b>Read more</b></button> : <span className="blurb"><span style={style}>{text}</span></span>;
}

/** The way into search, at the top of every main screen */
export function SearchBar() {
  const nav = useNav();
  return <button type="button" className="find gl" onClick={() => nav.go({ name: 'add' })}><Icon d={ICON.search} /><span>Search any book or author</span></button>;
}

/** The same way in on screens that open from a tab, where the bar would crowd the page */
export function SearchIcon() {
  const nav = useNav(), s = useStore();
  return s.onboarded ? <Round d={ICON.search} label="Search any book or author" onClick={() => nav.go({ name: 'add' })} /> : null;
}

/** Swipeable covers. The one in front opens the book; its neighbours come forward. */
export function Deck({ picks, i, onMove }: { picks: Pick[]; i: number; onMove: (i: number) => void }) {
  const nav = useNav(), x = useRef<number | null>(null), swiped = useRef(0), n = picks.length;
  const end = (to: number) => { if (x.current === null) return; const d = to - x.current; x.current = null; if (Math.abs(d) > 40 && n > 1) { swiped.current = Date.now(); onMove((i + n + (d < 0 ? 1 : -1)) % n); } };
  return (
    <>
      <div className="deck" role="group" aria-label="Your matches" onPointerDown={(e) => { x.current = e.clientX; }} onPointerUp={(e) => end(e.clientX)} onPointerCancel={() => { x.current = null; }} onPointerLeave={(e) => e.pointerType === 'mouse' && end(e.clientX)}
        onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && n > 1) onMove((i + n + d) % n); }}>
        {picks.map((p, k) => {
          let d = k - i; if (n > 2) { if (d > n / 2) d -= n; if (d < -n / 2) d += n; }
          const far = Math.abs(d);
          return (
            <button type="button" key={p.book.id} aria-label={d ? `Show ${p.book.t}` : `Open ${p.book.t}`} tabIndex={far > 1 ? -1 : 0} aria-hidden={far > 1 || undefined}
              onClick={() => { if (Date.now() - swiped.current < 350) return; d ? onMove(k) : nav.open(p.book); }}
              style={{ transform: `translateX(${d * 176}px) scale(${far ? 0.8 : 1})`, opacity: far > 1 ? 0 : far ? 0.55 : 1, zIndex: 5 - far, pointerEvents: far > 1 ? 'none' : 'auto' }}>
              <Cover b={p.book} w={214} r={14} className="big" />
            </button>
          );
        })}
      </div>
      <div className="dots" aria-hidden="true">{picks.map((p, k) => <i key={p.book.id} className={k === i ? 'on' : ''} />)}</div>
    </>
  );
}

/** Lists with their reason, for the reader's country. Smut only shows to readers who chose it. */
export function rowsOf(s: State, list: ListName): { book: Book; why: string }[] {
  const rows = list === 'best' ? LISTS.best[s.country].rows : LISTS[list];
  return rows.map((r) => ({ book: bookOf(s, r.id)!, why: r.why })).filter((r) => r.book && (list !== 'popular' || s.genres.includes('smut') || !r.book.g.includes('smut'))).slice(0, 15);
}
export const topLine = (b: Book) => { const t = bestRank.get(b.id); return t ? `Number ${t.rank} in ${genreName(t.g)}` : b.a; };

function Shelf({ title, onAll, items }: { title: string; onAll: () => void; items: { book: Book; why: string }[] }) {
  const nav = useNav();
  if (!items.length) return null;
  return (
    <section className="shelf">
      <button type="button" onClick={onAll}>{title}<Icon d={ICON.next} size={20} w={2.2} /></button>
      <div className="row">{items.map(({ book, why }) => <button type="button" key={book.id} className="bk" aria-label={`${book.t} by ${book.a}. ${why}`} onClick={() => nav.open(book)}><Cover b={book} w={124} /><span>{why || book.t}<Score stars={book.r} small /></span></button>)}</div>
    </section>
  );
}

/** Five matches. They stay put when one is saved. When a book is rated, read or turned down, those that still fit stay and the rest make way for better ones. */
export function useFive(s: State): Pick[] {
  const held = useRef<string[]>([]);
  return useMemo(() => {
    const all = ranked(s), five = varied(all.filter((p) => !s.want.includes(p.book.id) || held.current.includes(p.book.id)), 5, s);
    const top = all.slice(0, 8), still = held.current.map((id) => top.find((p) => p.book.id === id)).filter(Boolean) as Pick[];
    const next = [...still, ...five.filter((p) => !still.some((x) => x.book.id === p.book.id || x.book.a === p.book.a))].slice(0, 5);
    held.current = next.map((p) => p.book.id);
    return next;
  }, [s.read, s.off, s.avoid, s.genres, s.authors, s.current]); // eslint-disable-line
}

/** One tap marks the book as read. The sheet that follows asks how it was, or takes it back. */
export function ReadButton({ b }: { b: Book }) {
  const nav = useNav(), s = useStore();
  const mark = () => {
    const listed = s.want.includes(b.id);
    update((st) => rateBook(st, b, ''));
    nav.sheet({ kind: 'rate', book: b, undo: () => update((st) => (listed ? wantBook(unread(st, b.id), b) : unread(st, b.id))) });
  };
  return <Button className="gl" onClick={mark}><Icon d={ICON.check} size={20} w={2.2} />Already read</Button>;
}

export function Home({ at, setAt }: { at: number; setAt: (i: number) => void }) {
  const nav = useNav(), s = useStore();
  const picks = useFive(s);
  const i = Math.min(at, picks.length - 1), p = picks[i], on = s.want.includes(p.book.id);
  const tops = useMemo(() => unreadTop(s, picks.map((x) => x.book.id)), [s, picks]);
  return (
    <div className="sc" style={{ gap: 18 }}>
      <div className="head"><h1>Next read</h1><Round d={ICON.shuffle} label="Pick one for me" onClick={() => nav.go({ name: 'choose' })} /></div>
      <SearchBar />
      <Deck picks={picks} i={i} onMove={setAt} />
      <div className="stack c pick" style={{ gap: 6 }} aria-live="polite"><h2>{p.book.t}</h2><span>{p.book.a}</span><Score stars={p.book.r} /><Why p={p} /></div>
      <div className="acts">
        <ReadButton b={p.book} />
        <Button pressed={on} onClick={() => { update((st) => (on ? unwant(st, p.book.id) : wantBook(st, p.book))); nav.say(on ? 'Removed from your list' : 'Saved to your list'); }}><Icon d={on ? ICON.check : ICON.plus} size={20} w={2.2} />{on ? 'Saved' : 'Want to read'}</Button>
        <Button className="plain" onClick={() => nav.sheet({ kind: 'off', book: p.book })}><Icon d={ICON.close} size={18} />Not for me</Button>
        <Button className="plain" onClick={() => nav.sheet({ kind: 'shop', book: p.book })}><Icon d={ICON.bag} size={20} />Get the book</Button>
      </div>
      <Blurb b={p.book} />
      <div className="stack" style={{ gap: 28, paddingTop: 14 }}>
        <Shelf title="Unread from your Top 100s" onAll={() => nav.go({ name: 'tops' })} items={tops.map((book) => ({ book, why: topLine(book) }))} />
        <Shelf title="Buzzing now" onAll={() => nav.go({ name: 'charts', list: 'buzz' })} items={rowsOf(s, 'buzz')} />
        <Shelf title={`Bestsellers in ${COUNTRIES[s.country].the}`} onAll={() => nav.go({ name: 'charts', list: 'best' })} items={rowsOf(s, 'best').map((r) => ({ ...r, why: r.why || r.book.t }))} />
        <section className="shelf">
          <button type="button" onClick={() => nav.go({ name: 'charts', list: 'popular' })}>Popular this week<Icon d={ICON.next} size={20} w={2.2} /></button>
          <div className="row" style={{ paddingBottom: 14 }}>{rowsOf(s, 'popular').slice(0, 10).map(({ book }, k) => <button type="button" key={book.id} className="rank" aria-label={`Number ${k + 1}, ${book.t} by ${book.a}`} onClick={() => nav.open(book)}><i>{k + 1}</i><Cover b={book} w={112} /></button>)}</div>
        </section>
      </div>
    </div>
  );
}

const day = (d: string) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
export function Charts({ list, onList }: { list: ListName; onList: (l: ListName) => void }) {
  const nav = useNav(), s = useStore(), rows = rowsOf(s, list);
  const note = { buzz: `Named in BookTok and book trend round-ups. Checked ${day(LISTS.week)}.`, best: `${LISTS.best[s.country].source}. In no particular order.`, popular: `Most looked up on Open Library, week of ${day(LISTS.week)}.` }[list];
  return (
    <div className="sc">
      <div className="head"><Round d={ICON.back} label="Back" onClick={nav.back} /><h1>Trending</h1><SearchIcon /></div>
      <Segments label="List" value={list} onPick={onList} items={[{ id: 'buzz', name: 'Buzzing' }, { id: 'best', name: 'Bestsellers' }, { id: 'popular', name: 'Popular' }]} />
      <p className="small">{note}</p>
      <div className="stack" style={{ gap: 18 }}>{rows.map(({ book, why }, i) => {
        const on = s.want.includes(book.id), read = !!s.read[book.id];
        return (
          <div className="item" key={book.id}>
            <button type="button" className="open" onClick={() => nav.open(book)}>{list === 'popular' && <span className="num">{i + 1}</span>}<Cover b={book} w={64} r={8} /><span className="who"><b>{book.t}</b><span>{book.a}</span><Score stars={book.r} />{why && <em>{why}</em>}<Blurb b={book} lines={2} link={false} /></span></button>
            {read ? <span className="small">Read</span> : <Round d={on ? ICON.check : ICON.plus} size={46} icon={20} label={`${on ? 'Remove' : 'Save'} ${book.t}`} pressed={on} onClick={() => update((st) => (on ? unwant(st, book.id) : wantBook(st, book)))} />}
          </div>
        );
      })}</div>
    </div>
  );
}

export function Choose() {
  const nav = useNav(), s = useStore();
  const [len, setLen] = useState<Length>('Any'), [mood, setMood] = useState<Mood>('Any'), [skip, setSkip] = useState(0);
  const { books, exact } = useMemo(() => choose(s, len, mood), [s, len, mood]);
  const b = books[skip % books.length], asked = [len, mood].filter((x) => x !== 'Any').join(' and ').toLowerCase();
  const why = !exact ? (s.want.length ? 'The closest match on your list' : 'The closest of your matches') : asked ? asked[0].toUpperCase() + asked.slice(1) + ', as you asked' : !s.want.length ? 'One of your best matches' : skip % books.length ? 'Next in line from your list' : 'Waiting on your list the longest';
  const seg = <T extends string>(a: T[]) => a.map((x) => ({ id: x, name: x }));
  return (
    <div className="sc grow" style={{ paddingBottom: 28 }}>
      <div className="head"><Round d={ICON.back} label="Back" onClick={nav.back} /><h2 style={{ flex: 1, textAlign: 'center' }}>Pick one for me</h2><SearchIcon /></div>
      <div className="mid c" aria-live="polite">
        <button type="button" aria-label={`Open ${b.t}`} onClick={() => nav.open(b)}><Cover b={b} w={150} r={12} className="big" key={b.id} /></button>
        <h1 className="s" style={{ marginTop: 10 }}>{b.t}</h1><span>{b.a}</span><Score stars={b.r} /><span style={{ fontWeight: 500 }}>{why}</span><Blurb b={b} lines={2} />
      </div>
      <Segments label="Length" value={len} onPick={(v) => { setLen(v); setSkip(0); }} items={seg<Length>(['Any', 'Short', 'Medium', 'Long'])} />
      <div style={{ marginTop: -10 }}><Segments label="Mood" value={mood} onPick={(v) => { setMood(v); setSkip(0); }} items={seg<Mood>(['Any', 'Gentle', 'Gripping', 'Thoughtful'])} /></div>
      <div className="acts">
        <ReadButton b={b} />
        <Button onClick={() => { update((st) => startBook(st, b)); nav.reset({ name: 'reading' }); }}>Start reading</Button>
        <Button className="plain" onClick={() => setSkip(skip + 1)}><Icon d={ICON.shuffle} size={20} />Show another</Button>
        <Button className="plain" onClick={() => nav.sheet({ kind: 'shop', book: b })}><Icon d={ICON.bag} size={20} />Get the book</Button>
      </div>
    </div>
  );
}
