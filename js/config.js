// Midwest Mosh Prom: party site settings (same shape as Pawsessed's config.js).
// apiUrl: the Google Apps Script web app (/exec URL) from apps-script/Code.gs. Empty = no backend yet: the site
// shows the lineup below, the room as "telegram first", requests as "at the dj table", and no waitlist form.
// Once it is set, the crew page (/crew/) changes the room status, room #, lineup, requests and waitlist live.
window.PAWSESSED = {
  apiUrl: 'https://script.google.com/macros/s/AKfycbwMrSFqUGYf3lZWDZkzqtv2fi1HFc2ruaElqdO2uhh0gPGT2uloIxCxFmTJaIj_gGC5/exec',
  pollMs: 15000,
  // Saturday main party, Chicago time (CST, UTC-6 in December): 8PM until 1AM
  nights: ['2026-12-05'],
  utcOffset: '-06:00',
  startTime: '20:00',
  startLabel: '8PM',
  hours: 5,
  telegram: 'https://t.me/midwestmoshprom',
  // used until the backend answers (and if it never does). The crew page edits the live copy.
  // room # released 12-04 evening (frosty): Hyatt 604 (corrected from 605 at frosty's call). A crew change past this on the backend (full, over, a new #) still wins.
  room: { status: 'open', number: '604' },
  venue: 'Hyatt Regency O’Hare',
  friday: '10pm · room 604 · hyatt regency o’hare',
  lineup: [
    {
      name: 'frosty', handle: '@frostyxlr8', slot: 'set times soon',
      genres: ['emo', 'pop-punk', 'post-hardcore', 'metalcore', 'nu-metal', 'scene', 'dariacore flips', 'breakcore', 'digital hardcore'],
      artists: ['My Chemical Romance', 'Paramore', 'Fall Out Boy', 'Panic! at the Disco', 'Pierce the Veil', 'Sleeping with Sirens',
        'Bring Me the Horizon', 'A Day to Remember', 'Underoath', 'The Used', 'Taking Back Sunday', 'Linkin Park', 'Evanescence',
        'Avril Lavigne', 'blink-182', 'Mindless Self Indulgence', 'Crystal Castles', 'Machine Girl'],
      links: [
        { label: 'website', url: 'https://frosty884.github.io/frostys-website/' },
        { label: 'x', url: 'https://x.com/frostyxlr8' },
        { label: 'instagram', url: 'https://www.instagram.com/frostyxlr8' },
        { label: 'soundcloud', url: 'https://soundcloud.com/frostycurator' },
      ],
      bio: 'host, white cat. dariacore brain, emo heart.',
    },
    { name: 'Atry', handle: '@Atryxun', slot: 'set times soon', genres: [], artists: [], links: [], bio: '' },
    { name: 'NeonWulf420', handle: '', slot: 'set times soon', genres: [], artists: [], links: [], bio: '' },
  ],
  name: 'Midwest Mosh Prom',
  shareText: 'Midwest Mosh Prom · MFF 2026 · Sat Dec 5 · 8PM–1AM · Hyatt Regency O’Hare, room 604',
  shareVideo: 'media/qr-loop.mp4',
};
