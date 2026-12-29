import { useMemo, useState } from 'react';
import { GENRES, TOP, catalogueBook, facesOf, genreName, topName } from '../../lib/catalogue';
import { average, count, useAbout } from '../../lib/about';
import { follow, judge, moodOf } from '../../lib/recommend';
import { bookOf, finishCurrent, getState, logDay, putBack, setPage, setTotal, update, useStore, week } from '../../lib/store';
import type { Book, GenreId, Rating as Rate, State } from '../../lib/types';
import { Button, Cover, Foot, ICON, Icon, RATINGS, Round, Score, Segments, Stars, Worm, WormBar, hours, plural } from '../kit';
import { useNav } from '../nav';
import type { Pick } from '../../lib/recommend';
import { Why, topLine } from './Discover';
import { BackTop, BookRow, HowWas, TabTop, useShelf } from '../shelf';
import { hasYears, isYearly } from '../../lib/yearly';
import { Years } from './Years';

export const rateName = (r: Rate) => RATINGS.find((x) => x.r === r)?.name ?? 'Read';

export function Tops() {
  const nav = useNav(), s = useStore();
  return (
    <><TabTop />
    <div className="sc under">
      <h1>Top 100</h1><p className="lead">A hundred books for every genre, two hundred classics, and bestsellers year by year. Mark what you’ve read and we’ll suggest the rest.</p>
      <div className="two">{GENRES.map((g, i) => {
        const list = TOP[g.id], n = list.filter((id) => s.read[id]).length, wide = g.id === 'classics';
        return <button type="button" key={g.id} className={`tile tall t${(i * 2 + (i >> 2)) % 5} ${wide ? 'wide' : ''}`} onClick={() => nav.go({ name: 'toplist', genre: g.id })}><b>{g.name}</b>{facesOf(g.id).map((b, k) => <Cover key={b.id} b={b} w={80} style={{ '--i': k } as React.CSSProperties} />)}<span className="n" style={{ '--w': n / list.length * 100 + '%' } as React.CSSProperties}>{n} of {list.length}<i /></span></button>;
      })}</div>
    </div></>
  );
}

type Show = 'all' | 'todo' | 'read';
/** A genre: its Top 100, or what sold in it each year */
export function TopList({ genre, yearly, onView }: { genre: GenreId; yearly?: boolean; onView: (yearly: boolean) => void }) {
  const years = hasYears(genre);
  return (
    <>
      <BackTop />
      <div className="sc under">
        <h1 className="s">{years ? genreName(genre) : topName(genre)}</h1>
        {years && <Segments label="List" value={yearly ? 'years' : 'top'} onPick={(v) => onView(v === 'years')} items={[{ id: 'top', name: 'Top 100' }, { id: 'years', name: 'Bestsellers by year' }]} />}
        {years && yearly ? <Years genre={genre} /> : <Hundred genre={genre} />}
      </div>
    </>
  );
}

function Hundred({ genre }: { genre: GenreId }) {
  const s = useStore(), [show, setShow] = useState<Show>('all');
  const n = TOP[genre].filter((id) => s.read[id]).length, of = TOP[genre].length;
  // Chosen when the filter is picked, so a book doesn't vanish from under the reader's thumb when it's marked
  const rows = useMemo(() => TOP[genre].map((id, i) => ({ b: catalogueBook(id)!, i, on: !!getState().read[id] })).filter((x) => show === 'all' || (show === 'read') === x.on), [genre, show]);
  return (
    <>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, marginTop: 4 }}><span style={{ fontSize: 88, lineHeight: 0.8, fontWeight: 600, letterSpacing: '-.06em', marginLeft: -4 }}>{n}</span><span style={{ fontSize: 17, lineHeight: 1.25, fontWeight: 500 }}>of {of}<br />read so far</span></div>
        <div style={{ margin: '8px 0' }}><WormBar frac={n / of} /></div>
        <Segments<Show> label="Show" value={show} onPick={setShow} items={[{ id: 'all', name: 'All' }, { id: 'todo', name: 'Not read' }, { id: 'read', name: 'Read' }]} />
        <ul className="hits">{rows.map(({ b, i }) => <BookRow key={b.id} b={b} rank={i + 1} />)}</ul>
        {!rows.length && <p className="lead">{show === 'read' ? 'Nothing here yet. Tap Already read on any book you know.' : 'You’ve read them all.'}</p>}
    </>
  );
}

function Rating({ stars, busy }: { stars: number[]; busy: boolean }) {
  const n = count({ stars }), top = Math.max(...stars, 1), avg = average({ stars });
  return (
    <section className="stack">
      <h2>Rating</h2>
      {n ? (
        <div className="card gl rated" role="img" aria-label={`Rated ${avg.toFixed(1)} out of 5 by ${n} ${n === 1 ? 'reader' : 'readers'}`}>
          <div><strong>{avg.toFixed(1)}</strong><Stars of={avg} /><span>{n.toLocaleString('en-GB')} {n === 1 ? 'reader' : 'readers'}<br />on Open Library</span></div>
          <div className="spread">{[5, 4, 3, 2, 1].map((k) => <span key={k}>{k}<i><i style={{ width: `${stars[k - 1] / top * 100}%` }} /></i></span>)}</div>
        </div>
      ) : !busy && <p className="small">Nobody has rated this one on Open Library yet.</p>}
    </section>
  );
}

export function BookPage({ id, found }: { id: string; found?: Book }) {
  const s = useStore(), b = bookOf(s, id) ?? found;
  const p = useMemo(() => (b ? judge(s, b) : undefined), [s, b]);
  if (!b || !p) return null;
  return <BookView key={id} id={id} b={b} p={p} />;
}

function BookView({ id, b, p }: { id: string; b: Book; p: Pick }) {
  const nav = useNav(), about = useAbout(b), x = useShelf(b), isOwn = id.startsWith('own-'), online = !isOwn && !catalogueBook(id);
  const facts = [b.p ? [String(b.p), 'pages'] : null, b.p ? [hours(b.p).replace(/^about/, 'About').replace(/^under/, 'Under'), 'to read'] : null, b.tone ? [moodOf(b), 'mood'] : null].filter(Boolean) as string[][];
  const shelves = [{ name: 'Want to read', on: x.want, tap: () => x.toWant() }, { name: 'Reading now', on: x.current, tap: () => x.start() }, { name: 'Already read', on: x.read, tap: () => x.toRead(true) }];
  return (
    <>
      <BackTop />
      <div className="sc under">
        <div className="stack c pick" style={{ gap: 6 }}><Cover b={b} w={188} r={14} className="big" style={{ marginBottom: 14 }} /><h1 className="s">{b.t}</h1>{isOwn ? <span>{b.a}</span> : <button type="button" className="link" style={{ margin: '-8px 0' }} aria-label={`All books by ${b.a}`} onClick={() => nav.go({ name: 'author', author: b.a })}>{b.a}</button>}<Score b={b} stars={about.stars} /></div>
        <div className="stack" style={{ gap: 12 }}>
          <div className="seg gl" role="group" aria-label="Your shelf">{shelves.map((k) => <button type="button" key={k.name} aria-pressed={k.on} onClick={k.tap}>{k.name}</button>)}</div>
          {x.read && <HowWas b={b} />}
          <Button onClick={() => nav.sheet({ kind: 'shop', book: b })}><Icon d={ICON.bag} size={20} />Get the book</Button>
        </div>
        {!!facts.length && <div className="facts">{facts.map(([v, y]) => <div key={y}><b>{v}</b><span>{y}</span></div>)}</div>}
        {!isOwn && <div className="stack"><h2>What it’s about</h2>{about.text ? <p style={{ fontSize: 17, lineHeight: 1.45 }}>{about.text}</p> : <p className="small">No description yet for this one.</p>}</div>}
        <div className="card gl">
          <b style={{ fontWeight: 600 }}>{isOwn ? 'Added by you' : online ? (isYearly(id) ? 'From the bestsellers by year' : 'Found on Open Library') : <Why p={p} />}</b>
          {b.tone && <span>{b.tone}</span>}
          {b.skip && <span><b>Skip it if</b> {b.skip[0].toLowerCase() + b.skip.slice(1)}</span>}
          {b.dark && <span>Dark themes. Some readers will find parts of this one distressing.</span>}
          {!b.tone && !isOwn && !online && !p.why.startsWith('Number') && topLine(b) !== b.a && <span>{topLine(b)}</span>}
        </div>
        {!isOwn && <Rating stars={about.stars} busy={about.busy} />}
        {!!b.th.length && <div className="stack"><h2>Themes</h2><div className="tags">{b.th.map((t) => <span key={t}>{t}</span>)}</div></div>}
        {!isOwn && !online && !x.read && !x.current && <Button className="plain" onClick={x.refuse}><Icon d={x.off ? ICON.spark : ICON.down} size={20} />{x.off ? 'Suggest it again' : 'Not for me'}</Button>}
      </div>
    </>
  );
}

export function Reading() {
  const nav = useNav(), s = useStore(), b = s.current ? bookOf(s, s.current) : undefined, [copy, setCopy] = useState<string | null>(null);
  if (!b) return (
    <><TabTop /><div className="sc grow under"><h1>Reading</h1>
      <div className="mid"><div style={{ marginBottom: 10 }}><Worm pose="sleep" w={190} /></div><h1 className="s">Nothing on the go</h1><p className="lead" style={{ marginBottom: 10 }}>Start a book and your progress shows up here.</p>
        <Button onClick={() => nav.go({ name: 'choose' })}>Pick for me</Button><Button className="gl" onClick={() => nav.go({ name: 'add', now: true })}>Add a book I’m reading</Button></div>
    </div></>
  );
  const { page, total } = s.progress[b.id] ?? { page: 0, total: b.p || 300 }, w = week(s), days = w.filter((d) => d.read).length, logged = w.some((d) => d.now && d.read), left = total - page;
  // Moving the page counts as reading today
  const move = (n: number) => update((st) => { const next = setPage(st, n); return n > page ? logDay(next) : next; });
  return (
    <><TabTop />
    <div className="sc under">
      <h1>Reading</h1>
      <button type="button" onClick={() => nav.open(b)} style={{ display: 'flex', gap: 18, alignItems: 'flex-end', textAlign: 'left' }}><Cover b={b} w={124} r={12} className="big" /><span className="stack" style={{ flex: 1, minWidth: 0, gap: 5, paddingBottom: 6 }}><span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-.03em', lineHeight: 1.06 }}>{b.t}</span><span style={{ color: 'var(--t2)' }}>{b.a}</span><Score b={b} /></span></button>
      <div className="stack" style={{ gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <span className="page" style={page > 999 ? { fontSize: 80 } : undefined}>{page}</span>
          <div style={{ display: 'flex', gap: 8 }}><Round d={ICON.minus} size={52} label="Back one page" onClick={() => move(page - 1)} /><button type="button" className="round gl" aria-label="Forward ten pages" style={{ width: 66, height: 52, borderRadius: 26, fontSize: 17, fontWeight: 600 }} onClick={() => move(page + 10)}>+10</button></div>
        </div>
        {copy === null ? <button type="button" className="link" aria-label={`${plural(left, 'page')} left. Change how long your copy is`} onClick={() => setCopy(String(total))}>{left ? `${plural(left, 'page')} left, ${hours(left)}` : `All ${total} pages read`}</button>
          : <form className="copy" onSubmit={(e) => { e.preventDefault(); if (+copy >= 1) update((st) => setTotal(st, +copy)); setCopy(null); }}><label>Last page of your copy<input autoFocus inputMode="numeric" value={copy} onFocus={(e) => e.target.select()} onChange={(e) => setCopy(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label><button type="submit" className="pill gl">Set</button></form>}
        <div className="slide"><WormBar frac={page / total} tall /><input type="range" aria-label="Page" aria-valuetext={`Page ${page} of ${total}`} min={0} max={total} value={page} onChange={(e) => move(+e.target.value)} /></div>
        <div className="two">
          <Button className={logged ? 'gl' : ''} disabled={logged} onClick={() => { update((st) => logDay(st)); nav.say('Logged. Even one page counts'); }}>{logged ? 'Today is logged' : 'Log today'}</Button>
          <Button className={logged ? '' : 'gl'} onClick={() => { const id = b.id, before = getState(); update((st) => finishCurrent(st)); nav.go({ name: 'finish', id, before }); }}>I finished it</Button>
        </div>
      </div>
      <div className="gl" style={{ padding: '16px 16px 18px', borderRadius: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={{ fontSize: 17, fontWeight: 600 }}>{days ? `${plural(days, 'reading day')} this week` : 'No reading days yet this week'}</span>
        <div className="wk">{w.map((d, i) => <span key={d.d} role="img" aria-label={`${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}${d.read ? ', read' : ''}${d.now ? ', today' : ''}`} className={`${d.read ? 'on' : ''} ${d.now ? 'now' : ''}`}>{'MTWTFSS'[i]}</span>)}</div>
      </div>
    </div></>
  );
}

export function Finish({ id, before }: { id: string; before: State }) {
  const nav = useNav(), s = useStore(), b = bookOf(s, id), r = s.read[id]?.r ?? '';
  const next = useMemo(() => (b ? follow(getState(), b) : []), [b, r]);
  if (!b) return null;
  const share = async () => {
    const text = `I just finished ${b.t} by ${b.a}${r === 'loved' ? ' and loved it' : ''}.`;
    try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); nav.say('Copied, ready to paste'); } catch { nav.say('Sharing isn’t available here'); }
  };
  return (
    <>
      <div className="searchtop between"><button type="button" className="cancel" onClick={() => { update((st) => ({ ...putBack(st, before), days: before.days })); nav.back(); }}>Not finished yet</button><button type="button" className="cancel" onClick={() => nav.reset({ name: 'home' })}>Done</button></div>
      <div className="sc under" style={{ paddingBottom: 130, gap: 24 }}>
        <div className="stack c" style={{ gap: 20, textAlign: 'center' }}><Cover b={b} w={150} r={14} className="big" style={{ animation: 'up .6s cubic-bezier(.2,.8,.2,1)' }} /><div className="sway" style={{ margin: '-112px 0 0 180px', position: 'relative' }}><Worm pose="happy" w={116} /></div><h1>You finished {b.t}</h1></div>
        <HowWas b={b} />
        {!!next.length && <div className="stack" style={{ gap: 14 }}><h2>Three to follow it</h2><div className="three">{next.map((p) => <button type="button" key={p.book.id} aria-label={`${p.book.t}. ${p.why}`} onClick={() => nav.open(p.book)}><Cover b={p.book} style={{ width: '100%' }} /><Score b={p.book} small /></button>)}</div></div>}
        <Button className="plain" onClick={() => void share()}><Icon d={ICON.share} size={20} />Share</Button>
      </div>
      <Foot><Button onClick={() => nav.reset({ name: 'next' })}>Find my next book</Button></Foot>
    </>
  );
}

type Tab = 'want' | 'done';
export function Library({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const nav = useNav(), s = useStore();
  const done = Object.entries(s.read).map(([id, e], i) => ({ b: bookOf(s, id)!, e, i })).sort((x, y) => y.e.on.localeCompare(x.e.on) || y.i - x.i);
  return (
    <><TabTop />
    <div className="sc grow under">
      <h1>Library</h1>
      <Segments<Tab> label="Shelf" value={tab} onPick={onTab} items={[{ id: 'want', name: `Want to read  ${s.want.length}` }, { id: 'done', name: `Already read  ${done.length}` }]} />
      {tab === 'want' && !!s.want.length && <>
        <button type="button" className="gl" onClick={() => nav.go({ name: 'choose' })} style={{ minHeight: 60, padding: '0 20px', borderRadius: 30, display: 'flex', alignItems: 'center', gap: 14, fontWeight: 600, fontSize: 17, textAlign: 'left' }}><Icon d={ICON.shuffle} />Can’t decide? Pick for me</button>
        <div className="three">{s.want.map((id) => { const b = bookOf(s, id)!; return <button type="button" key={id} className="stack" style={{ textAlign: 'left' }} aria-label={`${b.t} by ${b.a}`} onClick={() => nav.open(b)}><Cover b={b} style={{ width: '100%' }} /><Score b={b} small /><span className="small">{b.p ? plural(b.p, 'page') : b.a}</span></button>; })}</div></>}
      {tab === 'done' && !!done.length && <div className="three">{done.map(({ b, e }) => <button type="button" key={b.id} className="stack" style={{ textAlign: 'left' }} aria-label={`${b.t} by ${b.a}, ${rateName(e.r)}`} onClick={() => nav.open(b)}><Cover b={b} style={{ width: '100%' }} /><Score b={b} small /><span className="small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon size={16} w={2} d={RATINGS.find((x) => x.r === e.r)?.d ?? ICON.check} />{rateName(e.r)}</span></button>)}</div>}
      {(tab === 'want' ? !s.want.length : !done.length) && <div className="mid"><div style={{ marginBottom: 10 }}><Worm pose="sleep" w={190} /></div><h1 className="s">{tab === 'want' ? 'Your list is empty' : 'No books here yet'}</h1><p className="lead" style={{ marginBottom: 10 }}>{tab === 'want' ? 'Save a match and it waits for you here.' : 'Add the ones you’ve read and your matches get better.'}</p><Button onClick={() => (tab === 'want' ? nav.reset({ name: 'next' }) : nav.go({ name: 'add' }))}>{tab === 'want' ? 'See my matches' : 'Find books I’ve read'}</Button></div>}
    </div></>
  );
}
