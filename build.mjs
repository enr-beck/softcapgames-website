// Builds the static website into dist/: node build.mjs
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LIMITS } from './contact/contact.mjs';

const root = new URL('./', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
export const SITE = 'https://www.softcapgames.com';
export const LANGUAGES = ['de', 'en'];
const PAGES = { home: '', contact: 'contact/', imprint: 'imprint/', privacy: 'privacy/' };
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The cap is a controller: src/site.js gives the controls their function. Without scripts, they are links to the first game.
// The transparent shapes make them easier to hit.
const CROSS = 'M75.7 53.0H88.3V65.7H101.0V78.3H88.3V91.0H75.7V78.3H63.0V65.7H75.7Z';
// Up and left do the same, so do down and right
const ARMS = [
  ['previous', 'up', 'M82 72L60 50H104Z', 'M82 55L86 61H78Z'],
  ['next', 'down', 'M82 72L104 94H60Z', 'M82 89L78 83H86Z'],
  ['previous', 'left', 'M82 72L60 94V50Z', 'M65 72L71 68V76Z'],
  ['next', 'right', 'M82 72L104 50V94Z', 'M99 72L93 76V68Z'],
];
const BUTTONS = [
  ['wink', 154, 53.5, '#ffc83d'],
  ['first', 169.5, 69, '#f0563f', 'b'],
  ['play', 154, 84.5, '#4cc46a', 'a'],
  ['random', 138.5, 69, '#4aa8ff'],
];

export function mascot(t, first) {
  const control = (action, shape, press = '', twin = false) =>
    `<a href="#${first.id}" data-action="${action}"${press && ` data-press="${press}"`} ${twin ? 'tabindex="-1" aria-hidden="true"' : `aria-label="${esc(t.controls[action])}"`}><title>${esc(t.controls[action])}</title>${shape}</a>`;
  const cross = `<g class="cross"><path d="${CROSS}" fill="#f4f1ea" stroke="#f4f1ea" stroke-width="3.4" stroke-linejoin="round"/>${ARMS.map(([action, press, area, arrow], i) => control(action, `<path class="arm" d="${area}" fill="transparent"/><path class="arrow" d="${arrow}"/>`, press, i > 1)).join('')}</g>`;
  const buttons = BUTTONS.map(([action, x, y, colour, press]) =>
    control(action, `<circle cx="${x}" cy="${y}" r="10.9" fill="transparent"/><circle class="key" cx="${x}" cy="${y}" r="8.5" fill="${colour}"/>`, press),
  ).join('');
  // Same drawing and movements as the intro in soft-cap-brand, only without its outline
  return `<svg class="mascot" viewBox="20 14 200 208" role="group" aria-label="${esc(t.hero.capLabel)}"><g class="figure"><path d="M47 125H193V160C193 200 160 222 120 222C80 222 47 200 47 160Z" fill="#ffd9b0"/><path class="hair" d="M52 134C48 82 76 54 120 54C164 54 192 82 188 134C168 124 150 128 138 122C116 130 80 122 52 134Z" fill="#a87637"/><path d="M46 154C56 156 60 164 66 172C76 186 98 174 120 178C142 174 164 186 174 172C180 164 184 156 194 154C198 200 164 230 120 230C76 230 42 200 46 154Z" fill="#b98645"/><path d="M100 196Q120 206 140 196" fill="none" stroke="#6d2323" stroke-width="8" stroke-linecap="round"/><ellipse class="eye" cx="94" cy="153" rx="7" ry="9" fill="#1d2440"/><ellipse class="eye wink" cx="146" cy="153" rx="7" ry="9" fill="#1d2440"/><g class="cap"><path d="M44 112C38 54 72 22 120 22C168 22 202 54 196 112C150 94 90 94 44 112Z" fill="#1d2440"/><path class="seam" d="M44 112C90 94 150 94 196 112L198 118C150 100 90 100 42 118Z" fill="#ffc83d"/>${cross}${buttons}<path d="M28 130C46 92 194 92 212 130C216 142 208 148 198 143C150 124 90 124 42 143C32 148 24 142 28 130Z" fill="#f0563f"/></g><g transform="translate(216 146)"><g class="hand"><path d="M6 16L22 31L33 18L17 4Z" fill="#f0563f" stroke="#f0563f" stroke-width="5" stroke-linejoin="round"/><circle r="17" fill="#ffd9b0"/>${[[-5.4, -25, -9], [1.2, -27, 2], [7.2, -24, 12]].map(([y, x2, y2]) => `<path d="M-4 ${y}L${x2} ${y2}" stroke="#e0a878" stroke-width="13" stroke-linecap="round"/><path d="M-2 ${y}L${x2} ${y2}" stroke="#ffd9b0" stroke-width="10" stroke-linecap="round"/>`).join('')}</g></g></g></svg>`;
}

// What the home page shows of a game. Games with a page of their own bring their texts, see fetch.mjs.
function aboutGame(game, t) {
  const own = game.content?.[t.code];
  const { short, title, note, ...texts } = t.games[game.id];
  if (!own) return { short, title, note, ...texts, languages: game.languages, size: game.size, image: `images/${game.localImage ? `${game.id}-${t.code}` : game.id}.webp` };
  const { file, width, height, alt } = own.picture;
  return { short, title, note, text: own.text, facts: own.facts, alt, languages: game.content.languages, size: [width, height], image: `images/${game.id}/${file}` };
}
const actionOf = (game, t) => (game.selfHosted ? t.project : t.play);
// A game without a page of its own has only its tile
const moreOf = (game) => (game.content ? `${game.id}/` : `#${game.id}`);
// Games open in a new tab, the website stays open
const toGame = (game) => `href="${esc(game.url)}" target="_blank" rel="noopener"`;

// Shows the game that the cap has selected, with the picture of its tile. src/site.js exchanges it.
function screen(game, t) {
  const text = aboutGame(game, t);
  const picture = thumb(game, text, t).replace(' loading="lazy"', '');
  return `<div class="screen"><div class="preview" data-game="${game.id}"><div class="thumb">${picture.startsWith('<img') ? `<div>${picture}</div>` : picture}</div></div><div aria-live="polite"><strong>${esc(text.short)}</strong><span>${esc(text.facts[0])}</span></div><p><a class="button" ${toGame(game)}>${esc(actionOf(game, t))}</a><a class="more" href="${moreOf(game)}">${esc(t.hero.more)}</a></p></div>`;
}

// Texts for src/secret.js, the page does not show them
function secret(t) {
  const { levels, chaos, night, stop } = t.secret;
  const data = { levels, chaos, night, stop };
  return `<template id="secret">${esc(JSON.stringify(data))}</template>`;
}

// Appears once the mascot is out of sight
function dock(sorted, first, t) {
  const button = (action, label, shape) => `<button type="button" class="${action}" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}">${shape}</button>`;
  const arrow = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
  return `<nav class="dock" aria-label="${esc(t.nav.label)}" inert><div class="wrap">
<button type="button" class="now" data-action="list" aria-expanded="false" aria-controls="dock-list"><b>${esc(t.games[first.id].short)}</b>${arrow('M4 7L10 13L16 7')}</button>
<ul id="dock-list">${sorted.map((game) => `<li><a href="#${game.id}">${esc(t.games[game.id].short)}</a></li>`).join('')}</ul>
<div class="keys"><span class="pad">${button('previous', t.controls.previous, arrow('M4 13L10 7L16 13'))}${button('next', t.controls.next, arrow('M4 7L10 13L16 7'))}</span>${button('top', t.controls.top, arrow('M10 16V5M5 10L10 5L15 10'))}<a class="play" ${toGame(first)} aria-label="${esc(t.controls.play)}" title="${esc(t.controls.play)}">${arrow('M7 4.5L15.5 10L7 15.5Z')}</a></div>
</div></nav>`;
}

// Opens the picture itself, src/viewer.js shows it on top of the page instead
const zoom = (href, label, image, t) => `<a class="zoom" href="${href}" aria-label="${esc(`${t.viewer.open}: ${label}`)}">${image}</a>`;

// Shows the pictures of a page in large, one after the other
function viewer(t) {
  const button = (action, label, d) => `<button type="button" class="${action}" aria-label="${esc(label)}" title="${esc(label)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg></button>`;
  return `<dialog class="viewer" aria-label="${esc(t.viewer.label)}"><div class="viewer-bar"><span class="position"></span>${button('close', t.viewer.close, 'M5 5L15 15M15 5L5 15')}</div>
<div class="stage"><img alt=""></div><p aria-live="polite"></p>${button('previous', t.viewer.previous, 'M13 4L7 10L13 16')}${button('next', t.viewer.next, 'M7 4L13 10L7 16')}</dialog><script type="module" src="../../viewer.js"></script>`;
}

// The top of the page of a game that brings a scene: its name is on a sign in the sky, everything else on a card below
function gameScene(game, t) {
  const text = aboutGame(game, t);
  const { file, width, height, alt } = game.content[t.code].scene;
  return `<section class="game scene" data-game="${game.id}"><img class="landscape" src="../../images/${game.id}/${file}" width="${width}" height="${height}" alt="${esc(alt)}">
<div class="sign">${prototype(game, t)}<h1>${esc(text.title)}</h1></div>
<div class="wrap"><div class="words"><div><p>${esc(text.text)}</p>${actions(game, text, t, allGames(t))}
<p class="speaks">${speaks(text, t)}</p></div>${facts(text)}</div></div></section>`;
}

// The top of the page of a game that is a table: the friends above, between them and the player the phases of a turn
function gameTable(game, t) {
  const text = aboutGame(game, t);
  const { opponent, you, prompt, turn } = game.content[t.code].table;
  return `<section class="game table" data-game="${game.id}"><div class="wrap"><p class="seat">${esc(opponent)}</p>
<div class="words"><div>${prototype(game, t)}<h1>${esc(text.title)}</h1><p>${esc(text.text)}</p>${facts(text)}<p class="speaks">${speaks(text, t)}</p></div>
<div class="prompt"><p>${esc(prompt)}</p>${actions(game, text, t, allGames(t))}</div></div></div>
<div class="phases"><div class="wrap"><b>${esc(you)}</b><span>${esc(turn)}</span></div></div></section>`;
}

// The top of the page of a game with tides: the coast at ebb, with its heroes
function gameShore(game, t) {
  const text = aboutGame(game, t);
  const { scene, subtitle, tide } = game.content[t.code];
  const image = ({ file, width, height, alt }, name) => `<img class="${name}" src="../../images/${game.id}/${file}" width="${width}" height="${height}" alt="${esc(alt)}">`;
  return `<section class="game shore" data-game="${game.id}">${image(scene, 'landscape')}<p class="tide-now">${esc(tide.ebb)}</p>
<div class="wrap"><div class="words">${prototype(game, t)}<h1>${esc(text.title)}${subtitle ? ` <small>${esc(subtitle)}</small>` : ''}</h1><p>${esc(text.text)}</p>${actions(game, text, t, allGames(t))}${facts(text)}<p class="speaks">${speaks(text, t)}</p></div>
${image(tide.party, 'party')}</div></section>`;
}

// The page of a game with a door into each of its looks: everything stands behind one of them, in the look it leads to
const DOORS = 3;
const hasDoors = ({ looks }) => looks?.pictures.length === DOORS && looks.pictures.every(({ door }) => door);
function behindDoors(game, t, { part, figure, image, picturesOf, news }) {
  const text = aboutGame(game, t);
  const { features, screens, gallery, looks } = game.content[t.code];
  const [first, second, third] = looks.pictures;
  const door = ({ file, width, height, alt }, more = '') => `<img class="door" src="../../images/${game.id}/${file}" width="${width}" height="${height}"${more} alt="${esc(alt)}">`;
  const gate = (n, look) => `<section class="gate gate-${n}">${door(look.door, ' loading="lazy"')}</section>`;
  const intro = (look, more = '') => `<div class="intro">${look.tag ? `<p class="tag">${esc(look.tag)}</p>` : ''}<h2>${esc(look.title)}</h2><p>${esc(look.text)}</p>${more}</div>`;
  const list = features.map(({ title, text, picture }) => `<li>${picture ? image(picture) : ''}<h3>${esc(title)}</h3><p>${esc(text)}</p></li>`).join('');
  return `<section class="game gate gate-1"><div class="wrap"><div class="words">${prototype(game, t)}<h1>${esc(text.title)}</h1><p>${esc(text.text)}</p>
${actions(game, text, t, allGames(t))}</div></div>${door(first.door)}</section>
${part('look look-1 features', `<div class="about-game">${facts(text)}<p class="speaks">${speaks(text, t)}</p></div>${intro(first)}<ul>${list}</ul>${screens.length ? `<div class="phones">${screens.map(figure).join('')}</div>` : ''}`)}
${gate(2, second)}
${part('look look-2 gallery', `${intro(second)}${gallery.pictures.length ? `<h3>${esc(gallery.title)}</h3><p>${esc(gallery.text)}</p>${picturesOf(gallery.pictures)}` : ''}`)}
${gate(3, third)}
${part('look look-3 news', `<div class="beside">${intro(third, `<p>${esc(looks.text)}</p>`)}${figure({ ...third, title: undefined, caption: undefined })}</div>${news}`)}`;
}

const prototype = (game, t) => (game.prototype ? `<p class="badge-prototype">${esc(t.overview.prototype)}</p>` : '');
const facts = (text) => `<ul class="facts">${text.facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul>`;
const allGames = (t) => `<a class="more" href="../">${esc(t.page.all)}</a>`;
const actions = (game, text, t, more) => `<p class="actions"><a class="button" ${toGame(game)} aria-label="${esc(`${actionOf(game, t)}: ${text.title}`)}">${esc(actionOf(game, t))}</a>${more}</p>`;

// Heading, facts and button, on the home page (up: '../') and on top of the page of a game. On the home page, "band" in
// src/games.json can name another picture under images/, with its description in src/lang/.
function gameBand(game, t, { up = '../', heading = 'h2', more = '' } = {}) {
  const text = aboutGame(game, t);
  const own = heading === 'h2' && game.band;
  const [file, [width, height], alt] = own ? [`images/${own.image}`, own.size, t.games[game.id].band] : [text.image, text.size, text.alt];
  const image = `<img src="${up}${file}" width="${width}" height="${height}"${heading === 'h2' ? ' loading="lazy"' : ''} alt="${esc(alt)}">`;
  return `<section class="game" data-game="${game.id}"><div class="wrap">
<div class="picture">${heading === 'h1' ? zoom(`${up}${text.image}`, text.alt, image, t) : image}</div>
<div class="words">${prototype(game, t)}<${heading}>${esc(text.title)}</${heading}><p>${esc(text.text)}</p>
${facts(text)}
<p class="speaks">${speaks(text, t)}</p>${text.note ? `\n<p class="note">${esc(text.note)}</p>` : ''}
${actions(game, text, t, more)}</div>
</div></section>`;
}

const pageLink = (game, t) => `<a class="more" href="${game.id}/" aria-label="${esc(`${t.page.more}: ${t.games[game.id].title}`)}">${esc(t.page.more)}</a>`;

const date = (time, t) => `<time datetime="${esc(time)}">${esc(new Date(time).toLocaleDateString(t.code === 'en' ? 'en-GB' : t.code, { timeZone: 'Europe/Berlin', dateStyle: 'long' }))}</time>`;
const updated = (game, t) => esc(t.page.updated).replace('{date}', date(game.content.updated, t));
const speaks = (text, t) => `${esc(t.languagesLabel)}: ${text.languages.map((code) => esc(t.languageNames[code])).join(', ')}`;

// The page of a game. Everything but the frame comes from the game itself.
function gamePage(game, t) {
  const own = game.content[t.code];
  const image = ({ file, width, height }, alt = '') => `<img src="../../images/${game.id}/${file}" width="${width}" height="${height}" loading="lazy" alt="${esc(alt)}">`;
  // With a title, it stands on its own above the text. In large, src/viewer.js shows the caption.
  const captionOf = ({ caption, title, text, tag, emblem, facts }) =>
    title ? `<figcaption data-caption="${esc(caption)}">${tag ? `<span class="tag">${esc(tag)}</span>` : ''}<h3>${emblem ? image(emblem) : ''}${esc(title)}</h3><p>${esc(text)}</p>${facts ? `<ul>${facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul>` : ''}</figcaption>` : caption ? `<figcaption>${esc(caption)}</figcaption>` : '';
  const figure = (picture) => `<figure${picture.colour ? ` data-colour="${esc(picture.colour)}"` : ''}>${zoom(`../../images/${game.id}/${picture.file}`, picture.alt, image(picture, picture.alt === picture.caption ? '' : picture.alt), t)}${captionOf(picture)}</figure>`;
  const part = (name, content) => `<section class="${name}"><div class="wrap">${content}</div></section>`;
  const { table, tide, scene, features, screens, events, gallery, garden, looks, highlights, notice, titles = {} } = own;
  const level = titles.features ? 'h3' : 'h2';
  const picturesOf = (list, more) => `<div class="pictures${list.every(({ width, height }) => width > height * 1.3) ? ' wide' : ''}">${list.map(figure).join('')}${more ? `<p class="more-there">${esc(more)}</p>` : ''}</div>`;
  const pictures = (name, { title, text, more, pictures: list }) => part(name, `<h2>${esc(title)}</h2><p>${esc(text)}</p>${picturesOf(list, more)}`);
  const news = `${highlights.length ? `<h2>${esc(titles.news ?? t.page.highlights)}</h2><ul>${highlights.map(({ time, title, text }) => `<li>${date(time, t)}<h3>${esc(title)}</h3><p>${esc(text)}</p></li>`).join('')}</ul>` : ''}<p class="updated">${updated(game, t)}</p>
<p class="actions"><a class="button" href="../#games">${esc(t.page.all)}</a><a class="more" href="#top">${esc(t.controls.top)}</a></p>${notice ? `<p class="notice">${esc(notice)}</p>` : ''}`;
  const doors = hasDoors(own);
  // The same place at ebb and at flood, and below it cards that depend on the tide
  const turning = () => `<section class="turning"><div class="both">${image(tide.picture, tide.picture.alt)}<p class="tide-now">${esc(tide.ebb)}</p><p class="tide-now flood">${esc(tide.flood)}</p></div>
<div class="wrap"><div><h2>${esc(tide.title)}</h2><p>${esc(tide.text)}</p></div><div class="fan">${tide.cards.map((card) => zoom(`../../images/${game.id}/${card.file}`, card.alt, image(card, card.alt), t)).join('')}</div></div></section>`;
  const classes = () => (gallery.pictures.length ? pictures('gallery', gallery) : '');
  const parts = () => `${tide ? gameShore(game, t) : scene ? gameScene(game, t) : table ? gameTable(game, t) : gameBand(game, t, { up: '../../', heading: 'h1', more: allGames(t) })}
${tide ? classes() + turning() : ''}${part('features', `${table ? `<p class="seat">${esc(table.you)}</p>` : ''}${titles.features ? `<h2>${esc(titles.features)}</h2>` : ''}<ul>${features.map(({ title, text, picture, colour, tag, value }) => `<li${colour ? ` data-colour="${esc(colour)}"` : ''}>${picture ? image(picture) : ''}<${level}>${esc(title)}</${level}>${tag ? `<p class="tag">${esc(tag)}</p>` : ''}<p>${esc(text)}</p>${value ? `<p class="value">${esc(value)}</p>` : ''}</li>`).join('')}</ul>`)}
${screens.length ? part('screens', titles.screens ? `<h2>${esc(titles.screens)}</h2><div class="pictures">${screens.map(figure).join('')}</div>` : screens.map(figure).join('')) : ''}
${events ? pictures('gallery events', events) : ''}
${tide ? '' : classes()}
${garden ? part('garden', `<div class="card"><div><h2>${esc(garden.title)}</h2><p>${esc(garden.text)}</p><div class="plots">${garden.pictures.map((picture) => image(picture)).join('')}</div></div>${figure(garden.picture)}</div>`) : ''}
${looks ? part('looks', `<div class="card"><h2>${esc(looks.title)}</h2><p>${esc(looks.text)}</p><div class="pictures">${looks.pictures.map(figure).join('')}</div></div>`) : ''}
${part('news', `${tide ? image(scene).replace('<img ', '<img class="sunk" ') : ''}${news}`)}`;
  return {
    title: `${t.games[game.id].title} – ${t.siteName}`,
    description: own.text,
    image: `images/${game.id}/${own.picture.file}`,
    main: `<div class="detail${doors ? ' doors' : ''}" data-game="${game.id}"${game.id in t.stamps ? ` data-stamps="${esc(t.stamps[game.id].join('|'))}"` : ''}>${doors ? behindDoors(game, t, { part, figure, image, picturesOf, news }) : parts()}</div>${viewer(t)}<script type="module" src="../../effects.js"></script>`,
  };
}

// The picture of a tile. A whole screen of a game with much text is too small there, so "tile" in src/games.json names another
// picture under images/. src/style.css has the part to show, because the server allows no styles in the page. Without that
// picture, it is the main one.
function thumb(game, text, t) {
  const image = game.tile?.image.replace('{language}', t.code);
  const [folder, file] = image?.split('/') ?? [];
  const pictures = file && game.content ? [game.content[t.code].picture, ...game.content[t.code].screens, ...game.content[t.code].gallery.pictures, game.content[t.code].scene ?? [], ...(game.content[t.code].looks?.pictures ?? []).map(({ door }) => door ?? [])].flat() : [];
  if (!image || (file && !(folder === game.id && pictures.some((picture) => picture.file === file))))
    return `<img src="../${text.image}" width="${text.size[0]}" height="${text.size[1]}" loading="lazy" alt="">`;
  return `<div class="crop"><img src="../images/${image}" loading="lazy" alt=""></div>`;
}

// The name on a tile. "stolen" in src/games.json is a letter of which only the outline is left, the last one in the name.
function tileName(game, title) {
  const at = game.tile?.stolen ? title.lastIndexOf(game.tile.stolen) : -1;
  return at < 0 ? esc(title) : `${esc(title.slice(0, at))}<span class="stolen">${esc(title[at])}</span>${esc(title.slice(at + 1))}`;
}

// One tile per game, in the list it also shows the details. src/site.js reads from it what the cap and the fixed bar show.
function tile(game, t) {
  const text = aboutGame(game, t);
  const action = actionOf(game, t);
  const players = t.overview[game.players.length > 1 ? 'both' : game.players[0]];
  const hint = game.prototype ? t.overview.prototype : game.selfHosted && t.overview.selfHosted;
  return `<li class="tile" id="${game.id}" data-game="${game.id}" data-players="${game.players.join(' ')}" data-short="${esc(text.short)}" data-kind="${esc(text.facts[0])}" data-url="${esc(game.url)}" data-action-text="${esc(action)}" data-more="${moreOf(game)}">
<div class="thumb">${thumb(game, text, t)}</div>
<div class="about-tile"><h3><a ${game.content ? `href="${moreOf(game)}"` : toGame(game)}>${tileName(game, text.title)}</a></h3><p>${esc(text.facts[0])}</p><p class="players">${esc(players)}${hint ? ` <span${game.prototype ? ' class="badge-prototype"' : ''}>${esc(hint)}</span>` : ''}</p></div>
<div class="details"><p>${esc(text.text)}</p>${text.note ? `<p class="note">${esc(text.note)}</p>` : ''}
<ul>${[...text.facts.slice(2).map(esc), speaks(text, t), ...(game.content ? [updated(game, t)] : [])].map((info) => `<li><span>${info}</span></li>`).join('')}</ul></div>
${game.selfHosted ? '' : `<a class="start" ${toGame(game)} aria-label="${esc(`${action}: ${text.title}`)}" title="${esc(action)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4.5L15.5 10L7 15.5Z"/></svg></a>`}</li>`;
}

// All games, as tiles or as a list. The filter and the view need src/site.js, without scripts they stay hidden.
function overview(games, t) {
  const option = (value, label) => `<button type="button" data-filter="${value}" aria-pressed="${!value}">${esc(label)}</button>`;
  const view = (value, label, shape) => `<button type="button" data-view="${value}" aria-pressed="${!value}" aria-label="${esc(label)}" title="${esc(label)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${shape}"/></svg><span>${esc(label)}</span></button>`;
  return `<section class="overview" id="games"><div class="wrap"><div class="overview-head"><h2>${esc(t.page.all)}</h2>
<div class="filter switch" role="group" aria-label="${esc(t.overview.filter)}" hidden>${option('', t.overview.everything)}${option('alone', t.overview.alone)}${option('together', t.overview.together)}</div>
<p class="count" role="status" data-text="${esc(t.overview.count)}">${esc(t.overview.count.replace('{count}', games.length))}</p>
<div class="view switch" role="group" aria-label="${esc(t.overview.view)}" hidden>${view('', t.overview.tiles, 'M3 3H8.5V8.5H3ZM11.5 3H17V8.5H11.5ZM3 11.5H8.5V17H3ZM11.5 11.5H17V17H11.5Z')}${view('list', t.overview.list, 'M3 3.5H17V6.5H3ZM3 8.5H17V11.5H3ZM3 13.5H17V16.5H3Z')}</div></div>
<ul class="tiles">${games.map((game) => tile(game, t)).join('\n')}</ul></div></section>`;
}

function homePage(t, games) {
  const featured = games.filter((game) => game.featured);
  // So that a game is easy to find. The order in src/games.json is the one of the large bands.
  const sorted = games.toSorted((a, b) => t.games[a.id].title.localeCompare(t.games[b.id].title, t.code));
  return {
    title: t.siteName,
    hero: `<div class="wrap hero"><div class="hero-text"><h1>${esc(t.hero.title)}</h1><p>${esc(t.hero.text)}</p>${screen(games[0], t)}<p class="hint">${esc(t.hero.capHint)}</p></div>${mascot(t, games[0])}</div>`,
    main: `${dock(sorted, games[0], t)}${featured.map((game) => gameBand(game, t, { more: game.content ? pageLink(game, t) : '' })).join('\n')}
${overview(sorted, t)}
<div class="about" id="about"><div class="wrap"><h2>${esc(t.about.title)}</h2><ul>${t.about.items.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></li>`).join('')}</ul><p class="actions"><a class="button" href="https://github.com/enr-beck">${esc(t.about.source)}</a><a class="more" href="contact/">${esc(t.about.contact)}</a></p></div></div>${secret(t)}<script type="module" src="../site.js"></script>`,
  };
}

// Needs the service in contact/contact.mjs. The address for the messages is only on the server.
function contactPage(t) {
  const { title, intro, name, email, emailHint, message, send, privacy, trap, noscript, ...states } = t.contact;
  const field = (id, label, input, hint = '') => `<div class="field"><label for="contact-${id}">${esc(label)}</label>${hint && `<p id="contact-${id}-hint">${esc(hint)}</p>`}${input}</div>`;
  return {
    title: `${title} – ${t.siteName}`,
    main: `<div class="legal"><div class="wrap"><h1>${esc(title)}</h1><p>${esc(intro)}</p>
<form id="contact" class="contact"${Object.entries(states).map(([state, text]) => ` data-${state}="${esc(text)}"`).join('')}>
${field('message', message, `<textarea id="contact-message" name="message" rows="8" maxlength="${LIMITS.message}" required></textarea>`)}
${field('name', name, `<input id="contact-name" name="name" maxlength="${LIMITS.name}" autocomplete="name">`)}
${field('email', email, `<input id="contact-email" name="email" type="email" maxlength="${LIMITS.email}" autocomplete="email" aria-describedby="contact-email-hint">`, emailHint)}
<div class="trap" aria-hidden="true"><label for="contact-trap">${esc(trap)}</label><input id="contact-trap" name="trap" tabindex="-1" autocomplete="off"></div>
<p>${esc(privacy)} <a href="../privacy/">${esc(t.footer.privacy)}</a></p>
<button class="button" disabled>${esc(send)}</button>
</form>
<p id="contact-status" role="status" tabindex="-1"></p><noscript>${esc(noscript)}</noscript></div></div><script type="module" src="../../contact.js"></script>`,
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

// Shown where a link to the website is shared, drawn by share/share.mjs. The pages of the games have their own.
const shareImage = (t) => `images/share-${t.code}.png`;

function layout(t, page, { title, description = t.metaDescription, image = shareImage(t), hero = '', main }) {
  const up = page === 'home' ? '../' : '../../';
  const home = page === 'home' ? '' : '../';
  const path = PAGES[page] ?? `${page}/`;
  const languages = LANGUAGES.map((code) => `<a href="${up}${code}/${path}" lang="${code}" hreflang="${code}"${code === t.code ? ' aria-current="true"' : ''}>${code.toUpperCase()}</a>`).join('');
  return `<!doctype html>
<html lang="${t.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#ffc83d">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/${image}">${image === shareImage(t) ? `
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`${t.siteName}: ${t.hero.title}`)}">
<meta name="twitter:card" content="summary_large_image">` : ''}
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
<nav aria-label="${esc(t.footer.label)}"><a href="${home}contact/">${esc(t.contact.title)}</a><a href="${home}imprint/">${esc(t.footer.imprint)}</a><a href="${home}privacy/">${esc(t.footer.privacy)}</a></nav>
<small>${esc(t.footer.fonts)}</small></div></footer>
</body>
</html>
`;
}

// content: folder with what fetch.mjs got from the games
export async function pages(content = new URL('content/', root)) {
  const games = JSON.parse(await read('src/games.json'));
  for (const game of games) if (game.page) game.content = JSON.parse(await readFile(new URL(`${game.id}/page.json`, content), 'utf8'));
  const result = {};
  for (const code of LANGUAGES) {
    const t = JSON.parse(await read(`src/lang/${code}.json`));
    result[`${code}/index.html`] = layout(t, 'home', homePage(t, games));
    for (const game of games) if (game.content) result[`${code}/${game.id}/index.html`] = layout(t, game.id, gamePage(game, t));
    result[`${code}/contact/index.html`] = layout(t, 'contact', contactPage(t));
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
  for (const file of ['style.css', 'start.js', 'imprint.js', 'contact.js', 'site.js', 'viewer.js', 'effects.js', 'secret.js', 'secret.css']) await cp(new URL(`src/${file}`, root), new URL(file, dist));
  // With page.json, so that fetch.mjs can take it from the website if the game has a problem
  for (const { id, page } of JSON.parse(await read('src/games.json')))
    if (page) await cp(new URL(`content/${id}/`, root), new URL(`images/${id}/`, dist), { recursive: true });
  for (const [path, html] of Object.entries(await pages())) {
    await mkdir(new URL('./', new URL(path, dist)), { recursive: true });
    await writeFile(new URL(path, dist), html);
  }
  console.log('Built dist/');
}
