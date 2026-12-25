import { createContext, useContext } from 'react';
import type { Book } from '../lib/types';
import type { ListName } from './screens/Discover';
import type { GenreId } from '../lib/types';

export type Route =
  | { name: 'welcome' | 'goal' | 'genres' | 'authors' | 'hundred' | 'loved' | 'match' | 'first' | 'home' | 'tops' | 'reading' | 'library' | 'choose' | 'settings' }
  | { name: 'rhythm' | 'tastes'; editing?: boolean } | { name: 'toplist'; genre: GenreId } | { name: 'charts'; list: ListName } | { name: 'book' | 'finish'; id: string } | { name: 'add'; q?: string };
export type SheetState = { kind: 'shop' | 'off' | 'add'; book: Book } | { kind: 'rate'; book: Book; /** Set when the book is already marked as read */ undo?: () => void } | { kind: 'manual' } | { kind: 'pages' } | null;

export interface Nav {
  route: Route;
  go: (r: Route) => void;
  /** Start again from this screen, with nothing behind it */
  reset: (r: Route) => void;
  back: () => void;
  open: (b: Book) => void;
  sheet: (s: SheetState) => void;
  say: (text: string) => void;
}
export const NavContext = createContext<Nav | null>(null);
export const useNav = () => useContext(NavContext)!;
