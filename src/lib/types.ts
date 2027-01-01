export type GenreId = 'fantasy' | 'crime' | 'romance' | 'smut' | 'literary' | 'sf' | 'historical' | 'horror' | 'memoir' | 'classics' | 'history' | 'nature' | 'funny' | 'romantasy' | 'ya' | 'manga' | 'selfhelp';
export type Rating = 'loved' | 'liked' | 'no' | '';
export type Country = 'uk' | 'us' | 'de' | 'es' | 'fr' | 'pl';
export type Goal = 'next' | 'more' | 'track' | '';

export interface Book {
  id: string;
  /** title, author, year, cover id at Open Library (0 = none), pages (0 = unknown), genres, themes */
  t: string; a: string; y: number; c: number; p: number; g: GenreId[]; th: string[];
  /** Books much like this one, for new books that nobody has listed yet. Weaker than `like`. */
  kin?: string[];
  /** The day it comes out (YYYY-MM-DD), for books listed before then */
  out?: string;
  /** Hand-written notes, present for a small set of books */
  m?: string; tone?: string; skip?: string; about?: string; like?: string[];
  dark?: 1;
  /** Series and place in it. Missing on many books that do have one: ask seriesOf. */
  s?: [string, number];
  /** How many Open Library readers gave 1, 2, 3, 4 and 5 stars */
  r?: number[];
}

export type OffReason = 'long' | 'genre' | 'author' | 'later' | 'new';
export interface ReadEntry { r: Rating; on: string }
export interface Reminders { on: boolean; days: number[]; time: string }

export interface State {
  v: 1;
  onboarded: boolean;
  goal: Goal;
  genres: GenreId[];
  authors: string[];
  read: Record<string, ReadEntry>;
  want: string[];
  /** Books turned down, and what that taught us */
  off: string[];
  /** Why and when, for the books in `off` */
  turned: Record<string, { why: OffReason; on: string }>;
  avoid: { authors: string[]; genres: GenreId[]; maxPages: number };
  /** Matches the reader shuffled past, oldest first. They wait their turn, and say nothing about taste. */
  shown: string[];
  current: string;
  progress: Record<string, { page: number; total: number }>;
  /** Reading days as local YYYY-MM-DD */
  days: string[];
  reminders: Reminders;
  country: Country;
  shop: string;
  theme: 'dark' | 'light';
  /** Books the reader added that are not in the catalogue */
  own: Record<string, Book>;
}
