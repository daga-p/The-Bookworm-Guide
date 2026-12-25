import type { Book, Country } from './types';

export interface Shop { name: string; note: string; url: (q: string, title: string) => string }

/**
 * Affiliate ids go here once each programme has approved the app.
 * While they are empty, links still open the right shop but earn nothing.
 */
export const AFFILIATE = { amazon: { uk: '', us: '', de: '', es: '', fr: '', pl: '' } as Record<Country, string> };

const amazon = (c: Country, host: string): Shop => ({
  name: c === 'pl' ? 'Amazon.pl' : 'Amazon', note: 'Opens in your browser',
  url: (q) => `https://www.${host}/s?k=${q}&i=stripbooks${AFFILIATE.amazon[c] ? '&tag=' + AFFILIATE.amazon[c] : ''}`,
});

export const COUNTRIES: Record<Country, { name: string; the: string; shops: Shop[] }> = {
  uk: { name: 'United Kingdom', the: 'the UK', shops: [{ name: 'Bookshop.org', note: 'Supports independent bookshops', url: (q) => `https://uk.bookshop.org/search?keywords=${q}` }, amazon('uk', 'amazon.co.uk')] },
  us: { name: 'United States', the: 'the US', shops: [{ name: 'Bookshop.org', note: 'Supports independent bookshops', url: (q) => `https://bookshop.org/search?keywords=${q}` }, amazon('us', 'amazon.com')] },
  de: { name: 'Germany', the: 'Germany', shops: [{ name: 'genialokal', note: 'Orders through independent bookshops', url: (q) => `https://www.genialokal.de/Suche/?q=${q}` }, { name: 'Hugendubel', note: 'Bookshop chain', url: (_q, t) => `https://www.hugendubel.de/de/search/advanced?titles=${t}` }, amazon('de', 'amazon.de')] },
  es: { name: 'Spain', the: 'Spain', shops: [{ name: 'Casa del Libro', note: 'Bookshop chain', url: (q) => `https://www.casadellibro.com/?query=${q}` }, amazon('es', 'amazon.es')] },
  fr: { name: 'France', the: 'France', shops: [{ name: 'Fnac', note: 'Bookshop chain', url: (q) => `https://www.fnac.com/SearchResult/ResultList.aspx?Search=${q}` }, { name: 'leslibraires.fr', note: 'Orders through independent bookshops', url: (q) => `https://www.leslibraires.fr/recherche/?q=${q}` }, amazon('fr', 'amazon.fr')] },
  pl: { name: 'Poland', the: 'Poland', shops: [amazon('pl', 'amazon.pl'), { name: 'TaniaKsiazka', note: 'Online bookshop', url: (q) => `https://www.taniaksiazka.pl/Szukaj/q-${q}` }] },
};
export const isCountry = (x: string): x is Country => x in COUNTRIES;
export const shopFor = (c: Country, name: string) => COUNTRIES[c].shops.find((s) => s.name === name) ?? COUNTRIES[c].shops[0];
export const shopLink = (shop: Shop, b: Book) => shop.url(encodeURIComponent(`${b.t} ${b.a}`), encodeURIComponent(b.t));
