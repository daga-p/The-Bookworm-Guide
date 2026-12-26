import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { bookOf } from './store';
import type { State } from './types';

export const TIMES = [{ at: '07:30', name: 'Morning' }, { at: '12:30', name: 'Lunch' }, { at: '19:00', name: 'Evening' }, { at: '21:30', name: 'Bedtime' }];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const clock = (t: string) => t.replace(/^0/, '');
/** Only the installed phone app can send reminders */
export const canRemind = () => Capacitor.isNativePlatform();

/** The book to mention. Smut never shows on a lock screen. */
export function reminderBook(s: State) {
  const quiet = (id: string) => { const b = bookOf(s, id); return b && !b.g.includes('smut') ? b : undefined; };
  return (s.current && quiet(s.current)) || s.want.map(quiet).find(Boolean);
}

export function messages(s: State): string[] {
  const b = reminderBook(s), p = s.current && b?.id === s.current ? s.progress[s.current] : undefined, left = p ? p.total - p.page : 0;
  const bed = s.reminders.time >= '21:00';
  if (!b) return [bed ? 'Ten pages before bed?' : 'Got ten minutes? A page counts.', 'Your next chapter is waiting.', 'One page is enough for a reading day.'];
  const first = bed ? `Ten pages before bed? ${b.t} is waiting.` : `Got ten minutes? ${b.t} is waiting.`;
  if (p && left > 0 && left <= 40) return [`${left} pages left of ${b.t}. Today could be the day.`, first];
  return p ? [first, `Back to page ${p.page} of ${b.t}?`, `One page of ${b.t} makes today a reading day.`] : [first, `${b.t} is still on your list. Try page one?`, 'One page is enough for a reading day.'];
}

/**
 * Two weeks of reminders from now. They are set again each time the app opens,
 * so someone who stops opening it stops hearing from it.
 */
export function plan(s: State, now = new Date()) {
  if (!s.reminders.on) return [];
  const [h, m] = s.reminders.time.split(':').map(Number), text = messages(s), book = reminderBook(s)?.id, out: { id: number; title: string; body: string; at: Date; extra: { book?: string } }[] = [];
  for (let i = 0; i < 14; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (at > now && s.reminders.days.includes((at.getDay() + 6) % 7)) out.push({ id: 100 + i, title: 'The Bookworm Guide', body: text[out.length % text.length], at, extra: { book } });
  }
  return out;
}

export async function askPermission(): Promise<boolean> {
  if (!canRemind()) return true;
  return (await LocalNotifications.requestPermissions()).display === 'granted';
}

export async function syncReminders(s: State) {
  if (!canRemind()) return;
  try {
    const old = await LocalNotifications.getPending();
    if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map(({ id }) => ({ id })) });
    const next = plan(s);
    if (next.length) await LocalNotifications.schedule({ notifications: next.map(({ at, ...n }) => ({ ...n, schedule: { at, allowWhileIdle: true } })) });
  } catch (e) { console.warn('Reminders could not be set', e); }
}
