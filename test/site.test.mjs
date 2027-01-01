import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { LANGUAGES, pages } from '../build.mjs';
import { checkPage, fetchAll, fetchGame, fetchOrKeep, picturesOf, summary } from '../fetch.mjs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(file(path), 'utf8'));
const shape = (value) =>
  Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])])) : typeof value;
const games = json('src/games.json');

// The tests do not need the games. They all say the same here, with something that must not become HTML.
const work = mkdtempSync(join(tmpdir(), 'website-content-'));
after(() => rmSync(work, { recursive: true, force: true }));
const content = pathToFileURL(`${work}/`);
const picture = (file) => ({ file, width: 30, height: 20, alt: `Picture ${file}` });
const about = (code) => ({
  text: `About <b>${code}</b>`,
  facts: ['Puzzle'],
  features: [{ title: 'Feature', text: 'Text' }],
  picture: picture(`main-${code}.webp`),
  screens: [{ ...picture('screen.webp'), caption: 'Screen' }],
  gallery: { title: 'Styles', text: 'Many', pictures: [{ ...picture('style.webp'), caption: 'Style' }] },
  highlights: [{ time: '2026-12-28T23:30Z', title: `Highlight ${code}`, text: 'New' }],
});
const sample = () => ({ format: 1, updated: '2026-12-28T23:30Z', languages: ['de', 'en'], de: about('de'), en: about('en') });
const withPage = games.filter((game) => game.page);
for (const { id } of withPage) {
  mkdirSync(join(work, id));
  writeFileSync(join(work, id, 'page.json'), JSON.stringify(sample()));
}
const built = await pages(content);

test('all languages have the same texts', () => {
  for (const code of LANGUAGES) assert.deepEqual(shape(json(`src/lang/${code}.json`)), shape(json('src/lang/de.json')), code);
});

// The Content-Security-Policy in deploy/setup.sh blocks them, so they would only be missing on the server
test('no page has styles or scripts of its own', () => {
  for (const [path, html] of Object.entries(built)) assert.doesNotMatch(html, /<[^>]+ style=|<style|<script(?![^>]* src=)|<[^>]+ on\w+=/, path);
});

test('every picture of a tile has the part to show', () => {
  const css = readFileSync(file('src/style.css'), 'utf8');
  for (const { id, tile } of games) if (tile) assert.ok(css.includes(`:is(#${id}, .preview[data-game="${id}"]) .crop {`), id);
});

test('every font is there, with its license, and named at the bottom of the page', () => {
  const css = readFileSync(file('src/style.css'), 'utf8');
  const fonts = [...css.matchAll(/@font-face \{ font-family: '?([^;']+)'?; src: url\(fonts\/([\w-]+)\.woff2\)/g)];
  assert.ok(fonts.length);
  for (const [, name, font] of fonts) {
    for (const path of [`public/fonts/${font}.woff2`, `public/fonts/${font}-license.txt`]) assert.ok(existsSync(file(path)), path);
    for (const code of ['de', 'en']) assert.ok(JSON.parse(readFileSync(file(`src/lang/${code}.json`), 'utf8')).footer.fonts.includes(name), `${code}: ${name}`);
  }
});

test('every page shows no missing text', () => {
  for (const [path, html] of Object.entries(built)) assert.doesNotMatch(html, /undefined|\[object/, path);
});

const tileOf = (html, id) => html.split(`<li class="tile" id="${id}"`)[1].split('\n<li class="tile"')[0].split('</section>')[0];

test('every game has a tile, its link and its image, featured ones a band as well', () => {
  for (const code of LANGUAGES) {
    const html = built[`${code}/index.html`];
    for (const game of games) {
      const tile = tileOf(html, game.id);
      assert.ok(tile.includes(`data-url="${game.url}"`), game.id);
      assert.ok(html.includes(`<li><a href="#${game.id}">`), game.id);
      assert.equal(html.includes(`<section class="game" data-game="${game.id}">`), Boolean(game.featured), game.id);
      if (game.page) assert.ok(tile.includes(`href="${game.id}/"`), game.id);
      else assert.ok(existsSync(file(`public/images/${game.id}${game.localImage ? `-${code}` : ''}.webp`)), game.id);
    }
  }
});

test('all games are in alphabetical order, in the tiles and in the fixed bar', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    const html = built[`${code}/index.html`];
    const sorted = games.map(({ id }) => id).sort((a, b) => t.games[a].title.localeCompare(t.games[b].title, code));
    for (const pattern of [/<li class="tile" id="([^"]+)"/g, /<li><a href="#([^"]+)">/g]) assert.deepEqual([...html.matchAll(pattern)].map(([, id]) => id), sorted, code);
  }
});

test('a tile shows its own picture, or the main one if the game does not have it', async () => {
  // Any game whose tile is a picture from the game itself
  const { id, tile } = withPage.find((game) => game.tile?.image.startsWith(`${game.id}/`));
  const wanted = tile.image.replace('{language}', 'de');
  assert.ok(tileOf(built['de/index.html'], 'forge-table').includes('src="../images/forge-table-tile.webp"'));
  assert.ok(tileOf(built['de/index.html'], id).includes(`src="../images/${id}/main-de.webp"`));
  const own = sample();
  own.de.gallery.pictures[0].file = wanted.split('/')[1];
  const path = join(work, id, 'page.json');
  writeFileSync(path, JSON.stringify(own));
  const again = await pages(content);
  writeFileSync(path, JSON.stringify(sample()));
  assert.ok(tileOf(again['de/index.html'], id).includes(`class="crop"><img src="../images/${wanted}"`));
});

test('a band shows its own picture, the page of the game keeps the one from the game', () => {
  for (const game of games.filter(({ band }) => band)) {
    const { image, size } = game.band;
    assert.ok(existsSync(file(`public/images/${image}`)), image);
    for (const code of LANGUAGES) {
      const band = built[`${code}/index.html`].split(`<section class="game" data-game="${game.id}">`)[1].split('</section>')[0];
      const { band: alt } = json(`src/lang/${code}.json`).games[game.id];
      assert.ok(alt && band.includes(`<img src="../images/${image}" width="${size[0]}" height="${size[1]}" loading="lazy" alt="${alt}">`), code);
      assert.ok(!built[`${code}/${game.id}/index.html`].includes(image));
    }
  }
});

test('the cap shows the same picture as the tile of its first game', () => {
  const pictureIn = (html) => html.match(/<div class="thumb">.*?<img src="([^"]+)"/s)[1];
  for (const code of LANGUAGES) {
    const html = built[`${code}/index.html`];
    const first = games.find((game) => game.featured).id;
    const screen = html.split('<div class="screen">')[1].split('</p></div>')[0];
    assert.ok(screen.includes(`<div class="preview" data-game="${first}">`));
    assert.equal(pictureIn(screen), pictureIn(tileOf(html, first)));
  }
});

test('the tile of Who Took the E? misses the E in its name', async () => {
  const path = join(work, 'who-took-the-e/page.json');
  const own = sample();
  for (const code of LANGUAGES) own[code].title = { de: 'Wer hat das E?', en: 'Who Took the E?' }[code];
  writeFileSync(path, JSON.stringify(own));
  const again = await pages(content);
  writeFileSync(path, JSON.stringify(sample()));
  assert.match(tileOf(again['de/index.html'], 'who-took-the-e'), />Wer hat das <span class="stolen">E<\/span>\?<\/a>/);
  assert.match(tileOf(again['en/index.html'], 'who-took-the-e'), />Who Took the <span class="stolen">E<\/span>\?<\/a>/);
  assert.ok(existsSync(file('public/images/who-took-the-e-tile.svg')));
});

test('the list says more about every game', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    for (const game of withPage) {
      const details = tileOf(built[`${code}/index.html`], game.id).split('class="details"')[1] ?? '';
      assert.ok(details.includes(`About &lt;b&gt;${code}&lt;/b&gt;`), game.id);
    }
    for (const label of [t.overview.tiles, t.overview.list]) assert.ok(built[`${code}/index.html`].includes(`aria-label="${label}"`), label);
  }
});

test('featured games come first and every game says for whom it is', () => {
  const count = games.filter((game) => game.featured).length;
  assert.ok(count > 0 && games.slice(0, count).every((game) => game.featured));
  for (const { id, players } of games) assert.ok(players?.length > 0 && players.every((one) => ['alone', 'together'].includes(one)), id);
  for (const [, value] of built['de/index.html'].matchAll(/data-filter="(\w+)"/g)) assert.ok(games.some(({ players }) => players.includes(value)), value);
});

test('every link to a game opens a new tab', () => {
  for (const [path, html] of Object.entries(built))
    for (const [link] of html.matchAll(/<a [^>]*>/g))
      if (games.some(({ url }) => link.includes(`href="${url}"`))) assert.match(link, / target="_blank"/, `${path}: ${link}`);
});

test('Forge Table leads to its project instead of promising to be playable right away', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    const tile = tileOf(built[`${code}/index.html`], 'forge-table');
    assert.ok(tile.includes(`data-action-text="${t.project}"`) && !tile.includes(t.play), code);
    const page = built[`${code}/forge-table/index.html`];
    assert.ok(page.includes(`>${t.project}</a>`) && !page.includes(t.play) && page.includes(t.games['forge-table'].note), code);
  }
});

test('prototypes come last and are marked on their tile and on their own page', () => {
  const first = games.findIndex((game) => game.prototype);
  assert.ok(first > 0 && games.slice(first).every((game) => game.prototype));
  for (const code of LANGUAGES) {
    const { prototype } = json(`src/lang/${code}.json`).overview;
    for (const game of games) {
      assert.equal(tileOf(built[`${code}/index.html`], game.id).includes(`>${prototype}</span>`), Boolean(game.prototype), game.id);
      if (game.page) assert.equal(built[`${code}/${game.id}/index.html`].includes(`>${prototype}</p>`), Boolean(game.prototype), game.id);
    }
  }
});

test('shared links show the picture of the website, or the one of the game on its page', () => {
  for (const code of LANGUAGES) {
    const png = readFileSync(file(`public/images/share-${code}.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const imageOf = (path) => built[`${code}/${path}index.html`].match(/property="og:image" content="([^"]+)"/)[1];
    for (const path of ['', 'imprint/', 'privacy/']) assert.equal(imageOf(path), `https://www.softcapgames.com/images/share-${code}.png`);
    for (const { id } of withPage) assert.equal(imageOf(`${id}/`), `https://www.softcapgames.com/images/${id}/main-${code}.webp`);
  }
});

test('every control has a name and a function', () => {
  const script = readFileSync(file('src/site.js'), 'utf8');
  for (const code of LANGUAGES)
    for (const [, action] of built[`${code}/index.html`].matchAll(/data-action="(\w+)"/g)) assert.match(script, new RegExp(`^  ${action}[:(]`, 'm'), action);
});

test('the cap has every button of the code', () => {
  const code = readFileSync(file('src/site.js'), 'utf8').match(/CODE = '([^']+)'/)[1].split(' ');
  assert.equal(code.length, 10);
  for (const name of code) assert.ok(built['de/index.html'].includes(`data-press="${name}"`), name);
});

test('internal links lead to existing pages and files', () => {
  const sources = new Set(['style.css', 'start.js', 'imprint.js', 'site.js', 'viewer.js', 'effects.js']);
  for (const [path, html] of Object.entries(built))
    for (const [, link] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
      const target = new URL(link, `http://x/${path}`).pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
      assert.ok(target in built || sources.has(target) || withPage.some(({ id }) => target.startsWith(`images/${id}/`)) || existsSync(file(`public/${target}`)), `${path}: ${link}`);
    }
});

test('games on our own domain use the address of their name and are covered by the privacy notice', () => {
  const own = games.filter((game) => new URL(game.url).host.endsWith('.softcapgames.com'));
  assert.ok(own.length > 0);
  for (const game of own) {
    assert.equal(game.url, `https://${game.id}.softcapgames.com/`);
    for (const code of LANGUAGES) assert.ok(built[`${code}/privacy/index.html`].includes(new URL(game.url).host), `${code}: ${game.id}`);
  }
});

test('the page of a game shows what the game says, without its HTML', () => {
  assert.ok(withPage.length > 0);
  for (const { id, url } of withPage)
    for (const code of LANGUAGES) {
      const html = built[`${code}/${id}/index.html`];
      for (const text of [`About &lt;b&gt;${code}&lt;/b&gt;`, 'Feature', 'screen.webp', 'style.webp', `Highlight ${code}`, `href="${url}"`, `${code}/${id}/">`]) assert.ok(html.includes(text), text);
      // The day in Germany, not the one in UTC
      assert.ok(html.includes(code === 'de' ? '29. Dezember 2026' : '29 December 2026'));
    }
});

test('the page of a game ends with the ways to all games and back to its top', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    assert.ok(built[`${code}/index.html`].includes(' id="games"'), code);
    for (const { id } of withPage) {
      const end = built[`${code}/${id}/index.html`].split('class="updated"')[1];
      assert.ok(end.includes(`href="../#games">${t.page.all}</a>`) && end.includes(`href="#top">${t.controls.top}</a>`), `${code}/${id}`);
    }
  }
});

test('every picture on the page of a game opens in large, also without scripts', () => {
  for (const { id } of withPage)
    for (const code of LANGUAGES) {
      const html = built[`${code}/${id}/index.html`];
      const { open } = json(`src/lang/${code}.json`).viewer;
      for (const name of [`main-${code}`, 'screen', 'style'])
        assert.ok(html.includes(`<a class="zoom" href="../../images/${id}/${name}.webp" aria-label="${open}: Picture ${name}.webp"><img src="../../images/${id}/${name}.webp"`), `${code}/${id}: ${name}`);
      assert.ok(html.includes('<dialog class="viewer"') && html.includes('src="../../viewer.js"'), `${code}/${id}`);
    }
});

test('every page of a game has its effect, and the ministry the words for its stamps', () => {
  const script = readFileSync(file('src/effects.js'), 'utf8');
  for (const { id } of withPage) {
    assert.match(script, new RegExp(`^  '${id}'\\(\\) \\{$`, 'm'), id);
    for (const code of LANGUAGES) {
      const html = built[`${code}/${id}/index.html`];
      assert.ok(html.includes('src="../../effects.js"'), `${code}/${id}`);
      const stamps = json(`src/lang/${code}.json`).stamps[id];
      assert.equal(html.includes(`data-stamps="${stamps?.join('|')}"`), Boolean(stamps), `${code}/${id}`);
    }
  }
  assert.ok(built['de/ministry-of-everything/index.html'].includes('data-stamps="Genehmigt|'));
});

test('only a game that says what can happen in it has a part about that', async () => {
  const { id } = withPage[0];
  const folder = join(mkdtempSync(join(work, 'events-')), 'content');
  for (const game of withPage) {
    const page = sample();
    if (game.id === id) page.de.events = { title: 'Out of <order>', text: 'Oh no', pictures: [{ ...picture('fire.webp'), caption: 'Fire' }] };
    mkdirSync(join(folder, game.id), { recursive: true });
    writeFileSync(join(folder, game.id, 'page.json'), JSON.stringify(page));
  }
  const html = await pages(pathToFileURL(`${folder}/`));
  for (const text of ['<section class="gallery events">', 'Out of &lt;order&gt;', 'Oh no', `images/${id}/fire.webp`, '<figcaption>Fire</figcaption>']) assert.ok(html[`de/${id}/index.html`].includes(text), text);
  assert.ok(!html[`en/${id}/index.html`].includes('gallery events'));
});

// A page with everything that a game may add
const rich = () => {
  const page = sample();
  for (const code of LANGUAGES) {
    const t = page[code];
    Object.assign(t, {
      scene: picture('scene.webp'),
      titles: { features: 'All <features>', screens: 'A round' },
      garden: { title: 'Garden', text: 'Yours', picture: picture('designer.webp'), pictures: [picture('plot.webp')] },
      looks: { title: 'Looks', text: 'Two', pictures: [{ ...picture('look.webp'), caption: 'Night: dark', title: 'Night', text: 'dark' }] },
    });
    Object.assign(t.features[0], { picture: picture('plot.webp'), colour: 'red' });
    Object.assign(t.gallery.pictures[0], { title: 'Mole', text: 'Digs', tag: 'always <there>', emblem: picture('paw.webp'), colour: 'brown', facts: ['+15 % <soil>'] });
  }
  return page;
};

test('a game may bring a table, with its features as cards and a notice', async () => {
  const withTable = () => {
    const page = sample();
    for (const code of LANGUAGES)
      Object.assign(page[code], {
        table: { opponent: 'Friends <3', you: 'You', prompt: 'Your move', turn: 'Turn 1' },
        titles: { news: 'Log' },
        features: [{ title: 'Feature', text: 'Text', tag: 'Rule', value: '1 <link>' }],
        gallery: { ...page[code].gallery, more: 'Or random' },
        notice: 'Not official',
      });
    return page;
  };
  const path = join(work, 'forge-table/page.json');
  writeFileSync(path, JSON.stringify(checkPage(withTable())));
  const html = await pages(content);
  writeFileSync(path, JSON.stringify(sample()));
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    const page = html[`${code}/forge-table/index.html`];
    for (const text of ['<p class="seat">Friends &lt;3</p>', '<p class="seat">You</p>', '<p>Your move</p>', '<span>Turn 1</span>', '<p class="tag">Rule</p>', '<p class="value">1 &lt;link&gt;</p>', '<p class="more-there">Or random</p>', '<h2>Log</h2>', '<p class="notice">Not official</p>', `>${t.project}</a>`]) assert.ok(page.includes(text), `${code}: ${text}`);
    assert.doesNotMatch(page, / style=|undefined/, code);
    assert.equal(page.match(/<h1>/g).length, 1, code);
  }
  for (const spoil of [(t) => delete t.table.prompt, (t) => (t.notice = ' '), (t) => (t.gallery.more = ''), (t) => (t.features[0].tag = ''), (t) => (t.features[0].value = 5)]) {
    const page = withTable();
    spoil(page.de);
    assert.throws(() => checkPage(page), /^Error: page.json: de\./);
  }
});

test('a game may bring a subtitle and its tides', async () => {
  const id = 'ebb-and-toll';
  const withTide = () => {
    const page = sample();
    for (const code of LANGUAGES)
      Object.assign(page[code], {
        subtitle: 'The <bells>',
        scene: picture('scene.webp'),
        tide: { ebb: 'Ebb <2>', flood: 'Flood', title: 'The tide', text: 'It turns', party: picture('party.webp'), picture: picture('tide.webp'), cards: [picture('card.webp')] },
      });
    return page;
  };
  assert.deepEqual(['party.webp', 'tide.webp', 'card.webp'].filter((file) => !picturesOf(withTide()).some((one) => one.file === file)), []);
  const path = join(work, id, 'page.json');
  writeFileSync(path, JSON.stringify(checkPage(withTide())));
  const html = await pages(content);
  writeFileSync(path, JSON.stringify(sample()));
  for (const code of LANGUAGES) {
    const page = html[`${code}/${id}/index.html`];
    for (const text of ['<small>The &lt;bells&gt;</small>', '<p class="tide-now">Ebb &lt;2&gt;</p>', '<p class="tide-now flood">Flood</p>', '<h2>The tide</h2>', '<p>It turns</p>', `images/${id}/party.webp`, `images/${id}/tide.webp`, `<a class="zoom" href="../../images/${id}/card.webp"`]) assert.ok(page.includes(text), `${code}: ${text}`);
    assert.doesNotMatch(page, / style=|undefined/, code);
    assert.equal(page.match(/<h1>/g).length, 1, code);
  }
  for (const spoil of [(t) => (t.subtitle = ' '), (t) => delete t.scene, (t) => delete t.tide.flood, (t) => (t.tide.party.file = 'party.png'), (t) => (t.tide.cards = [])]) {
    const page = withTide();
    spoil(page.de);
    assert.throws(() => checkPage(page), /^Error: page.json: de\./);
  }
});

test('a game may bring a scene, titles, pictures for its features, a garden and looks', async () => {
  const id = 'blame-the-hedgehog';
  const folder = join(mkdtempSync(join(work, 'rich-')), 'content');
  for (const game of withPage) {
    mkdirSync(join(folder, game.id), { recursive: true });
    writeFileSync(join(folder, game.id, 'page.json'), JSON.stringify(checkPage(game.id === id ? rich() : sample())));
  }
  const html = await pages(pathToFileURL(`${folder}/`));
  for (const code of LANGUAGES) {
    const page = html[`${code}/${id}/index.html`];
    for (const text of ['class="game scene"', `images/${id}/scene.webp`, '<h2>All &lt;features&gt;</h2>', '<li data-colour="red"><img', '<h3>Feature</h3>', '<h2>A round</h2>', '<section class="garden">', `images/${id}/designer.webp`, '<section class="looks">', '<figcaption data-caption="Night: dark"><h3>Night</h3><p>dark</p>', '<span class="tag">always &lt;there&gt;</span><h3><img', `Picture designer.webp`]) assert.ok(page.includes(text), `${code}: ${text}`);
    assert.equal(page.match(/<h1>/g).length, 1);
    const mole = page.split('<section class="gallery">')[1].split('</figure>')[0];
    for (const text of ['<figure data-colour="brown">', `<h3><img src="../../images/${id}/paw.webp"`, '<ul><li>+15 % &lt;soil&gt;</li></ul>']) assert.ok(mole.includes(text), text);
    assert.ok(!html[`${code}/${withPage[0].id}/index.html`].includes('scene'), code);
    // Its tile may show the scene
    assert.match(tileOf(html[`${code}/index.html`], 'blame-the-hedgehog'), /class="crop"><img src="..\/images\/blame-the-hedgehog\/scene.webp"/);
  }
  for (const spoil of [
    (t) => delete t.scene.alt,
    (t) => (t.titles.screens = ' '),
    (t) => (t.features[0].picture.file = 'plot.png'),
    (t) => (t.features[0].colour = '"red"'),
    (t) => (t.garden.pictures = []),
    (t) => delete t.garden.text,
    (t) => delete t.garden.picture,
    (t) => delete t.looks.title,
    (t) => (t.gallery.pictures[0].emblem.file = 'paw.png'),
    (t) => (t.gallery.pictures[0].colour = '"brown"'),
    (t) => (t.gallery.pictures[0].facts = []),
    (t) => (t.gallery.pictures[0].facts = [' ']),
    (t) => delete t.looks.pictures[0].text,
  ]) {
    const page = rich();
    spoil(page.en);
    assert.throws(() => checkPage(page), /page\.json/, String(spoil));
  }
  assert.deepEqual([...new Set(picturesOf(rich()).map(({ file }) => file))].sort(), ['designer.webp', 'look.webp', 'main-de.webp', 'main-en.webp', 'paw.webp', 'plot.webp', 'scene.webp', 'screen.webp', 'style.webp']);
});

test('a game with a door into each of its three looks leads through them', async () => {
  const { id } = withPage.at(-1);
  const folder = join(mkdtempSync(join(work, 'doors-')), 'content');
  const doors = (count) => {
    const page = sample();
    for (const code of LANGUAGES)
      page[code].looks = {
        title: 'Looks',
        text: 'Choose <one>',
        pictures: [1, 2, 3].map((n) => ({ ...picture(`look-${n}.webp`), caption: `Look ${n}`, title: `Look <${n}>`, text: 'Text', tag: `${n} of 3`, ...(n <= count && { door: picture(`door-${n}.webp`) }) })),
      };
    return checkPage(page);
  };
  const build = async (page) => {
    for (const game of withPage) {
      mkdirSync(join(folder, game.id), { recursive: true });
      writeFileSync(join(folder, game.id, 'page.json'), JSON.stringify(game.id === id ? page : sample()));
    }
    return pages(pathToFileURL(`${folder}/`));
  };
  const html = await build(doors(3));
  for (const code of LANGUAGES) {
    const page = html[`${code}/${id}/index.html`];
    const order = ['<h1>', 'door-1.webp', 'Look &lt;1&gt;', 'Feature', 'screen.webp', 'door-2.webp', 'Look &lt;2&gt;', 'style.webp', 'door-3.webp', 'Look &lt;3&gt;', 'Choose &lt;one&gt;', 'look-3.webp', `Highlight ${code}`].map((text) => page.indexOf(text));
    assert.ok(!order.includes(-1));
    assert.deepEqual(order, order.toSorted((a, b) => a - b));
    assert.equal(page.match(/<h1>/g).length, 1);
    assert.doesNotMatch(page, /undefined/);
  }
  // Its tile may show a door
  const own = doors(3);
  own.de.looks.pictures[0].door.file = 'door-light-de.webp';
  writeFileSync(join(folder, 'i-was-here-before-me/page.json'), JSON.stringify(own));
  assert.match(tileOf((await pages(pathToFileURL(`${folder}/`)))['de/index.html'], 'i-was-here-before-me'), /class="crop"><img src="..\/images\/i-was-here-before-me\/door-light-de.webp"/);
  // Without one of the doors, it is the usual page
  assert.ok(!(await build(doors(2)))[`de/${id}/index.html`].includes('class="detail doors"'));
  assert.ok(picturesOf(doors(3)).some(({ file }) => file === 'door-2.webp'));
  const broken = doors(3);
  broken.en.looks.pictures[1].door.file = 'door.png';
  assert.throws(() => checkPage(broken), /page\.json/);
});

test('an incomplete page of a game is noticed', () => {
  checkPage(sample());
  const none = sample();
  Object.assign(none.de, { screens: [], highlights: [], gallery: { pictures: [] } });
  checkPage(none);
  for (const spoil of [
    (page) => (page.format = 2),
    (page) => (page.updated = 'yesterday'),
    (page) => delete page.en,
    (page) => (page.de.text = ' '),
    (page) => (page.de.facts = []),
    (page) => (page.en.picture.file = '../../index.html'),
    (page) => (page.en.picture.width = '30'),
    (page) => delete page.de.features[0].text,
    (page) => delete page.de.gallery.title,
    (page) => (page.de.events = { title: 'Events', text: 'Many', pictures: [] }),
    (page) => (page.de.events = { title: 'Events', pictures: [{ ...picture('event.webp'), caption: 'Event' }] }),
    (page) => (page.de.events = { title: 'Events', text: 'Many', pictures: [picture('event.webp')] }),
    (page) => delete page.de.highlights,
  ]) {
    const page = sample();
    spoil(page);
    assert.throws(() => checkPage(page), /page\.json/, String(spoil));
  }
});

test('fetching loads a few games at the same time, keeps their order and goes on if one fails', async () => {
  const games = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, url: `https://${id}.example/` }));
  let running = 0;
  let most = 0;
  const results = await fetchAll(games, async ({ id }) => {
    most = Math.max(most, ++running);
    // The first one takes longest
    await new Promise((resolve) => setTimeout(resolve, id === 'a' ? 50 : 5));
    running--;
    if (id === 'b') throw new Error('broken');
    return { pictures: 1, updated: id };
  }, 2);
  assert.equal(most, 2);
  assert.deepEqual(results.map(({ id }) => id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(results[1].error.message, 'broken');
  assert.deepEqual(results[4], { id: 'e', url: 'https://e.example/', pictures: 1, updated: 'e' });
});

test('fetching takes all pictures and changes nothing if one is missing', async () => {
  const files = { 'page.json': JSON.stringify(sample()) };
  for (const name of ['main-de', 'main-en', 'screen', 'style']) files[`${name}.webp`] = 'RIFF1234WEBP';
  const server = createServer((request, response) => {
    const data = files[request.url.replace('/website/', '')];
    response.writeHead(data ? 200 : 404).end(data);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  try {
    await fetchGame('game', url, content);
    assert.ok(existsSync(join(work, 'game/style.webp')));
    files['style.webp'] = '<!doctype html>';
    await assert.rejects(fetchGame('game', url, content), /not a WebP/);
    delete files['style.webp'];
    await assert.rejects(fetchGame('game', url, content), /HTTP 404/);
    assert.equal(readFileSync(join(work, 'game/style.webp'), 'latin1'), 'RIFF1234WEBP');
  } finally {
    server.close();
  }
});

test('a game with a problem keeps what the website shows of it', async () => {
  const text = (words) => JSON.stringify({ ...sample(), de: { ...about('de'), text: words } });
  const files = { '/website/page.json': text('New'), '/images/keep/page.json': text('Old') };
  for (const name of ['main-de', 'main-en', 'screen', 'style']) files[`/website/${name}.webp`] = files[`/images/keep/${name}.webp`] = 'RIFF1234WEBP';
  const server = createServer((request, response) => {
    const data = files[request.url];
    response.writeHead(data ? 200 : 404).end(data);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const site = `http://127.0.0.1:${server.address().port}`;
  const shown = () => JSON.parse(readFileSync(join(work, 'keep/page.json'), 'utf8')).de.text;
  const get = () => fetchOrKeep('keep', `${site}/`, content, site);
  try {
    assert.equal((await get()).error, undefined);
    assert.equal(shown(), 'New');
    for (const broken of ['{', text(' ')]) {
      files['/website/page.json'] = broken;
      const result = await get();
      assert.ok(result.error && result.updated && result.pictures === 4);
      assert.equal(shown(), 'Old');
    }
    // A new game has nothing on the website yet
    delete files['/images/keep/page.json'];
    await assert.rejects(get(), /de\.text is missing \(nothing to keep: .*HTTP 404\)/);
  } finally {
    server.close();
  }
});

test('the summary on GitHub names the games that failed, and why', () => {
  const url = 'https://game.example/';
  const good = { id: 'good', url, pictures: 3, updated: '2026-12-31T16:24Z' };
  assert.match(summary([good]), /All 1 games are fine[^]*\| ✅ \| \[good\]\(https:\/\/game\.example\/\) \| \[DE\]\(https:\/\/www\.softcapgames\.com\/de\/good\/\) · \[EN\]\(https:\/\/www\.softcapgames\.com\/en\/good\/\) \| 3 \| 2026-12-31 16:24 UTC \|  \|\n$/);
  assert.match(summary([{ ...good, updated: '2026-12-29T12:00:05.123Z' }]), /2026-12-29 12:00 UTC/);
  const bad = summary([good, { id: 'bad', url, error: new Error('a | <b>\nc') }]);
  assert.match(bad, /1 of 2 games failed, so nothing is published/);
  assert.match(bad, /\| ❌ \| \[bad\]\(.*\) \| \[DE\]\(.*\) \|  \|  \| a &#124; &lt;b> c \|\n$/);
  const kept = summary([good, { ...good, id: 'kept', error: new Error('HTTP 404') }]);
  assert.match(kept, /1 of 2 games failed\. The website keeps/);
  assert.match(kept, /\| ⚠️ \| \[kept\]\(.*\) \| .* \| 3 \| 2026-12-31 16:24 UTC \| HTTP 404 \|\n$/);
});

test('the privacy notice covers the room server of Ministry of Everything', () => {
  for (const [code, title] of [['de', 'Verbundene Geräte in Amt für Alles'], ['en', 'Connected devices in Ministry of Everything']])
    assert.ok(built[`${code}/privacy/index.html`].includes(`<h2>${title}</h2>`), code);
});

test('all pictures in the styles exist', () => {
  const css = readFileSync(file('src/style.css'), 'utf8');
  const pictures = [...css.matchAll(/url\((images\/[^)]+)\)/g)];
  assert.ok(pictures.length);
  for (const [, path] of pictures) assert.ok(existsSync(file(`public/${path}`)), path);
});
