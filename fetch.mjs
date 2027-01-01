// Fetches what the games say about themselves into content/: node fetch.mjs
// Every game with "page" in src/games.json publishes page.json and its pictures under website/, see README.md.
// "page" is true if that is next to the game, otherwise it is the address of the folder with website/.
// If anything is missing or wrong, the game keeps what the website already shows of it, and the others are updated.
// Only if there is nothing to keep, as for a new game, this fails and nothing is published.
// On GitHub, a table on the page of the run shows what every game brought or what is wrong with it.
// To try a local build of a game: node fetch.mjs not-next-to-kevin=http://localhost:4175/
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, SITE } from './build.mjs';

const MAX_SIZE = 2_000_000;
// Most games are on the same server. All of them at once could be so slow that single pictures take too long
const AT_ONCE = 4;

export function picturesOf(page) {
  return LANGUAGES.flatMap((code) => {
    const { picture, scene, tide, features, screens, events, gallery, garden, looks } = page[code];
    return [picture, scene, tide?.party, tide?.picture, ...(tide?.cards ?? []), ...features.map((feature) => feature.picture), ...screens, ...(events?.pictures ?? []), ...gallery.pictures, ...gallery.pictures.map(({ emblem }) => emblem), garden?.picture, ...(garden?.pictures ?? []), ...(looks?.pictures ?? []).flatMap((look) => [look, look.door])].filter(Boolean);
  });
}

// Throws if the page cannot be shown
export function checkPage(page) {
  const need = (ok, what) => {
    if (!ok) throw new Error(`page.json: ${what}`);
  };
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  const isTime = (value) => isText(value) && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) && !Number.isNaN(Date.parse(value));
  const list = (value, where, min = 1) => {
    need(Array.isArray(value) && value.length >= min, `${where} is not a list with at least ${min} entries`);
    return value;
  };
  const picture = (value, where) => {
    need(/^[a-z0-9-]+\.webp$/.test(value?.file), `${where} has no valid file name`);
    need([value.width, value.height].every((n) => Number.isInteger(n) && n > 0), `${where} has no size`);
    need(isText(value.alt), `${where} has no description`);
  };
  need(page?.format === 1, 'unknown format');
  need(isTime(page.updated), 'updated is not a time');
  for (const code of list(page.languages, 'languages')) need(/^[a-z]{2}$/.test(code), 'languages has an invalid code');
  for (const code of LANGUAGES) {
    const t = page[code];
    need(isText(t?.text), `${code}.text is missing`);
    for (const fact of list(t.facts, `${code}.facts`)) need(isText(fact), `${code}.facts has an empty entry`);
    for (const feature of list(t.features, `${code}.features`)) {
      need(isText(feature.title) && isText(feature.text), `${code}.features has an incomplete entry`);
      if (feature.picture) picture(feature.picture, `${code}.features: ${feature.picture.file}`);
      need(feature.colour === undefined || /^[a-z]+$/.test(feature.colour), `${code}.features has an invalid colour`);
      for (const name of ['tag', 'value']) need(feature[name] === undefined || isText(feature[name]), `${code}.features has an empty ${name}`);
    }
    for (const title of Object.values(t.titles ?? {})) need(isText(title), `${code}.titles has an empty entry`);
    need(t.subtitle === undefined || isText(t.subtitle), `${code}.subtitle is empty`);
    if (t.tide) {
      need(t.scene, `${code}.tide needs a scene`);
      for (const name of ['ebb', 'flood', 'title', 'text']) need(isText(t.tide[name]), `${code}.tide.${name} is missing`);
      for (const name of ['party', 'picture']) picture(t.tide[name], `${code}.tide.${name}`);
      for (const card of list(t.tide.cards, `${code}.tide.cards`)) picture(card, `${code}.tide: ${card?.file}`);
    }
    if (t.table) for (const name of ['opponent', 'you', 'prompt', 'turn']) need(isText(t.table[name]), `${code}.table.${name} is missing`);
    need(t.notice === undefined || isText(t.notice), `${code}.notice is empty`);
    need(t.gallery?.more === undefined || isText(t.gallery.more), `${code}.gallery.more is empty`);
    picture(t.picture, `${code}.picture`);
    if (t.scene) picture(t.scene, `${code}.scene`);
    if (t.garden) {
      need(isText(t.garden.title) && isText(t.garden.text), `${code}.garden has no title or text`);
      picture(t.garden.picture, `${code}.garden`);
      for (const plot of list(t.garden.pictures, `${code}.garden.pictures`)) picture(plot, `${code}.garden: ${plot?.file}`);
    }
    for (const shot of [...list(t.screens, `${code}.screens`, 0), ...(t.events ? list(t.events.pictures, `${code}.events`) : []), ...(t.looks ? list(t.looks.pictures, `${code}.looks`) : []), ...list(t.gallery?.pictures, `${code}.gallery`, 0)]) {
      picture(shot, `${code}: ${shot?.file}`);
      need(isText(shot.caption), `${code}: ${shot.file} has no caption`);
      if (shot.door) picture(shot.door, `${code}: ${shot.door.file}`);
      if (shot.emblem) picture(shot.emblem, `${code}: ${shot.emblem.file}`);
      need(shot.colour === undefined || /^[a-z]+$/.test(shot.colour), `${code}: ${shot.file} has an invalid colour`);
      if (shot.facts) for (const fact of list(shot.facts, `${code}: ${shot.file}.facts`)) need(isText(fact), `${code}: ${shot.file} has an empty fact`);
      need(shot.title === undefined || (isText(shot.title) && isText(shot.text)), `${code}: ${shot.file} has a title or text missing`);
    }
    need(!t.gallery.pictures.length || (isText(t.gallery.title) && isText(t.gallery.text)), `${code}.gallery has no title or text`);
    for (const name of ['events', 'looks']) need(!t[name] || (isText(t[name].title) && isText(t[name].text)), `${code}.${name} has no title or text`);
    for (const { time, title, text } of list(t.highlights, `${code}.highlights`, 0)) need(isTime(time) && isText(title) && isText(text), `${code}.highlights has an incomplete entry`);
  }
  return page;
}

// from: where page.json and the pictures are, seen from url
export async function fetchGame(id, url, content, from = 'website/') {
  const get = async (file) => {
    const address = new URL(`${from}${file}`, url);
    // The game may just be switching over to a new version
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(address, { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return Buffer.from(await response.arrayBuffer());
      } catch (error) {
        if (attempt === 3) throw new Error(`${address}: ${error.message}`);
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  };
  const page = checkPage(JSON.parse(await get('page.json')));
  const files = await Promise.all(
    [...new Set(picturesOf(page).map(({ file }) => file))].map(async (file) => {
      const data = await get(file);
      if (data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`${id}: ${file} is not a WebP picture`);
      if (data.length > MAX_SIZE) throw new Error(`${id}: ${file} is too large`);
      return [file, data];
    }),
  );
  const folder = new URL(`${id}/`, content);
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  for (const [file, data] of files) await writeFile(new URL(file, folder), data);
  await writeFile(new URL('page.json', folder), JSON.stringify(page));
  return { pictures: files.length, updated: page.updated };
}

// Like fetchGame, but takes what the website already shows if the game has a problem, which is then in "error".
// build.mjs publishes page.json next to the pictures for this.
export async function fetchOrKeep(id, url, content, site = SITE) {
  try {
    return await fetchGame(id, url, content);
  } catch (error) {
    try {
      return { ...(await fetchGame(id, `${site}/images/${id}/`, content, '')), error };
    } catch (nothing) {
      throw new Error(`${error.message} (nothing to keep: ${nothing.message})`);
    }
  }
}

// Calls load for every game, a few at the same time. The results are in the order of the games. One that fails has an
// "error" and does not stop the others, so that all problems show at once
export async function fetchAll(games, load, atOnce = AT_ONCE) {
  const results = [];
  const waiting = [...games.entries()];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [index, game] = next;
      results[index] = { id: game.id, url: game.url, ...(await load(game).catch((error) => ({ error }))) };
    }
  };
  await Promise.all(Array.from({ length: atOnce }, work));
  return results;
}

// Table for the page of the run. results: what fetchOrKeep returned or threw, with the id and the address of the game
export function summary(results) {
  const plain = (text) => String(text).replace(/\s+/g, ' ').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('|', '&#124;');
  const failed = results.filter(({ error }) => error).length;
  const blocked = results.some(({ error, updated }) => error && !updated);
  return [
    '## Pages of the games',
    '',
    failed ? `**${failed} of ${results.length} games failed${blocked ? ', so nothing is published' : '. The website keeps what it shows of them'}.**` : `All ${results.length} games are fine.`,
    '',
    '| | Game | Page | Pictures | Updated | Problem |',
    '|---|---|---|---:|---|---|',
    ...results.map(({ id, url, pictures = '', updated, error }) => `| ${!error ? '✅' : updated ? '⚠️' : '❌'} | [${id}](${url}) | ${LANGUAGES.map((code) => `[${code.toUpperCase()}](${SITE}/${code}/${id}/)`).join(' · ')} | ${pictures} | ${updated ? `${updated.slice(0, 16).replace('T', ' ')} UTC` : ''} | ${error ? plain(error.message) : ''} |`),
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('./', import.meta.url);
  const local = Object.fromEntries(process.argv.slice(2).map((argument) => argument.split(/=(.*)/)));
  const content = new URL('content/', root);
  const games = JSON.parse(await readFile(new URL('src/games.json', root), 'utf8')).filter(({ page }) => page);
  // Whoever tries a local build wants to see its problems
  const results = await fetchAll(games, ({ id, url, page }) => (local[id] ? fetchGame(id, local[id], content) : fetchOrKeep(id, page === true ? url : page, content)));
  for (const { id, pictures, updated, error } of results) {
    if (updated) console.log(`${id}: ${pictures} pictures, updated ${updated}`);
    else process.exitCode = 1;
    if (!error) continue;
    const message = `${id}: ${error.message}${updated ? '. The website keeps what it shows of this game.' : ''}`;
    if (process.env.GITHUB_ACTIONS) console.log(`::${updated ? 'warning' : 'error'} title=Page of a game::${message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
    else console.error(message);
  }
  // For the job "games" in .github/workflows/ci.yml
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `failed=${results.filter(({ error }) => error).map(({ id }) => id).join(', ')}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary(results));
}
