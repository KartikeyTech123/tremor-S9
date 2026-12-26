# Tremor backgrounds: the original design kit

The moving backgrounds of the Archive and Sponsors pages, as they were delivered.
These files are not part of the website build; they are kept here for reference.

| File | What it is |
| --- | --- |
| `tremor-bg.original.js` | The background script as delivered. The site uses a copy at `client/public/tremor-bg/tremor-bg.js`, with one addition: `data-tremor-list`, so a season can use photos uploaded from the dashboard. |
| `TremorBackground.jsx` | The React wrapper as delivered. The site's own copy is `client/src/components/TremorBackground.jsx`. |
| `example.html` | A sample page showing both backgrounds. It expects a `tremor-bg/` folder beside it, so open it from a copy of `client/public/` to try it. |
| `photo-prep.html` | A local tool for making season photo folders and contact sheets (`sheet.jpg`). |

The pictures the script needs are in `client/public/tremor-bg/assets/`.
