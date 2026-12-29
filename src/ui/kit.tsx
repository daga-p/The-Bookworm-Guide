import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { average, count } from '../lib/about';
import { at, load, warm, whenNear } from '../lib/covers';
import type { Book, Rating } from '../lib/types';
import wormBar from '../assets/worm-bar.webp';
import wormHappy from '../assets/worm-happy.webp';
import wormHead from '../assets/worm-head.webp';
import wormInch from '../assets/worm-inch.webp';
import wormRead from '../assets/worm-read.webp';
import wormSleep from '../assets/worm-sleep.webp';

export const ICON = {
  back: 'M15 5L8 12L15 19', next: 'M9 5.5L15.5 12L9 18.5', close: 'M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5', check: 'M5 12.5L10 17.5L19.5 7', plus: 'M12 5V19M5 12H19', minus: 'M5 12H19',
  heart: 'M12 20C5 15.5 3 11.5 3 8.5A4.6 4.6 0 0 1 12 6.8A4.6 4.6 0 0 1 21 8.5C21 11.5 19 15.5 12 20Z',
  up: 'M7 11V20H4V11ZM7 11L11 4C12.8 4 13.6 5.2 13.2 7L12.6 10H18.2C19.6 10 20.4 11.2 20 12.5L18.4 18.4C18.1 19.4 17.3 20 16.3 20H7',
  down: 'M7 13V4H4V13ZM7 13L11 20C12.8 20 13.6 18.8 13.2 17L12.6 14H18.2C19.6 14 20.4 12.8 20 11.5L18.4 5.6C18.1 4.6 17.3 4 16.3 4H7',
  home: 'M4 11L12 4L20 11V20H14.5V14.5H9.5V20H4Z',
  bag: 'M5.5 8H18.5L19.5 20H4.5ZM8.5 8V7A3.5 3.5 0 0 1 15.5 7V8',
  shuffle: 'M4 7H7.5C12.5 7 11.5 17 16.5 17H20M4 17H7.5C9.4 17 10.4 15.6 11 14M13 10C13.6 8.4 14.6 7 16.5 7H20M17.5 4.5L20 7L17.5 9.5M17.5 14.5L20 17L17.5 19.5',
  spark: 'M12 3.5L13.9 10.1L20.5 12L13.9 13.9L12 20.5L10.1 13.9L3.5 12L10.1 10.1Z',
  cup: 'M8 4H16V11A4 4 0 0 1 8 11ZM8 6H4.5C4.5 9 6 10.5 8 10.5M16 6H19.5C19.5 9 18 10.5 16 10.5M12 15V19M8.5 20H15.5',
  book: 'M3 5.5C6 4.5 10 5 12 7C14 5 18 4.5 21 5.5V18.5C18 17.5 14 18 12 20C10 18 6 17.5 3 18.5ZM12 7V20', shelf: 'M5 4V20M10 4V20M14.5 5.5L19 19.5',
  scan: 'M4 8V5H7M17 5H20V8M20 16V19H17M7 19H4V16M8 9V15M11 9V15M13.5 9V15M16 9V15',
  tune: 'M4 8H13M17 8H20M4 16H7M11 16H20M15 5.8V10.2M9 13.8V18.2', search: 'M11 18A7 7 0 1 0 11 4A7 7 0 0 0 11 18M16 16L20.5 20.5', share: 'M12 15V4M8 7.5L12 3.5L16 7.5M7 11H5.5V20H18.5V11H17',
};
export function Icon({ d, size = 22, w = 1.8, fill }: { d: string; size?: number; w?: number; fill?: boolean }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}
export const RATINGS: { r: Rating; name: string; d: string }[] = [{ r: 'loved', name: 'Loved it', d: ICON.heart }, { r: 'liked', name: 'Liked it', d: ICON.up }, { r: 'no', name: 'Not for me', d: ICON.down }];

// ---- covers
/** Preview builds ship covers as picture sheets: small ones of ten for the most used covers, and larger ones for the rest and for covers shown large. Other builds load them from Open Library. */
interface Sheets { cols: number; rows: number; at: Record<string, [number, number]> }
const BUNDLED = !!import.meta.env.VITE_BUNDLED_COVERS;
let sheets: Sheets | undefined, small: Map<number, number> | undefined, coming: Promise<void> | undefined;
export async function loadSheets() {
  if (!BUNDLED) { warm(); return; }
  coming = fetch('./covers/map.json').then((r) => r.json()).then((x) => { sheets = x; }).catch(() => { /* the small ones do */ });
  try { small = new Map((await (await fetch('./c/order.json')).json() as number[]).map((c, i) => [c, i])); } catch { /* title covers are shown instead */ }
}
/** One picture out of a sheet */
const cut = (url: string, cols: number, rows: number, n: number): CSSProperties => ({ backgroundImage: `url(${url})`, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: `${(n % cols) / (cols - 1) * 100}% ${Math.floor(n / cols) / (rows - 1) * 100}%` });
const tint = (id: string) => 't' + [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 5;

/** A book's cover over a coloured cover with its title, which shows while the picture loads or if there is none. A soft one does with the small picture at any size. */
export function Cover({ b, w, h, r, className = '', style, alt, soft }: { soft?: boolean; b: Book; w?: number; h?: number; r?: number; className?: string; style?: CSSProperties; alt?: string }) {
  const width = w ?? 110, big = width > 130 && !soft, c = b.c, box = useRef<HTMLSpanElement>(null), n = c ? small?.get(c) : undefined;
  const [got, setGot] = useState<{ c: number; src: string } | null>(null), [near, setNear] = useState(false);
  const had = !BUNDLED && c ? (big && at(c, 'L')) || at(c, 'M') : undefined, src = got?.c === c ? got.src : had;
  useEffect(() => { if (c && box.current) return whenNear(box.current, () => setNear(true)); }, [c]);
  useEffect(() => {
    if (BUNDLED || !near || !c) return;
    const show = (x: string | null) => { if (x) setGot((g) => (big && g?.c === c && g.src === at(c, 'L') ? g : { c, src: x })); };
    // A large cover starts from the small picture and sharpens
    const stops = [load(c, 'M', show)]; if (big) stops.push(load(c, 'L', show));
    return () => stops.forEach((f) => f());
  }, [near, c, big]); // eslint-disable-line
  const [, again] = useState(0);
  const whole = big || n === undefined;
  useEffect(() => { if (BUNDLED && whole && !sheets) void coming?.then(() => again(1)); }, [whole]);
  const s = whole && near && c ? sheets?.at[c] : undefined;
  return (
    <span ref={box} className={`cv ${tint(b.id)} ${className}`} style={{ width: w, height: h ?? (w ? w * 1.5 : undefined), borderRadius: r, ...style }} role={alt ? 'img' : undefined} aria-label={alt} aria-hidden={alt ? undefined : true}>
      {!src && width >= 50 && <span className={width < 90 ? 'cv-t min' : 'cv-t'} style={{ fontSize: width < 90 ? 10 : Math.max(13, width / 8) }}><span>{b.t}</span>{width >= 90 && <small>{b.a}</small>}</span>}
      {n !== undefined && near && <span className="cv-i" style={cut(`./c/${Math.floor(n / 10)}.avif`, 5, 2, n % 10)} />}
      {s && <span className="cv-i" style={cut(`./covers/${s[0]}.webp`, sheets!.cols, sheets!.rows, s[1])} />}
      {src && <img className={src === had ? '' : 'in'} src={src} alt="" decoding="async" draggable={false} />}
    </span>
  );
}

// ---- star ratings
export const Stars = ({ of }: { of: number }) => <span className="stars" aria-hidden="true">★★★★★<i style={{ width: `${of * 20}%` }}>★★★★★</i></span>;
export const yearName = (y: number) => (y < 0 ? `${-y} BCE` : String(y));
/** One line on every book: its rating, how many readers gave one, and the year it came out. Small is for tiles, where there is no room for the count. */
export function Score({ b, stars = b.r ?? [], small }: { b: Book; stars?: number[]; small?: boolean }) {
  const n = count({ stars }), avg = average({ stars }), year = b.y ? yearName(b.y) : '';
  return (
    <span className={`score ${small ? 'tiny' : ''}`}>
      <span className="sr">{n ? `Rated ${avg.toFixed(1)} out of 5 by ${n} ${n === 1 ? 'reader' : 'readers'}` : 'No ratings yet'}{year && `, published ${year}`}</span>
      {n ? <>{small ? <i aria-hidden="true">★</i> : <Stars of={avg} />}<b aria-hidden="true">{avg.toFixed(1)}</b>{!small && <span aria-hidden="true">({n.toLocaleString('en-GB')})</span>}</> : <span aria-hidden="true">{small ? 'Unrated' : 'No ratings yet'}</span>}
      {year && <span className="yr" aria-hidden="true">{year}</span>}
    </span>
  );
}

// ---- worm
const WORM = { read: wormRead, inch: wormInch, happy: wormHappy, sleep: wormSleep };
export const Worm = ({ pose, w, className }: { pose: keyof typeof WORM; w: number; className?: string }) => <img src={WORM[pose]} width={w} alt="" className={className} draggable={false} style={{ height: 'auto', display: 'block' }} />;

export function WormBar({ frac, tall }: { frac: number; tall?: boolean }) {
  const h = tall ? 26 : 18, head = tall ? 50 : 40;
  return (
    <div className="wb" aria-hidden="true" style={{ height: h, borderRadius: h }}>
      <div className="wb-in" style={{ width: `calc(${head}px + (100% - ${head}px) * ${Math.min(1, Math.max(0, frac))})` }}>
        <span className="wb-body" style={{ right: head / 2, borderRadius: `${h}px 0 0 ${h}px`, backgroundImage: `url(${wormBar})` }} />
        <img src={wormHead} alt="" width={head} height={head} style={{ top: (h - head) / 2 }} draggable={false} />
      </div>
    </div>
  );
}

// ---- controls
type Btn = { children?: ReactNode; onClick?: () => void; className?: string; disabled?: boolean; style?: CSSProperties; label?: string; pressed?: boolean };
export const Button = ({ children, className = '', label, pressed, ...p }: Btn) => <button type="button" className={'btn ' + className} aria-label={label} aria-pressed={pressed} {...p}>{children}</button>;
export const Round = ({ d, size = 48, icon = 22, className = '', label, pressed, ...p }: Btn & { d: string; size?: number; icon?: number; label: string }) => (
  <button type="button" className={'round gl ' + className} aria-label={label} aria-pressed={pressed} {...p} style={{ width: size, height: size, ...p.style }}><Icon d={d} size={icon} /></button>
);
export function Segments<T extends string>({ items, value, onPick, label }: { items: { id: T; name: string }[]; value: T; onPick: (v: T) => void; label: string }) {
  return <div className="seg gl" role="group" aria-label={label}>{items.map((x) => <button type="button" key={x.id} aria-pressed={x.id === value} onClick={() => onPick(x.id)}>{x.name}</button>)}</div>;
}
export const Foot = ({ children }: { children: ReactNode }) => <div className="foot"><div>{children}</div></div>;

/** A panel from the bottom of the screen: takes focus, closes on Escape, gives focus back */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea')], first = f[0], last = f[f.length - 1];
      if (e.shiftKey ? document.activeElement === first || document.activeElement === box.current : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); was?.isConnected && was.focus({ preventScroll: true }); };
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet gl" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header><h2>{title}</h2><Round d={ICON.close} size={44} icon={18} className="flat" label="Close" onClick={onClose} /></header>
        {children}
      </div>
    </>
  );
}
export const BookLine = ({ b, children }: { b: Book; children?: ReactNode }) => <div className="line"><Cover b={b} w={52} r={7} /><div className="who"><b>{b.t}</b><span>{b.a}</span><Score b={b} />{children}</div></div>;
export const RateRow = ({ value, onPick }: { value?: Rating; onPick: (r: Rating) => void }) => (
  <div className="rates">{RATINGS.map((x) => <button type="button" key={x.name} className="gl pickable" aria-pressed={value === x.r} onClick={() => onPick(x.r)}><Icon d={x.d} size={24} />{x.name}</button>)}</div>
);
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const hours = (pages: number) => { const h = Math.round(pages / 40); return pages < 40 ? 'under an hour' : `about ${plural(h, 'hour')}`; };
