# TiTo Time Tracker

A private time tracker that runs in the browser. Press the clock when you begin, press it again when you stop.

**Use it: https://bjornkennethholmstrom.github.io/TiTo/**

- **Timer** that keeps counting when the page or the computer is closed
- **Projects** with colours, sorted by dragging or with the arrow keys
- **Entries** that can be added, edited, moved and deleted, with undo
- **Time goals** per day, week or month, for a project or for everything
- **Overview**: how the time was shared, and when it happened
- **Reports** by day, week or month, as CSV, Markdown or PDF (by printing)
- English, Spanish, Swedish, Basque, French, German and Japanese
- Light and dark, keyboard and screen reader, phone and wide screen

Everything is saved in your own browser and sent nowhere. Export a copy now and then: if the browser is cleared, the data is gone.

## Without the web

Download the files and open `index.html`. The page needs no server, no installation and no connection. A browser keeps separate data for the web address and for the file on your computer. Export and import moves it between them.

## For developers

No dependencies and no build step. The scripts are plain ones rather than modules, because browsers refuse modules in pages opened from a folder.

| File | What it does |
| --- | --- |
| `js/model.js` | All arithmetic: periods, goals, reports, reading files |
| `js/store.js` | The browser's database, with undo |
| `js/clock.js` | The clock |
| `js/text.js` | CSV and Markdown |
| `js/app.js` | The page |
| `lang/` | One file per language |

`npm test` runs the tests (Node 20 or later). `npm start` serves the page on port 8000. Raise `VERSION` in `sw.js` when files change.

The database is the same as in earlier versions: `TimeTrackerDB`, version 2, with `projects`, `timeEntries` and `timeGoals`. Exported files from every version can be imported.

## Licence

Free for non-commercial use, see [LICENSE](LICENSE). The typeface Jost has its own licence in `fonts/OFL.txt`.

Made by Björn Kenneth Holmström, rebuilt in 2026 with the help of AI (Claude).
