import { createContext, useContext } from 'react';
import type { Book, GenreId, State } from '../lib/types';
import type { ListName } from './screens/Discover';

export type Route =
  | { name: 'welcome' | 'genres' | 'authors' | 'hundred' | 'loved' | 'rhythm' } | { name: 'match'; blocked?: boolean }
  | { name: 'next'; /** Straight after setup */ first?: boolean } | { name: 'home' | 'tops' | 'reading' | 'library' }
  | { name: 'choose' | 'settings' | 'tastes' | 'times' | 'import' } | { name: 'toplist'; genre: GenreId; /** Bestsellers by year instead of the Top 100 */ yearly?: boolean } | { name: 'year'; genre: GenreId; year: number } | { name: 'charts'; list: ListName }
  | { name: 'book'; id: string; /** A search result that isn't on any shelf yet */ book?: Book } | { name: 'finish'; id: string; /** How things were, for "Not finished yet" */ before: State }
  | { name: 'author'; author: string }
  | { name: 'add'; q?: string; /** Looking for the book in hand, so results offer to start it */ now?: boolean } | { name: 'manual'; t?: string; now?: boolean };
export const SETUP: Route['name'][] = ['genres', 'authors', 'hundred', 'loved', 'rhythm', 'match'];

export type SheetState = { kind: 'shop'; book: Book } | null;
/** The one message bar. It says what just happened and offers the way back. */
export interface Message { text: string; ask?: 'rate' | 'why'; book?: Book; act?: { name: string; run: () => void }; undo?: () => void }

export interface Nav {
  route: Route;
  /** The screen that Back returns to */
  from?: Route;
  /** Whether the reader is still setting the app up */
  setup: boolean;
  go: (r: Route) => void;
  /** Start again from this screen, with nothing behind it */
  reset: (r: Route) => void;
  back: () => void;
  open: (b: Book) => void;
  /** A shelf in the library */
  list: (shelf: 'want' | 'done') => void;
  sheet: (s: SheetState) => void;
  tell: (m: Message | null) => void;
  say: (text: string) => void;
}
export const NavContext = createContext<Nav | null>(null);
export const useNav = () => useContext(NavContext)!;
