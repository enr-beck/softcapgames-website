import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LANGUAGES, pages } from '../build.mjs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(file(path), 'utf8'));
const shape = (value) =>
  Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])])) : typeof value;
const games = json('src/games.json');
const built = await pages();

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
      assert.ok(existsSync(file(`public/images/${game.id}${game.localImage ? `-${code}` : ''}.webp`)), game.id);
    }
  }
});

test('Forge Table leads to its project instead of promising to be playable right away', () => {
  for (const code of LANGUAGES) {
    const t = json(`src/lang/${code}.json`);
    const band = built[`${code}/index.html`].split('id="forge-table"')[1].split('</section>')[0];
    assert.ok(band.includes(`>${t.project}</a>`) && !band.includes(t.play), code);
    assert.ok(band.includes(t.games['forge-table'].note), code);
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
      assert.ok(target in built || sources.has(target) || existsSync(file(`public/${target}`)), `${path}: ${link}`);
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

test('the privacy notice covers the room server of Ministry of Everything', () => {
  for (const [code, title] of [['de', 'Verbundene Geräte in Amt für Alles'], ['en', 'Connected devices in Ministry of Everything']])
    assert.ok(built[`${code}/privacy/index.html`].includes(`<h2>${title}</h2>`), code);
});
