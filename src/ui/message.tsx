import { turnDown, update } from '../lib/store';
import { isNew } from '../lib/catalogue';
import type { OffReason } from '../lib/types';
import { useNav, type Message } from './nav';
import { HowWas } from './shelf';

const WHYS: { why: OffReason; name: string; say: string }[] = [{ why: 'long', name: 'Too long', say: 'Got it. Shorter ones first' }, { why: 'genre', name: 'Not my genre', say: 'Got it. Fewer like that' }, { why: 'author', name: 'Not this author', say: 'Got it. No more from them' }, { why: 'later', name: 'Just not now', say: 'We’ll hold that one back for two months' }, { why: 'new', name: 'Too new for me', say: 'Got it. Fewer new releases' }];

/** One bar for everything that just happened, always in the same place */
export function MessageBar({ m, low }: { m: Message | null; low: boolean }) {
  const nav = useNav(), b = m?.book;
  return (
    <div className={`message ${low ? 'low' : ''}`} role="status">{m && <div>
      <p><span>{m.text}</span>{m.act && <button type="button" onClick={m.act.run}>{m.act.name}</button>}{m.undo && <button type="button" onClick={() => { m.undo!(); nav.tell(null); }}>Undo</button>}</p>
      {m.ask === 'rate' && b && <HowWas b={b} onPick={() => nav.say('Thanks. That shapes what we suggest')} />}
      {m.ask === 'why' && b && <div className="whys" role="group" aria-label="Why? You can skip this.">{WHYS.filter((x) => (x.why !== 'long' || b.p > 0) && (x.why !== 'new' || isNew(b))).map((x) => <button type="button" key={x.why} onClick={() => { update((st) => turnDown(st, b, x.why)); nav.say(x.say); }}>{x.name}</button>)}</div>}
    </div>}</div>
  );
}
