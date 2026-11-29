# TREMOR S9 · ECLIPSE: Website

Full project for the Tremor fest website.

- `client/` is the website: React, Three.js (3D eclipse), anime.js (animation), and per-page video backgrounds.
- `server/` is the backend: Node.js, Express, and PostgreSQL (set `DATABASE_URL` in `server/.env`).

---

## 1. First time setup (about 10 minutes)

You need **Node.js 20 or newer** (download from https://nodejs.org).

```bash
# 1. Install everything
npm run setup

# 2. Create the secret settings file
cp server/.env.example server/.env
#    then open server/.env and change:
#    - JWT_SECRET  (a long random text)
#    - CP_EMAIL and CP_PASSWORD  (this is the login for the Chairperson)

# 3. Start the website (two windows)
npm run dev:server     # window 1: backend on http://localhost:4000
npm run dev:client     # window 2: website on http://localhost:5173
```

Open http://localhost:5173. The first visit plays the intro film.

**Production (one command):** `npm start` builds the site and serves it together with the backend on port 4000.

---

## 2. Changing the content

| What | Where |
|---|---|
| Fest name, date, college, contact, Coming Soon switches | `client/src/config.js` |
| Background videos | `client/public/videos/` (see the README inside) |
| Events, rules, passes | Dashboard → Events & rules (no code needed) |
| Sponsors | Dashboard → Sponsors |
| Member names and emails (mind map and contact routing) | Dashboard → Members & emails |
| Photos and videos for Achievements | Dashboard → Photo & video upload |
| Team logins (HODs, media) | Dashboard → Team logins (Chairperson only) |
| Colours, fonts, layout | `client/src/styles.css` (colours are variables at the top) |
| About Us text and FAQ | `client/src/pages/About.jsx` |
| Page titles and search descriptions | `client/src/lib/seo.js` |
| Privacy Policy / Terms | `client/src/pages/Privacy.jsx`, `Terms.jsx` (date: `legalUpdated` in `config.js`) |
| Google Analytics | `VITE_GA_MEASUREMENT_ID` in `client/.env` (loads only after the visitor accepts cookies) |

To open Events or Achievements for real, set `comingSoon.events` / `comingSoon.achievements` to `false` and `comingSoon.registrations` to `true` in `config.js`, then set each event's status to **open** in the dashboard.

---

## 3. Who can do what

| Role | Access |
|---|---|
| **Chairperson (CP)** | Everything: all queries, all events, uploads, members, sponsors, student verification, team logins, activity logs and security alerts |
| **Event HOD** | Events page editing (rules, passes, new events) and **event** contact queries |
| **Marketing HOD** | **Sponsor** queries and adding sponsors |
| **Finance HOD** | **Sponsor** queries |
| **Media team** | Photo and video upload only |
| **Student** | Sign-in, profile, ID upload, event registration |

The staff login address is a secret you choose: set `VITE_STAFF_LOGIN_PATH` in `client/.env` and the same value as `STAFF_LOGIN_PATH` in `server/.env` (default `staff-login`), then rebuild. It is never linked, listed in the sitemap, or shown to search engines, and a signed-out visit to `/dashboard` shows the normal 404 page. For an admin-only lock, set `STAFF_ALLOWED_IPS` in `server/.env`: every other IP then gets "not found" for the staff login, the dashboard and all staff APIs. Team logins are created by the Chairperson in the dashboard.

---

## 4. Students: sign in and registration

1. A student signs in with **Google** or **email**.
2. The site then asks for: student name, age, department, college, and an **ID upload** (JPG, PNG or PDF, up to 5 MB).
3. The Chairperson opens **Student verification**, views the ID, and marks the student as verified.
4. Registration for any event needs a completed profile. Events open for registration only when the status is set to **open**.

---

## 5. Contact routing

- **Students** (event queries) go to: Chairperson (CP), Co-Chairperson (CO-CP), and Events HOD.
- **Sponsors** go to: Marketing HOD and Finance HOD.

Each member has their own email (set in the dashboard). Every message is saved in the database, and each HOD sees only their own queries in the dashboard.

---

## 6. Setting up Google sign-in

1. Go to https://console.cloud.google.com → create a project.
2. **APIs & Services → OAuth consent screen**: choose External, add the app name and your email.
3. **Credentials → Create credentials → OAuth client ID → Web application**.
4. Under **Authorized JavaScript origins** add `http://localhost:5173` and your real website address (for example `https://tremor.yourcollege.edu`).
5. Copy the Client ID into:
   - `server/.env` as `GOOGLE_CLIENT_ID=...`
   - `client/.env` as `VITE_GOOGLE_CLIENT_ID=...` (copy `client/.env.example` first)

---

## 7. How the security works (plain language)

| Protection | What it does for you |
|---|---|
| **SQL injection** | Every database question is sent with its values kept separate from the question text. Typed "tricks" are stored as plain text and cannot change the database. |
| **Cross-site request forgery (CSRF)** | Every change (saving, submitting, signing in) needs a secret token that only this website can read. Forged requests from other sites are rejected. |
| **Cross-site scripting (XSS)** | React escapes all text, and a Content Security Policy blocks scripts from unknown websites. |
| **Passwords** | Stored as scrambled "hashes" (bcrypt). Even the Chairperson cannot read them. |
| **Login lockout** | Five wrong passwords block that address and email for 15 minutes. The event is logged and shown as a security alert. |
| **Session cookies** | Login uses a cookie that is deleted when the browser closes, and it expires after 2 hours. Signing out, going idle for 20 minutes, or closing the tab clears it. |
| **ID files** | Stored in a private folder that is never served as a public web address. Only the Chairperson can open them, and each view is logged. The file type is checked by its contents, not just its name. |
| **Rate limits** | Too many requests in a short time are slowed or blocked. |
| **Security headers** | Helmet sets safe browser settings on every response (CSP, HSTS, no framing). |
| **Role checks** | Every staff request re-checks the account in the database, so a role change, deleted login, new password or sign-out applies immediately. |
| **Contact spam** | Hidden honeypot field, minimum fill time, link limit, duplicate check and 5 messages per 15 minutes per address. |
| **Uploads** | Media file types are checked by their contents, and the saved name never comes from the uploaded file name. |
| **HTTPS** | Set `FORCE_HTTPS=1` (and `TRUST_PROXY=1` behind a proxy) to redirect all http visits. |
| **Health check** | `GET /api/health` returns `{"status":"ok"}` when the server and database are up (for uptime monitors). |

### Tracking and the activity log (Dashboard → Activity & security)

Every visit, page opened, button clicked, sign-in, failed sign-in, registration, message sent, and team change is written to a log. The log is plain readable text. It shows:

- **When**, **who** (name and email if signed in, otherwise "Guest"), **their role**
- **What happened** and **which page**
- **Address** (IP) and **device** (for example "Phone · Android · Chrome")
- **Result** (for example 200 = OK, 401 = wrong password)

The dashboard also shows visits for the last 14 days, the most-opened pages, the addresses with the most failed sign-ins, and security alerts.

**Privacy note:** Storing IP addresses and sign-in details is personal data under India's Digital Personal Data Protection Act, 2023. Add a short privacy notice to the site (for example a footer link to a page that explains what is recorded and why), and only keep the logs for as long as the fest needs them.

### Two honest limits

1. **Cookies on exit:** Browsers do not guarantee that cleanup code runs when a tab is closed. The site sends a "clear my login" signal on exit, and the session cookie disappears with the browser session, but a browser crash can still leave it behind until the 2-hour limit. If you want a stricter rule, set `logoutOnExit` to `false` and rely on the idle timeout only.
2. **Google token checks** happen on the server, but the login state itself is held in a secure cookie, not in a full session store. For a larger event, add a session table and a server-side logout list.

---

## 8. Performance (why it stays fast)

- Background videos are muted, looped, and paused when the tab is hidden.
- Videos are skipped on data-saver mode or reduced-motion settings, and the 3D eclipse shows instead.
- The 3D scene uses fewer stars and a lower pixel density on phones, and stops drawing while the tab is hidden.
- Images load lazily, and page videos are removed from the page when you leave it.
- Compress the videos as described in `client/public/videos/README.txt`. Big videos are the main cause of a slow site.

---

## 9. Deploying (put it online)

The site needs a Node.js host that can keep a small database file. Options:

- **Render.com, Railway, or a college VPS**: upload the project, set the environment variables from `server/.env` (set `NODE_ENV=production`, `TRUST_PROXY=1`, and a real `JWT_SECRET`), run `npm start`. The backend serves the website as well.
- Use HTTPS (most hosts provide it free). HTTPS is required for the secure cookies to work.
- Back up `server/data/tremor.db` regularly. It holds all registrations and queries.

---

## 10. Things you still need to provide

- The video files (see `client/public/videos/README.txt`)
- Your Google Client ID
- Real names, emails, sponsors, events and rules (enter them in the dashboard)
- A real CP password and a long `JWT_SECRET`

---

## Windows install troubleshooting

This project uses **Node.js 24 (latest)** and needs **no Visual Studio or C++ tools**. You need a PostgreSQL database (local install, or a free hosted one such as Neon) and its address in `DATABASE_URL`.

- If `node -v` shows an older version, install the latest LTS from https://nodejs.org and open a new terminal.
- Delete `node_modules` (inside `server` and `client`) and any `package-lock.json` in those folders, then run `npm run setup` again.
- **"EPERM" or "EBUSY" errors:** something is locking the folder (antivirus, OneDrive sync, or an open terminal). Close VS Code and all terminals, pause OneDrive, or move the project out of the Desktop (for example to `C:\tremor`).

## Setup errors: ECONNRESET, EPERM, EBUSY (Windows)

- **ECONNRESET / network errors:** your internet connection dropped during the download. The project now retries automatically. If it still fails, run `npm run setup` again, or try a different network (mobile hotspot works well).
- **EPERM / EBUSY on `node_modules`:** Windows is holding the folder. Do this in order:
  1. Close VS Code and every terminal.
  2. Pause OneDrive sync (taskbar cloud icon → Pause syncing), or move the project out of the Desktop.
  3. Delete the `client\node_modules` and `server\node_modules` folders. If Windows still refuses, restart the computer and delete them before opening anything.
  4. Run `npm run setup` again.
- **Use one copy of the project.** The folder name `tremor-website-v2 (2)` means an older copy also exists. Delete the old copy, or work only in `C:\tremor`.
