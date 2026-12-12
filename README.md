# TREMOR S9 · ECLIPSE: Website

- `client/`: the website (React + Vite)
- `server/`: the backend (Node.js, Express, PostgreSQL). It also serves the built website.

## Run it on your computer

You need **Node.js 22.13 or newer** and a **PostgreSQL** database.

```bash
npm run setup          # install everything
npm run dev:server     # window 1: backend on http://localhost:4000
npm run dev:client     # window 2: website on http://localhost:5173
```

The server reads its settings from `server/.env`. The main ones:

| Setting | What it is |
|---|---|
| `DATABASE_URL` | Address of the PostgreSQL database |
| `JWT_SECRET` | A long random text that protects the logins |
| `CP_EMAIL`, `CP_PASSWORD` | First Chairperson login |
| `STAFF_LOGIN_PATH` | Secret staff login address. Put the same value in `client/.env` as `VITE_STAFF_LOGIN_PATH` |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | Email account the site sends from |
| `ALERT_EMAIL` | Who gets contact queries and security alerts |

## Update the live site

```bash
git pull
npm run setup     # only needed when packages changed
npm run build
# then restart the Node server
```

On the live server also set `NODE_ENV=production`, `TRUST_PROXY=1` (behind Nginx) and `FORCE_HTTPS=1`.

## Where to change things

| What | Where |
|---|---|
| Date, contacts, Instagram, brochure link, background videos | `client/src/config.js` |
| Which pages are open | `LIVE_PAGES` in `client/src/lib/launch.jsx` |
| Event text and rules | Dashboard → Events & rules |
| Sponsors, past photos and videos, team logins | Dashboard |
| Backbone page: people and photos | `client/src/components/CoreCommittee.jsx`, `client/public/images/` |
| About page and FAQ | `client/src/pages/About.jsx` |
| Colours, fonts, layout | `client/src/styles.css` |
| Page titles and Google descriptions | `client/src/lib/seo.js` |
| Privacy Policy and Terms | `client/src/pages/Privacy.jsx`, `client/src/pages/Terms.jsx` |

`client/src/eventsData.js` is the starting list of events. To copy it over the events in the database
on the next start, change `EVENTS_VERSION` in that file. This overwrites event text edited in the dashboard.

## Who sees what in the dashboard

| Login | Pages |
|---|---|
| Chairperson | Everything |
| Events HOD | Contact queries, Events & rules |
| Marketing HOD | Contact queries, Sponsors |
| Finance HOD | Contact queries |
| PR HOD | Colleges & contingents, Student registrations, Google Forms |
| Media team | Past sessions: photo & video |

Forgot a staff password? In the `server` folder run `node src/scripts/resetStaffPassword.js <staff email>`.

## Keep the site fast

Compress videos before adding them (MP4, H.264):

```bash
ffmpeg -i original.mp4 -an -vf "scale=1920:-2,fps=30" -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart new.mp4
```

Save photos as WebP, about 1100 px wide.

## Never commit or delete

`server/.env`, `server/private/` (students' ID documents) and `server/uploads/` hold real data. They are not in Git, so back them up together with the database.
