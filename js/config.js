// Midwest Mosh Prom: party site settings (same shape as Pawsessed's config.js).
// apiUrl: leave empty. Song requests then show the "at the party" note and nothing is sent anywhere.
// Setting it would turn on the Pawsessed request queue via a NEW Apps Script + Sheet (frosty's call; never reuse Pawsessed's).
window.PAWSESSED = {
  apiUrl: '',
  pollMs: 15000,
  // Saturday main party, Chicago time (CST, UTC-6 in December): 8PM until 1AM
  nights: ['2026-12-05'],
  utcOffset: '-06:00',
  startTime: '20:00',
  startLabel: '8PM',
  hours: 5,
  // room: put the room number here (e.g. '1234') when frosty releases it. Empty shows TBA everywhere.
  room: '',
  name: 'Midwest Mosh Prom',
  shareText: 'Midwest Mosh Prom · MFF 2026 · Sat Dec 5 · 8PM–1AM · Embassy Suites · room # on the site',
  shareVideo: 'media/hero-loop.mp4',
};
