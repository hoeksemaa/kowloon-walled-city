# Source viewer

A local tool to explore the research: the `SOURCE.md` files of `primary-sources/` and
`secondary-sources/`, with their items, facts, files and page scans. It is not part of the app, and
the public site does not deploy it (`.vercelignore`). Made on 2026-12-02 at John's request.

## Run

```sh
python3 serve.py 8173                          # from the repo root
open http://127.0.0.1:8173/source-viewer/
python3 -I source-viewer/build_cache.py        # once, and again after new files arrive
```

The viewer reads each `SOURCE.md` when it opens, so it is never out of date. It changes nothing.
`build_cache.py` lists the files on this machine and makes small thumbnails (with macOS `sips`) in
`source-viewer/cache/`. Git ignores the cache: the thumbnails come from copyrighted files. Without the
cache, the viewer loads the full images and cannot show TIFF files.

## Views

| View | What it shows |
|---|---|
| Overview | Counts and bars: kinds, check levels, topics, sources, names, languages, INFERRED, and the two year charts. Click any bar to filter. |
| Timeline | Facts or items by year: the year of the record, or the years that the facts name. Drag across the bars to filter. Topics over time. The chronicle of the records in date order. |
| Facts | The facts as cards, with facets and counts. |
| Random | One random fact at a time, with all its context: its record, its neighbour facts, its source, the topic words that matched, and its year on the timeline. **Next** (or Space, →) draws again; ← goes back. A tally compares your draws with the whole pool, to give a feel for the distribution. The filters set the pool. |
| Matrix | Which topics the facts name together, against chance (red: more often, blue: less). Click a cell for the facts with both topics; the strongest and weakest ties are listed. After Bostock's "Les Misérables Co-occurrence". |
| Sources | One row for each `SOURCE.md`; a page for each source and for each item, with its files, page scans and facts. |
| Names | The English (中文) pairs of the facts: streets, places, organizations, papers and people. |
| Images | The scans and photos of the items, in date order, by type. |
| Help | How to read the data. |

The filters apply on every view, and the URL keeps them.

`lab.html` is the design lab (2026-12-02): eight rough sketches of new views on the real data, each
after a published design (image timeline, image plot, calendar, streamgraph, beeswarm, fact field,
topic matrix, map). John picked the topic matrix (now the Matrix view); the lab stays as it is. It loads d3 from a CDN.

## Topics

The topics are keyword rules (`topics.js`). Each fact can have many. The four vice topics have their own
words (John, 2026-12-02): **Gangs & triads** (triads, 14K, Sun Yee On, 黑社會, 保護費…), **Drugs**
(heroin, opium, divans, chasing the dragon, 白粉, 道友…), **Gambling** (gambling, mahjong, fan-tan,
賭, 番攤…) and **Prostitution & sex trade** (brothels, prostitutes, striptease, blue films, 妓,
色情…). Bare "vice" is not a word of any topic: in the facts it is mostly "Vice-Minister".

## Files

| File | What it does |
|---|---|
| `parse.js` | Reads a `SOURCE.md` into items and facts. Pure: it also runs in Node. |
| `topics.js` | The topics: keyword rules in English and Chinese (John chose rules, not AI tags). |
| `names.js` | The names index. |
| `app.js`, `charts.js`, `md.js`, `style.css`, `index.html` | The page. |
| `lab.html`, `lab.js`, `lab.css` | The design lab. |
| `check.mjs` | `node source-viewer/check.mjs` parses all files in Node and prints the counts (`--dates`, `--sample`). |
| `build_cache.py` | The file list and the thumbnails. |

## Limits

- Topics, image types and name types are keyword rules: they miss some facts and catch some wrong ones.
- Dates come from free text. The viewer takes the first date of "Date of the record"; an item with no
  date gets the date of its citation, or of its folder.
- The years that a fact names are found in its text. The parser skips counts such as "1800 people", but
  some mistakes stay.
