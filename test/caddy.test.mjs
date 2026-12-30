// Checks the Caddy site of deploy/setup.sh with a real Caddy, given as CADDY=<path>. Plain HTTP on localhost.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const { CADDY } = process.env;
const PORT = 18081;
const WWW = 'www.softcapgames.com';
const get = (host, path) =>
  new Promise((resolve, reject) => {
    http
      .get({ port: PORT, path, headers: { host: `${host}:${PORT}` } }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk)).on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
      })
      .on('error', reject);
  });

test('Caddy serves the website and redirects the other addresses', { skip: !CADDY && 'CADDY is not set' }, async () => {
  const work = mkdtempSync(join(tmpdir(), 'website-caddy-'));
  mkdirSync(join(work, 'web/current/de'), { recursive: true });
  mkdirSync(join(work, 'conf'));
  writeFileSync(join(work, 'web/current/index.html'), 'start');
  writeFileSync(join(work, 'web/current/de/index.html'), 'german');
  writeFileSync(join(work, 'conf/imprint.json'), '{"name":"x"}');
  writeFileSync(join(work, 'conf/secret'), 'secret');
  const site = execFileSync('bash', [fileURLToPath(new URL('../deploy/setup.sh', import.meta.url))], {
    env: { ...process.env, PRINT: 'site', TEST_WEB_DIR: join(work, 'web'), TEST_CONF_DIR: join(work, 'conf'), CONTACT_PORT: '18082' },
    encoding: 'utf8',
  });
  // Only the addresses of the two blocks become plain HTTP on the test port
  const local = site.replace(/^\S.*(?= \{$)/gm, (line) => line.split(', ').map((host) => `http://${host}:${PORT}`).join(', '));
  writeFileSync(join(work, 'Caddyfile'), `{\n\tadmin off\n\tauto_https off\n}\n${local}`);
  const caddy = spawn(CADDY, ['run', '--config', join(work, 'Caddyfile'), '--adapter', 'caddyfile'], { stdio: 'ignore' });
  const contact = http.createServer((request, response) => response.end(`${request.url} ${request.headers['x-forwarded-for']}`)).listen(18082, '127.0.0.1');
  after(() => {
    contact.close();
    caddy.kill();
    rmSync(work, { recursive: true, force: true });
  });
  for (let i = 0; i < 50; i++) {
    if (await get(WWW, '/').catch(() => null)) break;
    await wait(100);
  }

  const start = await get(WWW, '/');
  assert.equal(start.body, 'start');
  assert.match(start.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(start.headers.server, undefined);
  assert.equal((await get(WWW, '/de/')).body, 'german');
  assert.equal((await get(WWW, '/imprint.json')).body, '{"name":"x"}');
  assert.equal((await get(WWW, '/secret')).status, 404);
  assert.match((await get(WWW, '/api/contact')).body, /^\/api\/contact (127\.0\.0\.1|::1)$/);
  for (const host of ['softcapgames.com', 'softcapgames.de', 'www.softcapgames.de']) {
    const { status, headers } = await get(host, '/de/?a=1');
    assert.deepEqual([status, headers.location], [301, `https://${WWW}/de/?a=1`], host);
  }
});
