# Midwest Mosh Prom · site

Static pages (HTML, CSS, JavaScript, no build step) on GitHub Pages: https://frosty884.github.io/midwestmoshprom/ . The party is invite-only and every page is `noindex`.

```
index.html      the party page
crew/           crew login for hosts + DJs (one shared password, checked by the backend)
js/config.js    party settings + apiUrl (the backend) + the fallback lineup and room status
js/app.js       status, room + wax seal, lineup program, waitlist, song requests, flyers, share
js/crew.js      room status/number, requests per DJ, waitlist, lineup editor, site settings
css/style.css   styles only (the "prom v4" block at the end is the current look)
t/index.html    stable NFC/QR target → ../?src=nfc#top  (never change this path)
```

## Backend

The live parts (room status + number, waitlist, song requests, lineup, announcement) come from a Google Apps Script web app backed by a Google Sheet. Its code lives outside this repo, in the project folder: `apps-script/Code.gs`. Setup:

1. script.google.com → New project → paste `Code.gs` (and `appsscript.json` via Project Settings → show manifest) → Save.
2. Run `setup` once and allow access. It creates the sheet "Midwest Mosh Prom · crew sheet" and a crew password.
3. Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → copy the `/exec` URL.
4. Put that URL in `js/config.js` as `apiUrl`, push.
5. The crew password: open the sheet → menu 🖤 Mosh Prom → Show crew password. Share it with the hosts and DJs only.

Without `apiUrl` the site still works: room = "telegram first", lineup from `config.js`, requests say "at the dj table", no waitlist form.

Local testing: `python ../tools/run_dev_prom.py` (from `site/`) serves the site plus a local twin of the backend (`../serve_prom.py`) on port 8766. Open `http://127.0.0.1:8766/?api=http://127.0.0.1:8766/api` and `/crew/?api=…`. The test-only password is in `../../prom-private/dev-crew-password.txt`.

## Room flow on the night

Crew page → Room: **not out yet** → **telegram only** (post the number in the Telegram first) → **on the site** (the wax seal cracks, number shows) → **full · waitlist on** (number comes off the site, the waitlist form opens) → **over**.
