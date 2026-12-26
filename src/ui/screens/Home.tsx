import type { CSSProperties, ReactNode } from 'react';
import { GENRES, TOP, catalogueBook } from '../../lib/catalogue';
import { DAYS, clock } from '../../lib/reminders';
import { bookOf, isOff, useStore } from '../../lib/store';
import type { Book } from '../../lib/types';
import { Cover, ICON, Icon, Score, Worm, plural } from '../kit';
import { useNav } from '../nav';
import { TabTop } from '../shelf';
import { rowsOf, useFive } from './Discover';

/** The first with a cover to show, or else the first */
const pictured = (list: Book[]) => list.find((b) => b.c) ?? list[0];

function Tile({ name, line, tint, b, empty, onTap, children }: { name: string; line: string; tint: number; b?: Book; empty?: boolean; onTap: () => void; children?: ReactNode }) {
  return (
    <button type="button" className={`hub t${tint}`} onClick={onTap}>
      {b ? <Cover b={b} w={64} r={7} /> : empty && <span className="gap" aria-hidden="true"><Icon d={ICON.plus} size={24} w={2} /></span>}
      <b>{name}</b><span>{line}{children}</span>
    </button>
  );
}

/** The front page: one tile for each main part of the app */
export function Home() {
  const nav = useNav(), s = useStore(), top = useFive(s)[0], r = s.reminders;
  // Smut stays off this page unless the reader chose it
  const fine = (b?: Book): b is Book => !!b && (s.genres.includes('smut') || !b.g.includes('smut'));
  const now = s.current ? bookOf(s, s.current) : undefined, page = now ? s.progress[now.id] ?? { page: 0, total: now.p || 300 } : undefined;
  const want = pictured(s.want.map((id) => bookOf(s, id)).filter(fine));
  const done = pictured(Object.entries(s.read).map(([id, e], i) => ({ b: bookOf(s, id), on: e.on, i })).filter((x) => fine(x.b)).sort((x, y) => y.on.localeCompare(x.on) || y.i - x.i).map((x) => x.b!)), read = Object.keys(s.read).length;
  const list = TOP[s.genres[0] ?? GENRES[0].id], unread = list.find((id) => !s.read[id] && !isOff(s, id) && id !== top.book.id) ?? list[0];
  return (
    <>
      <TabTop />
      <div className="sc under front">
        <div className="brand"><img src="./icon-192.png" width={42} height={42} alt="" /><h1>The Bookworm Guide</h1></div>
        {!s.genres.length && <button type="button" className="gl invite" onClick={() => nav.go({ name: 'genres' })}><span>These are popular picks. Tell us your taste for better ones.</span><b className="go">Start</b></button>}
        <div className="hubs">
          <button type="button" className="hub wide t0" onClick={() => nav.reset({ name: 'next' })}><Cover b={top.book} w={106} r={10} /><b>Next read</b><span><strong>{top.book.t}</strong>{top.why}<Score b={top.book} small /></span></button>
          <Tile name="Reading" line={page ? `Page ${page.page}` : 'Nothing on the go'} tint={1} b={fine(now) ? now : undefined} empty={!now} onTap={() => nav.reset({ name: 'reading' })}>{page && <i style={{ '--w': `${Math.min(100, (page.page / page.total) * 100)}%` } as CSSProperties} />}</Tile>
          <Tile name="Top 100" line={`Lists for ${GENRES.length} genres`} tint={3} b={catalogueBook(unread)} onTap={() => nav.reset({ name: 'tops' })} />
          <Tile name="Want to read" line={s.want.length ? plural(s.want.length, 'book') : 'Save books for later'} tint={4} b={want} empty={!s.want.length} onTap={() => nav.list('want')} />
          <Tile name="Already read" line={read ? plural(read, 'book') : 'Add books you know'} tint={2} b={done} empty={!read} onTap={() => nav.list('done')} />
          <Tile name="Trending" line="Buzzing this week" tint={3} b={rowsOf(s, 'buzz').map((x) => x.book).find(fine)} onTap={() => nav.go({ name: 'charts', list: 'buzz' })} />
          <button type="button" className="hub t1" onClick={() => nav.go({ name: 'choose' })}><Worm pose="inch" w={96} /><b>Pick for me</b><span>Can’t decide?</span></button>
          <button type="button" className="hub-rem gl" onClick={() => nav.go({ name: 'times' })}><span><b>Reminders</b>{r.on && r.days.length ? `${[...r.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, 3)).join(', ')} at ${clock(r.time)}` : 'Off'}</span><Icon d={ICON.next} size={20} w={2.2} /></button>
        </div>
      </div>
    </>
  );
}
