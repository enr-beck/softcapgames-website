import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, compose, limiter, send, senderOf, server } from '../contact/contact.mjs';

const account = { from: 'web@example.com', to: 'me@example.com' };
const decode = (text) => text.replace(/\r\n /g, '').replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, part) => Buffer.from(part, 'base64'));
const listen = async (one) => {
  await new Promise((resolve) => one.listen(0, '127.0.0.1', resolve));
  after(() => one.close());
  return one.address().port;
};

test('only complete messages with a plain address are accepted', () => {
  assert.deepEqual(check({ message: ' Hi ' }), { name: '', email: '', message: 'Hi', language: 'en' });
  assert.equal(check({ message: 'Hi', email: 'a.b+c@mail.example.org' }).email, 'a.b+c@mail.example.org');
  for (const wrong of [null, [], {}, { message: '  ' }, { message: 5 }, { message: 'x'.repeat(5001) }, { message: 'Hi', name: ['a'] }]) assert.equal(check(wrong), null, JSON.stringify(wrong));
  for (const email of ['a', 'a@', 'a@b.c, d@e.f', 'a@b.c\r\nBcc: d@e.f', '<a@b.c>', 'a b@c.d']) assert.equal(check({ message: 'Hi', email }), null, email);
});

test('nothing a visitor writes becomes a header', () => {
  const name = 'Zoë 🎮\r\nBcc: other@example.com and a name long enough for more than one piece';
  const mail = compose(check({ name, email: 'zoe@example.com', message: 'Grüße\r\n.\r\nBcc: x@example.com', language: 'de' }), account);
  const [head, body] = mail.split('\r\n\r\n');
  assert.deepEqual(head.split(/\r\n(?! )/).map((line) => line.split(':')[0]), ['From', 'To', 'Reply-To', 'Subject', 'Date', 'Message-ID', 'MIME-Version', 'Content-Type', 'Content-Transfer-Encoding']);
  assert.ok(mail.split('\r\n').every((line) => line.length <= 78 && /^[\x20-\x7e]*$/.test(line)));
  assert.ok(decode(head).includes('Subject: Kontaktformular: Zoë 🎮 Bcc: other@example.com and a name'));
  assert.match(Buffer.from(body, 'base64').toString(), /^Grüße\r\n\.\r\nBcc: x@example\.com\r\n/);
  assert.ok(!compose(check({ message: 'Hi' }), account).includes('Reply-To'));
});

test('one sender and all together can only send so many messages in an hour', () => {
  let time = 0;
  const allowed = limiter(() => time);
  const results = (sender, count) => Array.from({ length: count }, () => allowed(sender)).filter(Boolean).length;
  assert.equal(results('a', 7), 5);
  assert.equal(Array.from({ length: 50 }, (_, i) => allowed(`b${i}`)).filter(Boolean).length, 35);
  time = 3_600_000;
  assert.equal(results('a', 7), 5);
});

test('the sender is the address that Caddy adds, for IPv6 without its second half', () => {
  const from = (value) => senderOf({ headers: { 'x-forwarded-for': value }, socket: {} });
  assert.equal(from('1.1.1.1, 2.2.2.2'), '2.2.2.2');
  assert.equal(from('2001:db8:1:2:3:4:5:6'), from('2001:db8:1:2::9'));
  assert.notEqual(from('2001:db8:1:2::9'), from('2001:db8:1:3::9'));
  assert.equal(from('2001:db8::1'), '2001:db8:0:0');
});

test('the service answers with what happened', async () => {
  const sent = [];
  let works = true;
  const port = await listen(server(async (message) => {
    if (!works) throw new Error('mail server is away');
    sent.push(message);
  }));
  const post = async (data, { sender = '1.1.1.1', type = 'application/json', method = 'POST' } = {}) =>
    (await fetch(`http://127.0.0.1:${port}/api/contact`, { method, headers: { 'Content-Type': type, 'X-Forwarded-For': sender }, body: method === 'POST' ? (typeof data === 'string' ? data : JSON.stringify(data)) : undefined })).status;
  assert.equal(await post({ message: 'Hi' }), 204);
  assert.equal(sent[0].message, 'Hi');
  assert.equal(await post({ message: 'Hi', trap: 'x' }), 204);
  assert.equal(await post({ message: 'Hi' }, { type: 'text/plain' }), 415);
  assert.equal(await post('{'), 400);
  assert.equal(await post({ message: '' }), 400);
  assert.equal(await post('', { method: 'GET' }), 405);
  assert.equal(await post({ message: 'x'.repeat(50_000) }), 413);
  assert.equal(sent.length, 1);
  for (let i = 0; i < 4; i++) assert.equal(await post({ message: 'Hi' }), 204);
  assert.equal(await post({ message: 'Hi' }), 429);
  works = false;
  assert.equal(await post({ message: 'Hi' }, { sender: '2.2.2.2' }), 502);
});

// Speaks just enough SMTP
test('a message reaches the mail server, and never without encryption', async () => {
  const lines = [];
  const port = await listen(createServer((socket) => {
    let data = false;
    let rest = '';
    socket.on('error', () => {}).write('220 test\r\n');
    socket.on('data', (chunk) => {
      const parts = (rest + chunk).split('\r\n');
      rest = parts.pop();
      for (const line of parts) {
        lines.push(line);
        if (data) {
          if (line !== '.') continue;
          data = false;
          socket.write('250 ok\r\n');
        } else if (/^EHLO/.test(line)) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH PLAIN$/.test(line)) socket.write('334 \r\n');
        else if (/^AUTH|^[A-Za-z0-9+/=]+$/.test(line) && !/^(DATA|QUIT)$/.test(line)) socket.write('235 ok\r\n');
        else if (line === 'DATA') {
          data = true;
          socket.write('354 go\r\n');
        } else if (line === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  }));
  const mail = compose(check({ message: 'Hallo' }), account);
  const access = { ...account, host: '127.0.0.1', port, user: 'web', password: 'a"b\\c #1' };
  await send(mail, { ...access, insecure: true });
  assert.ok(lines.some((line) => line.endsWith(Buffer.from('\0web\0a"b\\c #1').toString('base64'))), lines.join('\n'));
  assert.ok(lines.includes('MAIL FROM:<web@example.com>') && lines.includes('RCPT TO:<me@example.com>'));
  assert.ok(lines.join('\r\n').includes(mail.trimEnd()));
  lines.length = 0;
  await assert.rejects(send(mail, access));
  assert.ok(!lines.some((line) => /^(AUTH|MAIL)/.test(line)));
});

test('the service gets the mail account without it being in the unit', () => {
  const unit = execFileSync('bash', [fileURLToPath(new URL('../deploy/setup.sh', import.meta.url))], { env: { ...process.env, PRINT: 'service' }, encoding: 'utf8' });
  assert.match(unit, /^LoadCredential=contact\.json:\/etc\/softcapgames\/contact\.json$/m);
  assert.match(unit, /^DynamicUser=yes$/m);
});
