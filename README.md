# Midwest Mosh Prom · site

The party pages are HTML, CSS and JavaScript with no build step. The waitlist uses a separate same-origin Python service with SQLite. The party is invite-only and the pages are marked `noindex`.

```
index.html      all copy lives between COPY START / COPY END
js/config.js    party settings: nights, start time, hours, door status (auto|open|full|closed), RSVP and guest-chat links, status strings
js/app.js       status pill, sticky room bar, copy buttons, dedication composer, flyer lightbox, Web Share
css/style.css   styles only
flyers/         invite-kit PNGs (copied from ../social/), for DMs and close friends only
heart.svg       favicon + hero heart
og.svg / og.png 1200x630 link preview
frosty.vcf      contact card (placeholder fields)
t/index.html    stable NFC/QR target → ../?src=nfc#top  (never change this path)
```

**Day-of door status:** set `status: 'full'` (or `'open'` or `'closed'`) in `js/config.js` and redeploy. To preview without editing, add `?status=full` or `?now=2026-12-05T21:00-06:00` to the URL.

## Before deploy: replace the placeholder host

`https://mffprom.pages.dev` is a placeholder in `index.html` (og:url, og:image) and in `frosty.vcf`. Once you know the real origin, run:

```powershell
(Get-Content index.html) -replace 'https://mffprom.pages.dev','https://YOUR-HOST' | Set-Content -Encoding utf8 index.html
(Get-Content frosty.vcf) -replace 'https://mffprom.pages.dev','https://YOUR-HOST' | Set-Content -Encoding utf8 frosty.vcf
```

Then regenerate the card QR: `python ..\card\build_card.py https://YOUR-HOST/t/`. On GitHub Pages project sites the host includes the repo path, e.g. `https://frosty884.github.io/mffprom (frosty’s GitHub, same as Pawsessed)`. Every internal link is relative, so subpaths work.

## Local preview and host setup

```powershell
# Run from mff-emo-prom-site. Enter a generated host password from your password manager.
$env:PROM_HOST_PASSWORD = Read-Host -MaskInput "Host password"
python serve_waitlist.py --database "../prom-private/waitlist.sqlite3"
# Remove the variable from this shell when the server stops.
Remove-Item Env:PROM_HOST_PASSWORD
```

Open http://127.0.0.1:8765/ for the guest form, http://127.0.0.1:8765/hosts/ for staff, and http://127.0.0.1:8765/t/ to preview the NFC redirect. The password needs 16–256 characters. Host sessions expire after four hours and end on sign-out or service restart.

For a guest-facing deployment, serve the Python app behind a TLS reverse proxy at the site root and pass `--origin https://YOUR-HOST`. Put `PROM_HOST_PASSWORD` in the service's secret store, rate-limit requests at the proxy, and keep SQLite outside the served folder on a persistent disk. Serve the pages and API at the same origin. The host manually DMs guests and updates their status. The guest form never displays the queue.

## Static hosting without the online waitlist

The following options serve the pages only. The guest page offers the Telegram fallback and the host page indicates the service is unavailable.

**Cloudflare Pages (drag-and-drop, recommended: short `*.pages.dev` URL).** dash.cloudflare.com → Workers & Pages → Create → Pages → *Upload assets* → name the project (e.g. `mffprom` → `mffprom.pages.dev`) → drag the **contents of this `site\` folder** → Deploy. Redeploy by uploading a new version on the same project.

**Netlify Drop.** app.netlify.com/drop → drag the `site\` folder. Claim the site to keep it, and rename it under Site configuration → Change site name (e.g. `mff-emo-prom.netlify.app`).

**GitHub Pages.** Create a public repo (e.g. `mffprom`) → Add file → Upload files → drag the contents of `site\` → Commit. Then Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save. The URL is `https://<user>.github.io/mffprom/` after about a minute. Add an empty `.nojekyll` file if anything goes missing.

## After deploy: checks before you print or write tags

1. `curl -I https://YOUR-HOST/` → 200. `curl -s https://YOUR-HOST/t/` contains `?src=nfc`.
2. On a phone **on cellular**, open `https://YOUR-HOST/t/`. It should land on the page with the "TAPPED IN VIA NFC" banner.
3. Paste the URL in a Discord DM to yourself and confirm the OG card shows.
4. Only then print cards and write NFC tags (see `../nfc/nfc-plan.md`).
