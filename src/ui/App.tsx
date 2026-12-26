import { App as Phone } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canRemind, syncReminders } from '../lib/reminders';
import { flush, getState, savedOk, useStore } from '../lib/store';
import { ICON, Icon } from './kit';
import { NavContext, type Nav, type Route, type SheetState } from './nav';
import { BookPage, Finish, Library, Reading, TopList, Tops } from './screens/Books';
import { Charts, Choose, Home } from './screens/Discover';
import { Add, Settings, Sheets } from './screens/More';
import { AuthorsStep, FirstStep, GenresStep, GoalStep, HundredStep, LovedStep, MatchStep, RhythmStep, Tastes, Welcome } from './screens/Onboarding';

const TABS = [{ name: 'home', label: 'Next read', d: ICON.spark }, { name: 'tops', label: 'Top 100', d: ICON.cup }, { name: 'reading', label: 'Reading', d: ICON.book }, { name: 'library', label: 'Library', d: ICON.shelf }] as const;
const tabOf = (r: Route) => (r.name === 'toplist' ? 'tops' : r.name === 'charts' ? 'home' : r.name);
const AMBIENT: Partial<Record<Route['name'], number>> = { genres: 1, authors: 2, hundred: 3, loved: 4, match: 2, rhythm: 1, tops: 2, charts: 4, book: 3, choose: 1, finish: 2, library: 4, add: 1, settings: 2, tastes: 1 };

export function App() {
  const s = useStore();
  const [stack, setStack] = useState<Route[]>(() => [{ name: getState().onboarded ? 'home' : 'welcome' }]);
  const [sheet, setSheet] = useState<SheetState>(null), [toast, setToast] = useState(''), [card, setCard] = useState(0), [shelf, setShelf] = useState<'want' | 'done'>('want');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), route = stack[stack.length - 1], scroll = useRef(new Map<Route, number>()), box = useRef<HTMLDivElement>(null);

  const say = useCallback((t: string) => { setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 2200); }, []);
  const back = useCallback(() => { setSheet(null); setStack((x) => (x.length > 1 ? x.slice(0, -1) : x)); }, []);
  const go = useCallback((r: Route) => { setSheet(null); setStack((x) => { const el = box.current?.querySelector('.sc'); if (el) scroll.current.set(x[x.length - 1], el.scrollTop); return [...x, r]; }); }, []);
  const reset = useCallback((r: Route) => { setSheet(null); setCard(0); setStack([r]); }, []);
  const nav = useMemo<Nav>(() => ({ route, from: stack[stack.length - 2], go, reset, back, say, sheet: setSheet, open: (b) => go({ name: 'book', id: b.id, book: b }) }), [route, stack, go, reset, back, say]);

  // Coming back to a screen puts it where it was
  useEffect(() => { const y = scroll.current.get(route), el = box.current?.querySelector('.sc'); if (y && el) el.scrollTop = y; }, [route]);
  // Reminders follow what the reader is reading and saving
  useEffect(() => { const t = setTimeout(() => void syncReminders(getState()), 800); return () => clearTimeout(t); }, [s.current, s.want, s.progress, s.reminders]);
  // Going to the background is the last safe moment to save. Coming back is when old reminders are replaced.
  useEffect(() => {
    if (!canRemind()) return;
    const h = Phone.addListener('appStateChange', ({ isActive }) => { if (isActive) void syncReminders(getState()); else flush(); });
    return () => void h.then((x) => x.remove());
  }, []);
  const latest = useRef({ sheet, depth: stack.length }); latest.current = { sheet, depth: stack.length };
  useEffect(() => {
    if (!canRemind()) return;
    const h = Phone.addListener('backButton', () => { if (latest.current.sheet) setSheet(null); else if (latest.current.depth > 1) back(); else void Phone.exitApp(); });
    return () => void h.then((x) => x.remove());
  }, [back]);
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'dark' ? '#1a0a33' : '#fdf1fa'); if (canRemind()) void StatusBar.setStyle({ style: s.theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {}); }, [s.theme]);
  useEffect(() => { if (!savedOk()) say('Your changes can’t be saved in this browser'); }, [s, say]);

  // The matching screen is a pause, not a place to go back to
  const matched = useCallback(() => setStack((x) => [...x.slice(0, -1), { name: 'first' }]), []);
  // What was typed stays with the screen, so coming back from a book finds the same results
  const typed = useCallback((q: string) => setStack((x) => { const top = x[x.length - 1]; return top.name === 'add' ? [...x.slice(0, -1), { ...top, q }] : x; }), []);
  const screen = (() => {
    switch (route.name) {
      case 'welcome': return <Welcome />;
      case 'goal': return <GoalStep />;
      case 'genres': return <GenresStep />;
      case 'authors': return <AuthorsStep />;
      case 'hundred': return <HundredStep />;
      case 'loved': return <LovedStep />;
      case 'match': return <MatchStep onDone={matched} />;
      case 'first': return <FirstStep />;
      case 'rhythm': return <RhythmStep editing={route.editing} />;
      case 'tastes': return <Tastes />;
      case 'home': return <Home at={card} setAt={setCard} />;
      case 'charts': return <Charts list={route.list} onList={(list) => setStack((x) => [...x.slice(0, -1), { name: 'charts', list }])} />;
      case 'choose': return <Choose />;
      case 'tops': return <Tops />;
      case 'toplist': return <TopList genre={route.genre} />;
      case 'book': return <BookPage id={route.id} found={route.book} />;
      case 'reading': return <Reading />;
      case 'finish': return <Finish id={route.id} />;
      case 'library': return <Library tab={shelf} onTab={setShelf} />;
      case 'add': return <Add q={route.q} now={route.now} onQ={typed} />;
      case 'settings': return <Settings />;
    }
  })();
  const tab = tabOf(route), showTabs = TABS.some((t) => t.name === tab), wash = route.name === 'home' || route.name === 'first' ? card % 5 : AMBIENT[route.name] ?? 0;

  return (
    <NavContext.Provider value={nav}>
      <div className="app" data-theme={s.theme} ref={box}>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} aria-hidden="true" className={`am a${i}`} style={{ opacity: i === wash ? 1 : 0 }} />)}
        <main key={stack.length + route.name} style={{ display: 'contents' }} inert={!!sheet}>{screen}</main>
        {showTabs && <div className="tabs" inert={!!sheet}>
          <nav className="gl" aria-label="Main">{TABS.map((t) => <button type="button" key={t.name} aria-current={t.name === tab ? 'page' : undefined} onClick={() => reset({ name: t.name })}><Icon d={t.d} size={22} />{t.label}</button>)}</nav>
        </div>}
        {sheet && <Sheets sheet={sheet} close={() => setSheet(null)} />}
        <div className="toast" role="status"><span>{toast}</span></div>
      </div>
    </NavContext.Provider>
  );
}
