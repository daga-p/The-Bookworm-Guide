import { fresh, revive } from './store';
import type { State } from './types';

export const backupName = (day: string) => `bookworm-guide-${day}.json`;
export const toBackup = (s: State) => JSON.stringify({ app: 'bookworm-guide', ...s });
export function fromBackup(text: string): State | null { try { return revive(JSON.parse(text)); } catch { return null; } }

export const reset = () => fresh();
