// Fetches what the games say about themselves into content/: node fetch.mjs
// Every game with "page" in src/games.json publishes page.json and its pictures under website/, see README.md.
// "page" is true if that is next to the game, otherwise it is the address of the folder with website/.
// If anything is missing or wrong, this fails, so nothing is published and the website stays as it is.
// To try a local build of a game: node fetch.mjs not-next-to-kevin=http://localhost:4175/
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from './build.mjs';

const MAX_SIZE = 2_000_000;

export function picturesOf(page) {
  return LANGUAGES.flatMap((code) => [page[code].picture, ...page[code].screens, ...(page[code].events?.pictures ?? []), ...page[code].gallery.pictures]);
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
    for (const { title, text } of list(t.features, `${code}.features`)) need(isText(title) && isText(text), `${code}.features has an incomplete entry`);
    picture(t.picture, `${code}.picture`);
    for (const shot of [...list(t.screens, `${code}.screens`, 0), ...(t.events ? list(t.events.pictures, `${code}.events`) : []), ...list(t.gallery?.pictures, `${code}.gallery`, 0)]) {
      picture(shot, `${code}: ${shot?.file}`);
      need(isText(shot.caption), `${code}: ${shot.file} has no caption`);
    }
    need(!t.gallery.pictures.length || (isText(t.gallery.title) && isText(t.gallery.text)), `${code}.gallery has no title or text`);
    need(!t.events || (isText(t.events.title) && isText(t.events.text)), `${code}.events has no title or text`);
    for (const { time, title, text } of list(t.highlights, `${code}.highlights`, 0)) need(isTime(time) && isText(title) && isText(text), `${code}.highlights has an incomplete entry`);
  }
  return page;
}

export async function fetchGame(id, url, content) {
  const get = async (file) => {
    const address = new URL(`website/${file}`, url);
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
  console.log(`${id}: ${files.length} pictures, updated ${page.updated}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('./', import.meta.url);
  const local = Object.fromEntries(process.argv.slice(2).map((argument) => argument.split(/=(.*)/)));
  for (const { id, url, page } of JSON.parse(await readFile(new URL('src/games.json', root), 'utf8')))
    if (page) await fetchGame(id, local[id] ?? (page === true ? url : page), new URL('content/', root));
}
