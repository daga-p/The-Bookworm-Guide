import { useMemo, useState } from 'react';
import { GENRES, TOP, catalogueBook, genreName } from '../../lib/catalogue';
import { ENOUGH, REVIEW_SITES, average, count, useAbout } from '../../lib/about';
import { follow, judge, moodOf } from '../../lib/recommend';
import { bookOf, finishCurrent, getState, logDay, rateBook, setPage, startBook, unread, unwant, update, useStore, wantBook, week, writeNote } from '../../lib/store';
import type { Book, GenreId, Rating } from '../../lib/types';
import { Button, Cover, Foot, ICON, Icon, RATINGS, RateRow, Round, Segments, Worm, WormBar, hours, plural } from '../kit';
import { useNav } from '../nav';
import type { Pick } from '../../lib/recommend';
import { Why, topLine } from './Discover';

export const rateName = (r: Rating) => RATINGS.find((x) => x.r === r)?.name ?? 'Read';

export function Tops() {
  const nav = useNav(), s = useStore();
  const order = [...GENRES].sort((a, b) => +s.genres.includes(b.id) - +s.genres.includes(a.id));
  return (
    <div className="sc">
      <h1>Top 100</h1><p className="lead">A hundred books for every genre. Tick what you’ve read and we’ll suggest the rest.</p>
      <div className="two">{order.map((g) => {
        const n = TOP[g.id].filter((id) => s.read[id]).length, i = GENRES.indexOf(g);
        return <button type="button" key={g.id} className={`tile tall t${(i * 2 + (i >> 2)) % 5}`} onClick={() => nav.go({ name: 'toplist', genre: g.id })}><b>{g.name}</b><Cover b={catalogueBook(TOP[g.id][0])!} w={80} /><span className="n" style={{ '--w': n + '%' } as React.CSSProperties}>{n} of 100<i /></span></button>;
      })}</div>
    </div>
  );
}

type Show = 'all' | 'todo' | 'read';
export function TopList({ genre }: { genre: GenreId }) {
  const nav = useNav(), s = useStore(), [show, setShow] = useState<Show>('all');
  const n = TOP[genre].filter((id) => s.read[id]).length;
  const rows = TOP[genre].map((id, i) => ({ b: catalogueBook(id)!, i, on: !!s.read[id] })).filter((x) => show === 'all' || (show === 'read') === x.on);
  return (
    <div className="sc" style={{ gap: 16 }}>
      <div className="head"><Round d={ICON.back} label="Back" onClick={nav.back} /><h1 className="s">{genreName(genre)}</h1></div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, marginTop: 4 }}><span style={{ fontSize: 88, lineHeight: 0.8, fontWeight: 600, letterSpacing: '-.06em', marginLeft: -4 }}>{n}</span><span style={{ fontSize: 17, lineHeight: 1.25, fontWeight: 500 }}>of 100<br />read so far</span></div>
      <div style={{ margin: '12px 0' }}><WormBar frac={n / 100} /></div>
      <Segments<Show> label="Show" value={show} onPick={setShow} items={[{ id: 'all', name: 'All' }, { id: 'todo', name: 'To read' }, { id: 'read', name: 'Read' }]} />
      <div className="stack" style={{ gap: 14 }}>{rows.map(({ b, i, on }) => (
        <div className="item" key={b.id}>
          <button type="button" className="open" onClick={() => nav.open(b)}><span className="num">{i + 1}</span><Cover b={b} w={54} r={7} className={on ? 'dim' : ''} /><span className="who"><b>{b.t}</b><span>{b.a}</span></span></button>
          <button type="button" className="round gl" style={{ width: 46, height: 46 }} aria-pressed={on} aria-label={`${b.t}, read`} onClick={() => update((st) => (on ? unread(st, b.id) : rateBook(st, b, '')))}>{on && <Icon d={ICON.check} size={20} w={2.4} />}</button>
        </div>))}
      </div>
      {!rows.length && <p className="lead">{show === 'read' ? 'Nothing ticked yet. Tap the circle beside a book you’ve read.' : 'You’ve read all hundred.'}</p>}
    </div>
  );
}

function Reviews({ b }: { b: Book }) {
  const nav = useNav(), s = useStore(), a = useAbout(b), n = count(a), mine = s.notes[b.id] ?? '', [text, setText] = useState(mine), [edit, setEdit] = useState(false);
  const top = Math.max(...a.stars, 1), isOwn = !b.g.length && !b.id.startsWith('OL'), avg = average(a).toFixed(1);
  return (
    <section className="stack" style={{ gap: 14 }}>
      <h2>Reviews</h2>
      {!isOwn && (n >= ENOUGH ? (
        <div className="card gl rated" role="img" aria-label={`Rated ${avg} out of 5 by ${n} readers`}>
          <div><strong>{avg}</strong><Stars of={average(a)} /><span>{n.toLocaleString('en-GB')} readers<br />on Open Library</span></div>
          <div className="bars">{[5, 4, 3, 2, 1].map((k) => <span key={k}>{k}<i><i style={{ width: `${a.stars[k - 1] / top * 100}%` }} /></i></span>)}</div>
        </div>
      ) : !a.busy && <p className="small">Too few ratings on Open Library to show a fair score.</p>)}
      <div className="card gl">
        <b style={{ fontWeight: 600 }}>Your review</b>
        {edit ? (
          <form className="stack" style={{ gap: 12, scrollMarginBottom: 130 }} ref={(f) => { f?.scrollIntoView({ block: 'nearest' }); }} onSubmit={(e) => { e.preventDefault(); update((st) => writeNote(st, b.id, text)); setEdit(false); nav.say(text.trim() ? 'Review saved' : 'Review removed'); }}>
            <label className="field"><span className="sr">Your review of {b.t}</span><textarea autoFocus value={text} maxLength={2000} placeholder="What stayed with you?" onChange={(e) => setText(e.target.value)} style={{ fontSize: 17 }} /></label>
            <div className="two"><Button className="gl" onClick={() => { setText(mine); setEdit(false); }}>Cancel</Button><button type="submit" className="btn">Save</button></div>
          </form>
        ) : <>
          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: mine ? undefined : 'var(--t2)' }}>{mine || 'Only you can see it. It stays on this phone.'}</span>
          <button type="button" className="link" style={{ color: 'var(--tx)', fontWeight: 600 }} onClick={() => setEdit(true)}>{mine ? 'Edit your review' : 'Write a review'}</button>
        </>}
      </div>
      <div className="stack" style={{ gap: 10 }}><span className="small">Read what others wrote on</span>
        <div className="two">{REVIEW_SITES.map((x) => <a key={x.name} className="btn gl" href={x.link(b)} target="_blank" rel="noopener noreferrer">{x.name}</a>)}</div></div>
    </section>
  );
}
const Stars = ({ of }: { of: number }) => <span className="stars" aria-hidden="true">★★★★★<i style={{ width: `${of * 20}%` }}>★★★★★</i></span>;

export function BookPage({ id }: { id: string }) {
  const s = useStore(), b = bookOf(s, id);
  const p = useMemo(() => (b ? judge(s, b) : undefined), [s, b]);
  if (!b || !p) return null;
  return <BookView key={id} id={id} b={b} p={p} />;
}

function BookView({ id, b, p }: { id: string; b: Book; p: Pick }) {
  const nav = useNav(), s = useStore(), about = useAbout(b);
  const read = s.read[id], want = s.want.includes(id), now = s.current === id, isOwn = !b.g.length;
  const facts = [b.p ? [String(b.p), 'pages'] : null, b.p ? [hours(b.p).replace(/^about/, 'About').replace(/^under/, 'Under'), 'to read'] : null, b.tone ? [moodOf(b), 'mood'] : b.y ? [b.y < 0 ? `${-b.y} BCE` : String(b.y), 'published'] : null].filter(Boolean) as string[][];
  const state = now ? 'You’re reading this now' : read ? { loved: 'You loved this', liked: 'You liked this', no: 'This wasn’t for you', '': 'You’ve read this' }[read.r] : '';
  return (
    <>
      <div className="float"><Round d={ICON.back} label="Back" onClick={nav.back} />{!read && !now && !isOwn && <Round d={ICON.close} label="Not for me" onClick={() => nav.sheet({ kind: 'off', book: b })} />}</div>
      <div className="sc" style={{ paddingBottom: 140 }}>
        <div className="stack c pick" style={{ gap: 6 }}><Cover b={b} w={204} r={14} className="big" style={{ marginBottom: 14 }} /><h1 className="s">{b.t}</h1><span>{b.a}</span></div>
        {!!facts.length && <div className="facts">{facts.map(([x, y]) => <div key={y}><b>{x}</b><span>{y}</span></div>)}</div>}
        {!isOwn && <div className="stack"><h2>What it’s about</h2>{about.text ? <p style={{ fontSize: 17, lineHeight: 1.45 }}>{about.text}</p> : about.busy ? <span className="blurb wait" style={{ height: '5.6em' }} /> : <p className="small">No description yet for this one.</p>}{about.text && !about.own && <span className="small">Description from Open Library</span>}</div>}
        <div className="card gl">
          <b style={{ fontWeight: 600 }}>{state || (isOwn ? 'Added by you' : <Why p={p} />)}</b>
          {b.tone && <span>{b.tone}</span>}
          {b.skip && <span><b>Skip it if</b> {b.skip[0].toLowerCase() + b.skip.slice(1)}</span>}
          {b.dark && <span>Dark themes. Some readers will find parts of this one distressing.</span>}
          {!b.tone && !isOwn && !p.why.startsWith('Number') && topLine(b) !== b.a && <span>{topLine(b)}</span>}
        </div>
        <Reviews b={b} />
        {!!b.th.length && <div className="stack"><h2>Themes</h2><div className="tags">{b.th.map((t) => <span key={t}>{t}</span>)}</div></div>}
        {want && <Button className="plain" onClick={() => { update((st) => unwant(st, id)); nav.say('Removed from your list'); }}>Remove from your list</Button>}
        {read && <Button className="plain" onClick={() => { update((st) => unread(st, id)); nav.say('Taken off your finished shelf'); }}>I haven’t read this</Button>}
        {!read && !now && <Button className="plain" onClick={() => nav.sheet({ kind: 'rate', book: b })}>I’ve already read it</Button>}
      </div>
      <Foot><div className="two">
        {now ? <Button onClick={() => nav.reset({ name: 'reading' })}>Reading now</Button> : read ? <Button onClick={() => nav.sheet({ kind: 'rate', book: b })}>Change rating</Button> : want ? <Button onClick={() => { update((st) => startBook(st, b)); nav.reset({ name: 'reading' }); }}>Start reading</Button>
          : <Button onClick={() => { update((st) => wantBook(st, b)); nav.say('Saved to your list'); }}>Want to read</Button>}
        <Button className="gl" onClick={() => nav.sheet({ kind: 'shop', book: b })}>Get the book</Button>
      </div></Foot>
    </>
  );
}

export function Reading() {
  const nav = useNav(), s = useStore(), b = s.current ? bookOf(s, s.current) : undefined;
  if (!b) return (
    <div className="sc grow"><h1>Reading</h1>
      <div className="mid"><div style={{ marginBottom: 10 }}><Worm pose="sleep" w={190} /></div><h1 className="s">Nothing on the go</h1><p className="lead" style={{ marginBottom: 10 }}>Start a book and your progress shows up here.</p>
        <Button onClick={() => nav.go({ name: 'choose' })}>Pick one for me</Button><Button className="gl" onClick={() => nav.go({ name: 'add' })}>Add a book I’m reading</Button></div>
    </div>
  );
  const { page, total } = s.progress[b.id] ?? { page: 0, total: b.p || 300 }, w = week(s), days = w.filter((d) => d.read).length, logged = w.some((d) => d.now && d.read), left = total - page;
  // Moving the page counts as reading today
  const move = (n: number) => update((st) => { const next = setPage(st, n); return n > page ? logDay(next) : next; });
  return (
    <div className="sc">
      <h1>Reading</h1>
      <button type="button" onClick={() => nav.open(b)} style={{ display: 'flex', gap: 18, alignItems: 'flex-end', textAlign: 'left' }}><Cover b={b} w={124} r={12} className="big" /><span className="stack" style={{ flex: 1, minWidth: 0, gap: 5, paddingBottom: 6 }}><span style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-.03em', lineHeight: 1.06 }}>{b.t}</span><span style={{ color: 'var(--t2)' }}>{b.a}</span></span></button>
      <div className="stack" style={{ gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <span className="page" style={page > 999 ? { fontSize: 80 } : undefined}>{page}</span>
          <div style={{ display: 'flex', gap: 8 }}><Round d={ICON.minus} size={52} label="Back one page" onClick={() => move(page - 1)} /><button type="button" className="round gl" aria-label="Forward ten pages" style={{ width: 66, height: 52, borderRadius: 26, fontSize: 17, fontWeight: 600 }} onClick={() => move(page + 10)}>+10</button></div>
        </div>
        <button type="button" className="link" onClick={() => nav.sheet({ kind: 'pages' })}>{left ? `${plural(left, 'page')} left, ${hours(left)}` : `All ${total} pages read`}</button>
        <div className="slide"><WormBar frac={page / total} tall /><input type="range" aria-label="Page" aria-valuetext={`Page ${page} of ${total}`} min={0} max={total} value={page} onChange={(e) => move(+e.target.value)} /></div>
        <div className="two">
          <Button className={logged ? 'gl' : ''} disabled={logged} onClick={() => { update((st) => logDay(st)); nav.say('Logged. Even one page counts'); }}>{logged ? 'Today is logged' : 'Log today'}</Button>
          <Button className={logged ? '' : 'gl'} onClick={() => { const id = b.id; update((st) => finishCurrent(st)); nav.go({ name: 'finish', id }); }}>I finished it</Button>
        </div>
      </div>
      <div className="gl" style={{ padding: '16px 16px 18px', borderRadius: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={{ fontSize: 17, fontWeight: 600 }}>{days ? `${plural(days, 'reading day')} this week` : 'No reading days yet this week'}</span>
        <div className="wk">{w.map((d, i) => <span key={d.d} role="img" aria-label={`${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}${d.read ? ', read' : ''}${d.now ? ', today' : ''}`} className={`${d.read ? 'on' : ''} ${d.now ? 'now' : ''}`}>{'MTWTFSS'[i]}</span>)}</div>
      </div>
    </div>
  );
}

export function Finish({ id }: { id: string }) {
  const nav = useNav(), s = useStore(), b = bookOf(s, id), r = s.read[id]?.r ?? '';
  const next = useMemo(() => (b && r ? follow(getState(), b) : []), [b, r]);
  if (!b) return null;
  const share = async () => {
    const text = `I just finished ${b.t} by ${b.a}${r === 'loved' ? ' and loved it' : ''}.`;
    try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); nav.say('Copied, ready to paste'); } catch { nav.say('Sharing isn’t available here'); }
  };
  return (
    <>
      <div className="float" style={{ justifyContent: 'flex-end' }}><Round d={ICON.share} label="Share" onClick={() => void share()} /></div>
      <div className="sc" style={{ paddingBottom: 130, gap: 24 }}>
        <div className="stack c" style={{ gap: 20, textAlign: 'center' }}><Cover b={b} w={168} r={14} className="big" style={{ animation: 'up .6s cubic-bezier(.2,.8,.2,1)' }} /><div className="sway" style={{ margin: '-112px 0 0 190px', position: 'relative' }}><Worm pose="happy" w={116} /></div><h1>You finished {b.t}</h1></div>
        <RateRow value={r || undefined} onPick={(x) => update((st) => rateBook(st, b, x))} />
        {r ? <div className="stack" style={{ gap: 14 }}><h2>Three to follow it</h2><div className="three">{next.map((p) => <button type="button" key={p.book.id} aria-label={`${p.book.t}. ${p.why}`} onClick={() => nav.open(p.book)}><Cover b={p.book} style={{ width: '100%' }} /></button>)}</div></div> : <p className="lead c">Rate it to see three books that could follow.</p>}
      </div>
      <Foot><Button onClick={() => nav.reset({ name: 'home' })}>Done</Button></Foot>
    </>
  );
}

type Tab = 'want' | 'done';
export function Library({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const nav = useNav(), s = useStore();
  const done = Object.entries(s.read).map(([id, e], i) => ({ b: bookOf(s, id)!, e, i })).sort((x, y) => y.e.on.localeCompare(x.e.on) || y.i - x.i);
  return (
    <div className="sc grow">
      <div className="head"><h1>Library</h1><Round d={ICON.tune} label="Settings" onClick={() => nav.go({ name: 'settings' })} /></div>
      <Segments<Tab> label="Shelf" value={tab} onPick={onTab} items={[{ id: 'want', name: `Want to read  ${s.want.length}` }, { id: 'done', name: `Finished  ${done.length}` }]} />
      {tab === 'want' && !!s.want.length && <>
        <button type="button" className="gl" onClick={() => nav.go({ name: 'choose' })} style={{ minHeight: 60, padding: '0 20px', borderRadius: 30, display: 'flex', alignItems: 'center', gap: 14, fontWeight: 600, fontSize: 17, textAlign: 'left' }}><Icon d={ICON.shuffle} />Can’t decide? Pick one for me</button>
        <div className="three">{s.want.map((id) => { const b = bookOf(s, id)!; return <button type="button" key={id} className="stack" style={{ textAlign: 'left' }} aria-label={`${b.t} by ${b.a}`} onClick={() => nav.open(b)}><Cover b={b} style={{ width: '100%' }} /><span className="small">{b.p ? plural(b.p, 'page') : b.a}</span></button>; })}</div></>}
      {tab === 'done' && !!done.length && <div className="three">{done.map(({ b, e }) => <button type="button" key={b.id} className="stack" style={{ textAlign: 'left' }} aria-label={`${b.t} by ${b.a}, ${rateName(e.r)}`} onClick={() => nav.open(b)}><Cover b={b} style={{ width: '100%' }} /><span className="small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon size={16} w={2} d={RATINGS.find((x) => x.r === e.r)?.d ?? ICON.check} />{rateName(e.r)}</span></button>)}</div>}
      {(tab === 'want' ? !s.want.length : !done.length) && <div className="mid"><div style={{ marginBottom: 10 }}><Worm pose="sleep" w={190} /></div><h1 className="s">{tab === 'want' ? 'Your list is empty' : 'No finished books yet'}</h1><p className="lead" style={{ marginBottom: 10 }}>{tab === 'want' ? 'Save a match and it waits for you here.' : 'Add the ones you’ve read and your matches get better.'}</p><Button onClick={() => (tab === 'want' ? nav.reset({ name: 'home' }) : nav.go({ name: 'add' }))}>{tab === 'want' ? 'See my matches' : 'Add a book'}</Button></div>}
    </div>
  );
}
