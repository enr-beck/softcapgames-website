import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { LANGUAGES, pages } from '../build.mjs';
import { checkPage, fetchGame } from '../fetch.mjs';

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

test('every page shows no missing text', () => {
  for (const [path, html] of Object.entries(built)) assert.doesNotMatch(html, /undefined|\[object/, path);
});

test('every game has a band, its link and its image', () => {
  for (const code of LANGUAGES) {
    const html = built[`${code}/index.html`];
    for (const game of games) {
      assert.ok(html.includes(`id="${game.id}"`) && html.includes(`href="${game.url}"`), game.id);
      assert.ok(html.includes(`<li><a href="#${game.id}">`), game.id);
      if (game.page) assert.ok(html.includes(`src="../images/${game.id}/main-${code}.webp"`) && html.includes(`href="${game.id}/"`), game.id);
      else assert.ok(existsSync(file(`public/images/${game.id}${game.localImage ? `-${code}` : ''}.webp`)), game.id);
    }
  }
});

test('every link to a game opens a new tab', () => {
  for (const [path, html] of Object.entries(built))
    for (const [link] of html.matchAll(/<a [^>]*>/g))
      if (games.some(({ url }) => link.includes(`href="${url}"`))) assert.match(link, / target="_blank"/, `${path}: ${link}`);
});

test('Forge Table leads to its project instead of promising to be playable right away', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    const band = built[`${code}/index.html`].split('id="forge-table"')[1].split('</section>')[0];
    assert.ok(band.includes(`>${t.project}</a>`) && !band.includes(t.play), code);
    assert.ok(band.includes(t.games['forge-table'].note), code);
  }
});

test('prototypes come last and are marked on the home page and on their own page', () => {
  const first = games.findIndex((game) => game.prototype);
  assert.ok(first > 0 && games.slice(first).every((game) => game.prototype));
  for (const code of LANGUAGES) {
    const { badge, title } = json(`src/lang/${code}.json`).prototypes;
    const html = built[`${code}/index.html`];
    assert.ok(html.indexOf(title) > html.indexOf(`id="${games[first - 1].id}"`) && html.indexOf(title) < html.indexOf(`id="${games[first].id}"`), code);
    for (const game of games) {
      const band = html.split(`id="${game.id}"`)[1].split('</section>')[0];
      assert.equal(band.includes(`>${badge}</p>`), Boolean(game.prototype), game.id);
      if (game.page) assert.equal(built[`${code}/${game.id}/index.html`].includes(`>${badge}</p>`), Boolean(game.prototype), game.id);
    }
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
  const sources = new Set(['style.css', 'start.js', 'imprint.js', 'site.js']);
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
    (page) => delete page.de.highlights,
  ]) {
    const page = sample();
    spoil(page);
    assert.throws(() => checkPage(page), /page\.json/, String(spoil));
  }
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

test('the privacy notice covers the room server of Ministry of Everything', () => {
  for (const [code, title] of [['de', 'Verbundene Geräte in Amt für Alles'], ['en', 'Connected devices in Ministry of Everything']])
    assert.ok(built[`${code}/privacy/index.html`].includes(`<h2>${title}</h2>`), code);
});
