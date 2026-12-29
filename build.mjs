// Builds the static website into dist/: node build.mjs
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('./', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
export const SITE = 'https://www.softcapgames.com';
export const LANGUAGES = ['de', 'en'];
const PAGES = { home: '', imprint: 'imprint/', privacy: 'privacy/' };
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The controls on the cap, each leads to a game that can be played right away. The transparent circle makes the button easier to hit.
const KEYS = {
  'ministry-of-everything': '<path class="key" d="M75.7 53.0H88.3V65.7H101.0V78.3H88.3V91.0H75.7V78.3H63.0V65.7H75.7Z" fill="#f4f1ea" stroke="#f4f1ea" stroke-width="3.4" stroke-linejoin="round"/>',
  'cubicle-survivors': button(154, 53.5, '#f0563f'),
  'not-next-to-kevin': button(169.5, 69, '#ffc83d'),
  'quadrant-reign': button(154, 84.5, '#4aa8ff'),
  'parzelle-17': button(138.5, 69, '#4cc46a'),
};
function button(x, y, colour) {
  return `<circle cx="${x}" cy="${y}" r="10.9" fill="transparent"/><circle class="key" cx="${x}" cy="${y}" r="8.5" fill="${colour}"/>`;
}

function mascot(t) {
  const keys = Object.entries(KEYS)
    .map(([id, shape]) => `<a href="#${id}" aria-label="${esc(t.games[id].title)}"><title>${esc(t.games[id].title)}</title>${shape}</a>`)
    .join('');
  return `<svg class="mascot" viewBox="20 14 200 208" role="group" aria-label="${esc(t.hero.capLabel)}"><path d="M47 125H193V160C193 200 160 222 120 222C80 222 47 200 47 160Z" fill="#ffd9b0"/><path d="M46 154C56 156 60 164 66 172C76 186 98 174 120 178C142 174 164 186 174 172C180 164 184 156 194 154C198 200 164 230 120 230C76 230 42 200 46 154Z" fill="#b98645"/><path d="M44 112C38 54 72 22 120 22C168 22 202 54 196 112C150 94 90 94 44 112Z" fill="#1d2440"/>${keys}<path d="M28 130C46 92 194 92 212 130C216 142 208 148 198 143C150 124 90 124 42 143C32 148 24 142 28 130Z" fill="#f0563f"/><ellipse cx="94" cy="153" rx="7" ry="9" fill="#1d2440"/><ellipse cx="146" cy="153" rx="7" ry="9" fill="#1d2440"/><path d="M100 196Q120 206 140 196" fill="none" stroke="#6d2323" stroke-width="8" stroke-linecap="round"/></svg>`;
}

function gameBand(game, t) {
  const text = t.games[game.id];
  const action = game.selfHosted ? t.project : t.play;
  const image = game.localImage ? `${game.id}-${t.code}` : game.id;
  return `<section class="game" id="${game.id}"><div class="wrap">
<div class="picture"><img src="../images/${image}.webp" width="${game.size[0]}" height="${game.size[1]}" loading="lazy" alt="${esc(text.alt)}"></div>
<div class="words"><h2>${esc(text.title)}</h2><p>${esc(text.text)}</p>
<ul class="facts">${text.facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul>
<p class="speaks">${esc(t.languagesLabel)}: ${game.languages.map((code) => esc(t.languageNames[code])).join(', ')}</p>${text.note ? `\n<p class="note">${esc(text.note)}</p>` : ''}
<a class="button" href="${esc(game.url)}" aria-label="${esc(`${action}: ${text.title}`)}">${esc(action)}</a></div>
</div></section>`;
}

function homePage(t, games) {
  return {
    title: t.siteName,
    hero: `<div class="wrap hero"><div class="hero-text"><h1>${esc(t.hero.title)}</h1><p>${esc(t.hero.text)}</p><a class="button" href="#${games[0].id}">${esc(t.hero.button)}</a><p class="hint">${esc(t.hero.capHint)}</p></div>${mascot(t)}</div>`,
    main: `${games.map((game) => gameBand(game, t)).join('\n')}
<div class="about"><div class="wrap"><h2>${esc(t.about.title)}</h2><ul>${t.about.items.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></li>`).join('')}</ul><a class="button" href="https://github.com/enr-beck">${esc(t.about.source)}</a></div></div>`,
  };
}

function imprintPage(t) {
  const { title, intro, loading, missing, noscript, email } = t.imprint;
  return {
    title: `${title} – ${t.siteName}`,
    main: `<div class="legal"><div class="wrap"><h1>${esc(title)}</h1><p>${esc(intro)}</p><address id="operator" data-missing="${esc(missing)}" data-email="${esc(email)}">${esc(loading)}</address><noscript>${esc(noscript)}</noscript></div></div><script type="module" src="../../imprint.js"></script>`,
  };
}

function privacyPage(t) {
  return {
    title: `${t.privacy.title} – ${t.siteName}`,
    main: `<div class="legal"><div class="wrap"><h1>${esc(t.privacy.title)}</h1>${t.privacy.sections.map((s) => `<section><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></section>`).join('')}<p>${esc(t.privacy.updated)}</p></div></div>`,
  };
}

function layout(t, page, { title, hero = '', main }) {
  const up = page === 'home' ? '../' : '../../';
  const home = page === 'home' ? '' : '../';
  const path = PAGES[page];
  const languages = LANGUAGES.map((code) => `<a href="${up}${code}/${path}" lang="${code}" hreflang="${code}"${code === t.code ? ' aria-current="true"' : ''}>${code.toUpperCase()}</a>`).join('');
  return `<!doctype html>
<html lang="${t.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(t.metaDescription)}">
<meta name="theme-color" content="#ffc83d">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(t.metaDescription)}">
<meta property="og:image" content="${SITE}/images/cubicle-survivors.webp">
<link rel="canonical" href="${SITE}/${t.code}/${path}">
${LANGUAGES.map((code) => `<link rel="alternate" hreflang="${code}" href="${SITE}/${code}/${path}">`).join('\n')}
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="icon" href="${up}favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}style.css">
</head>
<body>
<a class="skip" href="#content">${esc(t.skip)}</a>
<header class="top"><div class="wrap bar"><a class="logo" href="${home || './'}"><img src="${up}logo-light.svg" width="636" height="240" alt="${esc(`${t.siteName}, ${t.nav.home}`)}"></a>
<nav class="menu" aria-label="${esc(t.nav.language)}">${languages}</nav></div>${hero}</header>
<main id="content">${main}</main>
<footer class="foot"><div class="wrap"><a class="logo" href="${home || './'}"><img src="${up}logo-dark.svg" width="636" height="240" alt="${esc(`${t.siteName}, ${t.nav.home}`)}"></a>
<nav aria-label="${esc(t.footer.label)}"><a href="${home}imprint/">${esc(t.footer.imprint)}</a><a href="${home}privacy/">${esc(t.footer.privacy)}</a></nav>
<small>${esc(t.footer.fonts)}</small></div></footer>
</body>
</html>
`;
}

export async function pages() {
  const games = JSON.parse(await read('src/games.json'));
  const result = {};
  for (const code of LANGUAGES) {
    const t = JSON.parse(await read(`src/lang/${code}.json`));
    result[`${code}/index.html`] = layout(t, 'home', homePage(t, games));
    result[`${code}/imprint/index.html`] = layout(t, 'imprint', imprintPage(t));
    result[`${code}/privacy/index.html`] = layout(t, 'privacy', privacyPage(t));
  }
  result['index.html'] = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Soft Cap Games</title>
<link rel="canonical" href="${SITE}/"><link rel="icon" href="favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="style.css"><script src="start.js"></script></head>
<body><div class="legal"><div class="wrap"><h1>Soft Cap Games</h1><p><a href="de/" lang="de">Deutsch</a> · <a href="en/">English</a></p></div></div></body></html>
`;
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = new URL('dist/', root);
  await rm(dist, { recursive: true, force: true });
  await cp(new URL('public/', root), dist, { recursive: true });
  for (const file of ['style.css', 'start.js', 'imprint.js']) await cp(new URL(`src/${file}`, root), new URL(file, dist));
  for (const [path, html] of Object.entries(await pages())) {
    await mkdir(new URL('./', new URL(path, dist)), { recursive: true });
    await writeFile(new URL(path, dist), html);
  }
  console.log('Built dist/');
}
