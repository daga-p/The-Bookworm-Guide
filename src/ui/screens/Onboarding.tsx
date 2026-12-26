import { useEffect, useMemo, useState } from 'react';
import { AUTHORS, GENRES, TOP, WALL, catalogueBook, genreName } from '../../lib/catalogue';
import { choose } from '../../lib/recommend';
import { DAYS, TIMES, askPermission, canRemind, clock, messages, reminderBook, syncReminders } from '../../lib/reminders';
import { bookOf, getState, patch, unread, update, useStore } from '../../lib/store';
import type { GenreId, State } from '../../lib/types';
import { Button, Cover, Foot, ICON, Icon, Round, Worm } from '../kit';
import { useNav } from '../nav';
import { BackTop, SearchBar } from '../shelf';

const STEPS = ['genres', 'authors', 'hundred', 'loved', 'rhythm'];
const toggle = <T,>(a: T[], x: T) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]);

/** Setup's top row: back a step, how far along, and a way past it */
function Top({ step, skip }: { step: string; skip: () => void }) {
  const nav = useNav(), at = STEPS.indexOf(step);
  return (
    <div className="top">
      <Round d={ICON.back} label="Back" onClick={nav.back} />
      <div className="bars" role="img" aria-label={`Step ${at + 1} of 5`}>{STEPS.map((x, i) => <i key={x} className={i <= at ? 'on' : ''} />)}</div>
      <button type="button" className="end" onClick={skip}>Skip</button>
    </div>
  );
}
const Title = ({ h, p }: { h: string; p: string }) => <div className="stack"><h1>{h}</h1><p className="lead">{p}</p></div>;

export function Welcome() {
  const nav = useNav();
  return (
    <div className="welcome">
      <div className="wall" aria-hidden="true">
        {WALL.map((c, i) => <div key={i} style={{ animationDuration: `${52 + i * 9}s`, animationDirection: i % 2 ? 'reverse' : 'normal' }}>{[...c, ...c].map((id, k) => <Cover key={k} b={catalogueBook(id)!} w={126} />)}</div>)}
      </div>
      <div className="shade" />
      <div className="say">
        <div className="worm"><Worm pose="read" w={172} /></div>
        <h1>Your next read:<br />found!</h1>
        <p style={{ fontSize: 18, lineHeight: 1.4, marginBottom: 8, textWrap: 'balance' }}>Tell us a few books you loved. The Bookworm Guide finds the one after.</p>
        <Button onClick={() => nav.go({ name: 'genres' })}>Get started</Button>
        <Button className="plain" onClick={() => { patch({ onboarded: true }); nav.reset({ name: 'home' }); }}>Look around first</Button>
        <p style={{ textAlign: 'center', fontSize: 15 }}>No account. Your books stay on this phone.</p>
      </div>
    </div>
  );
}

const pic = (g: GenreId, i = 0) => catalogueBook(TOP[g][i])!;
const GenreTiles = ({ s }: { s: State }) => (
  <div className="two">{GENRES.map((g, i) => {
    const on = s.genres.includes(g.id);
    return <button type="button" key={g.id} className={`tile t${(i * 2 + (i >> 2)) % 5}`} aria-pressed={on} onClick={() => patch({ genres: toggle(s.genres, g.id), avoid: { ...s.avoid, genres: s.avoid.genres.filter((x) => x !== g.id) } })}><b>{g.name}</b><Cover b={pic(g.id)} w={72} />{on && <span className="ok"><Icon d={ICON.check} size={16} w={2.4} /></span>}</button>;
  })}</div>
);
const more = (n: number) => ['Pick three to continue', 'Pick two more', 'Pick one more'][n];
export function GenresStep() {
  const nav = useNav(), s = useStore(), n = s.genres.length, next = () => nav.go({ name: 'authors' });
  return (
    <>
      <Top step="genres" skip={next} />
      <div className="sc under"><Title h="What do you love reading?" p="Pick at least three." /><GenreTiles s={s} /></div>
      <Foot><Button disabled={n < 3} onClick={next}>{more(n) ?? 'Continue'}</Button></Foot>
    </>
  );
}

function AuthorChips({ s }: { s: State }) {
  const [all, setAll] = useState(false);
  // Chosen when the screen opens, so names don't jump about while tapping
  const list = useMemo(() => { const st = getState(), fit = (a: (typeof AUTHORS)[number]) => !st.genres.length || a.g.some((g) => st.genres.includes(g)); return [...AUTHORS.filter((a) => st.authors.includes(a.name)), ...AUTHORS.filter((a) => fit(a) && !st.authors.includes(a.name) && (st.genres.includes('smut') || !a.g.includes('smut')))]; }, []);
  return (
    <>
      <div className="chips">{list.slice(0, all ? 60 : 16).map((a) => <button type="button" key={a.name} className="chip gl pickable" aria-pressed={s.authors.includes(a.name)} onClick={() => patch({ authors: toggle(s.authors, a.name) })}><Cover b={catalogueBook(a.b)!} w={40} h={40} />{a.name}</button>)}</div>
      {!all && <Button className="gl" onClick={() => setAll(true)}>Show more authors</Button>}
    </>
  );
}
export function AuthorsStep() {
  const nav = useNav(), s = useStore(), next = () => nav.go({ name: 'hundred' });
  return (
    <>
      <Top step="authors" skip={next} />
      <div className="sc under"><Title h="Any favourite authors?" p={s.genres.length ? 'Suggested from your genres.' : 'We’ll look out for their books.'} /><AuthorChips s={s} /></div>
      <Foot><Button onClick={next}>{s.authors.length ? `Continue with ${s.authors.length}` : 'Continue'}</Button></Foot>
    </>
  );
}

export function HundredStep() {
  const nav = useNav(), s = useStore();
  const lists = s.genres.includes('classics') ? s.genres : [...s.genres, 'classics' as GenreId];
  const [g, setG] = useState(lists[0]), n = Object.keys(s.read).length;
  const count = (x: GenreId) => TOP[x].filter((id) => s.read[id]).length;
  return (
    <>
      <Top step="hundred" skip={() => nav.go({ name: 'rhythm' })} />
      <div className="sc under" style={{ paddingBottom: 130 }}>
        <Title h="Which have you read?" p="Tick them off. We’ll suggest from what’s left." />
        <SearchBar />
        <button type="button" className="link" style={{ margin: '-10px 0' }} onClick={() => nav.go({ name: 'import' })}>Bring in books from another app</button>
        <div className="row" style={{ gap: 8 }}>{lists.map((x) => <button type="button" key={x} className="pill gl pickable" aria-pressed={x === g} onClick={() => setG(x)}>{genreName(x)}{!!count(x) && <i>{count(x)}</i>}</button>)}</div>
        <div className="three" key={g} style={{ gap: 11 }}>{TOP[g].map((id, i) => {
          const b = catalogueBook(id)!, on = !!s.read[id];
          return <button type="button" key={id} className="tick" aria-pressed={on} aria-label={`${b.t} by ${b.a}, read`} onClick={() => update((st) => (on ? unread(st, id) : { ...st, read: { ...st.read, [id]: { r: '', on: '' } }, want: st.want.filter((x) => x !== id) }))}><Cover b={b} /><span className="no">{i + 1}</span>{on && <span className="ok"><Icon d={ICON.check} w={2.4} /></span>}</button>;
        })}</div>
      </div>
      <Foot>
        <Button onClick={() => nav.go({ name: Object.values(s.read).some((x) => !x.r || x.r === 'loved') ? 'loved' : 'rhythm' })}>{n ? `Continue with ${n} read` : 'I haven’t read any of these'}</Button>
      </Foot>
    </>
  );
}

export function LovedStep() {
  const nav = useNav(), s = useStore();
  // Books brought in with a rating don't need one here, and a long history would bury the button
  const ids = useMemo(() => Object.keys(getState().read).filter((id) => ['', 'loved'].includes(getState().read[id].r)).sort((a, b) => +!!getState().read[a].r - +!!getState().read[b].r).slice(0, 60), []);
  const any = ids.some((id) => s.read[id]?.r === 'loved');
  return (
    <>
      <Top step="loved" skip={() => nav.go({ name: 'rhythm' })} />
      <div className="sc under">
        <Title h="Which did you love?" p="These count most when we choose for you." />
        <div className="two">{ids.map((id) => { const b = bookOf(s, id)!, on = s.read[id]?.r === 'loved'; return <button type="button" key={id} className="love" aria-pressed={on} aria-label={`Loved ${b.t}`} onClick={() => update((st) => ({ ...st, read: { ...st.read, [id]: { ...st.read[id], r: on ? '' : 'loved' } } }))}><Cover b={b} w={170} style={{ width: '100%' }} /><span className="ok"><Icon d={ICON.heart} size={24} fill={on} /></span></button>; })}</div>
      </div>
      <Foot><Button onClick={() => nav.go({ name: 'rhythm' })}>{any ? 'Continue' : 'None of them'}</Button></Foot>
    </>
  );
}

/** Reading days and time. Shared by setup and Settings, and saved as they're picked. */
function When({ h, p }: { h: string; p: string }) {
  const s = useStore(), r = s.reminders, set = (x: Partial<State['reminders']>) => patch({ reminders: { ...r, ...x } });
  const preview: State = s.want.length || s.current ? s : { ...s, want: choose(s, 'Any', 'Any').books.map((b) => b.id) };
  const b = reminderBook(preview);
  return <>
    <Title h={h} p={p} />
    <div className="nudge gl"><img src="./icon-192.png" width={42} height={42} alt="" /><div><b>The Bookworm Guide<i>{clock(r.time)}</i></b>{messages(preview)[0]}</div>{b && <Cover b={b} w={34} r={6} />}</div>
    <div className="days">{DAYS.map((d, i) => <button type="button" key={d} className="gl pickable" aria-label={d} aria-pressed={r.days.includes(i)} onClick={() => set({ days: toggle(r.days, i) })}>{d[0]}</button>)}</div>
    <div className="two">{TIMES.map((t) => <button type="button" key={t.at} className="time gl pickable" aria-pressed={r.time === t.at} onClick={() => set({ time: t.at })}><b>{clock(t.at)}</b><span>{t.name}</span></button>)}</div>
    <p className="small">Miss a day and nothing is lost. If you stop opening the app, we stop asking.{!canRemind() && ' Reminders arrive once the app is installed from an app store; this web version saves your choice.'}</p>
  </>;
}

const BLOCKED = 'Your phone is blocking notifications. You can allow them in its settings.';
export function RhythmStep() {
  const nav = useNav(), s = useStore(), n = s.reminders.days.length;
  // Every way out of the last step finishes setup
  const finish = async (ask: boolean) => {
    const on = ask && n > 0 && (await askPermission());
    patch({ onboarded: true, reminders: { ...getState().reminders, on } });
    void syncReminders(getState());
    const st = getState();
    // With nothing to go on there's no match to look for
    if (st.genres.length || st.authors.length || Object.keys(st.read).length) { nav.reset({ name: 'match', blocked: ask && !on }); return; }
    nav.reset({ name: 'next', first: true });
    if (ask && !on) nav.say(BLOCKED);
  };
  return (
    <>
      <Top step="rhythm" skip={() => void finish(false)} />
      <div className="sc under" style={{ paddingBottom: 130, gap: 18 }}><When h="When do you like to read?" p="We’ll nudge you then, and only then." /></div>
      <Foot><Button disabled={!n} onClick={() => void finish(true)}>{n ? 'Turn on reminders' : 'Pick at least one day'}</Button></Foot>
    </>
  );
}

/** A short moment between setup and the first suggestion. It moves on by itself, and Back can't return to it. */
export function Match({ blocked }: { blocked?: boolean }) {
  const nav = useNav(), s = useStore();
  const covers = useMemo(() => choose(getState(), 'Any', 'Any').books.slice(0, 3), []);
  useEffect(() => { const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t = setTimeout(() => { nav.reset({ name: 'next', first: true }); if (blocked) nav.say(BLOCKED); }, still ? 0 : 2200); return () => clearTimeout(t); }, []); // eslint-disable-line
  return (
    <div className="mid c matching" role="status">
      <div className="fan" aria-hidden="true">{covers.map((b) => <Cover key={b.id} b={b} w={104} />)}</div>
      <Worm pose="inch" w={230} className="inch" />
      <h1>Finding your match</h1>
      <p className="lead">{Object.keys(s.read).length ? 'Weighing up what you’ve read and loved.' : 'Weighing up your favourites.'}</p>
    </div>
  );
}

/** The switch for reminders, in Settings and beside the days and times */
export function RemindMe() {
  const nav = useNav(), s = useStore(), r = s.reminders;
  const toggle = async () => {
    const on = !r.on && (await askPermission());
    if (!r.on && !on) nav.say(BLOCKED);
    patch({ reminders: { ...getState().reminders, on } }); void syncReminders(getState());
  };
  return <div><div><b>Reading reminders</b><span>{r.days.length ? [...r.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, 3)).join(', ') + ' at ' + clock(r.time) : 'No days chosen'}{!canRemind() && '. They arrive once the app is installed from an app store.'}</span></div><button type="button" className="switch" role="switch" aria-checked={r.on} aria-label="Reading reminders" onClick={() => void toggle()} /></div>;
}

/** Reminder days and time, from Home and Settings */
export const Times = () => <><BackTop /><div className="sc under" style={{ gap: 18 }}><div className="set gl"><RemindMe /></div><When h="Reminder times" p="Changes are saved as you make them." /></div></>;

/** Genres and authors again, from Settings */
export function Tastes() {
  const s = useStore();
  return <><BackTop /><div className="sc under"><Title h="Your tastes" p="Changes are saved as you make them, and show up in Next read straight away." /><h2>Genres</h2><GenreTiles s={s} /><h2>Authors</h2><AuthorChips s={s} /></div></>;
}
