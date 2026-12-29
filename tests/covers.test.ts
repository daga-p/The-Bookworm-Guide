import { expect, test } from 'vitest';
import { addresses, isBlank } from '../src/lib/covers';

test('newer covers come straight from the archive, with Open Library to fall back on', () => {
  expect(addresses(14847911, 'M')).toEqual(['https://archive.org/download/m_covers_0014/m_covers_0014_84.zip/0014847911-M.jpg', 'https://covers.openlibrary.org/b/id/14847911-M.jpg?default=false']);
  expect(addresses(647501, 'L')).toEqual(['https://covers.openlibrary.org/b/id/647501-L.jpg?default=false']);
});

test('a tiny "No image available" picture does not count as a cover', () => {
  expect(isBlank(1770, 60, 40)).toBe(true);
  expect(isBlank(1770, 60, 90)).toBe(false);
  expect(isBlank(24000, 180, 120)).toBe(false);
});
