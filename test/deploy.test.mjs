import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../deploy/deploy.sh', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'website-deploy-'));
const web = join(work, 'web');
mkdirSync(join(web, 'releases'), { recursive: true });
after(() => rmSync(work, { recursive: true, force: true }));

const version = (n) => String(n).repeat(40);
function deploy(n, { name = version(n), without } = {}) {
  const build = mkdtempSync(join(work, 'build-'));
  const files = { 'version.txt': name, 'index.html': 'x', 'style.css': 'x', 'de/index.html': `de ${n}`, 'en/index.html': 'x' };
  for (const dir of ['de', 'en']) mkdirSync(join(build, dir));
  for (const [file, text] of Object.entries(files)) if (file !== without) writeFileSync(join(build, file), text);
  utimesSync(join(build, 'style.css'), 1e9, 1e9);
  const result = spawnSync('bash', [script, version(n), build], { env: { ...process.env, TEST_WEB_DIR: web }, encoding: 'utf8' });
  return { ...result, build };
}
const live = () => readFileSync(join(web, 'current/de/index.html'), 'utf8');

test('a deployment goes live and only the three newest stay', () => {
  for (const n of [1, 2, 3, 4]) {
    const result = deploy(n);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(live(), `de ${n}`);
  }
  assert.equal(readdirSync(join(web, 'releases')).length, 3);
});

test('the upload stays for the next one, and the files keep their dates', () => {
  const { build } = deploy(4);
  assert.ok(existsSync(join(build, 'index.html')));
  assert.equal(statSync(join(web, 'current/style.css')).mtimeMs, 1e12);
  writeFileSync(join(build, 'de/index.html'), 'next upload');
  assert.equal(live(), 'de 4');
});

test('a broken upload changes nothing', () => {
  for (const options of [{ name: version(9) }, { without: 'en/index.html' }]) {
    assert.notEqual(deploy(5, options).status, 0);
    assert.equal(live(), 'de 4');
    assert.equal(readdirSync(join(web, 'releases')).length, 3);
  }
  assert.ok(!existsSync(join(web, 'current.new')));
});
