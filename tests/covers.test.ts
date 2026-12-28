import { expect, test } from 'vitest';
import { addresses } from '../src/lib/covers';

test('newer covers come straight from the archive, with Open Library to fall back on', () => {
  expect(addresses(14847911, 'M')).toEqual(['https://archive.org/download/m_covers_0014/m_covers_0014_84.zip/0014847911-M.jpg', 'https://covers.openlibrary.org/b/id/14847911-M.jpg?default=false']);
  expect(addresses(647501, 'L')).toEqual(['https://covers.openlibrary.org/b/id/647501-L.jpg?default=false']);
});
