# Midwest Mosh Prom · site

Static pages (HTML, CSS, JavaScript, no build step) on GitHub Pages: https://frosty884.github.io/midwestmoshprom/ . The party is invite-only and every page is `noindex`.

```
index.html      the party page
crew/           crew login for hosts + DJs (one shared password, checked by the backend)
js/config.js    party settings + apiUrl (the backend) + the fallback lineup and room status
js/app.js       status, room + wax seal, lineup program, waitlist, song requests, flyers, share
js/crew.js      room status/number, requests per DJ, waitlist, lineup editor, site settings
css/style.css   one stylesheet (rebuilt 12-03): tokens, cards, buttons, sections, then motion (entrance, scroll reveals, ambient; off with reduced motion)
t/index.html    stable NFC/QR target → ../?src=nfc#top  (never change this path)
```

## Backend

The live parts (room status + number, waitlist, song requests, lineup, announcement) come from a Google Apps Script web app bound to the Google Sheet **"Midwest Mosh Prom · crew sheet"** (owner's Drive). Its code lives outside this repo, in the project folder: `apps-script/Code.gs`. It is deployed (v1, 2026-12-03) and `apiUrl` in `js/config.js` points at it.

- **Crew password:** open the sheet → menu 🖤 Mosh Prom → Show crew password. Share it with the hosts and DJs only. "Make a new crew password" there locks out the old one.
- **Edit in the sheet:** tabs Requests, Waitlist, Lineup, Settings, Log. Ticking Played/Removed or editing the lineup shows on the site within seconds.
- **Update the code:** sheet → Extensions → Apps Script → paste the new `Code.gs` → Save → Deploy → Manage deployments → ✏️ → Version: New version → Deploy. The `/exec` URL stays the same.
- **Fresh install (only if starting over):** new sheet → Extensions → Apps Script → paste `Code.gs` + `appsscript.json` (Project Settings → show manifest) → Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → authorize → run `setup` once → put the `/exec` URL in `js/config.js` as `apiUrl`.

Without `apiUrl` the site still works: room = "telegram first", lineup from `config.js`, requests say "at the dj table", no waitlist form.

Local testing: `python ../tools/run_dev_prom.py` (from `site/`) serves the site plus a local twin of the backend (`../serve_prom.py`) on port 8766. Open `http://127.0.0.1:8766/?api=http://127.0.0.1:8766/api` and `/crew/?api=…`. The test-only password is in `../../prom-private/dev-crew-password.txt`.

## Room flow on the night

Crew page → Room: **not out yet** → **telegram only** (post the number in the Telegram first) → **on the site** (the wax seal cracks, number shows) → **full · waitlist on** (number comes off the site, the waitlist form opens) → **over**.
