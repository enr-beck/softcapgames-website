// Draws the picture for shared links, one per language: CHROMIUM_PATH=<path to Chromium> node share/share.mjs
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGUAGES, mascot } from '../build.mjs';

const root = new URL('../', import.meta.url);
const games = ['cubicle-survivors', 'not-next-to-kevin', 'parzelle-17'];
const work = await mkdtemp(join(tmpdir(), 'share-'));
try {
  for (const code of LANGUAGES) {
    const t = JSON.parse(await readFile(new URL(`src/lang/${code}.json`, root), 'utf8'));
    const page = join(work, `${code}.html`);
    await writeFile(
      page,
      `<!doctype html><html lang="${code}"><meta charset="utf-8"><style>
@font-face { font-family: Fredoka; src: url(${new URL('public/fonts/fredoka.woff2', root)}); font-weight: 300 700; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: #ffc83d; color: #1d2440; font-family: Fredoka; }
h1 { position: absolute; left: 60px; top: 52px; font-size: 104px; line-height: 0.98; font-weight: 700; }
p { position: absolute; left: 62px; top: 278px; font-size: 37px; font-weight: 500; }
.games { position: absolute; left: 60px; top: 366px; display: flex; gap: 16px; }
.games img { width: 200px; height: 190px; object-fit: cover; border: 6px solid #fff; border-radius: 22px; }
.mascot { position: absolute; left: 704px; top: 124px; width: 480px; overflow: visible; }
.mascot .hand { display: none; }
.arrow { fill: #9aa0ae; }
</style><h1>Soft Cap<br>Games</h1><p>${t.hero.title}</p>
<div class="games">${games.map((id) => `<img src="${new URL(`share/${id}.webp`, root)}">`).join('')}</div>${mascot(t, { id: '' })}</html>`,
    );
    const picture = fileURLToPath(new URL(`public/images/share-${code}.png`, root));
    execFileSync(process.env.CHROMIUM_PATH ?? 'chromium', ['--headless', '--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=2000', '--window-size=1200,630', `--screenshot=${picture}`, pathToFileURL(page).href], { stdio: 'ignore' });
    console.log(picture);
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
