# The Bookworm Guide

A reading app: pick your genres and authors, tick off the books you've read, and get a reason-backed idea of what to read next. No account. Everything is kept on the reader's device.

## Run it

Needs Node 24 or later.

```sh
npm install
npm run dev      # open the address it prints
npm test         # unit tests
npm run build    # type check and build into dist/
```

## iPhone app

On a Mac: `npm run build && npx cap sync ios && npx cap open ios`. Without a Mac, two GitHub workflows do the work:

- **iPhone app** builds it for every pull request, walks through onboarding in a simulator and waits for a real reminder to arrive.
- **Send to TestFlight** signs and uploads it. Start it by hand. The secrets it needs are listed at the top of `.github/workflows/testflight.yml`.

The text and age rating answers for the App Store page are in `store/`. The **App Store page** workflow shows what the draft page has now (`look`), fills it in from there (`fill`), or takes new screenshots of the app and uploads them (`screenshots`). Screenshots show book covers, which stay out of this repository, so they are made during the run and not kept. It never submits the app.

## How it is put together

- React and TypeScript, built with Vite. Capacitor wraps the same code as an iPhone app, in `ios/`. Android can be added later with `npx cap add android`.
- `src/lib` holds the logic: store, suggestions, reminders, shop links, backup, import from Goodreads, StoryGraph and Babelio, and barcode scanning.
- `src/ui` holds the screens.
- `src/data/catalogue.json` is the built-in catalogue: 17 genres of 100 books, plus the weekly lists.
- `src/data/more.json` holds about 3,450 more books the app can suggest: others by the same authors, later books in a series, and books that readers often list beside those in the catalogue. `data/more.json` is the source, with series names and numbers, and `data/more_about.txt` holds our descriptions. Run `python3 scripts/build_more.py` after every change to these or to the catalogue.
- `src/data/lists.json` holds the buzzing books and each country's bestsellers, with a date in it. To refresh them, edit `data/lists.json` and run `python3 scripts/build_catalogue.py data/top-100.json data/alt_covers.json`, then `python3 scripts/build_more.py`. The first also writes `feed/week.json`, which installed apps fetch from `main` when they start, so new lists don't need an app update. Rules for a refresh:
  - Every country needs at least 15 bestsellers, and more is better. A test checks this.
  - `top` says how many rows, from the first, are this week's sales chart. The app shows them as "This week", above the other recent bestsellers.
  - `ranked` is true only when the source gives the books in sales order. The app then shows their numbers.
  - Annuals and cookbooks are left out.
  - Give every new book a note in `data/new_notes.json`, under `Title|Author`: `th` (themes), `kin` (known books it suits the same readers as), `s` (series and number), `out` (release day, when it isn't out yet) and `y` (year). Without one, the app can only match a new book on its genre. Add themes only when the book's subject has been checked.
- `src/data/yearly.json` holds the bestsellers of each year, back to 2022, for every genre except Classics: 15 books a year, shown under "Bestsellers by year" in a genre. The lists are in `data/yearly.json`, with the reason and source for each book, and details of the books outside the rest of the app are in `data/yearly_books.json`, with our own descriptions of them in `data/yearly_about.txt`. A book we could not confirm anything about has no description. After a change to these, the catalogue or `more.json`, run `python3 scripts/build_yearly.py`. The lists aren't ranked: no country publishes yearly sales by these genres. 2026 is marked as open until its final charts are out (`OPEN` in the script).
- `src/data/shelves.txt` is the long list behind search: about 144,000 books that Open Library readers have shelved, with year, cover number and star counts. The app reads it the first time someone searches, and it works offline. `src/lib/shelves.ts` searches it. Rebuild it with `scripts/build_shelves.py` from Open Library's monthly data dumps. When online, search also asks Open Library, page by page, for anything that isn't in the list.

## How suggestions work

`src/lib/recommend.ts`, all on the reader's device. Every book that is loved, liked, ticked as read, disliked, saved, being read or turned down counts as evidence. It adds up to a taste (genres, themes, authors), and unread books are scored on how closely they are linked to those books and how well they fit that taste. The first five are picked as a set, so a second favourite genre isn't crowded out.

The five matches come from three sources: two from the reader's taste, across every book in the app, two new bestsellers from their country, and one new book that is buzzing. New means out now and published in this year or the last, give or take a few months (`isNew`). The new ones also have to suit the reader, and taste fills the place when none does. Each match says why it is there. A series is offered in order, one book at a time.

A reader who keeps turning new books down gets fewer of them, down to one in five, and saving or reading new ones brings them back (`placesOf`). "Not for me" is on every list, on book pages, on Next read and in Pick for me. It hides the book and counts against similar ones, and the reason, if given, says what to count.

- `src/data/links.json` says which books belong together, from public Open Library reading lists and library subjects. Only book-to-book strengths are stored. **Rebuild it whenever the catalogue changes:** `python3 scripts/build_links.py CACHE_FOLDER` (downloads about 200 MB the first time). Books without links still work, on genre and themes.
- `src/data/editions.json` holds the ISBNs and translated titles of every catalogue book, so imported and scanned books are recognised in any edition. Rebuild it with `scripts/build_editions.py` when books are added; it needs Open Library's editions dump (about 13 GB). Books missing from it still match on their own title and author.
- `scripts/score_engine.ts` hides some of a real reader's books and counts how many the engine finds again. Run it before and after changing the weights.

## Good to know

- Reminders need the installed phone app. Tapping one opens its book. A web page can't send them.
- `feed/shops.json` holds each country's shops. Installed apps fetch it from the main branch, so a change there goes live without an app update. No shop has a partner link yet. When a programme approves the app, add `track` (its link, with `{url}` for the shop's address) and `terms` (its disclosure sentence), and set `date` to today. Amazon has no partner link, so its tag goes in `search` as `&tag=`. Never put anything about the reader in a link. The app only opens addresses that `src/lib/shops.ts` lists, and it ignores the whole file if any part is wrong. `npm test` checks the file.
- Book details and ratings come from [Open Library](https://openlibrary.org). All descriptions are our own, in `data/about_own.txt`. Books found by live search have none. Open Library asks not to be used as the live backend of a busy commercial app, so switch to its data dumps before launch.
- Covers load from Open Library while the app runs and are not stored in this repository. Check cover rights before a public launch.
- `scripts/build_preview.sh` makes a version with covers packed in, for places that block outside images.
