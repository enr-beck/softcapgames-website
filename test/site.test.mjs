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

test('every game has a band, a control on the cap, its link and its image', () => {
  for (const code of LANGUAGES) {
    const html = built[`${code}/index.html`];
    for (const game of games) {
      assert.ok(html.includes(`id="${game.id}"`) && html.includes(`<a href="#${game.id}" aria-label`) && html.includes(`href="${game.url}"`), game.id);
      assert.ok(existsSync(file(`public/images/${game.id}${game.localImage ? `-${code}` : ''}.webp`)), game.id);
    }
  }
});

test('Forge Table is not mentioned', () => {
  for (const html of Object.values(built)) assert.doesNotMatch(html, /forge/i);
});

test('internal links lead to existing pages and files', () => {
  const sources = new Set(['style.css', 'start.js', 'imprint.js']);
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
