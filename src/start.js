// The bare address picks the language of the browser. Nothing is stored, the language links lead straight to a page.
const german = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('de');
location.replace((german ? 'de/' : 'en/') + location.hash);
